// PURO — sin DOM. El cálculo del análisis que comparten la vista simple
// (main.ts) y la sala 3D: estas pruebas fijan que el mismo sistema da siempre
// el mismo resultado, que el idioma cambia el texto pero nunca las cifras, y
// que el snapshot usa el nivel que recibe.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO } from '../../../../packages/data/src/catalogo.ts';
import { calcularDisposicion } from '../../../../packages/engine/src/sala.ts';
import { techoModosDesdeSchroeder } from '../../../../packages/engine/src/modos.ts';
import type { Materiales } from '../../../../packages/engine/src/reverberacion.ts';
import { analizarCompartido, analizarSala, construirSnapshot } from './analisis.ts';
import type { EntradaAnalisis } from './analisis.ts';

const MATERIALES: Materiales = {
  muroFrontal: 'yesoCarton',
  muroPosterior: 'yesoCarton',
  muroIzquierdo: 'yesoCarton',
  muroDerecho: 'yesoCarton',
  piso: 'alfombra',
  techo: 'yesoCarton',
};

const spk = CATALOGO.parlantes[0]!;
const amp = CATALOGO.amplificadores[0]!;
const streamer = CATALOGO.streamers[0]!;
const dac = CATALOGO.dacs[0]!;
const SALA = { anchoM: 3.6, largoM: 5, altoM: 2.4 };

const BASE: EntradaAnalisis = { spk, amp, streamer: null, dac: null, sala: SALA, materiales: MATERIALES, lvl: 'mod' };

test('el mismo sistema da el mismo resultado: dos análisis con la misma entrada son idénticos', () => {
  const a1 = analizarCompartido(BASE, 'es');
  const a2 = analizarCompartido(BASE, 'es');
  assert.deepEqual(a1, a2);
  const d = calcularDisposicion(SALA);
  assert.deepEqual(construirSnapshot(a1, d, false, 'mod', 'jazzvocal', 'es'), construirSnapshot(a2, d, false, 'mod', 'jazzvocal', 'es'));
});

test('el idioma cambia el texto, nunca las cifras ni el veredicto', () => {
  const d = calcularDisposicion(SALA);
  const es = analizarCompartido({ ...BASE, streamer, dac }, 'es');
  const en = analizarCompartido({ ...BASE, streamer, dac }, 'en');
  assert.deepEqual(en.resCarga, es.resCarga);
  assert.deepEqual(en.resReverb, es.resReverb);
  assert.deepEqual(en.resModos, es.resModos);
  assert.deepEqual(en.resPuenteDac, es.resPuenteDac);
  const sEs = construirSnapshot(es, d, false, 'mod', 'jazzvocal', 'es');
  const sEn = construirSnapshot(en, d, false, 'mod', 'jazzvocal', 'en');
  assert.deepEqual(sEn.veredicto, sEs.veredicto);
  assert.deepEqual(sEn.resPot, sEs.resPot);
  assert.deepEqual(sEn.resFiltroPeine, sEs.resFiltroPeine);
  assert.deepEqual(sEn.resAngulo, sEs.resAngulo);
});

test('el techo de los modos sale de la frecuencia de Schroeder de la reverberación', () => {
  const a = analizarCompartido(BASE, 'es');
  assert.equal(a.techoModosHz, techoModosDesdeSchroeder(a.resReverb.frecuenciaSchroederHz));
});

test('sin streamer ni DAC no hay puente ni recorrido; con los dos, el resumen suma sus cuatro filas', () => {
  const sin = analizarCompartido(BASE, 'es');
  assert.equal(sin.resPuenteStreamer, null);
  assert.equal(sin.resRecorridoStreamer, null);
  assert.equal(sin.resPuenteDac, null);
  assert.equal(sin.resRecorridoDac, null);
  const con = analizarCompartido({ ...BASE, streamer, dac }, 'es');
  assert.notEqual(con.resPuenteStreamer, null);
  assert.notEqual(con.resPuenteDac, null);
  const d = calcularDisposicion(SALA);
  const filasSin = construirSnapshot(sin, d, false, 'mod', 'jazzvocal', 'es').componentesResumen.length;
  const filasCon = construirSnapshot(con, d, false, 'mod', 'jazzvocal', 'es').componentesResumen.length;
  assert.equal(filasCon - filasSin, 4);
});

test('el snapshot usa el nivel que recibe: Referencia deja menos margen que Moderado', () => {
  const a = analizarCompartido(BASE, 'es');
  const d = calcularDisposicion(SALA);
  const mod = construirSnapshot(a, d, false, 'mod', 'jazzvocal', 'es').resPot;
  const ref = construirSnapshot(a, d, false, 'ref', 'jazzvocal', 'es').resPot;
  assert.ok(ref.margenDb < mod.margenDb, `margen Referencia ${ref.margenDb} dB debería ser menor que Moderado ${mod.margenDb} dB`);
});

test('el snapshot guarda el candado con el que se calculó, sin leer ningún estado global', () => {
  const a = analizarCompartido(BASE, 'es');
  const d = calcularDisposicion(SALA);
  assert.equal(construirSnapshot(a, d, true, 'mod', 'jazzvocal', 'es').candadoAbierto, true);
  assert.equal(construirSnapshot(a, d, false, 'mod', 'jazzvocal', 'es').candadoAbierto, false);
});

test("la parte de sala sin equipos es la misma que usa el análisis completo (reverberación, techo y modos)", () => {
  const a = analizarCompartido(BASE, "es");
  const sala = analizarSala(SALA, MATERIALES);
  assert.deepEqual(sala.resReverb, a.resReverb);
  assert.equal(sala.techoModosHz, a.techoModosHz);
  assert.deepEqual(sala.resModos, a.resModos);
});

test('asiento y muro de atrás: el snapshot trae la regla y entra al veredicto (sala por defecto del sitio, 3,2 × 3,2 m: el asiento automático queda a 0,6 m)', () => {
  const sala = { anchoM: 3.2, largoM: 3.2, altoM: 2.4 };
  const a = analizarCompartido({ ...BASE, sala }, 'es');
  const s = construirSnapshot(a, calcularDisposicion(sala), false, 'mod', 'jazzvocal', 'es');
  assert.ok(Math.abs(s.resMuroTrasero.distanciaM - 0.6) < 1e-9);
  assert.equal(s.resMuroTrasero.severidad, 'warn');
  assert.equal(s.veredicto.sala, 'warn');
  assert.equal(s.mFiltroPeine.verdictoClase, 'warn');
  // En una sala más honda el asiento automático queda lejos y la regla no avisa.
  const lejos = construirSnapshot(analizarCompartido(BASE, 'es'), calcularDisposicion(SALA), false, 'mod', 'jazzvocal', 'es');
  assert.equal(lejos.resMuroTrasero.severidad, 'ok');
});

test('asiento y muro de atrás: con el muro de atrás abierto en el cálculo («vacío»), no avisa', () => {
  const sala = { anchoM: 3.2, largoM: 3.2, altoM: 2.4 };
  const a = analizarCompartido({ ...BASE, sala, materiales: { ...MATERIALES, muroPosterior: 'vacio' } }, 'es');
  const s = construirSnapshot(a, calcularDisposicion(sala), false, 'mod', 'jazzvocal', 'es');
  assert.equal(s.resMuroTrasero.codigo, 'sin-muro-trasero');
  assert.equal(s.resMuroTrasero.severidad, 'ok');
});
