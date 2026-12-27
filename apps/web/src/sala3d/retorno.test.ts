import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLAVE_RETORNO_SALA3D, leerRetornoSala3d, recortarRetornoSala3d, serializarRetornoSala3d } from './retorno.ts';
import { MARGEN_RACK_M, MARGEN_MESA_M } from './geometriaSala3d.ts';
import { MARGEN_MURO_MIN_M } from '../../../../packages/engine/src/sala.ts';
import type { Sala } from '../../../../packages/engine/src/sala.ts';

const SALA: Sala = { anchoM: 4, largoM: 5, altoM: 2.4 };

test('CLAVE_RETORNO_SALA3D sigue la convención cadena.* de las otras claves de localStorage del sitio', () => {
  assert.match(CLAVE_RETORNO_SALA3D, /^cadena\.[A-Za-z0-9]+$/);
});

test('leerRetornoSala3d: sin texto (clave ausente) no hay nada que aplicar', () => {
  assert.equal(leerRetornoSala3d(null, SALA), null);
});

test('leerRetornoSala3d: texto que no es JSON se descarta entero', () => {
  assert.equal(leerRetornoSala3d('', SALA), null);
  assert.equal(leerRetornoSala3d('{no es json', SALA), null);
});

test('leerRetornoSala3d: un JSON que no es un objeto se descarta (arreglo, número, texto, null)', () => {
  for (const texto of ['[]', '[{"x":1,"y":1}]', '42', '"x"', 'null', 'true']) {
    assert.equal(leerRetornoSala3d(texto, SALA), null, texto);
  }
});

test('leerRetornoSala3d: un objeto vacío (nada se arrastró) no hay nada que aplicar', () => {
  assert.equal(leerRetornoSala3d('{}', SALA), null);
});

test('leerRetornoSala3d: los cinco puntos válidos dentro de la sala vuelven intactos', () => {
  const texto = JSON.stringify({
    parlanteIzq: { x: 1, y: 1 },
    parlanteDer: { x: 3, y: 1 },
    asiento: { x: 2, y: 3.5 },
    rack: { x: 2, y: 0.9 },
    mesa: { x: 2, y: 2.5 },
  });
  assert.deepEqual(leerRetornoSala3d(texto, SALA), {
    parlanteIzq: { x: 1, y: 1 },
    parlanteDer: { x: 3, y: 1 },
    asiento: { x: 2, y: 3.5 },
    rack: { x: 2, y: 0.9 },
    mesa: { x: 2, y: 2.5 },
  });
});

test('leerRetornoSala3d: un retorno parcial sólo trae lo que se movió, sin inventar el resto', () => {
  const r = leerRetornoSala3d(JSON.stringify({ asiento: { x: 2, y: 3 } }), SALA);
  assert.deepEqual(r, { asiento: { x: 2, y: 3 } });
  assert.equal('parlanteIzq' in (r ?? {}), false);
});

test('leerRetornoSala3d: parlantes y asiento se recortan al margen normal de pared', () => {
  const r = leerRetornoSala3d(
    JSON.stringify({ parlanteIzq: { x: -2, y: -2 }, parlanteDer: { x: 99, y: 99 }, asiento: { x: -1, y: 99 } }),
    SALA
  );
  assert.deepEqual(r, {
    parlanteIzq: { x: MARGEN_MURO_MIN_M, y: MARGEN_MURO_MIN_M },
    parlanteDer: { x: SALA.anchoM - MARGEN_MURO_MIN_M, y: SALA.largoM - MARGEN_MURO_MIN_M },
    asiento: { x: MARGEN_MURO_MIN_M, y: SALA.largoM - MARGEN_MURO_MIN_M },
  });
});

test('leerRetornoSala3d: el rack y la mesa se recortan a su margen ampliado, no al de un punto', () => {
  const r = leerRetornoSala3d(JSON.stringify({ rack: { x: 0, y: 0 }, mesa: { x: 0, y: 99 } }), SALA);
  assert.deepEqual(r, {
    rack: { x: MARGEN_RACK_M, y: MARGEN_RACK_M },
    mesa: { x: MARGEN_MESA_M, y: SALA.largoM - MARGEN_MESA_M },
  });
  // Y ese margen ampliado es de verdad más ancho que el de un punto:
  assert.ok(MARGEN_RACK_M > MARGEN_MURO_MIN_M);
  assert.ok(MARGEN_MESA_M > MARGEN_MURO_MIN_M);
});

test('leerRetornoSala3d: un punto mal formado descarta TODO el retorno, nunca se repara a medias', () => {
  const malos = [
    { parlanteIzq: { x: '1', y: 2 } }, // número como texto
    { parlanteIzq: { x: 1 } }, // falta y
    { parlanteIzq: { y: 1 } }, // falta x
    { parlanteIzq: null },
    { parlanteIzq: 5 },
    { parlanteIzq: [1, 2] },
    { parlanteIzq: { x: 1, y: null } }, // JSON.stringify(NaN/Infinity) da null
  ];
  for (const malo of malos) {
    // Va junto a uno válido: el retorno entero se descarta igual.
    const texto = JSON.stringify({ ...malo, asiento: { x: 2, y: 2 } });
    assert.equal(leerRetornoSala3d(texto, SALA), null, texto);
  }
});

test('leerRetornoSala3d: las claves desconocidas se ignoran sin invalidar el resto', () => {
  const r = leerRetornoSala3d(JSON.stringify({ asiento: { x: 2, y: 2 }, otraCosa: 7, mesa2: { x: 1, y: 1 } }), SALA);
  assert.deepEqual(r, { asiento: { x: 2, y: 2 } });
});

test('leerRetornoSala3d: sólo claves desconocidas = nada que aplicar', () => {
  assert.equal(leerRetornoSala3d(JSON.stringify({ otraCosa: { x: 1, y: 1 } }), SALA), null);
});

test('recortarRetornoSala3d: es el mismo recorte que usa leerRetornoSala3d, sin pasar por texto (lo usa «Mis sistemas»)', () => {
  assert.deepEqual(
    recortarRetornoSala3d({ parlanteIzq: { x: -5, y: 2 }, rack: { x: 99, y: 99 }, mesa: { x: 2, y: 2.5 } }, SALA),
    {
      parlanteIzq: { x: MARGEN_MURO_MIN_M, y: 2 },
      rack: { x: SALA.anchoM - MARGEN_RACK_M, y: SALA.largoM - MARGEN_RACK_M },
      mesa: { x: 2, y: 2.5 },
    }
  );
});

test('recortarRetornoSala3d: sin ningún punto (o todos undefined) no hay nada que aplicar', () => {
  assert.equal(recortarRetornoSala3d({}, SALA), null);
  assert.equal(recortarRetornoSala3d({ asiento: undefined, mesa: undefined }, SALA), null);
});

test('serializarRetornoSala3d: sin ningún punto no hay nada que devolver (null, no "{}")', () => {
  assert.equal(serializarRetornoSala3d({}), null);
  assert.equal(serializarRetornoSala3d({ parlanteIzq: undefined, asiento: undefined }), null);
});

test('serializarRetornoSala3d → leerRetornoSala3d: ida y vuelta, sólo con lo definido', () => {
  const original = { parlanteIzq: { x: 1.25, y: 0.75 }, rack: { x: 2, y: 1.5 } };
  const texto = serializarRetornoSala3d({ ...original, asiento: undefined, mesa: undefined });
  assert.notEqual(texto, null);
  assert.deepEqual(leerRetornoSala3d(texto, SALA), original);
});
