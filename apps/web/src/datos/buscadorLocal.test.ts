import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buscarLocal, marcasDe, separarMarcaModelo } from './buscadorLocal.ts';
import { CATALOGO } from '../../../../packages/data/src/catalogo.ts';

test('marcasDe: marcas únicas, alfabéticas, sin duplicados — para el <select> del modo "Catálogo"', () => {
  const marcas = marcasDe('spk');
  assert.equal(new Set(marcas).size, marcas.length, 'no debe haber duplicados');
  const copia = [...marcas].sort((a, b) => a.localeCompare(b));
  assert.deepEqual(marcas, copia, 'debe venir ya ordenada alfabéticamente');
  assert.ok(marcas.includes('KEF'), JSON.stringify(marcas));
});

test('separarMarcaModelo: reconoce una marca real conocida al principio del texto', () => {
  assert.deepEqual(separarMarcaModelo('KEF LS50 Meta', 'spk'), { marca: 'KEF', modelo: 'LS50 Meta' });
});

test('separarMarcaModelo: marca de dos palabras no queda cortada en la primera', () => {
  assert.deepEqual(separarMarcaModelo('Cambridge Audio CXA81', 'amp'), { marca: 'Cambridge Audio', modelo: 'CXA81' });
});

test('separarMarcaModelo: sin marca conocida al principio, todo el texto queda como modelo', () => {
  assert.deepEqual(separarMarcaModelo('Una marca que no existe X200', 'spk'), { marca: '', modelo: 'Una marca que no existe X200' });
});

test('separarMarcaModelo: nunca adivina una marca real como prefijo de otra palabra (sin espacio después)', () => {
  const r = separarMarcaModelo('KEFir X200', 'spk'); // "KEF" es un prefijo literal de "KEFir", no debe matchear
  assert.deepEqual(r, { marca: '', modelo: 'KEFir X200' });
});

test('separarMarcaModelo: ignora mayúsculas y acentos sólo para reconocer la marca, no para el valor que devuelve', () => {
  const r = separarMarcaModelo('wharfedale Linton', 'spk');
  assert.deepEqual(r, { marca: 'Wharfedale', modelo: 'Linton' }); // "Wharfedale" con la mayúscula real del catálogo
});

test('separarMarcaModelo: sólo la marca, sin modelo, devuelve modelo vacío', () => {
  assert.deepEqual(separarMarcaModelo('KEF', 'spk'), { marca: 'KEF', modelo: '' });
});

test('separarMarcaModelo: texto vacío devuelve los dos campos vacíos', () => {
  assert.deepEqual(separarMarcaModelo('', 'spk'), { marca: '', modelo: '' });
});

test('buscarLocal: "KEF" + "LS50" encuentra el KEF LS50 Meta real del catálogo', () => {
  const r = buscarLocal('spk', 'KEF', 'LS50');
  assert.ok(r.some((eq) => eq.id === 'kef-ls50-meta'), JSON.stringify(r.map((e) => e.id)));
});

test('buscarLocal: "Wharfdale" (sin la "e", error de tipeo real) SÍ encuentra Wharfedale — el motivo original de agregar búsqueda difusa', () => {
  const r = buscarLocal('spk', 'Wharfdale', 'Linton');
  assert.ok(r.some((eq) => eq.marca === 'Wharfedale'), JSON.stringify(r.map((e) => e.marca)));
});

test('buscarLocal: "generico" sin acento encuentra "Genérico (Arquetipo)" — normalización de diacríticos', () => {
  const r = buscarLocal('spk', 'generico', '');
  assert.ok(r.length > 0);
  assert.ok(r.some((eq) => eq.marca.toLowerCase().includes('gen')), JSON.stringify(r.map((e) => e.marca)));
});

test('buscarLocal: marca + modelo juntos filtran más que sólo la marca', () => {
  const soloMarca = buscarLocal('amp', 'Cambridge Audio', '');
  const marcaYModelo = buscarLocal('amp', 'Cambridge Audio', 'CXA81');
  assert.ok(marcaYModelo.length <= soloMarca.length);
  assert.ok(marcaYModelo.some((eq) => eq.id === 'cambridge-cxa81'));
});

test('buscarLocal: marca reconocida + modelo sin la serie del medio — «ProAc DB3» encuentra la «ProAc Response DB3», primera de la lista', () => {
  const casos = [
    ['ProAc', 'DB3', 'proac-response-db3'],
    ['proac', 'd48', 'proac-response-d48'],
    ['ProAc', 'SM100', 'proac-studio-sm100'],
    ['ProAc DT8', '', 'proac-response-dt8'],
  ] as const;
  for (const [marca, modelo, id] of casos) {
    const r = buscarLocal('spk', marca, modelo);
    assert.equal(r[0]?.id, id, `${marca} ${modelo}: ${JSON.stringify(r.map((e) => e.id))}`);
  }
});

test('buscarLocal: sin importar guiones ni espacios dentro del modelo — «Cayin LA34» encuentra la «Cayin LA-34 Plus»', () => {
  assert.equal(buscarLocal('amp', 'Cayin LA34', '')[0]?.id, 'cayin-la34-plus');
  assert.equal(buscarLocal('amp', 'line magnetic lm518', '')[0]?.id, 'line-magnetic-lm-518ia');
  assert.equal(buscarLocal('spk', 'proac d 48', '')[0]?.id, 'proac-response-d48');
});

test('buscarLocal: una consulta sin sentido devuelve vacío, nunca un resultado forzado', () => {
  const r = buscarLocal('spk', 'xxxxzzzzqqqqnoexiste', 'nadaquevercompletamente');
  assert.deepEqual(r, []);
});

test('buscarLocal: bug real encontrado en vivo — "WiiM"+"Ultra" (modelo que NO existe en el catálogo) ya NO devuelve "WiiM Pro Plus" (mismo fabricante, modelo completamente distinto). Antes de este fix, coincidir sólo en la marca bastaba para Fuse.js y la búsqueda web nunca se intentaba.', () => {
  const r = buscarLocal('streamer', 'WiiM', 'Ultra');
  assert.deepEqual(r, [], 'un modelo inexistente de una marca SÍ catalogada debe caer a la búsqueda web, no mostrar un modelo distinto');
});

test('buscarLocal: "Sonos"+"Move" no matchea "Sonus Faber" por parecido superficial del nombre de marca', () => {
  const r = buscarLocal('spk', 'Sonos', 'Move');
  assert.deepEqual(r, []);
});

test('buscarLocal: el filtro por score no rompe el caso de tipeo real (Wharfdale sigue aceptándose con marca+modelo juntos)', () => {
  const r = buscarLocal('spk', 'Wharfdale', 'Linton');
  assert.ok(r.some((eq) => eq.marca === 'Wharfedale'), JSON.stringify(r.map((e) => e.marca)));
});

test('buscarLocal: ambos campos vacíos devuelve el catálogo COMPLETO de la categoría (explorar sin buscar)', () => {
  const r = buscarLocal('dac', '', '');
  assert.equal(r.length, CATALOGO.dacs.length);
});

test('buscarLocal: sólo espacios en blanco cuenta como vacío, igual que cadena vacía', () => {
  const r = buscarLocal('streamer', '   ', '  ');
  assert.equal(r.length, CATALOGO.streamers.length);
});

test('buscarLocal: nunca devuelve más de 8 resultados aunque la consulta sea muy laxa', () => {
  const r = buscarLocal('spk', 'e', ''); // letra suelta — matchea casi cualquier marca
  assert.ok(r.length <= 8, `devolvió ${r.length}`);
});

test('buscarLocal: respeta la categoría — buscar en "amp" nunca devuelve un parlante', () => {
  const r = buscarLocal('amp', 'KEF', '');
  for (const eq of r) assert.ok(CATALOGO.amplificadores.includes(eq as (typeof CATALOGO.amplificadores)[number]));
});
