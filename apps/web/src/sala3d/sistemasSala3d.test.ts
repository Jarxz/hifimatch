// PURO — sin DOM. Mis sistemas desde la sala 3D (ADR-019): guardar el estado
// del configurador en la lista de siempre y abrir un sistema guardado en 3D.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO } from '../../../../packages/data/src/catalogo.ts';
import { calcularDisposicion, calcularDisposicionManual, calcularDisposicionAsientoManual } from '../../../../packages/engine/src/sala.ts';
import { estadoPorDefecto, disposicionDe, leerConfigurador, limitesDe, serializarConfigurador } from './estadoConfigurador.ts';
import type { CategoriaEquipo, EstadoConfigurador } from './estadoConfigurador.ts';
import { configDesdeEstado, guardarSistema, leerSistemas } from '../datos/sistemasGuardados.ts';
import type { AlmacenLike, ConfiguracionGuardada, EstadoGuardable } from '../datos/sistemasGuardados.ts';
import { rangoCentro } from './elementosMuro.ts';
import { resolverEquipo } from './panelConfigurador.ts';
import { configDesdeConfigurador, configuradorDesdeConfig, configuradorDesdeVistaSimple, posicionesDeConfigurador } from './sistemasSala3d.ts';
import type { SistemaVistaSimple } from './sistemasSala3d.ts';

class Almacen implements AlmacenLike {
  datos = new Map<string, string>();
  getItem(k: string): string | null {
    return this.datos.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.datos.set(k, v);
  }
}

const existe = (k: CategoriaEquipo, id: string): boolean => resolverEquipo(k, id) !== null;
const SPK = CATALOGO.parlantes.find((p) => !p.id.startsWith('generico'))!.id;
const AMP = CATALOGO.amplificadores.find((a) => !a.id.startsWith('generico'))!.id;

/** Un sistema guardado en la vista simple: sin nada de lo que sólo conoce la sala 3D. */
const SIMPLE: EstadoGuardable = {
  spk: SPK,
  amp: AMP,
  streamer: null,
  dac: null,
  W: 3.6,
  L: 5,
  H: 2.4,
  lvl: 'alto',
  genero: 'jazzvocal',
  muroFrontal: 'yesoCarton',
  muroPosterior: 'yesoCarton',
  muroIzquierdo: 'hormigon',
  muroDerecho: 'yesoCarton',
  piso: 'alfombra',
  techo: 'yesoCarton',
  abiertaHacia: 'cerrada',
  tamanoAperturaM: 3.5,
  elementoMuroFrontal: 'liso',
  elementoMuroPosterior: 'liso',
  elementoMuroIzquierdo: 'liso',
  elementoMuroDerecho: 'liso',
  apoyoParlantes: 'atril',
  asiento: 'sillon',
  candadoAbierto: false,
};

function configSimple(): ConfiguracionGuardada {
  const r = configDesdeEstado(SIMPLE);
  assert.ok(r.ok, 'el sistema de la vista simple debe ser guardable');
  return r.config;
}

/** Un estado del configurador con todo distinto de una sala nueva, pasado
 * por la misma lectura que al recargar (recortes y elementos normalizados). */
function estadoCompleto(): EstadoConfigurador {
  const crudo: EstadoConfigurador = {
    ...estadoPorDefecto(),
    spk: SPK,
    amp: AMP,
    dac: CATALOGO.dacs[0]!.id,
    streamer: CATALOGO.streamers[0]!.id,
    W: 4.2,
    L: 5.6,
    H: 2.6,
    lvl: 'ref',
    genero: 'clasica',
    muroFrontal: 'madera',
    muroPosterior: 'panelAcustico',
    muroIzquierdo: 'vidrio',
    muroDerecho: 'hormigon',
    piso: 'porcelanato',
    techo: 'madera',
    abiertaHacia: 'izquierda',
    tamanoAperturaM: 2.4,
    elementoMuroFrontal: 'liso',
    elementoMuroPosterior: 'cortina',
    elementoMuroIzquierdo: 'ventanalCompleto',
    elementoMuroDerecho: 'liso',
    elementos: [
      { id: 'e1', muro: 'frontal', tipo: 'televisor', posM: 2.1, alturaM: 1.2 },
      { id: 'e2', muro: 'derecho', tipo: 'cuadro', posM: 2.8, alturaM: 1.5 },
    ],
    apoyoParlantes: 'atril',
    formaParlante: 'columna',
    asiento: 'sofa',
    alfombra: false,
    giroParlantes: 'fijo',
    giroParlantesGrados: 12,
    subwoofers: 'dos',
    tamanoSubwoofer: 'grande',
    ubicacionSubwoofers: 'opuestos',
    posiciones: {
      parlanteIzq: { x: 1.1, y: 0.9 },
      parlanteDer: { x: 3.1, y: 0.9 },
      asiento: { x: 2.1, y: 3.4 },
      rack: { x: 2.1, y: 0.45 },
      mesa: { x: -1.2, y: 3 },
      sub1: { x: 0.4, y: 0.5 },
      sub2: { x: 3.8, y: 5.1 },
    },
  };
  return leerConfigurador(serializarConfigurador(crudo), existe);
}

test('configDesdeConfigurador: sin parlantes o amplificador no se guarda (sin-equipos)', () => {
  const e = estadoCompleto();
  assert.deepEqual(configDesdeConfigurador({ ...e, spk: null }), { ok: false, codigo: 'sin-equipos' });
  assert.deepEqual(configDesdeConfigurador({ ...e, amp: null }), { ok: false, codigo: 'sin-equipos' });
});

test('configDesdeConfigurador: un equipo hallado en internet no se guarda, igual que en la vista simple', () => {
  const e = estadoCompleto();
  assert.deepEqual(configDesdeConfigurador({ ...e, spk: 'web:parlante:kef:nuevo' }), { ok: false, codigo: 'equipo-fuera-de-catalogo' });
  assert.deepEqual(configDesdeConfigurador({ ...e, dac: 'web:fuente:a:b' }), { ok: false, codigo: 'equipo-fuera-de-catalogo' });
});

test('ida y vuelta: todo lo de la sala 3D vuelve igual al abrir el sistema guardado', () => {
  const e = estadoCompleto();
  // La prueba sólo vale si el estado de partida trae de todo.
  assert.equal(e.elementos.length, 2);
  assert.equal(Object.keys(e.posiciones).length, 7);
  const r = configDesdeConfigurador(e);
  assert.ok(r.ok);
  const alm = new Almacen();
  assert.ok(guardarSistema(alm, [], 'Sala del living', r.config, 1, 'id-1').ok);
  const [leido] = leerSistemas(alm);
  assert.deepEqual(configuradorDesdeConfig(leido!.config, existe), e);
});

test('un sistema guardado en la vista simple abre en 3D con lo de una sala nueva para lo que no conocía', () => {
  const abierto = configuradorDesdeConfig(configSimple(), existe);
  const nueva = estadoPorDefecto();
  for (const k of ['alfombra', 'giroParlantes', 'giroParlantesGrados', 'formaParlante', 'subwoofers', 'tamanoSubwoofer', 'ubicacionSubwoofers'] as const) {
    assert.deepEqual(abierto[k], nueva[k], k);
  }
  assert.deepEqual(abierto.elementos, []);
  assert.deepEqual(abierto.posiciones, {});
  for (const k of ['spk', 'amp', 'dac', 'streamer', 'W', 'L', 'H', 'lvl', 'genero', 'muroFrontal', 'muroPosterior', 'muroIzquierdo', 'muroDerecho', 'piso', 'techo', 'abiertaHacia', 'tamanoAperturaM', 'apoyoParlantes', 'asiento'] as const) {
    assert.deepEqual(abierto[k], SIMPLE[k], k);
  }
});

test('un muro guardado con el elemento de antes (un solo valor por muro) se convierte como al recargar la sala 3D', () => {
  const abierto = configuradorDesdeConfig({ ...configSimple(), elementoMuroIzquierdo: 'librero' }, existe);
  assert.equal(abierto.elementoMuroIzquierdo, 'liso');
  assert.deepEqual(
    abierto.elementos.map((x) => [x.muro, x.tipo]),
    [['izquierdo', 'librero']]
  );
});

test('el asiento: guardado sólo si se movió, y al abrir vale el guardado (como en la vista simple)', () => {
  const e = estadoCompleto();
  const con = configDesdeConfigurador(e);
  assert.ok(con.ok);
  assert.equal(con.config.candadoAbierto, true);
  assert.deepEqual(con.config.posicionAsiento, e.posiciones.asiento);

  const sinAsiento = { ...e, posiciones: { ...e.posiciones } };
  delete sinAsiento.posiciones.asiento;
  const sin = configDesdeConfigurador(sinAsiento);
  assert.ok(sin.ok);
  assert.equal(sin.config.candadoAbierto, false);
  assert.equal(sin.config.posicionAsiento, undefined);
  assert.equal(configuradorDesdeConfig(sin.config, existe).posiciones.asiento, undefined);
});

test('el mismo sistema guardado da la misma disposición en la sala 3D y en la vista simple (ADR-013)', () => {
  const sala = { anchoM: SIMPLE.W, largoM: SIMPLE.L, altoM: SIMPLE.H };
  const izq = { x: 1, y: 1.1 };
  const der = { x: 2.7, y: 1 };
  const asiento = { x: 1.9, y: 3.6 };
  const c = configSimple();
  // Sin nada movido: la disposición automática del motor.
  assert.deepEqual(disposicionDe(configuradorDesdeConfig(c, existe)), calcularDisposicion(sala));
  // Parlantes movidos, asiento automático (candado cerrado en la vista simple).
  const conParlantes = { ...c, posicionParlanteIzq: izq, posicionParlanteDer: der };
  assert.deepEqual(disposicionDe(configuradorDesdeConfig(conParlantes, existe)), calcularDisposicionManual(sala, izq, der));
  // Con el asiento movido (candado abierto).
  const conAsiento = { ...conParlantes, candadoAbierto: true, posicionAsiento: asiento };
  assert.deepEqual(disposicionDe(configuradorDesdeConfig(conAsiento, existe)), calcularDisposicionAsientoManual(sala, izq, der, asiento));
});

// ---- «Mover en 3D» de la vista simple (ADR-021) ----

/** Lo que manda la vista simple: el sistema analizado (sin validar contra el
 * catálogo: puede traer un equipo hallado en internet) y los parlantes y el
 * asiento que muestra su plano. */
function sistemaSimple(cambios: Partial<SistemaVistaSimple> = {}): SistemaVistaSimple {
  return {
    spk: SIMPLE.spk,
    amp: SIMPLE.amp,
    dac: null,
    streamer: null,
    W: SIMPLE.W,
    L: SIMPLE.L,
    H: SIMPLE.H,
    lvl: SIMPLE.lvl,
    genero: SIMPLE.genero,
    muroFrontal: SIMPLE.muroFrontal,
    muroPosterior: SIMPLE.muroPosterior,
    muroIzquierdo: SIMPLE.muroIzquierdo,
    muroDerecho: SIMPLE.muroDerecho,
    piso: SIMPLE.piso,
    techo: SIMPLE.techo,
    ...cambios,
  };
}

/** Lo que la vista simple muestra y manda. */
const DE_LA_VISTA_SIMPLE = ['spk', 'amp', 'dac', 'streamer', 'W', 'L', 'H', 'lvl', 'genero', 'muroFrontal', 'muroPosterior', 'muroIzquierdo', 'muroDerecho', 'piso', 'techo'] as const;

/** Lo que sólo conoce la sala 3D. */
const SOLO_3D = [
  'abiertaHacia',
  'tamanoAperturaM',
  'elementoMuroFrontal',
  'elementoMuroPosterior',
  'elementoMuroIzquierdo',
  'elementoMuroDerecho',
  'elementos',
  'apoyoParlantes',
  'formaParlante',
  'asiento',
  'alfombra',
  'giroParlantes',
  'giroParlantesGrados',
  'subwoofers',
  'tamanoSubwoofer',
  'ubicacionSubwoofers',
] as const;

test('«Mover en 3D»: equipos, sala, materiales, nivel y género son los de la vista simple', () => {
  const s = sistemaSimple();
  // La sala 3D tenía otro sistema (con DAC y streamer): manda la vista simple.
  const e = configuradorDesdeVistaSimple(s, estadoCompleto(), existe);
  for (const campo of DE_LA_VISTA_SIMPLE) assert.equal(e[campo], s[campo], campo);
});

test('«Mover en 3D»: lo que sólo conoce la sala 3D queda como estaba (muros, alfombra, giro, subwoofers, y dónde están el rack, el comedor y los subwoofers)', () => {
  const base = estadoCompleto();
  // La misma sala: nada se recorta.
  const e = configuradorDesdeVistaSimple(sistemaSimple({ W: base.W, L: base.L, H: base.H }), base, existe);
  for (const campo of SOLO_3D) assert.deepEqual(e[campo], base[campo], campo);
  // La vista simple no muestra ni el rack ni el comedor (y los olvida al volver
  // a analizar): su lugar es el de la sala 3D.
  for (const objeto of ['rack', 'mesa', 'sub1', 'sub2'] as const) assert.deepEqual(e.posiciones[objeto], base.posiciones[objeto], objeto);
});

test('«Mover en 3D»: sin parlantes ni asiento movidos en la vista simple, los movidos antes en la sala 3D no se cuelan (la disposición del motor)', () => {
  const base = estadoCompleto();
  const e = configuradorDesdeVistaSimple(sistemaSimple({ W: base.W, L: base.L, H: base.H }), base, existe);
  for (const objeto of ['parlanteIzq', 'parlanteDer', 'asiento'] as const) assert.equal(e.posiciones[objeto], undefined, objeto);
  assert.deepEqual(disposicionDe(e), calcularDisposicion({ anchoM: base.W, largoM: base.L, altoM: base.H }));
});

test('«Mover en 3D»: lo movido en la vista simple llega igual y da la misma disposición (ADR-013)', () => {
  const izq = { x: 1, y: 1.1 };
  const der = { x: 2.7, y: 1 };
  const asiento = { x: 1.9, y: 3.6 };
  const e = configuradorDesdeVistaSimple(
    sistemaSimple({ posicionParlanteIzq: izq, posicionParlanteDer: der, posicionAsiento: asiento }),
    estadoPorDefecto(),
    existe
  );
  assert.deepEqual(e.posiciones, { parlanteIzq: izq, parlanteDer: der, asiento });
  const sala = { anchoM: SIMPLE.W, largoM: SIMPLE.L, altoM: SIMPLE.H };
  assert.deepEqual(disposicionDe(e), calcularDisposicionAsientoManual(sala, izq, der, asiento));
});

test('«Mover en 3D»: una sala más chica en la vista simple recorta lo que venía de la sala 3D', () => {
  const base = estadoCompleto();
  const e = configuradorDesdeVistaSimple(sistemaSimple({ W: 2.8, L: 3.4 }), base, existe);
  const lim = limitesDe(e);
  assert.equal(e.elementos.length, base.elementos.length);
  for (const el of e.elementos) {
    const r = rangoCentro(el.tipo, el.muro, lim, e.H);
    assert.ok(el.posM >= r.posMin - 1e-9 && el.posM <= r.posMax + 1e-9, `${el.id} dentro de su muro`);
  }
  for (const sub of ['sub1', 'sub2'] as const) {
    const p = e.posiciones[sub];
    assert.ok(p && p.x >= 0 && p.x <= e.W && p.y >= 0 && p.y <= e.L, `${sub} dentro de la sala`);
  }
});

test('«Mover en 3D»: un equipo que esta página no conoce queda vacío; uno hallado en internet y registrado, no', () => {
  const web = 'web:parlante:ejemplo-x';
  const sinRegistro = configuradorDesdeVistaSimple(sistemaSimple({ spk: web }), estadoPorDefecto(), existe);
  assert.equal(sinRegistro.spk, null);
  const conRegistro = configuradorDesdeVistaSimple(sistemaSimple({ spk: web }), estadoPorDefecto(), (k, id) => id === web || existe(k, id));
  assert.equal(conRegistro.spk, web);
});

test('ida y vuelta entre las dos vistas: la vista simple recupera su sistema y sus posiciones', () => {
  const izq = { x: 1, y: 1.1 };
  const der = { x: 2.7, y: 1 };
  const asiento = { x: 1.9, y: 3.6 };
  const s = sistemaSimple({ posicionParlanteIzq: izq, posicionParlanteDer: der, posicionAsiento: asiento });
  const base = estadoCompleto();
  const e = configuradorDesdeVistaSimple(s, base, existe);
  const p = posicionesDeConfigurador(e);
  assert.equal(p.candadoAbierto, true);
  assert.deepEqual([p.posicionParlanteIzq, p.posicionParlanteDer, p.posicionAsiento], [izq, der, asiento]);
  // El rack y el comedor siguen donde estaban en la sala 3D.
  assert.deepEqual([p.posicionRack, p.posicionMesa], [base.posiciones.rack, base.posiciones.mesa]);
  const r = configDesdeConfigurador(e);
  assert.ok(r.ok);
  for (const campo of DE_LA_VISTA_SIMPLE) assert.equal(r.config[campo], s[campo], campo);
});

test('posicionesDeConfigurador: sin nada movido, ninguna posición y el candado cerrado; no mira los equipos', () => {
  const e: EstadoConfigurador = { ...estadoPorDefecto(), spk: 'web:parlante:ejemplo-x' };
  const p = posicionesDeConfigurador(e);
  assert.equal(p.candadoAbierto, false);
  for (const campo of ['posicionParlanteIzq', 'posicionParlanteDer', 'posicionAsiento', 'posicionRack', 'posicionMesa', 'posicionSub1', 'posicionSub2'] as const) {
    assert.equal(p[campo], undefined, campo);
  }
});
