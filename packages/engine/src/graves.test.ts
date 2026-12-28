import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Sala, Punto } from './sala.ts';
import type { Materiales } from './reverberacion.ts';
import { evaluarReverberacion } from './reverberacion.ts';
import {
  calcularMapaGraves,
  mapaGravesConRt60,
  compararSegundoSubwoofer,
  energiaGraves,
  rejillaGraves,
  variacionZonaDb,
  puntosZonaEscucha,
  clasificarAsientoGraves,
  clasificarSegundoSubwoofer,
  BANDA_GRAVES_MIN_HZ,
  BANDA_GRAVES_MAX_HZ,
  RADIO_ZONA_ESCUCHA_M,
  UMBRAL_ASIENTO_GRAVES_DB,
  UMBRAL_SEGUNDO_SUB_CLARO_DB,
  UMBRAL_SEGUNDO_SUB_LEVE_DB,
} from './graves.ts';

const MATERIALES: Materiales = {
  muroFrontal: 'yesoCarton',
  muroPosterior: 'yesoCarton',
  muroIzquierdo: 'yesoCarton',
  muroDerecho: 'yesoCarton',
  piso: 'maderaLaminado',
  techo: 'yesoCarton',
};
const sala = (anchoM: number, largoM: number): Sala => ({ anchoM, largoM, altoM: 2.4 });
const promedio = (v: readonly number[]) => v.reduce((a, b) => a + b, 0) / v.length;

test('banda y zona de escucha: las cifras declaradas', () => {
  // 95 Hz: la especificación del dueño («Mapa de graves»); 0,7 m: ITU-R BS.1116-3, §8.5.3.3.
  assert.equal(BANDA_GRAVES_MIN_HZ, 20);
  assert.equal(BANDA_GRAVES_MAX_HZ, 95);
  assert.equal(RADIO_ZONA_ESCUCHA_M, 0.7);
});

test('zona de escucha: 13 puntos dentro de 0,7 m en una sala grande, incluido el asiento', () => {
  const s = sala(4, 5);
  const asiento = { x: 2, y: 2.5 };
  const z = puntosZonaEscucha(s, asiento);
  assert.equal(z.length, 13);
  assert.ok(z.some((p) => p.x === asiento.x && p.y === asiento.y));
  for (const p of z) assert.ok(Math.hypot(p.x - asiento.x, p.y - asiento.y) <= RADIO_ZONA_ESCUCHA_M + 1e-9);
});

test('zona de escucha: junto a una esquina sólo quedan los puntos dentro de la sala', () => {
  const s = sala(4, 5);
  const z = puntosZonaEscucha(s, { x: 0.2, y: 4.8 });
  assert.ok(z.length > 0 && z.length < 13);
  for (const p of z) assert.ok(p.x >= 0 && p.x <= 4 && p.y >= 0 && p.y <= 5);
});

test('la rejilla da lo mismo que calcular punto por punto', () => {
  const s = sala(3.6, 5);
  const fuentes = [{ x: 0.4, y: 0.35 }, { x: 3.1, y: 4.6 }];
  const nx = 6;
  const ny = 5;
  const rejilla = rejillaGraves(s, fuentes, 0.3, nx, ny);
  const puntos: Punto[] = [];
  for (let f = 0; f < ny; f++) for (let c = 0; c < nx; c++) puntos.push({ x: ((c + 0.5) * 3.6) / nx, y: ((f + 0.5) * 5) / ny });
  const directo = energiaGraves(s, fuentes, 0.3, puntos);
  assert.equal(rejilla.length, nx * ny);
  for (let k = 0; k < puntos.length; k++) assert.ok(Math.abs(rejilla[k]! - directo[k]!) <= 1e-9 * directo[k]!, `punto ${k}`);
});

test('una fuente en el eje de la sala da un mapa simétrico', () => {
  const r = mapaGravesConRt60({ sala: sala(3.6, 5), materiales: MATERIALES, fuentes: [{ x: 1.8, y: 0.5 }], asiento: { x: 1.8, y: 3 }, puntosX: 24, puntosY: 20 }, 0.3);
  const n = r.nivelesDb!;
  for (let f = 0; f < 20; f++) for (let c = 0; c < 24; c++) assert.ok(Math.abs(n[f * 24 + c]! - n[f * 24 + 23 - c]!) < 1e-9);
});

test('dos fuentes en fase y simétricas (a cada lado) dan un mapa simétrico: se cancelan los modos impares del ancho', () => {
  const r = mapaGravesConRt60({ sala: sala(3.2, 4), materiales: MATERIALES, fuentes: [{ x: 0.4, y: 0.33 }, { x: 2.8, y: 0.33 }], asiento: { x: 1.6, y: 2.6 }, puntosX: 16, puntosY: 16 }, 0.26);
  const n = r.nivelesDb!;
  for (let f = 0; f < 16; f++) for (let c = 0; c < 16; c++) assert.ok(Math.abs(n[f * 16 + c]! - n[f * 16 + 15 - c]!) < 1e-9);
});

test('el mapa se mide contra el promedio de energía de la sala', () => {
  const r = mapaGravesConRt60({ sala: sala(4, 5), materiales: MATERIALES, fuentes: [{ x: 0.3, y: 0.3 }], asiento: { x: 2, y: 3 }, puntosX: 20, puntosY: 24 }, 0.3);
  assert.ok(Math.abs(promedio(r.nivelesDb!.map((db) => 10 ** (db / 10))) - 1) < 1e-9);
});

test('sala cuadrada con dos subwoofers opuestos: todo finito y en un rango razonable (la fórmula de la maqueta daba −314 dB)', () => {
  const W = 3.2;
  const x = W / 2 + 0.9 * (W / 2 - 0.28);
  const r = mapaGravesConRt60({ sala: sala(W, W), materiales: MATERIALES, fuentes: [{ x, y: 0.33 }, { x: W - x, y: W - 0.33 }], asiento: { x: 1.6, y: 2.6 }, puntosX: 32, puntosY: 32 }, 0.24);
  for (const db of r.nivelesDb!) assert.ok(Number.isFinite(db) && Math.abs(db) < 10, String(db));
  assert.ok(Number.isFinite(r.asiento!.nivelDb) && Number.isFinite(r.variacionDb!));
});

test('fuente en una esquina: la esquina opuesta refuerza el grave y el centro lo pierde (máximos en los muros, nodo de los modos impares al centro)', () => {
  const base = { sala: sala(4, 5), materiales: MATERIALES, fuentes: [{ x: 0.3, y: 0.3 }], puntosX: 20, puntosY: 24 };
  assert.equal(mapaGravesConRt60({ ...base, asiento: { x: 3.7, y: 4.7 } }, 0.3).asiento!.codigo, 'asiento-refuerza-graves');
  assert.equal(mapaGravesConRt60({ ...base, asiento: { x: 2, y: 2.5 } }, 0.3).asiento!.codigo, 'asiento-pierde-graves');
});

test('Welti y Devantier (2006): dos subwoofers al centro de muros opuestos dejan el grave más parejo que uno en una esquina', () => {
  for (const [W, L] of [[3.2, 4], [3.6, 5], [4, 5], [5, 6], [4.2, 3]] as const) {
    const s = sala(W, L);
    const asiento = { x: W / 2, y: L / 2 };
    const esquina = variacionZonaDb(s, [{ x: 0.3, y: 0.3 }], 0.3, asiento);
    const laterales = variacionZonaDb(s, [{ x: 0, y: L / 2 }, { x: W, y: L / 2 }], 0.3, asiento);
    const frenteAtras = variacionZonaDb(s, [{ x: W / 2, y: 0 }, { x: W / 2, y: L }], 0.3, asiento);
    assert.ok(laterales < esquina, `${W}×${L} laterales`);
    assert.ok(frenteAtras < esquina, `${W}×${L} frente y atrás`);
  }
});

test('más reverberación, menos amortiguación: el grave varía más de un punto a otro', () => {
  const s = sala(3.6, 5);
  const asiento = { x: 1.8, y: 3.2 };
  assert.ok(variacionZonaDb(s, [{ x: 0.3, y: 0.3 }], 0.6, asiento) > variacionZonaDb(s, [{ x: 0.3, y: 0.3 }], 0.3, asiento));
});

test('asiento: ±1,5 dB es el corte (criterio del sitio)', () => {
  assert.equal(UMBRAL_ASIENTO_GRAVES_DB, 1.5);
  assert.equal(clasificarAsientoGraves(1.51), 'asiento-refuerza-graves');
  assert.equal(clasificarAsientoGraves(1.5), 'asiento-graves-parejo');
  assert.equal(clasificarAsientoGraves(-1.5), 'asiento-graves-parejo');
  assert.equal(clasificarAsientoGraves(-1.51), 'asiento-pierde-graves');
});

test('segundo subwoofer: 1,5 y 0,4 dB de diferencia son los cortes (criterio del sitio)', () => {
  assert.equal(UMBRAL_SEGUNDO_SUB_CLARO_DB, 1.5);
  assert.equal(UMBRAL_SEGUNDO_SUB_LEVE_DB, 0.4);
  assert.equal(clasificarSegundoSubwoofer(1.6), 'segundo-mucho-mas-parejo');
  assert.equal(clasificarSegundoSubwoofer(1.5), 'segundo-algo-mas-parejo');
  assert.equal(clasificarSegundoSubwoofer(0.41), 'segundo-algo-mas-parejo');
  assert.equal(clasificarSegundoSubwoofer(0.4), 'segundo-diferencia-pequena');
  assert.equal(clasificarSegundoSubwoofer(-0.4), 'segundo-diferencia-pequena');
  assert.equal(clasificarSegundoSubwoofer(-0.41), 'segundo-menos-parejo');
});

test('con los materiales del motor: usa el RT60 a 125 Hz del escenario amoblado', () => {
  const s = sala(3.6, 5);
  const r = calcularMapaGraves({ sala: s, materiales: MATERIALES, fuentes: [{ x: 0.9, y: 0.6 }, { x: 2.7, y: 0.6 }], asiento: { x: 1.8, y: 3.2 }, puntosX: 12, puntosY: 16 });
  const rt60 = evaluarReverberacion(s, MATERIALES).bandas.find((b) => b.hz === 125)!.rt60S;
  assert.equal(r.codigo, 'graves-calculado');
  assert.equal(r.capa, 'fisica');
  assert.equal(r.severidad, 'sin-datos');
  assert.equal(r.rt60S, rt60);
  assert.equal(r.nivelesDb!.length, 12 * 16);
  assert.equal(r.asiento!.capa, 'criterio-editorial');
  assert.equal(r.asiento!.codigo, clasificarAsientoGraves(r.asiento!.nivelDb));
  assert.ok(r.variacionDb! > 0);
});

test('un muro abierto rompe el modelo de sala cerrada: sin datos, sin mapa', () => {
  const r = calcularMapaGraves({ sala: sala(3.6, 5), materiales: { ...MATERIALES, muroPosterior: 'vacio' }, fuentes: [{ x: 0.9, y: 0.6 }], asiento: { x: 1.8, y: 3.2 }, puntosX: 12, puntosY: 16 });
  assert.equal(r.codigo, 'graves-muro-abierto');
  assert.equal(r.nivelesDb, null);
  assert.equal(r.asiento, null);
  assert.equal(r.variacionDb, null);
});

test('sin RT60 no hay amortiguación para el cálculo: sin datos', () => {
  const r = mapaGravesConRt60({ sala: sala(3.6, 5), materiales: MATERIALES, fuentes: [{ x: 0.9, y: 0.6 }], asiento: { x: 1.8, y: 3.2 }, puntosX: 12, puntosY: 16 }, null);
  assert.equal(r.codigo, 'graves-sin-rt60');
  assert.equal(r.nivelesDb, null);
  assert.equal(r.asiento, null);
});

test('sin fuentes no hay mapa', () => {
  const r = calcularMapaGraves({ sala: sala(3.6, 5), materiales: MATERIALES, fuentes: [], asiento: { x: 1.8, y: 3.2 }, puntosX: 12, puntosY: 16 });
  assert.equal(r.codigo, 'graves-sin-fuentes');
  assert.equal(r.nivelesDb, null);
});

test('segundo subwoofer: compara la variación con uno y con dos, con el mismo asiento', () => {
  const s = sala(3.6, 5);
  const entrada = { sala: s, materiales: MATERIALES, sub1: { x: 3.17, y: 0.33 }, sub2: { x: 0.43, y: 4.67 }, asiento: { x: 1.8, y: 3.2 } };
  const r = compararSegundoSubwoofer(entrada);
  const rt60 = evaluarReverberacion(s, MATERIALES).bandas.find((b) => b.hz === 125)!.rt60S!;
  assert.equal(r.capa, 'criterio-editorial');
  assert.equal(r.variacionUnoDb, variacionZonaDb(s, [entrada.sub1], rt60, entrada.asiento));
  assert.equal(r.variacionDosDb, variacionZonaDb(s, [entrada.sub1, entrada.sub2], rt60, entrada.asiento));
  assert.equal(r.codigo, clasificarSegundoSubwoofer(r.variacionUnoDb! - r.variacionDosDb!));
});

test('segundo subwoofer con un muro abierto: sin datos', () => {
  const r = compararSegundoSubwoofer({ sala: sala(3.6, 5), materiales: { ...MATERIALES, muroIzquierdo: 'vacio' }, sub1: { x: 3.17, y: 0.33 }, sub2: { x: 0.43, y: 4.67 }, asiento: { x: 1.8, y: 3.2 } });
  assert.equal(r.codigo, 'segundo-sin-datos');
  assert.equal(r.variacionUnoDb, null);
  assert.equal(r.variacionDosDb, null);
});
