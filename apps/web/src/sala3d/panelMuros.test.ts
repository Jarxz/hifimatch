import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modeloSeccionMuros } from './panelMuros.ts';
import { estadoPorDefecto, conCambios, conCubierta, conElementoAgregado } from './estadoConfigurador.ts';
import type { EstadoConfigurador } from './estadoConfigurador.ts';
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

test('un muro ofrece los seis materiales del motor (sin ladrillo, y se dice por qué), lo que lo cubre entero y qué agregar', () => {
  const html = modeloSeccionMuros(base, 'derecho', 'es');
  for (const m of ['hormigon', 'vidrio', 'madera', 'yesoCarton', 'panelAcustico', 'vacio']) assert.match(html, new RegExp(`data-material="${m}"`));
  assert.equal((html.match(/data-material=/g) ?? []).length, 6);
  assert.match(html, /data-material="yesoCarton" aria-pressed="true">Placa yeso cartón</);
  assert.doesNotMatch(html, /ladrillo"/);
  assert.ok(html.includes(es.sala3d.notaMaterial));
  assert.match(html, /<p class="lab" id="lab-cubierta">Todo el muro<\/p>/);
  assert.equal((html.match(/data-cubierta=/g) ?? []).length, 4);
  assert.match(html, /data-cubierta="liso" aria-pressed="true">Liso</);
  assert.match(html, /data-cubierta="ventanalCompleto" aria-pressed="false">Ventanal de muro a muro</);
  assert.match(html, /data-cubierta="cortina" aria-pressed="false">Cortina</);
  // Agregar es una acción, no una opción marcada.
  assert.match(html, /<p class="lab" id="lab-agregar">Agregar al muro<\/p><div class="seg tres" role="group" aria-labelledby="lab-agregar">/);
  for (const [tipo, texto] of [['ventana', 'Ventana'], ['puerta', 'Puerta'], ['panel', 'Panel acústico'], ['televisor', 'Televisor'], ['cuadro', 'Cuadro'], ['librero', 'Librero']]) {
    assert.match(html, new RegExp(`<button type="button" data-agregar="${tipo}"><span aria-hidden="true">\\+ </span>${texto}</button>`));
  }
  assert.doesNotMatch(html, /data-agregar="[a-z]+" aria-pressed/);
  assert.doesNotMatch(html, /data-elemento=/);
  // Sin nada agregado, se dice; y el elemento sólo se dibuja, y se dice.
  assert.ok(html.includes(es.sala3d.sinElementos));
  assert.ok(html.includes(es.sala3d.notaElemento));
  assert.match(html, /<button type="button" class="wide" data-accion="materialEnTodos">/);
});

function agregar(e: EstadoConfigurador, muro: 'izquierdo' | 'derecho' | 'frontal' | 'posterior', tipo: string): EstadoConfigurador {
  const r = conElementoAgregado(e, muro, tipo);
  assert.ok(r, tipo);
  return r.e;
}

test('lo que hay en el muro: una fila por elemento, numerados si se repiten, con su distancia y su altura editables y «Quitar»', () => {
  let e = agregar(base, 'frontal', 'ventana');
  e = agregar(e, 'frontal', 'ventana');
  e = agregar(e, 'frontal', 'puerta');
  e = agregar(e, 'izquierdo', 'cuadro');
  const html = modeloSeccionMuros(e, 'frontal', 'es');
  assert.match(html, /<p class="lab" id="lab-en-muro">En este muro<\/p>/);
  assert.match(html, /<table class="mt el"><caption class="oculto">[^<]+<\/caption>/);
  assert.match(html, /<th scope="col">Izq\.<\/th><th scope="col">Altura<\/th>/);
  assert.match(html, /data-elegir-elemento="e1" aria-pressed="false" aria-label="Elegir: Ventana 1">Ventana 1</);
  assert.match(html, /data-elegir-elemento="e2" aria-pressed="false" aria-label="Elegir: Ventana 2">Ventana 2</);
  assert.match(html, /data-elegir-elemento="e3" aria-pressed="false" aria-label="Elegir: Puerta">Puerta</);
  assert.doesNotMatch(html, /data-elegir-elemento="e4"/, 'el cuadro está en otro muro');
  // La primera ventana iba al centro del muro de 3,6 m (1,80); la segunda la corrió lo justo para caber.
  assert.match(html, /<input type="text" inputmode="decimal" id="el-e1-desde" data-el="e1" data-el-eje="desde" value="1,75" aria-label="Ventana 1: distancia al muro izquierdo, en metros">/);
  assert.match(html, /<input type="text" inputmode="decimal" id="el-e1-altura" data-el="e1" data-el-eje="altura" value="1,50" aria-label="Ventana 1: altura del centro sobre el piso, en metros">/);
  // La puerta va en el piso: su altura no se escribe.
  assert.doesNotMatch(html, /id="el-e3-altura"/);
  assert.match(html, /<span class="mt-v">Piso<\/span>/);
  assert.match(html, /<button type="button" class="quitar" data-quitar-elemento="e3" aria-label="Quitar: Puerta">Quitar<\/button>/);
  assert.ok(html.includes(es.sala3d.notaElementos));
  assert.ok(!html.includes(es.sala3d.sinElementos));
  // En los laterales, la distancia es al muro de los parlantes.
  const izq = modeloSeccionMuros(e, 'izquierdo', 'es');
  assert.match(izq, /<th scope="col">Parlantes<\/th>/);
  assert.match(izq, /aria-label="Cuadro: distancia al muro de los parlantes, en metros"/);
  // En inglés.
  assert.match(modeloSeccionMuros(e, 'frontal', 'en'), />Window 1</);
});

test('el elemento elegido queda marcado; si no cabe otro, se avisa', () => {
  const e = agregar(base, 'derecho', 'librero');
  const elegido = modeloSeccionMuros(e, 'derecho', 'es', { elementoElegido: 'e1' });
  assert.match(elegido, /data-elegir-elemento="e1" aria-pressed="true"/);
  const aviso = modeloSeccionMuros(e, 'derecho', 'es', { noCabe: { muro: 'derecho', tipo: 'librero' } });
  assert.ok(aviso.includes(es.sala3d.noCabe({ tipo: es.sala3d.tiposElemento.librero })));
  assert.match(aviso, /<p class="aviso" role="status">/);
  // El aviso es del muro donde no cupo.
  assert.ok(!modeloSeccionMuros(e, 'izquierdo', 'es', { noCabe: { muro: 'derecho', tipo: 'librero' } }).includes('No hay lugar'));
});

test('un ventanal dibujado sobre un muro que no es de vidrio ofrece usar el vidrio en el cálculo', () => {
  const e = conCubierta(base, 'izquierdo', 'ventanalCompleto');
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
  assert.doesNotMatch(html, /data-agregar=|data-cubierta=/);
  assert.match(html, /data-accion="usarAbertura">Usar la abertura en el cálculo</);
  // Con la abertura ya en el cálculo, no se vuelve a ofrecer; el material se sigue eligiendo.
  const abertura = conCambios(e, { muroDerecho: 'vacio' });
  const listo = modeloSeccionMuros(abertura, 'derecho', 'es');
  assert.doesNotMatch(listo, /data-accion="usarAbertura"/);
  assert.match(listo, /data-material="vacio" aria-pressed="true"/);
  // El otro lado sigue siendo un muro.
  assert.match(modeloSeccionMuros(e, 'izquierdo', 'es'), /data-agregar=/);
  // Un muro con «vacío» en el cálculo tampoco se dibuja: no hay dónde poner nada.
  assert.doesNotMatch(modeloSeccionMuros(conCambios(base, { muroIzquierdo: 'vacio' }), 'izquierdo', 'es'), /data-agregar=/);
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
  assert.doesNotMatch(html, /data-agregar=|data-cubierta=|data-accion="materialEnTodos"/);
  // Con el piso entero de alfombra, no hay alfombra encima que elegir.
  assert.doesNotMatch(modeloSeccionMuros(conCambios(e, { piso: 'alfombra' }), 'piso', 'es'), /data-alfombra=/);
});

test('el cielo: sus cuatro materiales y la nota de que no se dibuja', () => {
  const html = modeloSeccionMuros(base, 'techo', 'en');
  assert.equal((html.match(/data-material=/g) ?? []).length, 4);
  assert.ok(html.includes(en.sala3d.notaCielo));
  assert.doesNotMatch(html, /data-agregar=|data-cubierta=|data-alfombra=/);
});
