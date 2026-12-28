import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Punto } from '../../../../packages/engine/src/sala.ts';
import { clampPosicionParlante } from '../../../../packages/engine/src/sala.ts';
import { estadoPorDefecto, salaDe, disposicionDe } from './estadoConfigurador.ts';
import type { EstadoConfigurador } from './estadoConfigurador.ts';
import { construirDisposicionVisual, subwooferPorDefecto, MARGEN_SUBWOOFER_M, MARGEN_MESA_M, FORMA_AMPLIFICADOR_POR_DEFECTO, FORMA_FUENTE_POR_DEFECTO } from './geometriaSala3d.ts';
import type { DisposicionVisualSala3d } from './geometriaSala3d.ts';
import {
  penetracion,
  salidaDeRegion,
  huellasDe,
  regionDe,
  giroAsiento,
  choquesDe,
  empeora,
  avanzarSinAtravesar,
  colocarSinAtravesar,
  lugarLibreCercano,
  TOLERANCIA_CHOQUE_M,
} from './huellas.ts';
import type { Huella, Region } from './huellas.ts';
import { BASE_ATRIL, ZOCALO_COLUMNA, RACK, SOFA, SILLON, MESA_LADO_M, FONDO_SILLA_M, LADO_COMEDOR_M, LADO_SUBWOOFER_M, FONDO_LIBRERO_M } from './tamanos.ts';

const EQUIPOS = {
  amplificador: { presente: true, forma: FORMA_AMPLIFICADOR_POR_DEFECTO },
  streamer: { presente: true, forma: FORMA_FUENTE_POR_DEFECTO },
  dac: { presente: true, forma: FORMA_FUENTE_POR_DEFECTO },
};

/** Lo mismo que dibuja el configurador, con un parlante de la forma elegida. */
function visualDe(est: EstadoConfigurador): DisposicionVisualSala3d {
  const parlante = { presente: true, forma: est.formaParlante };
  return construirDisposicionVisual(salaDe(est), disposicionDe(est), est, parlante, parlante, EQUIPOS, est.posiciones.rack, est.posiciones.mesa, est.posiciones);
}

const estado = (cambios: Partial<EstadoConfigurador> = {}): EstadoConfigurador => ({ ...estadoPorDefecto(), ...cambios });
const cuadrado = (id: string, x: number, y: number, lado = 1, giroRad = 0): Huella => ({ id, centro: { x, y }, medioAncho: lado / 2, medioFondo: lado / 2, giroRad });
const cerca = (a: number, b: number, tol = 1e-9): void => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b} (±${tol})`);
const porId = (v: DisposicionVisualSala3d): Map<string, Huella> => new Map(huellasDe(v).map((h) => [h.id, h]));
const MOBILIARIO = new Set(['rack', 'mesa', 'sub1', 'sub2']);

/** Ningún mueble (rack, comedor, subwoofer) se monta con otra cosa ni sale de su región. */
function sinChoquesDeMobiliario(v: DisposicionVisualSala3d, contexto = ''): void {
  const hs = huellasDe(v);
  for (const a of hs) {
    if (!MOBILIARIO.has(a.id)) continue;
    const sale = salidaDeRegion(a, regionDe(a.id, v));
    assert.ok(sale <= TOLERANCIA_CHOQUE_M + 1e-9, `${contexto} ${a.id} sale ${sale} m de su región`);
    for (const b of hs) {
      if (b === a) continue;
      const p = penetracion(a, b);
      assert.ok(p <= TOLERANCIA_CHOQUE_M + 1e-9, `${contexto} ${a.id} se monta ${p} m con ${b.id}`);
    }
  }
}

// ---- geometría ----

test('penetracion: dos cuadrados alineados — se montan, se tocan o quedan separados', () => {
  cerca(penetracion(cuadrado('a', 0, 0), cuadrado('b', 0.8, 0)), 0.2);
  cerca(penetracion(cuadrado('a', 0, 0), cuadrado('b', 1, 0)), 0);
  cerca(penetracion(cuadrado('a', 0, 0), cuadrado('b', 1.5, 0.2)), -0.5);
});

test('penetracion: girados, la separación sigue a los lados de verdad y no a la caja que los encierra', () => {
  const g = Math.PI / 4;
  // Dos rombos lado a lado: se tocan recién a 1/cos 45° ≈ 1,414 m.
  cerca(penetracion(cuadrado('a', 0, 0, 1, g), cuadrado('b', 1.3, 0, 1, g)), 1 - 1.3 * Math.cos(g), 1e-12);
  assert.ok(penetracion(cuadrado('a', 0, 0, 1, g), cuadrado('b', 1.42, 0, 1, g)) < 0);
  // La caja que encierra al rombo se cruza con el cuadrado, pero ellos no se tocan.
  cerca(penetracion(cuadrado('a', 0, 0), cuadrado('b', 1.1, 1.1, 1, g)), 0.5 * Math.SQRT2 + 0.5 - 1.1 * Math.SQRT2, 1e-12);
  // Girar media vuelta no cambia nada.
  cerca(penetracion(cuadrado('a', 0, 0), cuadrado('b', 0.8, 0, 1, Math.PI)), 0.2, 1e-12);
});

test('salidaDeRegion: cuánto sale de la sala, con la caja que encierra la huella girada', () => {
  const sala: Region = { x0: 0, x1: 4, y0: 0, y1: 5 };
  cerca(salidaDeRegion(cuadrado('a', 0.4, 2), sala), 0.1);
  cerca(salidaDeRegion(cuadrado('a', 2, 2), sala), -1.5);
  // Un rectángulo de 2 × 0,2 girado 90°: lo largo va en y.
  const largo: Huella = { id: 'b', centro: { x: 2, y: 0.5 }, medioAncho: 1, medioFondo: 0.1, giroRad: Math.PI / 2 };
  cerca(salidaDeRegion(largo, sala), 0.5, 1e-12);
  cerca(salidaDeRegion({ ...largo, centro: { x: 0.15, y: 2 } }, sala), -0.05, 1e-12);
});

// ---- huellas de cada objeto ----

test('tamaños: los márgenes de pared del comedor y del subwoofer alcanzan para lo dibujado', () => {
  assert.equal(MARGEN_MESA_M, LADO_COMEDOR_M / 2);
  cerca(LADO_COMEDOR_M, MESA_LADO_M + FONDO_SILLA_M, 1e-12);
  assert.ok(MARGEN_SUBWOOFER_M >= LADO_SUBWOOFER_M.grande / 2);
});

test('huellasDe: con atriles, cada parlante con la base del atril y su giro; el rack aparte; el asiento mirando a los parlantes', () => {
  const v = visualDe(estado());
  const hs = porId(v);
  assert.deepEqual([...hs.keys()].sort(), ['asiento', 'parlanteDer', 'parlanteIzq', 'rack']);
  const izq = hs.get('parlanteIzq')!;
  assert.deepEqual(izq.centro, v.parlanteIzq.posicion);
  cerca(izq.medioAncho, BASE_ATRIL.ancho / 2);
  cerca(izq.medioFondo, BASE_ATRIL.fondo / 2);
  cerca(izq.giroRad, v.giro.izqRad);
  cerca(hs.get('parlanteDer')!.giroRad, v.giro.derRad);
  const rack = hs.get('rack')!;
  assert.deepEqual(rack.centro, v.amplificador.posicion);
  cerca(rack.medioAncho, RACK.ancho / 2);
  cerca(rack.medioFondo, RACK.fondo / 2);
  const asiento = hs.get('asiento')!;
  assert.deepEqual(asiento.centro, v.asiento.posicion);
  cerca(asiento.medioAncho, SILLON.ancho / 2);
  // Todo sobre el eje: el asiento gira media vuelta para mirar a los parlantes.
  cerca(Math.abs(asiento.giroRad), Math.PI);
});

test('giroAsiento: mira al punto medio de los parlantes', () => {
  const izq = { x: 1, y: 0.5 };
  const der = { x: 3, y: 0.5 };
  cerca(giroAsiento({ x: 2, y: 0.5 + 2 }, izq, der), Math.PI);
  // Corrido a la izquierda del eje: gira hacia la derecha (+x).
  const g = giroAsiento({ x: 1, y: 2.5 }, izq, der);
  cerca(Math.sin(g), 1 / Math.hypot(1, 2), 1e-12);
  cerca(Math.cos(g), -2 / Math.hypot(1, 2), 1e-12);
});

test('huellasDe: parlantes sobre el mueble — una sola huella, la del mueble, y sin rack', () => {
  const v = visualDe(estado({ apoyoParlantes: 'mueble' }));
  const hs = porId(v);
  assert.deepEqual([...hs.keys()].sort(), ['asiento', 'mueble']);
  const m = hs.get('mueble')!;
  assert.deepEqual(m.centro, v.mueble.centro);
  cerca(m.medioAncho, v.mueble.anchoM / 2);
  cerca(m.medioFondo, RACK.fondo / 2);
  cerca(m.giroRad, -v.mueble.anguloRad);
});

test('huellasDe: columna con su zócalo (aunque diga «mueble») y sofá', () => {
  const v = visualDe(estado({ formaParlante: 'columna', apoyoParlantes: 'mueble', asiento: 'sofa' }));
  const hs = porId(v);
  assert.equal(hs.has('mueble'), false);
  cerca(hs.get('parlanteIzq')!.medioAncho, ZOCALO_COLUMNA.ancho / 2);
  cerca(hs.get('parlanteDer')!.medioFondo, ZOCALO_COLUMNA.fondo / 2);
  cerca(hs.get('asiento')!.medioAncho, SOFA.ancho / 2);
  cerca(hs.get('asiento')!.medioFondo, SOFA.fondo / 2);
  assert.ok(hs.has('rack'));
});

test('huellasDe: el comedor sólo si se ve; los subwoofers sólo si están puestos (la silueta no ocupa lugar)', () => {
  assert.equal(porId(visualDe(estado())).has('mesa'), false);
  const abierta = porId(visualDe(estado({ abiertaHacia: 'atras', tamanoAperturaM: 2 })));
  cerca(abierta.get('mesa')!.medioAncho, LADO_COMEDOR_M / 2);
  cerca(abierta.get('mesa')!.medioFondo, LADO_COMEDOR_M / 2);
  const ninguno = porId(visualDe(estado({ subwoofers: 'ninguno' })));
  assert.equal(ninguno.has('sub1') || ninguno.has('sub2'), false);
  const uno = porId(visualDe(estado({ W: 5, L: 6, subwoofers: 'uno', tamanoSubwoofer: 'grande' })));
  assert.equal(uno.has('sub2'), false);
  cerca(uno.get('sub1')!.medioAncho, LADO_SUBWOOFER_M.grande / 2);
  const dos = porId(visualDe(estado({ W: 5, L: 6, subwoofers: 'dos' })));
  cerca(dos.get('sub2')!.medioFondo, LADO_SUBWOOFER_M.chico / 2);
});

test('huellasDe: un librero ocupa su tramo del muro y entra FONDO_LIBRERO_M en la sala; en un muro abierto no cuenta', () => {
  const frontal = porId(visualDe(estado({ elementos: [{ id: 'e1', muro: 'frontal', tipo: 'librero', posM: 1.6, alturaM: 1.05 }] })));
  const l = frontal.get('librero:e1')!;
  cerca(l.centro.x, 1.6, 1e-6);
  cerca(l.centro.y, FONDO_LIBRERO_M / 2, 1e-6);
  cerca(l.medioAncho, 0.9, 1e-6);
  cerca(l.medioFondo, FONDO_LIBRERO_M / 2, 1e-6);
  const derecho = porId(visualDe(estado({ elementos: [{ id: 'e2', muro: 'derecho', tipo: 'librero', posM: 1.5, alturaM: 1.05 }] }))).get('librero:e2')!;
  cerca(derecho.centro.x, 3.2 - FONDO_LIBRERO_M / 2, 1e-6);
  cerca(derecho.centro.y, 1.5, 1e-6);
  cerca(derecho.medioFondo, 0.9, 1e-6);
  // Un televisor o un panel cuelgan del muro: no ocupan piso.
  const tele = porId(visualDe(estado({ elementos: [{ id: 'e3', muro: 'frontal', tipo: 'televisor', posM: 1.6, alturaM: 1.2 }] })));
  assert.equal([...tele.keys()].some((k) => k.startsWith('librero')), false);
  // Con la sala abierta hacia ese lado, el muro no está.
  const abierta = porId(visualDe(estado({ abiertaHacia: 'derecha', elementos: [{ id: 'e2', muro: 'derecho', tipo: 'librero', posM: 1.5, alturaM: 1.05 }] })));
  assert.equal(abierta.has('librero:e2'), false);
});

// ---- choques ----

test('empeora: un choque nuevo no vale; achicar o mantener uno que ya estaba, sí', () => {
  const region = (): Region => ({ x0: -10, x1: 10, y0: -10, y1: 10 });
  const fijo = cuadrado('fijo', 0, 0);
  const c = (x: number) => choquesDe([fijo, cuadrado('m', x, 0)], new Set(['m']), region);
  assert.equal(empeora(c(2), c(1.2)), false);
  assert.equal(empeora(c(2), c(0.9)), true);
  assert.equal(empeora(c(0.9), c(0.95)), false);
  assert.equal(empeora(c(0.9), c(0.9)), false);
  assert.equal(empeora(c(0.9), c(0.8)), true);
  // Tocarse, o montarse menos de 1 mm, vale.
  assert.equal(empeora(c(2), c(0.9995)), false);
});

test('choquesDe: salir de la región cuenta como chocar con los muros; sólo se miran los pares de lo que se mueve', () => {
  const region = (): Region => ({ x0: 0, x1: 4, y0: 0, y1: 4 });
  const c = (x: number) => choquesDe([cuadrado('m', x, 2)], new Set(['m']), region);
  assert.equal(empeora(c(2), c(0.6)), false);
  assert.equal(empeora(c(2), c(0.4)), true);
  // Dos que no se mueven y ya se montan no cuentan.
  const quietos = choquesDe([cuadrado('a', 1, 1), cuadrado('b', 1.2, 1), cuadrado('m', 3, 3)], new Set(['m']), region);
  assert.equal(quietos.has('a|b'), false);
  assert.ok(quietos.has('a|m') && quietos.has('b|m') && quietos.has('m|muros'));
});

// ---- recorridos ----

function mundo(fijos: Huella[], lado = 1): (p: Punto) => ReturnType<typeof choquesDe> {
  const region = (): Region => ({ x0: -10, x1: 10, y0: -10, y1: 10 });
  return (p) => choquesDe([...fijos, cuadrado('m', p.x, p.y, lado)], new Set(['m']), region);
}

test('avanzarSinAtravesar: se detiene al tocar y no salta al otro lado, aunque ahí haya lugar', () => {
  const choquesEn = mundo([cuadrado('fijo', 3, 0)]);
  const p = avanzarSinAtravesar({ x: 0, y: 0 }, { x: 6, y: 0 }, choquesEn({ x: 0, y: 0 }), choquesEn);
  assert.ok(p.x > 1.99 && p.x <= 2 + TOLERANCIA_CHOQUE_M + 1e-9, `${p.x}`);
  cerca(p.y, 0);
  // Sin nada en el camino, llega.
  assert.deepEqual(avanzarSinAtravesar({ x: 0, y: 0 }, { x: 0, y: 4 }, choquesEn({ x: 0, y: 0 }), choquesEn), { x: 0, y: 4 });
});

test('avanzarSinAtravesar: si choca de costado, se desliza por lo que estorba', () => {
  const pared: Huella = { id: 'pared', centro: { x: 0, y: 3 }, medioAncho: 10, medioFondo: 0.5, giroRad: 0 };
  const choquesEn = mundo([pared]);
  const p = avanzarSinAtravesar({ x: 0, y: 0 }, { x: 4, y: 4 }, choquesEn({ x: 0, y: 0 }), choquesEn);
  cerca(p.x, 4);
  assert.ok(p.y > 1.99 && p.y <= 2 + TOLERANCIA_CHOQUE_M + 1e-9, `${p.y}`);
});

test('avanzarSinAtravesar: lo que ya se montaba puede salir, pero no meterse más', () => {
  const choquesEn = mundo([cuadrado('fijo', 0, 0)]);
  const desde = { x: 0.8, y: 0 };
  const ini = choquesEn(desde);
  assert.deepEqual(avanzarSinAtravesar(desde, { x: 3, y: 0 }, ini, choquesEn), { x: 3, y: 0 });
  const hacia = avanzarSinAtravesar(desde, { x: 0, y: 0 }, ini, choquesEn);
  assert.ok(hacia.x >= 0.8 - 1e-9, `${hacia.x}`);
});

test('colocarSinAtravesar: lo escrito libre va ahí aunque haya algo en el camino; ocupado, al punto libre más cercano', () => {
  const choquesEn = mundo([cuadrado('fijo', 3, 0)]);
  const ini = choquesEn({ x: 0, y: 0 });
  assert.deepEqual(colocarSinAtravesar({ x: 0, y: 0 }, { x: 6, y: 0 }, ini, choquesEn), { x: 6, y: 0 });
  const p = colocarSinAtravesar({ x: 0, y: 0 }, { x: 3.2, y: 0 }, ini, choquesEn);
  assert.ok(p.x > 1.99 && p.x <= 2 + TOLERANCIA_CHOQUE_M + 1e-9, `${p.x}`);
});

test('lugarLibreCercano: libre, el mismo punto; ocupado, el libre más cercano, siempre el mismo', () => {
  const fijo = cuadrado('fijo', 0, 0, 1);
  const libre = (p: Punto): boolean => penetracion(fijo, cuadrado('m', p.x, p.y, 0.5)) <= TOLERANCIA_CHOQUE_M;
  const igual = (p: Punto): Punto => p;
  assert.deepEqual(lugarLibreCercano({ x: 2, y: 0 }, igual, libre), { x: 2, y: 0 });
  const p = lugarLibreCercano({ x: 0.6, y: 0.1 }, igual, libre);
  assert.ok(libre(p));
  // Lo más cerca es salir por la derecha: x = 0,75 − 1 mm.
  cerca(p.x, 0.749, 0.002);
  cerca(p.y, 0.1, 1e-6);
  assert.deepEqual(lugarLibreCercano({ x: 0.6, y: 0.1 }, igual, libre), p);
  // Con un recorte que no deja salir por la derecha, sale por arriba.
  const q = lugarLibreCercano({ x: 0.6, y: 0.1 }, (c) => ({ x: Math.min(c.x, 0.6), y: c.y }), libre);
  assert.ok(libre(q));
  cerca(q.y, 0.749, 0.002);
});

// ---- el mobiliario que nadie movió (construirDisposicionVisual) ----

test('mobiliario por defecto: si su lugar está libre, no cambia', () => {
  const chica = visualDe(estado());
  assert.deepEqual(chica.amplificador.posicion, { x: 1.6, y: 0.3 });
  const est = estado({ W: 5, L: 6, subwoofers: 'dos' });
  const v = visualDe(est);
  const sala = salaDe(est);
  assert.deepEqual(v.subwoofers.sub1.posicion, clampPosicionParlante(subwooferPorDefecto(sala, 'lados', 'sub1'), sala, MARGEN_SUBWOOFER_M));
  assert.deepEqual(v.subwoofers.sub2.posicion, clampPosicionParlante(subwooferPorDefecto(sala, 'lados', 'sub2'), sala, MARGEN_SUBWOOFER_M));
  const abierta = visualDe(estado({ abiertaHacia: 'atras', tamanoAperturaM: 2 }));
  assert.deepEqual(abierta.mesa.posicion, { x: 1.6, y: 3.2 + 1 });
});

test('mobiliario por defecto: el subwoofer ya no queda encima del parlante de columna (sala de 3,2 × 3,2)', () => {
  for (const cambios of [{ formaParlante: 'columna' as const }, {}, { apoyoParlantes: 'mueble' as const }]) {
    const est = estado({ ...cambios, subwoofers: 'dos' });
    const v = visualDe(est);
    sinChoquesDeMobiliario(v, JSON.stringify(cambios));
    // Lo más cerca posible del lugar de siempre (no se va a otro rincón).
    const sala = salaDe(est);
    const nominal = clampPosicionParlante(subwooferPorDefecto(sala, 'lados', 'sub1'), sala, MARGEN_SUBWOOFER_M);
    const p = v.subwoofers.sub1.posicion;
    assert.ok(Math.hypot(p.x - nominal.x, p.y - nominal.y) < 0.25, `${JSON.stringify(cambios)} sub1 en ${JSON.stringify(p)}`);
  }
});

test('mobiliario por defecto: un librero en el muro de los parlantes corre el rack hacia adelante, sin montarse ni ladearse', () => {
  const v = visualDe(estado({ elementos: [{ id: 'e1', muro: 'frontal', tipo: 'librero', posM: 1.6, alturaM: 1.05 }] }));
  const rack = v.amplificador.posicion;
  cerca(rack.x, 1.6, 1e-6);
  cerca(rack.y, FONDO_LIBRERO_M + RACK.fondo / 2, 0.003);
  sinChoquesDeMobiliario(v);
  // El streamer y el DAC van con el rack.
  cerca(v.streamer.posicion.y, rack.y);
  cerca(v.dac.posicion.y, rack.y);
});

test('mobiliario por defecto: lo movido a mano no se toca, y lo que no se movió lo esquiva', () => {
  // Subwoofer guardado justo en el lugar del rack: el rack se corre, el subwoofer no.
  const est = estado({ subwoofers: 'uno', posiciones: { sub1: { x: 1.6, y: 0.3 } } });
  const v = visualDe(est);
  assert.deepEqual(v.subwoofers.sub1.posicion, clampPosicionParlante({ x: 1.6, y: 0.3 }, salaDe(est), MARGEN_SUBWOOFER_M));
  assert.notDeepEqual(v.amplificador.posicion, { x: 1.6, y: 0.3 });
  sinChoquesDeMobiliario(v);
});

test('mobiliario por defecto: el mismo estado da siempre el mismo dibujo', () => {
  const est = estado({ formaParlante: 'columna', subwoofers: 'dos', ubicacionSubwoofers: 'opuestos', asiento: 'sofa', tamanoSubwoofer: 'grande' });
  assert.deepEqual(visualDe(est), visualDe(est));
});

test('mobiliario por defecto: en salas de varios tamaños, con atriles, mueble o columna, sillón o sofá y subwoofers, nada del mobiliario se monta', () => {
  let casos = 0;
  for (const W of [2.5, 3.2, 4.1, 5.5, 7]) {
    for (const L of [3, 3.8, 5, 9]) {
      for (const [apoyoParlantes, formaParlante] of [['atril', 'atril'], ['mueble', 'atril'], ['atril', 'columna']] as const) {
        for (const asiento of ['sillon', 'sofa'] as const) {
          for (const [subwoofers, ubicacionSubwoofers] of [['ninguno', 'lados'], ['uno', 'lados'], ['dos', 'lados'], ['dos', 'opuestos']] as const) {
            for (const tamanoSubwoofer of ['chico', 'grande'] as const) {
              for (const [abiertaHacia, tamanoAperturaM] of [['cerrada', 3.5], ['atras', 2], ['izquierda', 1.5]] as const) {
                const est = estado({ W, L, apoyoParlantes, formaParlante, asiento, subwoofers, ubicacionSubwoofers, tamanoSubwoofer, abiertaHacia, tamanoAperturaM });
                sinChoquesDeMobiliario(visualDe(est), JSON.stringify({ W, L, apoyoParlantes, formaParlante, asiento, subwoofers, ubicacionSubwoofers, tamanoSubwoofer, abiertaHacia }));
                casos++;
              }
            }
          }
        }
      }
    }
  }
  assert.equal(casos, 5 * 4 * 3 * 2 * 4 * 2 * 3);
});
