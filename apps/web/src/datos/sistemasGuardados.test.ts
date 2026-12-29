// PURO — sin DOM. "Mis sistemas" guarda en localStorage; lo leído se trata como
// no confiable y un equipo fuera del catálogo curado no se guarda.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO } from '../../../../packages/data/src/catalogo.ts';
import {
  CLAVE_ALMACEN,
  VERSION_ALMACEN,
  MAX_SISTEMAS,
  LARGO_MAX_NOMBRE,
  sanearNombre,
  validarConfiguracion,
  configDesdeEstado,
  leerSistemas,
  escribirSistemas,
  guardarSistema,
  eliminarSistema,
} from './sistemasGuardados.ts';
import type { AlmacenLike, EstadoGuardable, PosicionGuardada } from './sistemasGuardados.ts';
import { OPCIONES, LIMITES, MUROS } from '../sala3d/estadoConfigurador.ts';
import { TIPOS_ELEMENTO, CUBIERTAS, MAX_ELEMENTOS } from '../sala3d/elementosMuro.ts';

class Almacen implements AlmacenLike {
  datos = new Map<string, string>();
  fallaAlEscribir = false;
  getItem(k: string): string | null {
    return this.datos.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    if (this.fallaAlEscribir) throw new Error('QuotaExceededError');
    this.datos.set(k, v);
  }
}

const ESTADO: EstadoGuardable = {
  spk: CATALOGO.parlantes.find((p) => !p.id.startsWith('generico'))!.id,
  amp: CATALOGO.amplificadores.find((a) => !a.id.startsWith('generico'))!.id,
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

function configValida() {
  const r = configDesdeEstado(ESTADO);
  assert.ok(r.ok, 'el estado de prueba debe ser guardable');
  return r.config;
}

test('sanearNombre: espacios compactados, acotado y vacío → null', () => {
  assert.equal(sanearNombre('  Mi   sala \n  principal '), 'Mi sala principal');
  assert.equal(sanearNombre('   '), null);
  assert.equal(sanearNombre('x'.repeat(LARGO_MAX_NOMBRE + 40))!.length, LARGO_MAX_NOMBRE);
});

test('configDesdeEstado: sin parlante o amplificador → sin-equipos', () => {
  assert.deepEqual(configDesdeEstado({ ...ESTADO, spk: null }), { ok: false, codigo: 'sin-equipos' });
  assert.deepEqual(configDesdeEstado({ ...ESTADO, amp: null }), { ok: false, codigo: 'sin-equipos' });
});

test('configDesdeEstado: un equipo hallado en la web o ingresado a mano NO se guarda', () => {
  assert.deepEqual(configDesdeEstado({ ...ESTADO, spk: 'web:parlante:kef:nuevo' }), { ok: false, codigo: 'equipo-fuera-de-catalogo' });
  assert.deepEqual(configDesdeEstado({ ...ESTADO, amp: 'manual:amplificador:x:y' }), { ok: false, codigo: 'equipo-fuera-de-catalogo' });
  assert.deepEqual(configDesdeEstado({ ...ESTADO, streamer: 'web:fuente:a:b' }), { ok: false, codigo: 'equipo-fuera-de-catalogo' });
});

test('validarConfiguracion: acepta la configuración de prueba y sus streamer/dac reales', () => {
  assert.ok(validarConfiguracion({ ...ESTADO }));
  const conFuentes = { ...ESTADO, streamer: CATALOGO.streamers[0]!.id, dac: CATALOGO.dacs[0]!.id };
  const c = validarConfiguracion(conFuentes);
  assert.equal(c?.streamer, CATALOGO.streamers[0]!.id);
  assert.equal(c?.dac, CATALOGO.dacs[0]!.id);
});

test('validarConfiguracion: rechaza cada campo inválido, sin "repararlo" con un valor por defecto', () => {
  const malos: Record<string, unknown>[] = [
    { spk: 'no-existe' },
    { amp: CATALOGO.parlantes[0]!.id }, // id de otra categoría
    { streamer: CATALOGO.dacs[0]!.id }, // un DAC no es un streamer
    { dac: 'no-existe' },
    { W: 10 }, // fuera de los límites de la sala
    { L: Number.NaN },
    { H: '2.4' },
    { lvl: 'fuerte' },
    { genero: 'trap' },
    { muroFrontal: 'marmol' },
    { piso: 'pasto' },
    { techo: 'vidrio' }, // vidrio existe para muros, no para techo
  ];
  for (const parche of malos) assert.equal(validarConfiguracion({ ...ESTADO, ...parche }), null, JSON.stringify(parche));
  assert.equal(validarConfiguracion(null), null);
  assert.equal(validarConfiguracion('texto'), null);
});

test('validarConfiguracion: rechaza los campos nuevos de la sala en 3D cuando son inválidos', () => {
  const malos: Record<string, unknown>[] = [
    { abiertaHacia: 'arriba' },
    { tamanoAperturaM: 'mucho' },
    { elementoMuroFrontal: 'chimenea' },
    { apoyoParlantes: 'piso' },
    { asiento: 'taburete' },
    { candadoAbierto: 'si' }, // string, no boolean
  ];
  for (const parche of malos) assert.equal(validarConfiguracion({ ...ESTADO, ...parche }), null, JSON.stringify(parche));
});

test('validarConfiguracion: posiciones manuales ausentes (disposición automática) o válidas se aceptan; mal formadas rechazan toda la configuración', () => {
  assert.ok(validarConfiguracion({ ...ESTADO })?.posicionParlanteIzq === undefined);
  const pos: PosicionGuardada = { x: 1.2, y: 0.8 };
  const c = validarConfiguracion({ ...ESTADO, posicionParlanteIzq: pos, posicionAsiento: { x: 0, y: 2.5 } });
  assert.deepEqual(c?.posicionParlanteIzq, pos);
  assert.deepEqual(c?.posicionAsiento, { x: 0, y: 2.5 });
  assert.equal(c?.posicionParlanteDer, undefined);

  for (const mala of [{ x: 'a', y: 1 }, { x: 1 }, 'centro', 5, null]) {
    assert.equal(validarConfiguracion({ ...ESTADO, posicionRack: mala }), null, JSON.stringify(mala));
  }
});

test('guardar y volver a leer: ida y vuelta exacta, más reciente primero', () => {
  const alm = new Almacen();
  const config = configValida();
  const a = guardarSistema(alm, [], 'Primero', config, 1000, 'id-a');
  assert.ok(a.ok);
  const b = guardarSistema(alm, a.sistemas, 'Segundo', { ...config, lvl: 'ref' }, 2000, 'id-b');
  assert.ok(b.ok);
  const leidos = leerSistemas(alm);
  assert.deepEqual(leidos.map((s) => s.id), ['id-b', 'id-a']);
  assert.equal(leidos[0]!.config.lvl, 'ref');
  assert.equal(leidos[1]!.nombre, 'Primero');
  assert.equal(leidos[1]!.guardadoEn, 1000);
});

test('guardar y volver a leer: las posiciones manuales (ida y vuelta) viajan; sin ellas, disposición automática', () => {
  const alm = new Almacen();
  const config = configValida();
  const conPosiciones = { ...config, posicionParlanteIzq: { x: 0.5, y: 0.8 }, posicionAsiento: { x: 1.8, y: 3.1 }, candadoAbierto: true };
  const r = guardarSistema(alm, [], 'Con arrastre', conPosiciones, 1, 'id-pos');
  assert.ok(r.ok);
  const [leido] = leerSistemas(alm);
  assert.deepEqual(leido!.config.posicionParlanteIzq, { x: 0.5, y: 0.8 });
  assert.deepEqual(leido!.config.posicionAsiento, { x: 1.8, y: 3.1 });
  assert.equal(leido!.config.posicionParlanteDer, undefined);
  assert.equal(leido!.config.candadoAbierto, true);
});

test('leerSistemas: un sistema de VERSION_ALMACEN 1 (antes de la sala en 3D) migra con SALA3D_POR_DEFECTO, candado cerrado y sin posiciones', () => {
  const alm = new Almacen();
  // Forma real de un registro v1: sólo los 14 campos que existían entonces
  // — nunca tuvo abiertaHacia, elementoMuro*, apoyoParlantes, asiento,
  // candadoAbierto ni posiciones, porque esos campos no existían todavía.
  const configV1 = {
    spk: ESTADO.spk,
    amp: ESTADO.amp,
    streamer: null,
    dac: null,
    W: ESTADO.W,
    L: ESTADO.L,
    H: ESTADO.H,
    lvl: ESTADO.lvl,
    genero: ESTADO.genero,
    muroFrontal: ESTADO.muroFrontal,
    muroPosterior: ESTADO.muroPosterior,
    muroIzquierdo: ESTADO.muroIzquierdo,
    muroDerecho: ESTADO.muroDerecho,
    piso: ESTADO.piso,
    techo: ESTADO.techo,
  };
  alm.datos.set(CLAVE_ALMACEN, JSON.stringify({ version: 1, sistemas: [{ id: 'viejo', nombre: 'De antes', guardadoEn: 500, config: configV1 }] }));
  const [migrado] = leerSistemas(alm);
  assert.ok(migrado, 'un sistema v1 válido debe seguir abriendo');
  assert.equal(migrado!.config.spk, ESTADO.spk);
  assert.equal(migrado!.config.abiertaHacia, 'cerrada');
  assert.equal(migrado!.config.tamanoAperturaM, 3.5);
  assert.equal(migrado!.config.elementoMuroFrontal, 'liso');
  assert.equal(migrado!.config.apoyoParlantes, 'atril');
  assert.equal(migrado!.config.asiento, 'sillon');
  assert.equal(migrado!.config.candadoAbierto, false);
  assert.equal(migrado!.config.posicionParlanteIzq, undefined);
});

test('leerSistemas: un registro v1 con un campo legado inválido se descarta igual que en v2 (la migración no afloja esas reglas)', () => {
  const alm = new Almacen();
  const configV1Malo = { spk: 'no-existe', amp: ESTADO.amp, streamer: null, dac: null, W: ESTADO.W, L: ESTADO.L, H: ESTADO.H, lvl: ESTADO.lvl, genero: ESTADO.genero, muroFrontal: ESTADO.muroFrontal, muroPosterior: ESTADO.muroPosterior, muroIzquierdo: ESTADO.muroIzquierdo, muroDerecho: ESTADO.muroDerecho, piso: ESTADO.piso, techo: ESTADO.techo };
  alm.datos.set(CLAVE_ALMACEN, JSON.stringify({ version: 1, sistemas: [{ id: 'viejo-malo', nombre: 'X', guardadoEn: 1, config: configV1Malo }] }));
  assert.deepEqual(leerSistemas(alm), []);
});

test('guardar: nombre vacío → nombre-vacio y no escribe nada', () => {
  const alm = new Almacen();
  assert.deepEqual(guardarSistema(alm, [], '   ', configValida(), 1, 'x'), { ok: false, codigo: 'nombre-vacio' });
  assert.equal(alm.getItem(CLAVE_ALMACEN), null);
});

test('guardar: el almacenamiento bloqueado o lleno se declara, no se finge que se guardó', () => {
  const alm = new Almacen();
  alm.fallaAlEscribir = true;
  assert.deepEqual(guardarSistema(alm, [], 'Sala', configValida(), 1, 'x'), { ok: false, codigo: 'almacen-bloqueado' });
  assert.deepEqual(guardarSistema(null, [], 'Sala', configValida(), 1, 'x'), { ok: false, codigo: 'almacen-bloqueado' });
});

test(`guardar: pasado el tope de ${MAX_SISTEMAS} pide eliminar uno, nunca borra otro en silencio`, () => {
  const alm = new Almacen();
  const config = configValida();
  let lista = [] as ReturnType<typeof leerSistemas>;
  for (let i = 0; i < MAX_SISTEMAS; i++) {
    const r = guardarSistema(alm, lista, `S${i}`, config, i, `id-${i}`);
    assert.ok(r.ok);
    lista = r.sistemas;
  }
  assert.deepEqual(guardarSistema(alm, lista, 'Uno más', config, 999, 'id-extra'), { ok: false, codigo: 'limite-alcanzado' });
  assert.equal(leerSistemas(alm).length, MAX_SISTEMAS);
});

test('eliminar: quita sólo el id pedido y persiste', () => {
  const alm = new Almacen();
  const config = configValida();
  const a = guardarSistema(alm, [], 'A', config, 1, 'a');
  assert.ok(a.ok);
  const b = guardarSistema(alm, a.sistemas, 'B', config, 2, 'b');
  assert.ok(b.ok);
  const r = eliminarSistema(alm, b.sistemas, 'a');
  assert.ok(r.ok);
  assert.deepEqual(leerSistemas(alm).map((s) => s.id), ['b']);
  alm.fallaAlEscribir = true;
  assert.deepEqual(eliminarSistema(alm, r.sistemas, 'b'), { ok: false, codigo: 'almacen-bloqueado' });
});

test('leerSistemas: contenido corrupto o de otra versión → lista vacía, sin excepción', () => {
  const alm = new Almacen();
  assert.deepEqual(leerSistemas(alm), []);
  alm.datos.set(CLAVE_ALMACEN, '{no es json');
  assert.deepEqual(leerSistemas(alm), []);
  alm.datos.set(CLAVE_ALMACEN, JSON.stringify({ version: 99, sistemas: [] }));
  assert.deepEqual(leerSistemas(alm), []);
  alm.datos.set(CLAVE_ALMACEN, JSON.stringify([1, 2, 3]));
  assert.deepEqual(leerSistemas(alm), []);
  assert.deepEqual(leerSistemas(null), []);
});

test('leerSistemas: descarta entradas inválidas o repetidas y conserva las buenas', () => {
  const alm = new Almacen();
  const config = configValida();
  const buena = { id: 'ok', nombre: 'Buena', guardadoEn: 5, config };
  alm.datos.set(
    CLAVE_ALMACEN,
    JSON.stringify({
      version: 1,
      sistemas: [
        buena,
        { ...buena }, // id repetido
        { id: 'sin-nombre', nombre: '  ', guardadoEn: 1, config },
        { id: 'fecha-mala', nombre: 'X', guardadoEn: 'ayer', config },
        { id: 'equipo-borrado', nombre: 'Y', guardadoEn: 1, config: { ...config, spk: 'ya-no-existe' } },
        null,
        'basura',
      ],
    })
  );
  assert.deepEqual(leerSistemas(alm).map((s) => s.id), ['ok']);
});

test('escribirSistemas devuelve false si el navegador rechaza la escritura', () => {
  const alm = new Almacen();
  alm.fallaAlEscribir = true;
  assert.equal(escribirSistemas(alm, []), false);
});

test('escribirSistemas: graba la versión actual del esquema (no la v1 de antes de la sala en 3D)', () => {
  const alm = new Almacen();
  escribirSistemas(alm, []);
  const crudo = JSON.parse(alm.getItem(CLAVE_ALMACEN)!) as { version: unknown };
  assert.equal(crudo.version, VERSION_ALMACEN);
  // Sigue en 2 a propósito: lo de la sala 3D completa entra como campos
  // opcionales (ADR-019). Con otra versión, una pestaña abierta con el sitio
  // anterior vería la lista vacía y, al guardar ahí, la reemplazaría entera.
  assert.equal(VERSION_ALMACEN, 2);
});

// ---- La sala 3D completa en Mis sistemas (etapa 4, ADR-019) ----

const E1 = { id: 'e1', muro: 'frontal', tipo: 'televisor', posM: 1.8, alturaM: 1.2 } as const;
const E2 = { id: 'e2', muro: 'izquierdo', tipo: 'librero', posM: 2.5, alturaM: 1 } as const;
/** Todo lo que sólo conoce la sala 3D, con valores distintos de los de una sala nueva. */
const EXTRAS_3D = {
  formaParlante: 'columna',
  alfombra: false,
  giroParlantes: 'fijo',
  giroParlantesGrados: 20,
  subwoofers: 'dos',
  tamanoSubwoofer: 'grande',
  ubicacionSubwoofers: 'opuestos',
  elementos: [E1, E2],
  posicionSub1: { x: 0.4, y: 0.4 },
  posicionSub2: { x: 3.2, y: 4.6 },
} as const;
const CLAVES_3D = Object.keys(EXTRAS_3D);

test('validarConfiguracion: lo que sólo conoce la sala 3D se acepta y se conserva tal cual', () => {
  const c = validarConfiguracion({ ...ESTADO, ...EXTRAS_3D });
  assert.ok(c, 'una configuración con los campos de la sala 3D debe valer');
  for (const k of CLAVES_3D) assert.deepEqual((c as unknown as Record<string, unknown>)[k], (EXTRAS_3D as Record<string, unknown>)[k], k);
});

test('validarConfiguracion: sin los campos de la sala 3D (guardado antes o desde la vista simple) sigue valiendo y no los inventa', () => {
  const c = validarConfiguracion({ ...ESTADO });
  assert.ok(c);
  for (const k of CLAVES_3D) assert.equal(k in c!, false, `${k} no debe aparecer si no se guardó`);
});

test('validarConfiguracion: un campo de la sala 3D presente pero inválido rechaza todo el sistema, sin repararlo', () => {
  const malos: Record<string, unknown>[] = [
    { formaParlante: 'torre' },
    { alfombra: 'si' },
    { giroParlantes: 'izquierda' },
    { giroParlantesGrados: 46 },
    { giroParlantesGrados: -1 },
    { giroParlantesGrados: '10' },
    { subwoofers: 'tres' },
    { tamanoSubwoofer: 'enorme' },
    { ubicacionSubwoofers: 'esquinas' },
    { elementos: 'ninguno' },
    { elementos: [null] },
    { elementos: [{ ...E1, id: 'x1' }] },
    { elementos: [{ ...E1, muro: 'techo' }] },
    { elementos: [{ ...E1, tipo: 'chimenea' }] },
    { elementos: [{ ...E1, posM: Number.NaN }] },
    { elementos: [{ ...E1, alturaM: '1' }] },
    { elementos: [E1, { ...E2, id: 'e1' }] }, // id repetido
    { elementos: Array.from({ length: MAX_ELEMENTOS + 1 }, (_, i) => ({ ...E1, id: `e${i + 1}` })) },
    // Con elementos sueltos, lo que cubre el muro entero es una de las cuatro coberturas.
    { elementos: [], elementoMuroFrontal: 'librero' },
    { posicionSub1: { x: 1 } },
    { posicionSub2: 'centro' },
  ];
  for (const parche of malos) assert.equal(validarConfiguracion({ ...ESTADO, ...EXTRAS_3D, ...parche }), null, JSON.stringify(parche).slice(0, 120));
});

test('validarConfiguracion: acepta todas las opciones que ofrece la sala 3D (las dos listas no se separan)', () => {
  const casos: Record<string, unknown>[] = [
    ...OPCIONES.formaParlante.map((formaParlante) => ({ formaParlante })),
    ...OPCIONES.giroParlantes.map((giroParlantes) => ({ giroParlantes })),
    ...OPCIONES.subwoofers.map((subwoofers) => ({ subwoofers })),
    ...OPCIONES.tamanoSubwoofer.map((tamanoSubwoofer) => ({ tamanoSubwoofer })),
    ...OPCIONES.ubicacionSubwoofers.map((ubicacionSubwoofers) => ({ ubicacionSubwoofers })),
    { giroParlantesGrados: LIMITES.giroParlantesGrados.min },
    { giroParlantesGrados: LIMITES.giroParlantesGrados.max },
    { alfombra: true },
    ...TIPOS_ELEMENTO.map((tipo) => ({ elementos: [{ ...E1, tipo }] })),
    ...MUROS.map((muro) => ({ elementos: [{ ...E1, muro }] })),
    { elementos: Array.from({ length: MAX_ELEMENTOS }, (_, i) => ({ ...E1, id: `e${i + 1}` })) },
    ...CUBIERTAS.map((elementoMuroFrontal) => ({ elementos: [], elementoMuroFrontal })),
  ];
  for (const parche of casos) assert.ok(validarConfiguracion({ ...ESTADO, ...EXTRAS_3D, ...parche }), JSON.stringify(parche).slice(0, 120));
});

test('guardar y volver a leer: lo de la sala 3D viaja ida y vuelta', () => {
  const alm = new Almacen();
  const config = validarConfiguracion({ ...ESTADO, ...EXTRAS_3D });
  assert.ok(config);
  const r = guardarSistema(alm, [], 'Con subwoofers', config!, 7, 'id-3d');
  assert.ok(r.ok);
  const [leido] = leerSistemas(alm);
  assert.deepEqual(leido!.config, config);
  for (const k of CLAVES_3D) assert.deepEqual((leido!.config as unknown as Record<string, unknown>)[k], (EXTRAS_3D as Record<string, unknown>)[k], k);
});

test('guardar desde la vista simple no le quita a los otros sistemas lo de la sala 3D', () => {
  const alm = new Almacen();
  const con3d = validarConfiguracion({ ...ESTADO, ...EXTRAS_3D })!;
  const a = guardarSistema(alm, [], 'Desde la sala 3D', con3d, 1, 'a');
  assert.ok(a.ok);
  // La vista simple guarda otro sistema con la lista que leyó.
  const b = guardarSistema(alm, leerSistemas(alm), 'Desde la vista simple', configValida(), 2, 'b');
  assert.ok(b.ok);
  const porId = new Map(leerSistemas(alm).map((s) => [s.id, s.config]));
  assert.deepEqual(porId.get('a'), con3d);
  for (const k of CLAVES_3D) {
    assert.deepEqual((porId.get('a') as unknown as Record<string, unknown>)[k], (EXTRAS_3D as Record<string, unknown>)[k], k);
    assert.equal(k in porId.get('b')!, false, k);
  }
});
