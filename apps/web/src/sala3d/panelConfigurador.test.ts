import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SECCIONES,
  seccionCompleta,
  modeloChips,
  etiquetasAmplificador,
  modeloEquipoActual,
  modeloSeccionEquipo,
  modeloSeccionSala,
  textoCruce,
  textoMedida,
  fraseResultado,
  resolverEquipo,
  modeloSeccionSub,
  visualDelConfigurador,
  textoAnuncioFrase,
  textoEstadoResultados,
  modeloTituloSeccion,
} from './panelConfigurador.ts';
import { huellasDe, seMontan } from './huellas.ts';
import type { CruceEjes } from './geometriaSala3d.ts';
import { estadoPorDefecto, conCambios, salaDe, disposicionDe } from './estadoConfigurador.ts';
import { CATALOGO } from '../../../../packages/data/src/catalogo.ts';
import { evaluarPotencia } from '../../../../packages/engine/src/potencia.ts';
import { evaluarCarga } from '../../../../packages/engine/src/carga.ts';
import { evaluarAmortiguamiento } from '../../../../packages/engine/src/amortiguamiento.ts';
import { calcularVeredicto } from '../../../../packages/engine/src/veredicto.ts';
import { construirFuenteWeb, construirParlanteWeb } from '../../../../packages/buscador/src/buscador.ts';
import { parlanteDelCatalogo, amplificadorDelCatalogo } from '../datos/adaptadores.ts';
import { registrarEquipo } from '../datos/registroEquipos.ts';
import { tituloYSubtextoVeredicto } from '../vista/resultado.ts';
import { textosDe } from '../idioma/idioma.ts';

const es = textosDe('es');
const en = textosDe('en');
const spk = CATALOGO.parlantes.find((p) => !p.id.startsWith('generico-'))!;
const amp = CATALOGO.amplificadores.find((a) => !a.id.startsWith('generico-'))!;

const EN_EL_ASIENTO: CruceEjes = { tipo: 'enElAsiento', distanciaM: 0 };

test('las secciones van en el orden de la maqueta, con el subwoofer después del streamer', () => {
  assert.deepEqual(SECCIONES, ['spk', 'amp', 'dac', 'streamer', 'sub', 'sala', 'muros', 'medidas', 'sonido', 'numeros']);
});

test('una sección de equipo está completa cuando hay equipo; las de la sala nunca llevan la marca', () => {
  const e = conCambios(estadoPorDefecto(), { spk: spk.id });
  assert.equal(seccionCompleta(e, 'spk'), true);
  assert.equal(seccionCompleta(e, 'amp'), false);
  for (const s of ['sala', 'muros', 'medidas', 'sonido', 'numeros'] as const) assert.equal(seccionCompleta(e, s), false);
});

test('la sección Subwoofer lleva la marca con uno o dos', () => {
  assert.equal(seccionCompleta(estadoPorDefecto(), 'sub'), false);
  assert.equal(seccionCompleta(conCambios(estadoPorDefecto(), { subwoofers: 'uno' }), 'sub'), true);
  assert.equal(seccionCompleta(conCambios(estadoPorDefecto(), { subwoofers: 'dos' }), 'sub'), true);
  assert.match(modeloChips(conCambios(estadoPorDefecto(), { subwoofers: 'uno' }), 'spk', 'es'), /class="chip on" data-seccion="sub" aria-pressed="false">Subwoofer</);
});

test('Subwoofer: Ninguno, Uno o Dos iguales; con uno, el tamaño; con dos, también dónde van; y dice que por ahora sólo se dibuja', () => {
  const ninguno = modeloSeccionSub(estadoPorDefecto(), 'es');
  assert.equal((ninguno.match(/data-campo="subwoofers"/g) ?? []).length, 3);
  assert.match(ninguno, /data-campo="subwoofers" data-valor="ninguno" aria-pressed="true">Ninguno</);
  assert.match(ninguno, /data-valor="dos" aria-pressed="false">Dos iguales</);
  assert.doesNotMatch(ninguno, /data-campo="tamanoSubwoofer"|data-campo="ubicacionSubwoofers"/);
  assert.ok(ninguno.includes(es.sala3d.notaSub));
  const uno = modeloSeccionSub(conCambios(estadoPorDefecto(), { subwoofers: 'uno' }), 'es');
  assert.match(uno, /data-campo="tamanoSubwoofer" data-valor="chico" aria-pressed="true">Compacto</);
  assert.match(uno, /data-valor="grande" aria-pressed="false">Grande</);
  assert.doesNotMatch(uno, /data-campo="ubicacionSubwoofers"/);
  const dos = modeloSeccionSub(conCambios(estadoPorDefecto(), { subwoofers: 'dos' }), 'es');
  assert.match(dos, /data-campo="ubicacionSubwoofers" data-valor="lados" aria-pressed="true">Uno a cada lado</);
  assert.match(dos, /data-valor="opuestos" aria-pressed="false">Esquinas opuestas</);
  assert.ok(dos.includes(es.sala3d.notaSubUbicacion));
  const dosEn = modeloSeccionSub(conCambios(estadoPorDefecto(), { subwoofers: 'dos' }), 'en');
  assert.match(dosEn, />One on each side</);
  assert.match(dosEn, />Two, identical</);
  assert.ok(dosEn.includes(en.sala3d.notaSub));
  // Sólo dibujo: ni nombre de modelo ni buscador (la búsqueda no tiene subwoofers todavía).
  assert.doesNotMatch(dos, /id="q"/);
});

test('los chips marcan la sección abierta con aria-pressed y la completa con la clase on', () => {
  const e = conCambios(estadoPorDefecto(), { spk: spk.id });
  const html = modeloChips(e, 'amp', 'es');
  assert.match(html, /<button type="button" class="chip on" data-seccion="spk" aria-pressed="false">Parlantes<span class="oculto"> · elegido<\/span><\/button>/);
  assert.match(html, /<button type="button" class="chip" data-seccion="amp" aria-pressed="true">Amplificador<\/button>/);
  assert.match(html, /data-seccion="sala" aria-pressed="false">Mi sala</);
  assert.match(html, /data-seccion="muros" aria-pressed="false">Muros</);
  assert.match(html, /data-seccion="medidas" aria-pressed="false">Medidas</);
  assert.match(html, /data-seccion="sonido" aria-pressed="false">Ver el sonido</);
  assert.match(html, /data-seccion="numeros" aria-pressed="false">Los números</);
  assert.match(html, /data-seccion="sub" aria-pressed="false">Subwoofer</);
  assert.equal((html.match(/<button /g) ?? []).length, 10);
  assert.match(modeloChips(e, 'sala', 'en'), /data-seccion="sala" aria-pressed="true">My room</);
  assert.match(modeloChips(e, 'sonido', 'en'), /data-seccion="sonido" aria-pressed="true">See the sound</);
});

test('sin parlantes, un amplificador no lleva etiquetas', () => {
  const e = estadoPorDefecto();
  assert.deepEqual(etiquetasAmplificador(null, amp, disposicionDe(e), salaDe(e), e.lvl, 'es'), []);
});

test('la etiqueta de potencia y la de acople repiten lo que calcula el motor, para cada amplificador', () => {
  const e = conCambios(estadoPorDefecto(), { lvl: 'alto' });
  const sala = salaDe(e);
  const d = disposicionDe(e);
  const parlanteM = parlanteDelCatalogo(spk, 'es');
  const vistos = new Set<string>();
  for (const a of CATALOGO.amplificadores) {
    const ampM = amplificadorDelCatalogo(a, 'es');
    const pot = evaluarPotencia(parlanteM, ampM, d.distanciaEscuchaIzqM, d.distanciaEscuchaDerM, 'alto', Math.max(sala.anchoM, sala.largoM, sala.altoM)).severidad;
    const conDato = [evaluarCarga(parlanteM, ampM).severidad, evaluarAmortiguamiento(parlanteM, ampM).severidad].filter((s) => s !== 'sin-datos');
    const orden = { ok: 0, warn: 1, alert: 2 } as const;
    const acople = conDato.length === 0 ? 'sin-datos' : conDato.reduce((x, y) => (orden[y as 'ok'] > orden[x as 'ok'] ? y : x));
    const textoAcople = acople === 'sin-datos' ? es.sala3d.ampAcopleSinDatos : es.sala3d.ampAcople[acople as 'ok'];
    assert.deepEqual(etiquetasAmplificador(spk, a, d, sala, 'alto', 'es'), [
      { texto: es.sala3d.ampPotencia[pot], tono: pot },
      { texto: textoAcople, tono: acople },
    ]);
    vistos.add(pot);
  }
  // El catálogo trae amplificadores con margen y sin margen para este parlante.
  assert.ok(vistos.size >= 2, `se esperaban al menos dos severidades distintas, hubo ${[...vistos].join(', ')}`);
});

test('el equipo elegido muestra su nombre (ya trae la marca), sus datos y el botón para quitarlo', () => {
  const html = modeloEquipoActual('spk', spk, 'es');
  assert.match(html, /^<div class="cur">/);
  assert.ok(html.includes(`<b>${spk.nombre.replace(/&/g, '&amp;')}</b>`));
  assert.match(html, /<button type="button" class="quitar" data-quitar="spk">Quitar<\/button>/);
  assert.doesNotMatch(html, /Fuente/);
  assert.equal(modeloEquipoActual('spk', null, 'es'), '');
});

test('un equipo hallado en internet avisa que nadie lo revisó y muestra su fuente con un enlace seguro', () => {
  const web = construirFuenteWeb('dac', 'Marca', 'Modelo 1', { salidaV: 2, impedanciaSalidaOhm: 100 }, 'https://ejemplo.com/ficha?a=1&b=2');
  const html = modeloEquipoActual('dac', web, 'es');
  assert.ok(html.includes(es.config.notaNoCurado));
  assert.match(html, /<span class="fuente-web">Fuente: <a href="https:\/\/ejemplo\.com\/ficha\?a=1&amp;b=2" target="_blank" rel="noopener noreferrer">ejemplo\.com<\/a><\/span>/);
  // El buscador ya limpia los nombres, pero el panel escapa igual lo que viene de afuera.
  assert.ok(modeloEquipoActual('dac', { ...web, nombre: 'Marca<x> Modelo 1' }, 'es').includes('<b>Marca&lt;x&gt; Modelo 1</b>'));
  // Sin URL (ficha manual) o con un esquema que no es web, no hay enlace.
  const manual = construirFuenteWeb('dac', 'Marca', 'Modelo 2', { salidaV: null, impedanciaSalidaOhm: null }, null);
  assert.doesNotMatch(modeloEquipoActual('dac', manual, 'es'), /<a /);
  const raro = { ...web, fuentes: ['javascript:alert(1)'] };
  assert.doesNotMatch(modeloEquipoActual('dac', raro, 'es'), /<a /);
});

test('la sección de un equipo trae el buscador; el texto de ayuda cambia si ya hay uno elegido', () => {
  const vacio = modeloSeccionEquipo('amp', null, 'es');
  assert.match(vacio, /<input id="q" type="search" autocomplete="off" spellcheck="false" aria-label="Buscar amplificador por marca o modelo" placeholder="Escribe marca o modelo">/);
  // La lista no se anuncia entera en cada tecla: el aviso corto va aparte (`#res-estado`, sala3d.html).
  assert.match(vacio, /<div id="res"><\/div>/);
  assert.doesNotMatch(vacio, /aria-live/);
  assert.doesNotMatch(vacio, /class="cur"/);
  const lleno = modeloSeccionEquipo('amp', amp, 'en');
  assert.match(lleno, /class="cur"/);
  assert.match(lleno, /placeholder="Change to another model"/);
  // DAC y streamer avisan que son opcionales; parlantes y amplificador, no.
  assert.ok(modeloSeccionEquipo('dac', null, 'es').includes(es.sala3d.notaOpcional));
  assert.ok(!vacio.includes(es.sala3d.notaOpcional));
});

test('Mi sala: deslizadores con sus límites y valor, y grupos de botones con el elegido marcado', () => {
  const e = conCambios(estadoPorDefecto(), { W: 3.6, H: 2.45, abiertaHacia: 'cerrada' });
  const html = modeloSeccionSala(e, false, 'es', EN_EL_ASIENTO);
  // El deslizador se nombra sólo con su rótulo y dice su valor con la unidad (lectores de pantalla).
  assert.match(html, /<label class="row" for="r-W"><span id="l-W">Frente<\/span><input type="range" id="r-W" data-campo="W" min="2.5" max="7" step="0.1" value="3.6" aria-labelledby="l-W" aria-valuetext="3,6 m"><output id="o-W" for="r-W">3,6 m<\/output><\/label>/);
  assert.match(html, /id="r-H" data-campo="H" min="2.2" max="3.5" step="0.05" value="2.45" aria-labelledby="l-H" aria-valuetext="2,45 m"><output id="o-H" for="r-H">2,45 m<\/output>/);
  assert.match(html, /data-campo="abiertaHacia" data-valor="cerrada" aria-pressed="true"/);
  assert.match(html, /data-campo="abiertaHacia" data-valor="izquierda" aria-pressed="false" aria-label="Abierta hacia la izquierda">Izq\.</);
  // Cerrada: sin deslizador de zona abierta.
  assert.doesNotMatch(html, /r-tamanoAperturaM/);
  assert.match(html, /data-campo="lvl" data-valor="mod" aria-pressed="true">Moderado</);
  assert.match(html, /data-campo="genero" data-valor="jazzvocal" aria-pressed="true">Jazz\/Vocal</);
  assert.match(html, /data-campo="apoyoParlantes" data-valor="atril" aria-pressed="true">En atriles</);
  assert.match(html, /data-campo="asiento" data-valor="sillon" aria-pressed="true">Sillón</);
  // Cada grupo se nombra por su rótulo (lectores de pantalla).
  assert.match(html, /<p class="lab" id="lab-asiento">Asiento<\/p><div class="seg dos" role="group" aria-labelledby="lab-asiento">/);
  assert.ok(html.includes(es.sala3d.notaMover));
  assert.ok(modeloSeccionSala(e, true, 'es', EN_EL_ASIENTO).includes(es.sala3d.notaMoverLibre));
});

test('Mi sala con un parlante de columna (lo dice su ficha): sin atriles ni mueble, y lo explica', () => {
  const sopra = CATALOGO.parlantes.find((p) => p.id === 'focal-sopra-n2')!;
  assert.equal(sopra.forma, 'columna');
  const html = modeloSeccionSala(estadoPorDefecto(), false, 'es', EN_EL_ASIENTO, sopra);
  assert.doesNotMatch(html, /data-campo="apoyoParlantes"/);
  assert.doesNotMatch(html, /data-campo="formaParlante"/, 'la ficha ya lo dice: no se pregunta');
  assert.ok(html.includes(`<p class="note">${es.sala3d.apoyoColumna}</p>`), html);
  assert.ok(modeloSeccionSala(estadoPorDefecto(), false, 'en', EN_EL_ASIENTO, sopra).includes(en.sala3d.apoyoColumna));
});

test('Mi sala con un parlante de estante (lo dice su ficha): atriles o mueble, sin preguntar el tipo', () => {
  const kef = CATALOGO.parlantes.find((p) => p.id === 'kef-ls50-meta')!;
  assert.equal(kef.forma, 'atril');
  const html = modeloSeccionSala(estadoPorDefecto(), false, 'es', EN_EL_ASIENTO, kef);
  assert.match(html, /data-campo="apoyoParlantes" data-valor="mueble" aria-pressed="false">Sobre el mueble</);
  assert.doesNotMatch(html, /data-campo="formaParlante"/);
  assert.ok(!html.includes(es.sala3d.apoyoColumna));
});

test('Mi sala con un parlante cuya ficha no dice la forma (hallado en internet): pregunta el tipo; de columna, sin atriles ni mueble', () => {
  const web = construirParlanteWeb('ProAc', 'Response DB3', { sensibilidadDb: 86, impedanciaNominalOhm: 8, impedanciaMinOhm: null, potenciaRecMinW: null, potenciaRecMaxW: null }, 'https://example.com/proac');
  assert.equal(web.forma, undefined);
  const html = modeloSeccionSala(estadoPorDefecto(), false, 'es', EN_EL_ASIENTO, web);
  assert.match(html, /<p class="lab" id="lab-formaParlante">Tipo de parlante<\/p><div class="seg dos" role="group" aria-labelledby="lab-formaParlante">/);
  assert.match(html, /data-campo="formaParlante" data-valor="atril" aria-pressed="true">De estante</);
  assert.match(html, /data-campo="formaParlante" data-valor="columna" aria-pressed="false">De columna</);
  assert.ok(html.includes(es.sala3d.notaFormaParlante));
  assert.match(html, /data-campo="apoyoParlantes"/, 'de estante: sigue la elección de atriles o mueble');
  const columna = modeloSeccionSala(conCambios(estadoPorDefecto(), { formaParlante: 'columna' }), false, 'es', EN_EL_ASIENTO, web);
  assert.match(columna, /data-campo="formaParlante" data-valor="columna" aria-pressed="true"/);
  assert.doesNotMatch(columna, /data-campo="apoyoParlantes"/);
  assert.ok(columna.includes(es.sala3d.apoyoColumna));
});

test('Mi sala sin parlante elegido: atriles o mueble, sin preguntar el tipo', () => {
  const html = modeloSeccionSala(estadoPorDefecto(), false, 'es', EN_EL_ASIENTO, null);
  assert.match(html, /data-campo="apoyoParlantes"/);
  assert.doesNotMatch(html, /data-campo="formaParlante"/);
});

test('Mi sala ya no elige el piso: los materiales de muros, piso y cielo viven en Muros', () => {
  const html = modeloSeccionSala(estadoPorDefecto(), false, 'es', EN_EL_ASIENTO);
  assert.doesNotMatch(html, /data-campo="piso"/);
  assert.ok(html.includes(es.sala3d.notaMateriales));
});

test('Mi sala abierta: aparece la zona abierta con su aviso de que sólo se dibuja', () => {
  const e = conCambios(estadoPorDefecto(), { abiertaHacia: 'atras', tamanoAperturaM: 2.5 });
  const html = modeloSeccionSala(e, false, 'en', EN_EL_ASIENTO);
  assert.match(html, /<label class="row" for="r-tamanoAperturaM"><span id="l-tamanoAperturaM">Open area<\/span><input type="range" id="r-tamanoAperturaM" data-campo="tamanoAperturaM" min="1" max="6" step="0.1" value="2.5" aria-labelledby="l-tamanoAperturaM" aria-valuetext="2.5 m"><output id="o-tamanoAperturaM" for="r-tamanoAperturaM">2.5 m<\/output>/);
  assert.ok(html.includes(en.sala3d.zonaAbiertaNota));
});

test('el giro de los parlantes: al asiento por defecto; con ángulo fijo, un deslizador en grados', () => {
  const alAsiento = modeloSeccionSala(estadoPorDefecto(), false, 'es', EN_EL_ASIENTO);
  assert.match(alAsiento, /<p class="lab" id="lab-giroParlantes">Los parlantes apuntan<\/p><div class="seg dos" role="group" aria-labelledby="lab-giroParlantes">/);
  assert.match(alAsiento, /data-campo="giroParlantes" data-valor="asiento" aria-pressed="true">Al asiento</);
  assert.match(alAsiento, /data-campo="giroParlantes" data-valor="fijo" aria-pressed="false">Ángulo fijo</);
  assert.doesNotMatch(alAsiento, /r-giroParlantesGrados/);
  // Dónde se cruzan los ejes, con un id propio: se actualiza solo al arrastrar.
  assert.ok(alAsiento.includes(`<p class="note" id="cruce-ejes">${es.sala3d.cruce.enElAsiento}</p>`));
  // El giro no cambia el cálculo, y se dice.
  assert.ok(alAsiento.includes(es.sala3d.notaGiro));

  const fijo = conCambios(estadoPorDefecto(), { giroParlantes: 'fijo', giroParlantesGrados: 12 });
  const html = modeloSeccionSala(fijo, false, 'es', { tipo: 'delante', distanciaM: 0.4 });
  assert.match(html, /<label class="row" for="r-giroParlantesGrados"><span id="l-giroParlantesGrados">Giro<\/span><input type="range" id="r-giroParlantesGrados" data-campo="giroParlantesGrados" min="0" max="45" step="1" value="12" aria-labelledby="l-giroParlantesGrados" aria-valuetext="12°"><output id="o-giroParlantesGrados" for="r-giroParlantesGrados">12°<\/output><\/label>/);
  assert.ok(html.includes('Los ejes de los parlantes se cruzan 0,40 m delante del asiento.'));
});

test('textoCruce dice dónde se cruzan los ejes, en el idioma de la página', () => {
  assert.equal(textoCruce({ tipo: 'detras', distanciaM: 1.234 }, 'es'), 'Los ejes de los parlantes se cruzan 1,23 m detrás del asiento.');
  assert.equal(textoCruce({ tipo: 'delante', distanciaM: 0.5 }, 'en'), 'The speaker axes cross 0.50 m in front of the seat.');
  assert.equal(textoCruce({ tipo: 'noSeCruzan', distanciaM: 0 }, 'es'), es.sala3d.cruce.noSeCruzan);
  assert.equal(textoCruce(EN_EL_ASIENTO, 'en'), en.sala3d.cruce.enElAsiento);
});

test('textoMedida: metros para las medidas, grados para el giro', () => {
  assert.equal(textoMedida('W', 3.6, 'es'), '3,6 m');
  assert.equal(textoMedida('giroParlantesGrados', 7, 'en'), '7°');
});

test('textoAnuncioFrase: la frase que se ve, en una sola oración para lectores de pantalla', () => {
  assert.equal(textoAnuncioFrase({ titulo: 'Buena pareja, con potencia de sobra', subtitulo: 'Revisa la sala.' }), 'Buena pareja, con potencia de sobra. Revisa la sala.');
  // Sin punto doble, ni un punto después de una pregunta o de puntos suspensivos.
  assert.equal(textoAnuncioFrase({ titulo: 'Falta el amplificador.', subtitulo: 'Elige uno.' }), 'Falta el amplificador. Elige uno.');
  assert.equal(textoAnuncioFrase({ titulo: '¿Y el amplificador?', subtitulo: 'Elige uno.' }), '¿Y el amplificador? Elige uno.');
  assert.equal(textoAnuncioFrase({ titulo: 'Cargando tu sala…', subtitulo: 'Un momento.' }), 'Cargando tu sala… Un momento.');
  assert.equal(textoAnuncioFrase({ titulo: ' Sólo el título ', subtitulo: '' }), 'Sólo el título');
  assert.equal(textoAnuncioFrase({ titulo: '', subtitulo: '' }), '');
  // Con las frases del configurador: el título y después el detalle, enteros.
  for (const idioma of ['es', 'en'] as const) {
    const f = fraseResultado({ spk: true, amp: false }, null, idioma);
    const a = textoAnuncioFrase(f);
    assert.ok(a.startsWith(f.titulo.replace(/\.$/, '')) && a.endsWith(f.subtitulo), a);
  }
});

test('textoEstadoResultados: cuántos equipos hay en la lista y lo que dice la búsqueda, en una línea', () => {
  assert.equal(textoEstadoResultados(3, '', 'es'), '3 equipos en la lista');
  assert.equal(textoEstadoResultados(1, '', 'es'), '1 equipo en la lista');
  assert.equal(textoEstadoResultados(1, '', 'en'), '1 model in the list');
  assert.equal(textoEstadoResultados(12, '', 'en'), '12 models in the list');
  assert.equal(textoEstadoResultados(0, es.config.buscarEstadoBuscando, 'es'), es.config.buscarEstadoBuscando);
  assert.equal(textoEstadoResultados(2, es.config.buscarEstadoBuscando, 'es'), `2 equipos en la lista. ${es.config.buscarEstadoBuscando}`);
  assert.equal(textoEstadoResultados(0, '', 'es'), '');
});

test('modeloTituloSeccion: cada sección empieza con su título, oculto en pantalla, el mismo de su botón', () => {
  assert.equal(modeloTituloSeccion('amp', 'es'), `<h2 class="oculto">${es.config.amplificador}</h2>`);
  assert.equal(modeloTituloSeccion('numeros', 'en'), `<h2 class="oculto">${en.sala3d.seccionNumeros}</h2>`);
  for (const idioma of ['es', 'en'] as const) {
    for (const s of SECCIONES) {
      const nombre = modeloTituloSeccion(s, idioma).replace(/^<h2 class="oculto">|<\/h2>$/g, '');
      assert.ok(modeloChips(estadoPorDefecto(), s, idioma).includes(`data-seccion="${s}" aria-pressed="true">${nombre}`), `${idioma} ${s}`);
    }
  }
});

test('«Ubicar todo por mí» aparece sólo cuando algo se movió a mano', () => {
  const quieto = modeloSeccionSala(estadoPorDefecto(), false, 'es', EN_EL_ASIENTO);
  assert.doesNotMatch(quieto, /data-accion="ubicarTodo"/);
  const movido = { ...estadoPorDefecto(), posiciones: { asiento: { x: 1.6, y: 3 } } };
  const html = modeloSeccionSala(movido, true, 'es', EN_EL_ASIENTO);
  assert.match(html, /<button type="button" class="wide" data-accion="ubicarTodo">Ubicar todo por mí<\/button>/);
  assert.ok(html.includes(es.sala3d.notaUbicar));
});

test('la frase: lo que falta mientras no hay parlantes y amplificador; después, el veredicto del motor', () => {
  assert.deepEqual(fraseResultado({ spk: false, amp: false }, null, 'es'), { titulo: es.sala3d.fraseSinEquipos, subtitulo: es.sala3d.fraseSinEquiposSub, tono: null });
  assert.deepEqual(fraseResultado({ spk: true, amp: false }, null, 'es'), { titulo: es.sala3d.fraseFaltaAmp, subtitulo: es.sala3d.fraseFaltaSub, tono: null });
  assert.deepEqual(fraseResultado({ spk: false, amp: true }, null, 'en'), { titulo: en.sala3d.fraseFaltaSpk, subtitulo: en.sala3d.fraseFaltaSub, tono: null });
  const v = calcularVeredicto({
    potencia: 'warn',
    carga: 'ok',
    amortiguamiento: 'sin-datos',
    puenteStreamer: null,
    recorridoStreamer: null,
    puenteDac: null,
    recorridoDac: null,
    modos: 'ok',
    reverberacion: 'ok',
    acoplamientoModal: 'ok',
    filtroPeine: 'ok',
    asimetria: 'ok',
    anguloEscucha: 'ok',
    asientoMuroTrasero: 'ok',
  });
  // Mismo veredicto y mismas plantillas que la vista simple, pero los grupos
  // en palabras: aquí no hay tarjetas llamadas «Potencia» o «Sala».
  assert.deepEqual(fraseResultado({ spk: true, amp: true }, v, 'es'), {
    titulo: tituloYSubtextoVeredicto(v, 'es').tituloHtml,
    subtitulo: 'El sistema funciona, pero conviene atender la potencia.',
    tono: 'warn',
  });
  const base = { potencia: 'ok', carga: 'ok', amortiguamiento: 'sin-datos', puenteStreamer: null, recorridoStreamer: null, puenteDac: null, recorridoDac: null, modos: 'ok', reverberacion: 'ok', acoplamientoModal: 'ok', filtroPeine: 'ok', asimetria: 'ok', anguloEscucha: 'ok', asientoMuroTrasero: 'ok' } as const;
  const dos = calcularVeredicto({ ...base, carga: 'warn', modos: 'warn' });
  assert.equal(fraseResultado({ spk: true, amp: true }, dos, 'es').subtitulo, 'El sistema funciona, pero conviene atender el acople eléctrico y la sala.');
  assert.equal(fraseResultado({ spk: true, amp: true }, dos, 'en').subtitulo, "The system works, but it's worth addressing the electrical match and the room.");
  const critico = calcularVeredicto({ ...base, potencia: 'alert' });
  assert.deepEqual(fraseResultado({ spk: true, amp: true }, critico, 'es'), {
    titulo: es.motor.veredicto.tituloAlert,
    subtitulo: 'Se detectaron incompatibilidades críticas en la potencia.',
    tono: 'alert',
  });
  const todoBien = calcularVeredicto(base);
  assert.deepEqual(fraseResultado({ spk: true, amp: true }, todoBien, 'en'), { titulo: en.motor.veredicto.tituloOk, subtitulo: en.motor.veredicto.subtextoOk, tono: 'ok' });
  // La vista simple sigue nombrando sus tarjetas.
  assert.equal(tituloYSubtextoVeredicto(dos, 'es').subtextoHtml, 'El sistema funciona, pero conviene atender Acople eléctrico y Sala.');
});

test('resolverEquipo busca primero lo hallado en esta página y después el catálogo', () => {
  assert.equal(resolverEquipo('spk', spk.id), spk);
  assert.equal(resolverEquipo('amp', amp.id), amp);
  assert.equal(resolverEquipo('dac', CATALOGO.dacs[0]!.id), CATALOGO.dacs[0]);
  assert.equal(resolverEquipo('streamer', CATALOGO.streamers[0]!.id), CATALOGO.streamers[0]);
  // Un DAC no se resuelve como parlante, ni un id desconocido.
  assert.equal(resolverEquipo('spk', CATALOGO.dacs[0]!.id), null);
  assert.equal(resolverEquipo('amp', 'no-existe'), null);
  const web = construirFuenteWeb('streamer', 'Marca', 'Red 9', { salidaV: null, impedanciaSalidaOhm: null }, null);
  registrarEquipo(web);
  assert.equal(resolverEquipo('streamer', web.id), web);
});

test('visualDelConfigurador: la forma de la ficha manda y el subwoofer por defecto no se monta en nada (ADR-018)', () => {
  const columna = CATALOGO.parlantes.find((p) => p.forma === 'columna' && !p.id.startsWith('generico-'))!;
  const e = conCambios(estadoPorDefecto(), { spk: columna.id, apoyoParlantes: 'mueble', subwoofers: 'uno' });
  const v = visualDelConfigurador(e);
  assert.equal(v.parlanteIzq.forma, 'columna');
  assert.equal(v.parlanteIzq.presente, true);
  // Uno de columna va en el piso: sin mueble aunque el guardado diga «mueble».
  assert.equal(v.mueble.visible, false);
  const huellas = huellasDe(v);
  const sub = huellas.find((h) => h.id === 'sub1');
  assert.ok(sub, 'el subwoofer tiene huella');
  for (const h of huellas) if (h.id !== 'sub1') assert.equal(seMontan(sub, h), false, h.id);
});

test('visualDelConfigurador: sin parlante, el atril; con uno de internet sin forma, la de Mi sala', () => {
  const sinNada = visualDelConfigurador(conCambios(estadoPorDefecto(), { formaParlante: 'columna' }));
  assert.equal(sinNada.parlanteIzq.presente, false);
  assert.equal(sinNada.parlanteIzq.forma, 'atril');
  const web = construirParlanteWeb('Marca', 'Torre 9', { sensibilidadDb: 88, impedanciaNominalOhm: 8, impedanciaMinOhm: null, potenciaRecMinW: null, potenciaRecMaxW: null }, null);
  registrarEquipo(web);
  const conWeb = visualDelConfigurador(conCambios(estadoPorDefecto(), { spk: web.id, formaParlante: 'columna' }));
  assert.equal(conWeb.parlanteIzq.presente, true);
  assert.equal(conWeb.parlanteDer.forma, 'columna');
});

test('visualDelConfigurador: la disposición que se le pasa manda sobre la del estado', () => {
  const e = estadoPorDefecto();
  const d = disposicionDe(e);
  const otra = { ...d, parlanteIzq: { x: d.parlanteIzq.x + 0.1, y: d.parlanteIzq.y } };
  assert.deepEqual(visualDelConfigurador(e, otra).parlanteIzq.posicion, otra.parlanteIzq);
  assert.deepEqual(visualDelConfigurador(e).parlanteIzq.posicion, d.parlanteIzq);
});
