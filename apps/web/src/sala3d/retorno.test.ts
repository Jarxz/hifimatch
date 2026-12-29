// PURO — sin DOM. Lo movido que vuelve a la vista simple (desde la sala 3D o
// desde Mis sistemas): cada punto recortado al margen de pared de su objeto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recortarRetornoSala3d } from './retorno.ts';
import { MARGEN_RACK_M, MARGEN_MESA_M } from './geometriaSala3d.ts';
import { MARGEN_MURO_MIN_M } from '../../../../packages/engine/src/sala.ts';
import type { Sala } from '../../../../packages/engine/src/sala.ts';

const SALA: Sala = { anchoM: 4, largoM: 5, altoM: 2.4 };

test('recortarRetornoSala3d: los cinco puntos dentro de la sala vuelven intactos', () => {
  const r = {
    parlanteIzq: { x: 1, y: 1 },
    parlanteDer: { x: 3, y: 1 },
    asiento: { x: 2, y: 3.5 },
    rack: { x: 2, y: 0.9 },
    mesa: { x: 2, y: 2.5 },
  };
  assert.deepEqual(recortarRetornoSala3d(r, SALA), r);
});

test('recortarRetornoSala3d: sólo trae lo que se movió, sin inventar el resto', () => {
  const r = recortarRetornoSala3d({ asiento: { x: 2, y: 3 } }, SALA);
  assert.deepEqual(r, { asiento: { x: 2, y: 3 } });
  assert.equal('parlanteIzq' in (r ?? {}), false);
});

test('recortarRetornoSala3d: parlantes y asiento se recortan al margen normal de pared', () => {
  const r = recortarRetornoSala3d({ parlanteIzq: { x: -2, y: -2 }, parlanteDer: { x: 99, y: 99 }, asiento: { x: -1, y: 99 } }, SALA);
  assert.deepEqual(r, {
    parlanteIzq: { x: MARGEN_MURO_MIN_M, y: MARGEN_MURO_MIN_M },
    parlanteDer: { x: SALA.anchoM - MARGEN_MURO_MIN_M, y: SALA.largoM - MARGEN_MURO_MIN_M },
    asiento: { x: MARGEN_MURO_MIN_M, y: SALA.largoM - MARGEN_MURO_MIN_M },
  });
});

test('recortarRetornoSala3d: el rack y la mesa se recortan a su margen ampliado, no al de un punto', () => {
  const r = recortarRetornoSala3d({ rack: { x: 0, y: 0 }, mesa: { x: 0, y: 99 } }, SALA);
  assert.deepEqual(r, {
    rack: { x: MARGEN_RACK_M, y: MARGEN_RACK_M },
    mesa: { x: MARGEN_MESA_M, y: SALA.largoM - MARGEN_MESA_M },
  });
  // Y ese margen ampliado es de verdad más ancho que el de un punto:
  assert.ok(MARGEN_RACK_M > MARGEN_MURO_MIN_M);
  assert.ok(MARGEN_MESA_M > MARGEN_MURO_MIN_M);
});

test('recortarRetornoSala3d: sin ningún punto (o todos undefined) no hay nada que aplicar', () => {
  assert.equal(recortarRetornoSala3d({}, SALA), null);
  assert.equal(recortarRetornoSala3d({ asiento: undefined, mesa: undefined }, SALA), null);
});
