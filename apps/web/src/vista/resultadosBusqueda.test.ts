import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modeloListaResultados, modeloEstadoBusqueda, modeloPanelManual, modeloBuscando } from './resultadosBusqueda.ts';
import { construirParlanteWeb } from '../../../../packages/buscador/src/buscador.ts';
import { CATALOGO } from '../../../../packages/data/src/catalogo.ts';
import { es } from '../idioma/es.ts';
import { en } from '../idioma/en.ts';

test('modeloListaResultados: lista vacía devuelve string vacío, nunca un contenedor sin filas', () => {
  assert.equal(modeloListaResultados([], 'spk', 'es', false), '');
});

test('modeloListaResultados: una fila por equipo, con data-elegir-id = el id real', () => {
  const kef = CATALOGO.parlantes.find((p) => p.id === 'kef-ls50-meta')!;
  const html = modeloListaResultados([kef], 'spk', 'es', true);
  assert.ok(html.includes('data-elegir-id="kef-ls50-meta"'), html);
  assert.ok(html.includes('KEF'), html);
});

test('modeloListaResultados: ordenarPorRelevancia=false ordena alfabéticamente por marca (modo "explorar todo")', () => {
  const equipos = [...CATALOGO.parlantes].reverse(); // orden deliberadamente invertido
  const html = modeloListaResultados(equipos, 'spk', 'es', false);
  const primeraMarcaEnHtml = html.match(/ri-marca">([^<]+)</)![1];
  const marcasOrdenadas = [...new Set(CATALOGO.parlantes.map((p) => p.marca))].sort((a, b) => a.localeCompare(b));
  assert.equal(primeraMarcaEnHtml, marcasOrdenadas[0]);
});

test('modeloListaResultados: ordenarPorRelevancia=true NO reordena — respeta el ranking de Fuse.js', () => {
  const kef = CATALOGO.parlantes.find((p) => p.id === 'kef-ls50-meta')!;
  const wharfedale = CATALOGO.parlantes.find((p) => p.marca === 'Wharfedale')!;
  const html = modeloListaResultados([kef, wharfedale], 'spk', 'es', true);
  assert.ok(html.indexOf('kef-ls50-meta') < html.indexOf(wharfedale.id), 'debe conservar el orden dado, no alfabetizar');
});

test('modeloListaResultados: escapa caracteres HTML de marca/nombre (equipo web con datos no confiables)', () => {
  const equipoHostil = {
    id: 'web:parlante:x-y',
    marca: '<script>alert(1)</script>',
    nombre: 'Modelo "peligroso"',
    tipo: { es: 'Parlante', en: 'Speaker' },
    descripcion: { es: '', en: '' },
    sensibilidadDb: { valor: 88, fuente: { es: '', en: '' }, confianza: 'baja' as const },
    sensibilidadConvencion: null,
    impedanciaNominalOhm: 8,
    impedanciaMinOhm: null,
    impedanciaMaxOhm: null,
    anguloFaseGrados: null,
    potenciaRecMinW: null,
    potenciaRecMaxW: null,
    maxSplDb: null,
    chipsExtra: [],
    fuentes: [],
  };
  const html = modeloListaResultados([equipoHostil], 'spk', 'es', true);
  assert.ok(!html.includes('<script>'), html);
  assert.ok(html.includes('&lt;script&gt;'), html);
});

// Un solo buscador (pedido del dueño, 2026-12-27): ningún texto separa
// «catálogo» de «web» como dos lugares; lo hallado en internet entra en la
// misma lista, marcado como no revisado.
test('modeloListaResultados: sin mostrarNoEsta (default) no agrega el botón «Mi equipo no está en la lista»', () => {
  const kef = CATALOGO.parlantes.find((p) => p.id === 'kef-ls50-meta')!;
  const html = modeloListaResultados([kef], 'spk', 'es', true);
  assert.ok(!html.includes('buscar-no-esta'), html);
});

test('modeloListaResultados: con mostrarNoEsta, un solo botón que no habla de catálogo ni de web', () => {
  const kef = CATALOGO.parlantes.find((p) => p.id === 'kef-ls50-meta')!;
  const html = modeloListaResultados([kef], 'spk', 'es', true, true);
  assert.ok(html.includes('buscar-no-esta'), html);
  assert.ok(html.includes('Mi equipo no está en la lista'), html);
  assert.ok(!/web|catálogo/i.test(html.slice(html.indexOf('buscar-no-esta'))), html);
});

test('modeloListaResultados: el botón en inglés, sin mezclar idiomas', () => {
  const kef = CATALOGO.parlantes.find((p) => p.id === 'kef-ls50-meta')!;
  const html = modeloListaResultados([kef], 'spk', 'en', true, true);
  assert.ok(html.includes("My model isn't on the list"), html);
  assert.ok(!html.includes('Mi equipo'), html);
});

test('modeloListaResultados: lo hallado en internet entra en la misma lista, marcado como no revisado', () => {
  const kef = CATALOGO.parlantes.find((p) => p.id === 'kef-ls50-meta')!;
  const web = construirParlanteWeb('ProAc', 'Response DB3', { sensibilidadDb: 86, impedanciaNominalOhm: 8, impedanciaMinOhm: null, potenciaRecMinW: null, potenciaRecMaxW: null }, 'https://example.com/proac');
  const es = modeloListaResultados([web, kef], 'spk', 'es', true);
  assert.ok(es.indexOf(web.id) < es.indexOf('kef-ls50-meta'), 'lo hallado va primero');
  assert.equal((es.match(/ri-origen/g) ?? []).length, 1, 'sólo la fila de internet lleva la marca');
  assert.ok(es.includes('Hallado en internet · sin revisar'), es);
  const en = modeloListaResultados([web], 'spk', 'en', true);
  assert.ok(en.includes('Found online · not reviewed'), en);
});

test('modeloBuscando: mientras busca, un solo aviso que no separa catálogo de web, en los dos idiomas', () => {
  const es = modeloBuscando('es');
  assert.ok(es.includes('Buscando tu equipo…'), es);
  assert.ok(!/web|catálogo/i.test(es), es);
  const en = modeloBuscando('en');
  assert.ok(en.includes('Searching for your model…'), en);
  assert.ok(!/web|catalog/i.test(en), en);
});

test('modeloEstadoBusqueda: envuelve el texto ya redactado sin modificarlo', () => {
  assert.equal(modeloEstadoBusqueda('Buscando tu equipo…'), '<p class="resultado-estado">Buscando tu equipo…</p>');
});

test('modeloPanelManual: parlante NUNCA pide sensibilidad/impedancia a mano — esos números los entrega el buscador, no el usuario', () => {
  const html = modeloPanelManual('spk', 'es');
  assert.ok(!html.includes('<input'), 'un parlante sin resultado no debe mostrar ningún campo numérico');
  assert.ok(!html.includes('manual-sensibilidad'));
  assert.ok(!html.includes('manual-impedancia'));
  assert.ok(html.includes('manual-solicitar-alta'), 'la única acción disponible es avisar al sitio');
});
test('modeloPanelManual: amplificador tampoco pide potencia a mano', () => {
  const html = modeloPanelManual('amp', 'es');
  assert.ok(!html.includes('<input'));
  assert.ok(!html.includes('manual-potencia'));
  assert.ok(html.includes('manual-solicitar-alta'));
});
test('modeloPanelManual: streamer/dac no piden ningún campo numérico — sólo "usar sin datos" (el motor no exige ninguno para esta categoría)', () => {
  const streamer = modeloPanelManual('streamer', 'es');
  const dac = modeloPanelManual('dac', 'es');
  assert.ok(streamer.includes('manual-usar-sin-datos'));
  assert.ok(dac.includes('manual-usar-sin-datos'));
  assert.ok(!streamer.includes('<input'));
  assert.ok(!dac.includes('<input'));
});
test('modeloPanelManual sin «Avisar al sitio» (la sala 3D no tiene ese formulario): streamer/DAC conservan «usar sin datos»', () => {
  const spk = modeloPanelManual('spk', 'es', false);
  assert.ok(!spk.includes('manual-solicitar-alta'), spk);
  assert.ok(spk.includes('manual-intro'), 'queda un texto con lo que se puede hacer');
  const dac = modeloPanelManual('dac', 'es', false);
  assert.ok(dac.includes('manual-usar-sin-datos'));
  assert.ok(!dac.includes('manual-solicitar-alta'));
});
test('modeloPanelManual sin «Avisar al sitio»: el texto de parlante y amplificador NUNCA promete avisar al sitio — no hay botón para hacerlo', () => {
  for (const k of ['spk', 'amp'] as const) {
    const textoEs = modeloPanelManual(k, 'es', false);
    const textoEn = modeloPanelManual(k, 'en', false);
    assert.ok(!/avis/i.test(textoEs), `promete avisar sin botón: ${textoEs}`);
    assert.ok(!/let the site know/i.test(textoEn), `promises to notify without a button: ${textoEn}`);
    // Y no repite el aviso de la línea de estado («no se pudieron obtener…»):
    // el estado dice qué pasó; este texto, qué se puede hacer.
    assert.ok(!/no se pudieron obtener/i.test(textoEs), textoEs);
  }
});
test('el aviso «no disponible» no promete ingresar datos a mano: parlante y amplificador nunca piden números', () => {
  assert.ok(!/a mano/i.test(es.config.buscarEstadoNoDisponible), es.config.buscarEstadoNoDisponible);
  assert.ok(!/by hand/i.test(en.config.buscarEstadoNoDisponible), en.config.buscarEstadoNoDisponible);
});

test('modeloListaResultados con etiquetas: cada fila lleva las suyas, con su tono; sin etiquetas, nada', () => {
  const kef = CATALOGO.parlantes.find((p) => p.id === 'kef-ls50-meta')!;
  const conEtiquetas = modeloListaResultados([kef], 'spk', 'es', true, false, () => [
    { texto: 'Potencia con margen', tono: 'ok' },
    { texto: 'Acople <sin> datos', tono: 'sin-datos' },
  ]);
  assert.ok(conEtiquetas.includes('<span class="ri-etiqueta tono-ok">Potencia con margen</span>'), conEtiquetas);
  assert.ok(conEtiquetas.includes('<span class="ri-etiqueta tono-sin-datos">Acople &lt;sin&gt; datos</span>'), 'el texto se escapa');
  assert.ok(!modeloListaResultados([kef], 'spk', 'es', true).includes('ri-etiqueta'));
});

test('modeloPanelManual en inglés: textos en inglés, sin mezclar idiomas, sin campos numéricos', () => {
  const html = modeloPanelManual('spk', 'en');
  assert.ok(html.includes("couldn't be retrieved automatically"));
  assert.ok(!html.includes('automáticamente'));
  assert.ok(!html.includes('<input'));
});
