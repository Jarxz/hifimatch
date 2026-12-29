import { test } from 'node:test';
import assert from 'node:assert/strict';
import { destinoConfigurar, pideEjemplo, PARAM_EJEMPLO, HASH_VISTA_SIMPLE, PAGINA_SALA3D } from './destinoConfigurar.ts';
import type { SituacionConfigurar } from './destinoConfigurar.ts';

const base: SituacionConfigurar = { puedeSala3d: true, enVistaSimple: false, desdePortada: false, ejemplo: false };

test('sin la sala 3D (como archivo o sin WebGL), todo lleva a la vista simple', () => {
  for (const desdePortada of [true, false]) {
    for (const enVistaSimple of [true, false]) {
      for (const ejemplo of [true, false]) {
        assert.deepEqual(destinoConfigurar({ puedeSala3d: false, enVistaSimple, desdePortada, ejemplo }), { vista: 'simple' });
      }
    }
  }
});

test('los botones de la portada llevan a la sala 3D aunque la persona haya usado la vista simple', () => {
  assert.deepEqual(destinoConfigurar({ ...base, desdePortada: true }), { vista: 'sala3d', url: PAGINA_SALA3D });
  assert.deepEqual(destinoConfigurar({ ...base, desdePortada: true, enVistaSimple: true }), { vista: 'sala3d', url: PAGINA_SALA3D });
});

test('«Configurar» del menú y de Mis sistemas deja en la vista simple a quien entró a ella', () => {
  assert.deepEqual(destinoConfigurar({ ...base, enVistaSimple: true }), { vista: 'simple' });
  assert.deepEqual(destinoConfigurar({ ...base, enVistaSimple: true, ejemplo: true }), { vista: 'simple' });
});

test('«Configurar» del menú y de Mis sistemas lleva a la sala 3D a quien no entró a la vista simple', () => {
  assert.deepEqual(destinoConfigurar(base), { vista: 'sala3d', url: PAGINA_SALA3D });
});

test('el ejemplo viaja en la consulta y la sala 3D lo reconoce', () => {
  for (const desdePortada of [true, false]) {
    const d = destinoConfigurar({ ...base, desdePortada, ejemplo: true });
    assert.equal(d.vista, 'sala3d');
    if (d.vista !== 'sala3d') return;
    assert.ok(d.url.startsWith(`${PAGINA_SALA3D}?`), d.url);
    assert.equal(pideEjemplo(d.url.slice(d.url.indexOf('?'))), true);
  }
});

test('la consulta del ejemplo nunca trae `W`: la sala 3D abre el configurador, no «Mover en 3D»', () => {
  const d = destinoConfigurar({ ...base, ejemplo: true });
  assert.equal(d.vista, 'sala3d');
  if (d.vista !== 'sala3d') return;
  assert.equal(new URLSearchParams(d.url.slice(d.url.indexOf('?'))).has('W'), false);
});

test('pideEjemplo: sólo con el parámetro del ejemplo', () => {
  assert.equal(pideEjemplo(''), false);
  assert.equal(pideEjemplo('?sistema=abc'), false);
  assert.equal(pideEjemplo(`?${PARAM_EJEMPLO}`), true);
  assert.equal(pideEjemplo(`?${PARAM_EJEMPLO}=1`), true);
  assert.equal(pideEjemplo(`?sistema=abc&${PARAM_EJEMPLO}=1`), true);
});

test('la marca de la vista simple es un fragmento, no una consulta: no llega al servidor', () => {
  assert.ok(HASH_VISTA_SIMPLE.startsWith('#'));
  assert.notEqual(HASH_VISTA_SIMPLE, '#sistemas');
});
