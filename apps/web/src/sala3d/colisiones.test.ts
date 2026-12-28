import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Punto } from '../../../../packages/engine/src/sala.ts';
import { estadoPorDefecto, salaDe, disposicionDe, moverObjeto, conCambios } from './estadoConfigurador.ts';
import type { EstadoConfigurador, ObjetoMovible } from './estadoConfigurador.ts';
import { construirDisposicionVisual, FORMA_AMPLIFICADOR_POR_DEFECTO, FORMA_FUENTE_POR_DEFECTO } from './geometriaSala3d.ts';
import type { DisposicionVisualSala3d } from './geometriaSala3d.ts';
import { huellasDe, penetracion, salidaDeRegion, regionDe, TOLERANCIA_CHOQUE_M } from './huellas.ts';
import type { Huella } from './huellas.ts';
import { posicionDeObjeto, moverAMedida } from './medidas.ts';
import { moverSinAtravesar, aMedidaSinAtravesar, mobiliarioSinChoques } from './colisiones.ts';

const EQUIPOS = {
  amplificador: { presente: true, forma: FORMA_AMPLIFICADOR_POR_DEFECTO },
  streamer: { presente: true, forma: FORMA_FUENTE_POR_DEFECTO },
  dac: { presente: true, forma: FORMA_FUENTE_POR_DEFECTO },
};

function visualDe(est: EstadoConfigurador): DisposicionVisualSala3d {
  const parlante = { presente: true, forma: est.formaParlante };
  return construirDisposicionVisual(salaDe(est), disposicionDe(est), est, parlante, parlante, EQUIPOS, est.posiciones.rack, est.posiciones.mesa, est.posiciones);
}

const estado = (cambios: Partial<EstadoConfigurador> = {}): EstadoConfigurador => ({ ...estadoPorDefecto(), ...cambios });
const LIBRE = true;
const NORMAL = false;
const HOLGURA = TOLERANCIA_CHOQUE_M + 1e-9;
const dist = (a: Punto, b: Punto): number => Math.hypot(b.x - a.x, b.y - a.y);
const cerca = (a: number, b: number, tol = 1e-9): void => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b} (±${tol})`);
const huella = (v: DisposicionVisualSala3d, id: string): Huella => huellasDe(v).find((h) => h.id === id)!;
const pos = (est: EstadoConfigurador, objeto: ObjetoMovible): Punto => posicionDeObjeto(visualDe(est), objeto)!;

/** Lo más que se monta alguno de `ids` con otra cosa, o sale de su región (metros). */
function peorChoque(v: DisposicionVisualSala3d, ids: readonly string[]): number {
  const hs = huellasDe(v);
  let peor = -Infinity;
  for (const a of hs) {
    if (!ids.includes(a.id)) continue;
    peor = Math.max(peor, salidaDeRegion(a, regionDe(a.id, v)));
    for (const b of hs) if (b !== a) peor = Math.max(peor, penetracion(a, b));
  }
  return peor;
}

// ---- arrastrar ----

test('moverSinAtravesar: un subwoofer arrastrado contra un parlante se detiene al tocarlo', () => {
  const e = estado({ subwoofers: 'uno', posiciones: { sub1: { x: 1.6, y: 1.5 } } });
  const hacia = pos(e, 'parlanteIzq');
  // Sin choques quedaría encima del atril.
  assert.ok(peorChoque(visualDe(moverObjeto(e, 'sub1', hacia, LIBRE)), ['sub1']) > 0.1);
  const v = visualDe(moverSinAtravesar(e, 'sub1', hacia, LIBRE, visualDe));
  assert.ok(peorChoque(v, ['sub1']) <= HOLGURA);
  // Llegó hasta tocarlo.
  const p = penetracion(huella(v, 'sub1'), huella(v, 'parlanteIzq'));
  assert.ok(p > -0.005, `quedó a ${-p} m del atril`);
});

test('moverSinAtravesar: sin nada en el camino es lo mismo que moverObjeto, también con los parlantes en espejo', () => {
  const e = estado({ subwoofers: 'uno', posiciones: { sub1: { x: 1.6, y: 1.5 } } });
  assert.deepEqual(moverSinAtravesar(e, 'sub1', { x: 1.9, y: 1.6 }, LIBRE, visualDe), moverObjeto(e, 'sub1', { x: 1.9, y: 1.6 }, LIBRE));
  const n = estado();
  const izq = pos(n, 'parlanteIzq');
  const hasta = { x: izq.x - 0.1, y: izq.y + 0.2 };
  assert.deepEqual(moverSinAtravesar(n, 'parlanteIzq', hasta, NORMAL, visualDe), moverObjeto(n, 'parlanteIzq', hasta, NORMAL));
});

test('moverSinAtravesar: en modo normal el mobiliario no se mueve (el mismo estado)', () => {
  const e = estado({ subwoofers: 'uno' });
  assert.equal(moverSinAtravesar(e, 'rack', { x: 2, y: 1 }, NORMAL, visualDe), e);
  assert.equal(moverSinAtravesar(e, 'sub1', { x: 2, y: 1 }, NORMAL, visualDe), e);
});

test('moverSinAtravesar: en modo normal los dos parlantes se juntan hasta tocarse, no se montan', () => {
  const e = estado({ posiciones: { parlanteIzq: { x: 0.72, y: 1.2 }, parlanteDer: { x: 2.48, y: 1.2 }, asiento: { x: 1.6, y: 2.7 } } });
  const centro = { x: 1.6, y: 1.2 };
  const sin = visualDe(moverObjeto(e, 'parlanteIzq', centro, NORMAL));
  assert.ok(penetracion(huella(sin, 'parlanteIzq'), huella(sin, 'parlanteDer')) > 0.01);
  const v = visualDe(moverSinAtravesar(e, 'parlanteIzq', centro, NORMAL, visualDe));
  const p = penetracion(huella(v, 'parlanteIzq'), huella(v, 'parlanteDer'));
  assert.ok(p <= HOLGURA && p > -0.01, `${p}`);
  assert.ok(v.parlanteIzq.posicion.x > 1.3, `${v.parlanteIzq.posicion.x}`);
  cerca(v.parlanteDer.posicion.x, 3.2 - v.parlanteIzq.posicion.x, 1e-9);
});

test('moverSinAtravesar: si choca de costado, se desliza; y el rack que nadie movió frena sin correrse', () => {
  const e = estado({ subwoofers: 'uno', posiciones: { sub1: { x: 1.4, y: 1.5 } } });
  const v = visualDe(moverSinAtravesar(e, 'sub1', { x: 1.8, y: 0.2 }, LIBRE, visualDe));
  const p = posicionDeObjeto(v, 'sub1')!;
  cerca(p.x, 1.8, 1e-6);
  // Apoyado contra el frente del rack (y = 0,5 + medio subwoofer).
  assert.ok(p.y > 0.655 && p.y <= 0.661 + 1e-6, `${p.y}`);
  assert.ok(peorChoque(v, ['sub1']) <= HOLGURA);
  assert.deepEqual(v.amplificador.posicion, { x: 1.6, y: 0.3 });
});

test('moverSinAtravesar: lo que ya estaba montado puede salir, pero no meterse más', () => {
  const e = estado({ subwoofers: 'uno', posiciones: { sub1: { x: 0.72, y: 0.8 } } });
  const antes = peorChoque(visualDe(e), ['sub1']);
  assert.ok(antes > 0.01, `${antes}`);
  const afuera = moverSinAtravesar(e, 'sub1', { x: 0.72, y: 1.6 }, LIBRE, visualDe);
  assert.deepEqual(posicionDeObjeto(visualDe(afuera), 'sub1'), { x: 0.72, y: 1.6 });
  const adentro = moverSinAtravesar(e, 'sub1', { x: 0.72, y: 0.5 }, LIBRE, visualDe);
  assert.ok(peorChoque(visualDe(adentro), ['sub1']) <= antes + 1e-9);
});

test('moverSinAtravesar: el sofá se detiene en el muro', () => {
  const e = estado({ asiento: 'sofa' });
  const hasta = { x: 0.2, y: pos(e, 'asiento').y };
  const sin = visualDe(moverObjeto(e, 'asiento', hasta, LIBRE));
  assert.ok(salidaDeRegion(huella(sin, 'asiento'), regionDe('asiento', sin)) > 0.5);
  const v = visualDe(moverSinAtravesar(e, 'asiento', hasta, LIBRE, visualDe));
  const s = salidaDeRegion(huella(v, 'asiento'), regionDe('asiento', v));
  assert.ok(s <= HOLGURA && s > -0.01, `${s}`);
});

test('moverSinAtravesar: el mobiliario que nadie movió frena al rack y no se corre ni queda guardado', () => {
  const e = estado({ W: 5, L: 6, subwoofers: 'uno' });
  const sub = visualDe(e).subwoofers.sub1.posicion;
  const r = moverSinAtravesar(e, 'rack', { x: 4.4, y: 0.45 }, LIBRE, visualDe);
  const v = visualDe(r);
  assert.deepEqual(v.subwoofers.sub1.posicion, sub);
  assert.equal(r.posiciones.sub1, undefined);
  const rack = posicionDeObjeto(v, 'rack')!;
  assert.ok(rack.x > 3.7 && rack.x < sub.x - 0.6, `${rack.x}`);
  assert.ok(peorChoque(v, ['rack']) <= HOLGURA);
});

// ---- escribir una medida ----

test('aMedidaSinAtravesar: el rack escrito encima de un parlante queda al lado, sin montarse', () => {
  const e = estado();
  const izq = pos(e, 'parlanteIzq');
  assert.ok(peorChoque(visualDe(moverAMedida(e, visualDe(e), 'rack', 'izq', izq.x, LIBRE)), ['rack']) > 0.1);
  const v = visualDe(aMedidaSinAtravesar(e, 'rack', 'izq', izq.x, LIBRE, visualDe));
  assert.ok(peorChoque(v, ['rack']) <= HOLGURA);
  const p = posicionDeObjeto(v, 'rack')!;
  assert.ok(p.x > izq.x + 0.5 && p.x < 1.6, `${p.x}`);
});

test('aMedidaSinAtravesar: si lo escrito está libre, va ahí aunque haya algo en el camino', () => {
  const e = estado({ subwoofers: 'uno', posiciones: { sub1: { x: 0.5, y: 2.6 } } });
  const r = aMedidaSinAtravesar(e, 'sub1', 'izq', 2.7, LIBRE, visualDe);
  assert.deepEqual(posicionDeObjeto(visualDe(r), 'sub1'), { x: 2.7, y: 2.6 });
});

test('aMedidaSinAtravesar: una medida que no se escribe en este modo devuelve el mismo estado', () => {
  const e = estado();
  assert.equal(aMedidaSinAtravesar(e, 'rack', 'izq', 1, NORMAL, visualDe), e);
  assert.equal(aMedidaSinAtravesar(e, 'rack', 'izq', Number.NaN, LIBRE, visualDe), e);
});

// ---- lo guardado que quedó montado ----

test('mobiliarioSinChoques: un subwoofer guardado encima de un parlante se corre al lugar libre más cercano; nada más cambia', () => {
  const e = estado({ subwoofers: 'uno', posiciones: { sub1: { x: 2.48, y: 0.75 } } });
  assert.ok(peorChoque(visualDe(e), ['sub1']) > 0.01);
  const r = mobiliarioSinChoques(e, visualDe);
  assert.notEqual(r, e);
  assert.ok(peorChoque(visualDe(r), ['sub1']) <= HOLGURA);
  assert.ok(dist(r.posiciones.sub1!, { x: 2.48, y: 0.75 }) < 0.3, JSON.stringify(r.posiciones.sub1));
  const { posiciones: _r, ...restoR } = r;
  const { posiciones: _e, ...restoE } = e;
  assert.deepEqual(restoR, restoE);
  assert.deepEqual(Object.keys(r.posiciones), ['sub1']);
});

test('mobiliarioSinChoques: sin choques devuelve el mismo estado; lo que nadie movió no se guarda', () => {
  const libre = estado({ subwoofers: 'uno', posiciones: { sub1: { x: 1.6, y: 1.5 } } });
  assert.equal(mobiliarioSinChoques(libre, visualDe), libre);
  const porDefecto = estado({ formaParlante: 'columna', subwoofers: 'dos', abiertaHacia: 'atras', tamanoAperturaM: 2 });
  assert.equal(mobiliarioSinChoques(porDefecto, visualDe), porDefecto);
});

test('mobiliarioSinChoques: el asiento y los parlantes nunca se mueven solos; se corre el mueble', () => {
  const e = estado({ subwoofers: 'uno', posiciones: { asiento: { x: 1.6, y: 2.0 }, sub1: { x: 1.6, y: 2.0 } } });
  const r = mobiliarioSinChoques(e, visualDe);
  assert.deepEqual(r.posiciones.asiento, e.posiciones.asiento);
  assert.notDeepEqual(r.posiciones.sub1, e.posiciones.sub1);
  assert.ok(peorChoque(visualDe(r), ['sub1']) <= HOLGURA);
});

test('mobiliarioSinChoques: al angostar la sala, el rack guardado a un lado sale del parlante de columna y del muro', () => {
  const e = estado({ W: 4, formaParlante: 'columna', posiciones: { rack: { x: 3.2, y: 0.45 } } });
  const angosta = conCambios(e, { W: 3 });
  assert.ok(peorChoque(visualDe(angosta), ['rack']) > 0.01);
  const r = mobiliarioSinChoques(angosta, visualDe);
  assert.ok(peorChoque(visualDe(r), ['rack']) <= HOLGURA, `${peorChoque(visualDe(r), ['rack'])}`);
});
