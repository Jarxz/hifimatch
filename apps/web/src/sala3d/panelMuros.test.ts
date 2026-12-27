import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modeloSeccionMuros } from './panelMuros.ts';
import { estadoPorDefecto, conCambios, conElemento } from './estadoConfigurador.ts';
import { textosDe } from '../idioma/idioma.ts';

const es = textosDe('es');
const en = textosDe('en');
const base = conCambios(estadoPorDefecto(), { W: 3.6, L: 5, H: 2.4 });

test('Muros: las seis superficies, con la elegida marcada y su nombre completo para lectores', () => {
  const html = modeloSeccionMuros(base, 'izquierdo', 'es');
  assert.match(html, /<p class="lab" id="lab-superficie">Superficie<\/p><div class="seg tres" role="group" aria-labelledby="lab-superficie">/);
  assert.match(html, /data-superficie="izquierdo" aria-pressed="true" aria-label="Muro izquierdo">Izquierdo</);
  assert.match(html, /data-superficie="frontal" aria-pressed="false" aria-label="Muro de los parlantes">Parlantes</);
  assert.match(html, /data-superficie="posterior" aria-pressed="false" aria-label="Muro del fondo">Fondo</);
  assert.match(html, /data-superficie="techo" aria-pressed="false" aria-label="Cielo">Cielo</);
  assert.equal((html.match(/data-superficie=/g) ?? []).length, 6);
  assert.ok(html.includes(es.sala3d.notaTocarMuro));
});

test('un muro ofrece los seis materiales del motor (sin ladrillo, y se dice por qué) y los nueve elementos', () => {
  const html = modeloSeccionMuros(base, 'derecho', 'es');
  for (const m of ['hormigon', 'vidrio', 'madera', 'yesoCarton', 'panelAcustico', 'vacio']) assert.match(html, new RegExp(`data-material="${m}"`));
  assert.equal((html.match(/data-material=/g) ?? []).length, 6);
  assert.match(html, /data-material="yesoCarton" aria-pressed="true">Placa yeso cartón</);
  assert.doesNotMatch(html, /ladrillo"/);
  assert.ok(html.includes(es.sala3d.notaMaterial));
  assert.equal((html.match(/data-elemento=/g) ?? []).length, 9);
  assert.match(html, /data-elemento="liso" aria-pressed="true">Liso</);
  assert.match(html, /data-elemento="ventanalCompleto" aria-pressed="false">Ventanal de muro a muro</);
  assert.match(html, /data-elemento="panelAcustico" aria-pressed="false">Paneles acústicos</);
  // El elemento sólo se dibuja, y se dice.
  assert.ok(html.includes(es.sala3d.notaElemento));
  assert.match(html, /<button type="button" class="wide" data-accion="materialEnTodos">/);
});

test('el muro de los parlantes cuelga un televisor; los otros, un cuadro (mismo valor guardado)', () => {
  assert.match(modeloSeccionMuros(base, 'frontal', 'es'), /data-elemento="televisorOCuadro" aria-pressed="false">Televisor</);
  assert.match(modeloSeccionMuros(base, 'posterior', 'es'), /data-elemento="televisorOCuadro" aria-pressed="false">Cuadro</);
  assert.match(modeloSeccionMuros(base, 'izquierdo', 'en'), /data-elemento="televisorOCuadro" aria-pressed="false">Picture</);
});

test('un ventanal dibujado sobre un muro que no es de vidrio ofrece usar el vidrio en el cálculo', () => {
  const e = conElemento(base, 'izquierdo', 'ventanalCompleto');
  const html = modeloSeccionMuros(e, 'izquierdo', 'es');
  assert.ok(html.includes(es.sala3d.pideVidrio({ material: es.config.materiales.yesoCarton })));
  assert.match(html, /<button type="button" class="wide" data-accion="usarVidrio">Usar vidrio en el cálculo<\/button>/);
  // Ya de vidrio: no lo vuelve a pedir.
  const vidrio = conCambios(e, { muroIzquierdo: 'vidrio' });
  assert.doesNotMatch(modeloSeccionMuros(vidrio, 'izquierdo', 'es'), /data-accion="usarVidrio"/);
});

test('el lado abierto no tiene elementos y ofrece usar la abertura en el cálculo', () => {
  const e = conCambios(base, { abiertaHacia: 'derecha' });
  const html = modeloSeccionMuros(e, 'derecho', 'es');
  assert.ok(html.includes(es.sala3d.muroAbierto));
  assert.doesNotMatch(html, /data-elemento=/);
  assert.match(html, /data-accion="usarAbertura">Usar la abertura en el cálculo</);
  // Con la abertura ya en el cálculo, no se vuelve a ofrecer; el material se sigue eligiendo.
  const abertura = conCambios(e, { muroDerecho: 'vacio' });
  const listo = modeloSeccionMuros(abertura, 'derecho', 'es');
  assert.doesNotMatch(listo, /data-accion="usarAbertura"/);
  assert.match(listo, /data-material="vacio" aria-pressed="true"/);
  // El otro lado sigue siendo un muro.
  assert.match(modeloSeccionMuros(e, 'izquierdo', 'es'), /data-elemento=/);
});

test('el piso: sus cuatro materiales, la alfombra encima (sólo dibujo) y la nota de cerámica', () => {
  const e = conCambios(base, { piso: 'maderaLaminado', alfombra: true });
  const html = modeloSeccionMuros(e, 'piso', 'es');
  assert.equal((html.match(/data-material=/g) ?? []).length, 4);
  assert.match(html, /data-material="maderaLaminado" aria-pressed="true">Madera laminado</);
  assert.match(html, /<p class="lab" id="lab-alfombra">Alfombra sobre el piso<\/p>/);
  assert.match(html, /data-alfombra="si" aria-pressed="true">Sí</);
  assert.match(html, /data-alfombra="no" aria-pressed="false">No</);
  assert.ok(html.includes(es.sala3d.notaAlfombra));
  assert.ok(html.includes(es.sala3d.notaCeramica));
  assert.doesNotMatch(html, /data-elemento=|data-accion="materialEnTodos"/);
  // Con el piso entero de alfombra, no hay alfombra encima que elegir.
  assert.doesNotMatch(modeloSeccionMuros(conCambios(e, { piso: 'alfombra' }), 'piso', 'es'), /data-alfombra=/);
});

test('el cielo: sus cuatro materiales y la nota de que no se dibuja', () => {
  const html = modeloSeccionMuros(base, 'techo', 'en');
  assert.equal((html.match(/data-material=/g) ?? []).length, 4);
  assert.ok(html.includes(en.sala3d.notaCielo));
  assert.doesNotMatch(html, /data-elemento=|data-alfombra=/);
});
