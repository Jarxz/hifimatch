import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CLAVE_FLUIDEZ,
  CUADRO_LARGO_MS,
  VENTANA_CUADROS,
  MAYORIA_CUADROS,
  GUARDADO_SIN_SOMBRAS,
  GUARDADO_SEGUIR_EN_3D,
  FLUIDEZ_FIJA,
  esCuadroLargo,
  fluidezInicial,
  registrarIntervalo,
  seguirEn3d,
  guardadoDeFluidez,
  conSombras,
  ofreceVistaSimple,
} from './fluidez.ts';
import type { EstadoFluidez } from './fluidez.ts';

const LENTO = 100;
const FLUIDO = 16.7;

function con(e: EstadoFluidez, ...intervalos: number[]): EstadoFluidez {
  return intervalos.reduce(registrarIntervalo, e);
}
const repetir = (ms: number, n: number): number[] => Array.from({ length: n }, () => ms);

test('el límite es el del W3C (más de 50 ms) y la ventana, 20 cuadros con mayoría de 11', () => {
  assert.equal(CUADRO_LARGO_MS, 50);
  assert.equal(VENTANA_CUADROS, 20);
  assert.equal(MAYORIA_CUADROS, 11);
  assert.ok(MAYORIA_CUADROS > VENTANA_CUADROS / 2);
  assert.ok(CLAVE_FLUIDEZ.startsWith('cadena.'));
});

test('un cuadro de 50 ms justos no es largo; uno de un poco más, sí', () => {
  assert.equal(esCuadroLargo(50), false);
  assert.equal(esCuadroLargo(50.01), true);
  assert.equal(esCuadroLargo(FLUIDO), false);
});

test('sin nada guardado, la visita empieza con sombras y midiendo', () => {
  for (const guardado of [null, undefined, '', 'otra-cosa']) {
    const e = fluidezInicial(guardado);
    assert.deepEqual(e, { paso: 'normal', mide: true, muestras: [] });
    assert.equal(conSombras(e), true);
    assert.equal(ofreceVistaSimple(e), false);
  }
});

test('con 19 cuadros lentos todavía no cambia nada: hacen falta 20 seguidos', () => {
  const e = con(fluidezInicial(null), ...repetir(LENTO, VENTANA_CUADROS - 1));
  assert.equal(e.paso, 'normal');
  assert.equal(e.muestras.length, VENTANA_CUADROS - 1);
});

test('20 cuadros lentos apagan las sombras y la medición vuelve a empezar', () => {
  const e = con(fluidezInicial(null), ...repetir(LENTO, VENTANA_CUADROS));
  assert.equal(e.paso, 'sinSombras');
  assert.equal(e.mide, true);
  assert.deepEqual(e.muestras, []);
  assert.equal(conSombras(e), false);
  assert.equal(ofreceVistaSimple(e), false);
});

test('la mayoría basta: 11 lentos entre 20 apagan las sombras; 10, no', () => {
  const once = [...repetir(LENTO, 11), ...repetir(FLUIDO, 9)];
  // Mezclados: no importa el orden dentro de la ventana.
  const mezcla = once.map((_, i) => once[(i * 7) % once.length]!);
  assert.equal(con(fluidezInicial(null), ...mezcla).paso, 'sinSombras');
  const diez = con(fluidezInicial(null), ...repetir(LENTO, 10), ...repetir(FLUIDO, 10));
  assert.equal(diez.paso, 'normal');
  assert.equal(diez.muestras.length, VENTANA_CUADROS);
});

test('un tirón aislado no cuenta: un cuadro de 2 s entre cuadros fluidos', () => {
  const e = con(fluidezInicial(null), ...repetir(FLUIDO, 10), 2000, ...repetir(FLUIDO, 30));
  assert.equal(e.paso, 'normal');
});

test('20 cuadros de 50 ms justos no son lentos', () => {
  assert.equal(con(fluidezInicial(null), ...repetir(50, 40)).paso, 'normal');
});

test('la ventana corre: los cuadros viejos salen', () => {
  // 15 fluidos y 10 lentos: en los últimos 20 hay 10 lentos (no es mayoría).
  let e = con(fluidezInicial(null), ...repetir(FLUIDO, 15), ...repetir(LENTO, 10));
  assert.equal(e.paso, 'normal');
  assert.equal(e.muestras.length, VENTANA_CUADROS);
  // Uno más: sale un fluido y quedan 11 lentos.
  e = registrarIntervalo(e, LENTO);
  assert.equal(e.paso, 'sinSombras');
});

test('lo que no es un intervalo no se cuenta y no cambia el estado', () => {
  const e = con(fluidezInicial(null), ...repetir(LENTO, 5));
  for (const ms of [NaN, Infinity, -Infinity, 0, -5]) assert.equal(registrarIntervalo(e, ms), e);
});

test('sin sombras y todavía lento, 20 cuadros más ofrecen la vista simple y dejan de medir', () => {
  const sin = con(fluidezInicial(null), ...repetir(LENTO, VENTANA_CUADROS));
  assert.equal(con(sin, ...repetir(LENTO, VENTANA_CUADROS - 1)).paso, 'sinSombras');
  const ofrece = con(sin, ...repetir(LENTO, VENTANA_CUADROS));
  assert.deepEqual(ofrece, { paso: 'ofrecerVistaSimple', mide: false, muestras: [] });
  assert.equal(ofreceVistaSimple(ofrece), true);
  assert.equal(conSombras(ofrece), false);
});

test('sin sombras y ya fluido, nunca ofrece la vista simple', () => {
  const sin = con(fluidezInicial(null), ...repetir(LENTO, VENTANA_CUADROS));
  assert.equal(con(sin, ...repetir(FLUIDO, 200)).paso, 'sinSombras');
});

test('ofrecer la vista simple es el último paso: más cuadros no cambian nada', () => {
  const ofrece = con(fluidezInicial(null), ...repetir(LENTO, 2 * VENTANA_CUADROS));
  assert.equal(ofrece.paso, 'ofrecerVistaSimple');
  assert.equal(registrarIntervalo(ofrece, LENTO), ofrece);
});

test('«Seguir en 3D»: sin sombras y sin volver a medir en la visita', () => {
  const e = seguirEn3d();
  assert.deepEqual(e, { paso: 'sinSombras', mide: false, muestras: [] });
  assert.equal(con(e, ...repetir(LENTO, 100)), e);
  assert.equal(ofreceVistaSimple(e), false);
});

test('lo guardado en la pestaña: nada con sombras; «sin sombras» al bajarlas o al ofrecer; «seguir» tras elegirlo', () => {
  const normal = fluidezInicial(null);
  const sin = con(normal, ...repetir(LENTO, VENTANA_CUADROS));
  const ofrece = con(sin, ...repetir(LENTO, VENTANA_CUADROS));
  assert.equal(guardadoDeFluidez(normal), null);
  assert.equal(guardadoDeFluidez(sin), GUARDADO_SIN_SOMBRAS);
  assert.equal(guardadoDeFluidez(ofrece), GUARDADO_SIN_SOMBRAS);
  assert.equal(guardadoDeFluidez(seguirEn3d()), GUARDADO_SEGUIR_EN_3D);
  assert.equal(guardadoDeFluidez(FLUIDEZ_FIJA), null);
});

test('al recargar: sin sombras sigue midiendo (puede ofrecer la vista simple); «seguir en 3D» ya no mide', () => {
  assert.deepEqual(fluidezInicial(GUARDADO_SIN_SOMBRAS), { paso: 'sinSombras', mide: true, muestras: [] });
  assert.deepEqual(fluidezInicial(GUARDADO_SEGUIR_EN_3D), { paso: 'sinSombras', mide: false, muestras: [] });
  // Lo ofrecido sin respuesta vuelve a medirse: al recargar no aparece el aviso de entrada.
  const ofrece = con(fluidezInicial(null), ...repetir(LENTO, 2 * VENTANA_CUADROS));
  const otraVez = fluidezInicial(guardadoDeFluidez(ofrece));
  assert.equal(otraVez.paso, 'sinSombras');
  assert.equal(otraVez.mide, true);
});

test('fija (las pruebas en Chrome sin tarjeta gráfica): con sombras y sin medir', () => {
  assert.deepEqual(FLUIDEZ_FIJA, { paso: 'normal', mide: false, muestras: [] });
  assert.equal(con(FLUIDEZ_FIJA, ...repetir(LENTO, 100)), FLUIDEZ_FIJA);
  assert.equal(conSombras(FLUIDEZ_FIJA), true);
});

test('registrar no cambia el estado anterior', () => {
  const e = con(fluidezInicial(null), ...repetir(LENTO, 3));
  const copia = JSON.stringify(e);
  registrarIntervalo(e, LENTO);
  assert.equal(JSON.stringify(e), copia);
});
