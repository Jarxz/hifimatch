import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escapar, botonera } from './panelComun.ts';

test('escapar deja inofensivo lo que viene de afuera', () => {
  assert.equal(escapar('a<b>&"c"'), 'a&lt;b&gt;&amp;&quot;c&quot;');
});

test('botonera: rótulo con id, grupo nombrado por el rótulo y un botón por opción, en orden', () => {
  const html = botonera('material', 'Material', [
    { datos: { material: 'hormigon' }, texto: 'Hormigón', pulsado: true },
    { datos: { material: 'madera' }, texto: 'Madera', pulsado: false, aria: 'Muro de madera' },
  ], 'dos');
  assert.equal(
    html,
    '<p class="lab" id="lab-material">Material</p><div class="seg dos" role="group" aria-labelledby="lab-material">' +
      '<button type="button" data-material="hormigon" aria-pressed="true">Hormigón</button>' +
      '<button type="button" data-material="madera" aria-pressed="false" aria-label="Muro de madera">Madera</button>' +
      '</div>'
  );
});

test('botonera: sin clase no deja un espacio de más; varios datos salen en el orden dado', () => {
  const html = botonera('lvl', 'Volumen', [{ datos: { campo: 'lvl', valor: 'mod' }, texto: 'Moderado', pulsado: false }]);
  assert.match(html, /<div class="seg" role="group"/);
  assert.match(html, /<button type="button" data-campo="lvl" data-valor="mod" aria-pressed="false">Moderado<\/button>/);
});

test('botonera: el punto de estado se dibuja y su texto queda para lectores de pantalla', () => {
  const html = botonera('superficie', 'Rebote en', [
    { datos: { superficie: 'piso' }, texto: 'Piso', pulsado: true, tono: 'fuerte', tonoTexto: 'rebote fuerte' },
  ]);
  assert.match(html, /data-superficie="piso" aria-pressed="true"><i class="punto fuerte" aria-hidden="true"><\/i>Piso<span class="oculto"> · rebote fuerte<\/span><\/button>/);
});
