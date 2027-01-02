// Verifica el configurador 3D (sala3d.html sin consulta) con Chrome real por CDP, sobre el
// BUILD servido por HTTP. La búsqueda en internet se simula interceptando /api/buscar-equipo
// (Fetch.fulfillRequest): cero llamadas pagadas. Antes: `npm run build`.
// uso → node scripts/cdp/verificar-configurador-3d.mjs [carpeta-capturas]
import { servirCarpeta, lanzar, esperar, agruparBlobs, RAIZ } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const imp = (p) => import(pathToFileURL(join(RAIZ, p)).href);
const { es } = await imp('apps/web/src/idioma/es.ts');
const { en } = await imp('apps/web/src/idioma/en.ts');
const { elegirMatchDelMes } = await imp('apps/web/src/datos/matchDelMes.ts');
const { construirFuenteWeb, construirParlanteWeb } = await imp('packages/buscador/src/buscador.ts');
// Lo puro, para comparar la pantalla con el cálculo (mismo resultado en las dos vistas, ADR-013).
const { leerConfigurador, serializarConfigurador, estadoPorDefecto, disposicionDe, salaDe, materialesDe, tratarSuperficie, elementosDe, conMedidaElemento, medidaElemento, limitesDe } = await imp('apps/web/src/sala3d/estadoConfigurador.ts');
const { seSolapan, rangoCentro } = await imp('apps/web/src/sala3d/elementosMuro.ts');
const { nombresElementos } = await imp('apps/web/src/sala3d/panelMuros.ts');
const { subwooferPorDefecto, MARGEN_SUBWOOFER_M } = await imp('apps/web/src/sala3d/geometriaSala3d.ts');
const { resolverEquipo, visualDelConfigurador } = await imp('apps/web/src/sala3d/panelConfigurador.ts');
// Que los objetos no se atraviesen (ADR-018): las huellas y los choques, corridos en Node.
const { huellasDe, seMontan, penetracion } = await imp('apps/web/src/sala3d/huellas.ts');
const { aMedidaSinAtravesar, mobiliarioSinChoques } = await imp('apps/web/src/sala3d/colisiones.ts');
const { destinoDeMedida } = await imp('apps/web/src/sala3d/medidas.ts');
const { registrarEquipo } = await imp('apps/web/src/datos/registroEquipos.ts');
// Mis sistemas desde la sala 3D (ADR-019): guardar y abrir con las mismas funciones que la página.
const { leerSistemas } = await imp('apps/web/src/datos/sistemasGuardados.ts');
const { configDesdeConfigurador, configuradorDesdeConfig } = await imp('apps/web/src/sala3d/sistemasSala3d.ts');
const { nombreSugerido } = await imp('apps/web/src/vista/sistemas.ts');
const { reflexionesPorSuperficie, tratarResuelve, gravesDe } = await imp('apps/web/src/sala3d/panelSonido.ts');
const { analizarCompartido, construirSnapshot } = await imp('apps/web/src/vista/analisis.ts');
const { evaluarFiltroPeine, evaluarAsientoMuroTrasero } = await imp('packages/engine/src/colocacion.ts');
const { RADIO_ZONA_ESCUCHA_M } = await imp('packages/engine/src/graves.ts');
const { num } = await imp('apps/web/src/formato/numeros.ts');

const SALIDA = process.argv[2] ?? join(tmpdir(), 'capturas-configurador-3d');
mkdirSync(SALIDA, { recursive: true });
const PUERTO_WEB = 4183;
const PUERTO_CDP = 9443;
const BASE = `http://127.0.0.1:${PUERTO_WEB}`;
const CLAVE = 'cadena.configurador';

const URL_FALSA = 'https://example.com/zzyx?a=1&b=2';
const FALSOS = {
  dac: construirFuenteWeb('dac', 'Zzyx', 'Qwfp 9', { salidaV: 2, impedanciaSalidaOhm: 100 }, URL_FALSA),
  streamer: construirFuenteWeb('streamer', 'Qqrv', 'Kxjw 7', { salidaV: 2, impedanciaSalidaOhm: 50 }, 'https://example.com/qqrv'),
};
// Un parlante hallado en internet: su ficha no dice si es de estante o de columna (bloque 8d).
const FALSO_PARLANTE = construirParlanteWeb('Wxqz', 'Torre 5', { sensibilidadDb: 88, impedanciaNominalOhm: 8, impedanciaMinOhm: null, potenciaRecMinW: null, potenciaRecMaxW: null }, 'https://example.com/wxqz');

// Node conoce los mismos equipos de internet que la página: lo que dibuja la sala se calcula igual en los dos lados.
for (const x of [FALSOS.dac, FALSOS.streamer, FALSO_PARLANTE]) registrarEquipo(x);

let fallas = 0;
function chequear(nombre, ok, detalle = '') {
  if (!ok) fallas++;
  console.log(`${ok ? 'OK   ' : 'FALLA'} ${nombre}${detalle ? ' — ' + detalle : ''}`);
}
const info = (texto) => console.log(`     ${texto}`);

const srv = await servirCarpeta(join(RAIZ, 'apps/web/dist'), PUERTO_WEB);
const c = await lanzar({ puerto: PUERTO_CDP, ancho: 1440, alto: 900, carpetaSalida: SALIDA });

// Búsqueda web simulada.
const pedidos = [];
c.ws.on('message', async (data) => {
  const msg = JSON.parse(data.toString());
  if (msg.method !== 'Fetch.requestPaused') return;
  let cuerpo = {};
  try {
    cuerpo = JSON.parse(msg.params.request.postData ?? '{}');
  } catch {}
  pedidos.push(cuerpo);
  const texto = `${cuerpo.marca ?? ''} ${cuerpo.modelo ?? ''}`;
  // «Nodisp»: como el servidor de revisión, sin /api (404 sin cuerpo).
  if (/nodisp/i.test(texto)) {
    await c.send('Fetch.fulfillRequest', { requestId: msg.params.requestId, responseCode: 404, responseHeaders: [{ name: 'Content-Type', value: 'text/plain' }] });
    return;
  }
  const equipo = cuerpo.categoria === 'parlante' ? (/wxqz/i.test(texto) ? FALSO_PARLANTE : undefined) : FALSOS[cuerpo.categoria];
  const json = JSON.stringify(equipo ? { ok: true, equipo, cacheado: false } : { ok: false, codigo: 'sin-resultado' });
  await c.send('Fetch.fulfillRequest', {
    requestId: msg.params.requestId,
    responseCode: 200,
    responseHeaders: [{ name: 'Content-Type', value: 'application/json' }],
    body: Buffer.from(json).toString('base64'),
  });
});
await c.send('Fetch.enable', { patterns: [{ urlPattern: '*api/buscar-equipo*' }] });
// Cuenta los cuadros pedidos (rendimiento: «dibujar solo cuando algo cambia»).
await c.send('Page.addScriptToEvaluateOnNewDocument', {
  source: `window.__raf = 0; const __rafOriginal = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => { window.__raf++; return __rafOriginal(f); };`,
});

// ---------- ayudas ----------
async function esperarPagina() {
  const cargando = [es.sala3d.cargando, en.sala3d.cargando];
  await c.esperarHasta(
    `document.readyState === 'complete' && document.querySelectorAll('#chips [data-seccion]').length > 0 && !${JSON.stringify(cargando)}.includes(document.getElementById('frase-titulo').textContent)`,
    { etiqueta: 'configurador listo' }
  );
  await esperar(900); // primer render: la cámara debe tener su matriz antes del primer raycast
}
async function recargar() {
  await c.evaluarSeguro('window.__viva = 1; true');
  await c.send('Page.reload', {});
  await c.esperarHasta(`!window.__viva && document.readyState === 'complete'`, { etiqueta: 'recarga' });
  await esperarPagina();
}
async function cargarLimpio(idioma) {
  await c.navegar(`${BASE}/sala3d.html`);
  await c.evaluarSeguro(`localStorage.removeItem(${JSON.stringify(CLAVE)}); localStorage.setItem('cadena.idioma', ${JSON.stringify(idioma)}); true`);
  await recargar();
}
const estado = () =>
  c.evaluarSeguro(`(() => {
    const g = localStorage.getItem(${JSON.stringify(CLAVE)});
    const et = document.getElementById('etiqueta-angulo');
    return {
      guardado: g ? JSON.parse(g) : null,
      activa: document.querySelector('#chips [aria-pressed="true"]')?.dataset.seccion ?? null,
      completas: [...document.querySelectorAll('#chips .chip.on')].map((b) => b.dataset.seccion),
      chips: [...document.querySelectorAll('#chips [data-seccion]')].map((b) => b.textContent.trim()),
      cur: document.querySelector('#cuerpo .cur b')?.textContent ?? null,
      titulo: document.getElementById('frase-titulo').textContent,
      sub: document.getElementById('frase-sub').textContent,
      tono: document.getElementById('frase').dataset.tono ?? '',
      libre: document.getElementById('btn-libre').getAttribute('aria-pressed'),
      modo: document.getElementById('btn-modo').textContent.trim(),
      lang: document.documentElement.lang,
      title: document.title,
      foco: document.activeElement?.id ?? null,
      angulo: et.hidden ? null : et.textContent,
    };
  })()`);
async function escribir(texto, limpiar = true) {
  if (limpiar) await c.evaluarSeguro(`(() => { const q = document.getElementById('q'); q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true })); q.focus(); return true; })()`);
  else await c.evaluarSeguro(`document.getElementById('q').focus(); true`);
  await c.send('Input.insertText', { text: texto });
}
const items = () =>
  c.evaluarSeguro(`[...document.querySelectorAll('#res .resultado-item')].map((b) => ({ id: b.dataset.elegirId, nombre: b.querySelector('.ri-nombre')?.textContent ?? '', marca: b.querySelector('.ri-marca')?.textContent ?? '', etiquetas: [...b.querySelectorAll('.ri-etiqueta')].map((x) => x.textContent) }))`);
async function deslizar(campo, valor) {
  await c.evaluarSeguro(`(() => { const r = document.getElementById('r-${campo}'); r.value = ${JSON.stringify(String(valor))}; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  await esperar(150);
}
const pulsado = (campo, valor) => c.evaluarSeguro(`document.querySelector('#cuerpo button[data-campo="${campo}"][data-valor="${valor}"]')?.getAttribute('aria-pressed') ?? null`);
/** Los botones «Reflexiones» y «Graves» de Ver el sonido: 'true' | 'false' | null. */
const presTog = (t) => c.evaluarSeguro(`document.querySelector('#cuerpo [data-tog="${t}"]')?.getAttribute('aria-pressed') ?? null`);
/** Los subwoofers como los dibuja el configurador: la misma función pura (`visualDelConfigurador`). */
const subsDe = (est) => visualDelConfigurador(est).subwoofers;
/** Con qué objetos se monta `id` en lo que dibuja la sala para `est` (ADR-018): [] si con ninguno. */
function montadosCon(est, id) {
  const hs = huellasDe(visualDelConfigurador(est));
  const h = hs.find((x) => x.id === id);
  return h ? hs.filter((o) => o.id !== id && seMontan(h, o)).map((o) => o.id) : [];
}
/** +2,9 / −2,9 / 0,0, como el panel. */
function conSigno(db, idioma) {
  const r = Math.round(db * 10) / 10;
  if (r === 0) return num(0, 1, idioma);
  return (r > 0 ? '+' : '−') + num(Math.abs(r), 1, idioma);
}
/** La parte «Graves» del panel contra el mapa del motor corrido en Node (`gravesDe`). */
async function revisarGraves(g, idioma, etiqueta) {
  const n = (idioma === 'es' ? es : en).sala3d;
  const m = g.mapa;
  const r = await c.evaluarSeguro(`(() => {
    const f = document.querySelector('#cuerpo .fact.graves');
    const s = document.querySelector('#cuerpo .fact.graves-segundo');
    return {
      sinDatos: document.querySelector('#cuerpo [data-graves-sin-datos]')?.dataset.gravesSinDatos ?? null,
      titulo: f?.querySelector('b')?.textContent ?? null,
      tono: f?.querySelector('[data-graves]')?.dataset.graves ?? null,
      detalle: f?.querySelector('.fact-detalle')?.textContent ?? null,
      cuerpo: document.getElementById('cuerpo').textContent,
      segundo: s ? (s.querySelector('b')?.textContent ?? '') : null,
      segundoTexto: s ? s.textContent : null,
    };
  })()`);
  if (m.codigo !== 'graves-calculado') {
    chequear(`Graves (${etiqueta}): sin datos, con el motivo que da el motor`, r.sinDatos === m.codigo && r.titulo === null, `${r.sinDatos} · motor: ${m.codigo}`);
    return;
  }
  const tono = { 'asiento-refuerza-graves': 'refuerza', 'asiento-pierde-graves': 'pierde', 'asiento-graves-parejo': 'parejo' }[m.asiento.codigo];
  info(`graves (${etiqueta}) según el motor: asiento ${m.asiento.nivelDb.toFixed(2)} dB (${m.asiento.codigo}) · variación ±${m.variacionDb.toFixed(2)} dB · RT60 ${m.rt60S.toFixed(2)} s · ${g.origen}`);
  chequear(`Graves (${etiqueta}): el asiento dice lo que da el motor`, r.titulo === n.gravesAsiento[m.asiento.codigo] && r.tono === tono, `${r.titulo} · ${r.tono}`);
  chequear(`Graves (${etiqueta}): la cifra del asiento es la del motor`, !!r.detalle && r.detalle.includes(n.gravesAsientoDetalle({ db: conSigno(m.asiento.nivelDb, idioma) })), (r.detalle ?? '').slice(0, 120));
  chequear(`Graves (${etiqueta}): la variación alrededor del asiento es la del motor`, r.cuerpo.includes(n.gravesVariacion({ db: num(m.variacionDb, 1, idioma), radio: num(RADIO_ZONA_ESCUCHA_M, 1, idioma) })));
  chequear(`Graves (${etiqueta}): dice de dónde sale el grave`, r.cuerpo.includes(n.gravesOrigen[g.origen]), g.origen);
  const sg = g.segundo;
  if (sg && sg.codigo !== 'segundo-sin-datos') {
    info(`segundo subwoofer según el motor: ±${sg.variacionUnoDb.toFixed(2)} dB con uno → ±${sg.variacionDosDb.toFixed(2)} dB con los dos (${sg.codigo})`);
    const cifras = n.gravesSegundoCifras({ uno: num(sg.variacionUnoDb, 1, idioma), dos: num(sg.variacionDosDb, 1, idioma) });
    chequear(`Graves (${etiqueta}): la comparación con uno es la del motor`, r.segundo === n.gravesSegundo[sg.codigo].titulo && !!r.segundoTexto && r.segundoTexto.includes(cifras), r.segundo ?? '(sin comparación)');
  } else chequear(`Graves (${etiqueta}): sin comparación (no hay dos subwoofers)`, r.segundo === null);
}

/** Barrido de la grilla del canvas: celdas con cursor 'grab' → blobs (centros en px). */
async function barrer(cols = 30, filas = 22) {
  const caja = await c.centroDe('#sala3d-canvas');
  const celdas = [];
  for (let j = 0; j < filas; j++) {
    for (let i = 0; i < cols; i++) {
      const x = caja.left + (caja.w * (i + 0.5)) / cols;
      const y = caja.top + (caja.h * (j + 0.5)) / filas;
      await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
      await esperar(15);
      const cursor = await c.evaluarSeguro("getComputedStyle(document.getElementById('sala3d-canvas')).cursor");
      if (cursor === 'grab') celdas.push([i, j]);
    }
  }
  await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
  const px = (i, j) => ({ x: caja.left + (caja.w * (i + 0.5)) / cols, y: caja.top + (caja.h * (j + 0.5)) / filas });
  return agruparBlobs(celdas).map((m) => {
    const ci = m.reduce((s, [i]) => s + i, 0) / m.length;
    const cj = m.reduce((s, [, j]) => s + j, 0) / m.length;
    // Objetos pegados en pantalla forman una sola mancha: además del centro, sus extremos.
    const porX = [...m].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const porY = [...m].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    const candidatos = [px(ci, cj), px(...porX[0]), px(...porX[porX.length - 1]), px(...porY[0]), px(...porY[porY.length - 1])];
    return { n: m.length, ...px(ci, cj), candidatos, puntos: m.map(([i, j]) => px(i, j)) };
  });
}
/**
 * Qué objeto queda en cada punto de la vista general: con `textoEstado` restaurado (y
 * «Mover libre» encendido), arrastra desde cada punto y anota qué posición cambió. Prueba
 * primero los candidatos de cada mancha y, si falta alguno de `buscados`, el resto de sus
 * celdas; se detiene apenas los encuentra a todos.
 */
async function mapearObjetos(textoEstado, buscados) {
  await restaurar(textoEstado);
  const manchas = await barrer();
  const puntos = [...manchas.flatMap((b) => b.candidatos), ...manchas.flatMap((b) => b.puntos)];
  const mapa = {};
  for (const p of puntos) {
    if (buscados.every((k) => mapa[k])) break;
    await restaurar(textoEstado);
    await c.clic('#btn-libre');
    await esperar(150);
    const antes = (await estado()).guardado.posiciones;
    await c.arrastrar({ x: p.x, y: p.y }, { x: p.x + 26, y: p.y + 16 }, 6);
    await esperar(250);
    const k = cambiadas(antes, (await estado()).guardado.posiciones);
    if (k.length === 1 && !mapa[k[0]]) mapa[k[0]] = { x: p.x, y: p.y };
  }
  await restaurar(textoEstado);
  return { mapa, manchas: manchas.length };
}
const OBJETOS = ['parlanteIzq', 'parlanteDer', 'asiento', 'rack', 'mesa', 'sub1', 'sub2'];
function cambiadas(antes = {}, despues = {}) {
  return OBJETOS.filter((k) => JSON.stringify(antes[k] ?? null) !== JSON.stringify(despues[k] ?? null));
}
async function restaurar(texto) {
  await c.evaluarSeguro(`localStorage.setItem(${JSON.stringify(CLAVE)}, ${JSON.stringify(texto)}); true`);
  await recargar();
}
/** Textos de un idioma que no deben aparecer con el otro (sólo frases largas y distintas). */
function ajenos(de, a) {
  const fuera = [];
  for (const [k, v] of Object.entries(de.sala3d)) if (typeof v === 'string' && v.length >= 8 && v !== a.sala3d[k]) fuera.push(v);
  return fuera;
}
async function revisarIdioma(idioma) {
  const [propio, otro] = idioma === 'es' ? [es, en] : [en, es];
  const cuerpo = await c.evaluarSeguro('document.body.innerText');
  const filtrados = ajenos(otro, propio).filter((v) => cuerpo.includes(v));
  chequear(`${idioma.toUpperCase()}: ningún texto del otro idioma en pantalla`, filtrados.length === 0, filtrados.slice(0, 4).join(' | '));
}
async function revisarAncho(nombre, ancho) {
  const r = await c.evaluarSeguro(`(() => {
    const doc = document.documentElement;
    const visible = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
    const sel = '#panel button, #panel label, #panel p, #panel output, #panel a, #tools button, #tb button, #frase b, #frase small, .marca a, .marca h1';
    // El texto sólo para lectores de pantalla (.oculto) se recorta a propósito.
    const cortados = [...document.querySelectorAll(sel)].filter((el) => visible(el) && el.scrollWidth > el.clientWidth + 1 && !el.closest('#chips') && !el.closest('.oculto'))
      .map((el) => (el.id || el.className || el.tagName) + ':' + el.textContent.trim().slice(0, 24) + ' (' + el.scrollWidth + '>' + el.clientWidth + ')');
    const fuera = [...document.querySelectorAll('#top *, #tools *, #frase *, #pie *')].filter((el) => visible(el)).filter((el) => { const b = el.getBoundingClientRect(); return b.width > 0 && (b.left < -1 || b.right > innerWidth + 1); })
      .map((el) => (el.id || el.className || el.tagName) + ':' + el.textContent.trim().slice(0, 20));
    // El área para el dedo: la caja más lo que suma su ::after (la barra de arriba se ve de 32 px y suma
    // 6 px arriba y abajo), sólo si un toque en su borde llega al botón (verificar-accesibilidad-sala3d.mjs).
    const toque = (el) => {
      const b = el.getBoundingClientRect();
      const a = getComputedStyle(el, '::after');
      if (a.content === 'none' || a.position !== 'absolute') return [b.width, b.height];
      const px = (v) => (/px$/.test(v) ? Math.max(0, -parseFloat(v)) : 0);
      // La caja absoluta parte de dentro del borde: lo que sale del botón es el inset menos el borde.
      const cs = getComputedStyle(el);
      const t = Math.max(0, px(a.top) - (parseFloat(cs.borderTopWidth) || 0)), d = Math.max(0, px(a.bottom) - (parseFloat(cs.borderBottomWidth) || 0)), cx = (b.left + b.right) / 2;
      const llega = (y) => { const e = document.elementFromPoint(cx, y); return !!e && (e === el || el.contains(e)); };
      return (!t || llega(b.top - t + 1)) && (!d || llega(b.bottom + d - 1)) ? [b.width, b.height + t + d] : [b.width, b.height];
    };
    const chicos = [...document.querySelectorAll('#panel button, #tools button, #tb button, #pie a')].filter(visible).filter((el) => { const [w, h] = toque(el); return h < 44 || w < 44; }).length;
    // Las etiquetas de las cifras (Medidas, Los números): una cifra larga no las deja de una palabra por línea.
    const lineas = (el) => { const r = document.createRange(); r.selectNodeContents(el); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; };
    const angostas = [...document.querySelectorAll('#panel .cifras dt')].filter(visible).map((dt) => ({ t: dt.textContent.trim().slice(0, 28), n: lineas(dt) })).filter((x) => x.n > 3).map((x) => x.t + ' (' + x.n + ' líneas)');
    const v = document.getElementById('vista').getBoundingClientRect();
    const p = document.getElementById('panel').getBoundingClientRect();
    return { desborde: doc.scrollWidth - doc.clientWidth, alto: doc.scrollHeight - doc.clientHeight, corrida: Math.round(window.scrollY), cortados, fuera, chicos, angostas, vista: [Math.round(v.left), Math.round(v.top), Math.round(v.width), Math.round(v.height)], panel: [Math.round(p.left), Math.round(p.top), Math.round(p.width), Math.round(p.height)] };
  })()`);
  chequear(`${nombre}: sin desplazamiento lateral`, r.desborde <= 1, `desborde=${r.desborde}px`);
  // El body no se desplaza, pero un foco o un scrollIntoView sí corren la página si algo
  // la alarga (un .oculto sin contenedor posicionado quedaba bajo el borde de la ventana).
  chequear(`${nombre}: la página no queda más alta que la pantalla ni corrida`, r.alto <= 1 && r.corrida === 0, `sobra=${r.alto}px corrida=${r.corrida}px`);
  chequear(`${nombre}: ningún texto cortado`, r.cortados.length === 0, r.cortados.join(' | '));
  chequear(`${nombre}: ninguna etiqueta de las cifras en más de tres líneas`, r.angostas.length === 0, r.angostas.join(' | '));
  chequear(`${nombre}: nada de la barra superior, las herramientas, la frase ni el pie fuera de la pantalla`, r.fuera.length === 0, r.fuera.join(' | '));
  if (ancho < 820) chequear(`${nombre}: la sala arriba y el panel abajo`, r.panel[1] >= r.vista[1] + r.vista[3] - 1, `vista=${r.vista} panel=${r.panel}`);
  else chequear(`${nombre}: la sala a la izquierda y el panel a la derecha`, r.panel[0] >= r.vista[0] + r.vista[2] - 1, `vista=${r.vista} panel=${r.panel}`);
  info(`${nombre}: botones bajo 44 px (etapa 4): ${r.chicos}`);
}

try {
  // ================= 1. Apertura, vacía (ES, 1440) =================
  console.log('--- 1. apertura con la sala vacía ---');
  await cargarLimpio('es');
  let s = await estado();
  chequear('vacía: título de la página', s.title === es.sala3d.titulo, s.title);
  chequear('vacía: diez secciones (los cuatro equipos, Subwoofer, Mi sala, Muros, Medidas, Ver el sonido, Los números)', s.chips.length === 10 && s.chips.includes(es.sala3d.seccionSub), s.chips.join(' · '));
  chequear('vacía: abre en Parlantes', s.activa === 'spk');
  chequear('vacía: ninguna sección completa', s.completas.length === 0, s.completas.join(','));
  chequear('vacía: la frase pide elegir equipos', s.titulo === es.sala3d.fraseSinEquipos, s.titulo);
  chequear('vacía: el triángulo muestra su ángulo', !!s.angulo, s.angulo ?? '(oculta)');
  const rafAntes = await c.evaluarSeguro('window.__raf');
  await esperar(2000);
  const rafQuieto = (await c.evaluarSeguro('window.__raf')) - rafAntes;
  info(`cuadros pedidos en 2 s de reposo: ${rafQuieto}`);
  await c.captura('01-vacia-1440-es');
  await revisarIdioma('es');

  // ================= 2. Parlantes del catálogo =================
  console.log('\n--- 2. parlantes del catálogo ---');
  const pedidosAntes = pedidos.length;
  await escribir('kef ls50');
  await esperar(300);
  let lista = await items();
  chequear('catálogo: «kef ls50» lista equipos mientras se escribe', lista.length > 0, lista.slice(0, 3).map((x) => x.marca + ' ' + x.nombre).join(' | '));
  await esperar(900);
  chequear('catálogo: con coincidencias no se busca en internet', pedidos.length === pedidosAntes, `pedidos=${pedidos.length - pedidosAntes}`);
  const spkId = lista[0]?.id;
  await c.clic(`#res .resultado-item[data-elegir-id="${spkId}"]`);
  await esperar(350);
  await c.captura('02-cae-parlante-1440-es');
  s = await estado();
  chequear('elegir parlante: queda guardado', s.guardado?.spk === spkId, `${s.guardado?.spk}`);
  chequear('elegir parlante: Parlantes queda marcada como completa', s.completas.includes('spk'));
  chequear('elegir parlante: la frase pide el amplificador', s.titulo === es.sala3d.fraseFaltaAmp, s.titulo);
  await esperar(1900);
  s = await estado();
  chequear('después de elegir: se abre sola la sección que falta (Amplificador)', s.activa === 'amp', s.activa);
  chequear('después de elegir: el cursor queda en el buscador (puntero fino)', s.foco === 'q', `foco=${s.foco}`);
  await c.captura('03-siguiente-amp-1440-es');
  await c.clic('#chips [data-seccion="spk"]');
  await esperar(300);
  s = await estado();
  chequear('volver a Parlantes: muestra el elegido con «Quitar» y el buscador para cambiarlo', s.cur === 'KEF LS50 Meta' && (await c.evaluarSeguro(`!!document.querySelector('#cuerpo [data-quitar="spk"]') && document.getElementById('q').placeholder === ${JSON.stringify(es.sala3d.cambiarPlaceholder)}`)), s.cur ?? '');
  await c.clic('#chips [data-seccion="amp"]');
  await esperar(300);

  // ================= 3. Amplificador con su evaluación =================
  console.log('\n--- 3. amplificador ---');
  lista = await items();
  chequear('amplificador: la lista sin escribir muestra el catálogo', lista.length > 0, `${lista.length} equipos`);
  chequear('amplificador: cada equipo trae potencia y acople según el motor', lista.length > 0 && lista.every((x) => x.etiquetas.length === 2), lista.slice(0, 3).map((x) => x.nombre + ' [' + x.etiquetas.join(' / ') + ']').join(' | '));
  const amp0 = lista[0];
  await escribir(amp0.nombre);
  await esperar(400);
  lista = await items();
  chequear('amplificador: escribir su modelo lo encuentra', lista.some((x) => x.id === amp0.id), amp0.nombre);
  await c.clic(`#res .resultado-item[data-elegir-id="${amp0.id}"]`);
  await esperar(400);
  s = await estado();
  chequear('elegir amplificador: queda guardado', s.guardado?.amp === amp0.id);
  chequear('elegir amplificador: la frase pasa al veredicto del motor', ['ok', 'warn', 'alert'].includes(s.tono) && s.titulo !== es.sala3d.fraseFaltaAmp, `${s.tono} · ${s.titulo} · ${s.sub}`);
  await c.captura('04-cae-amp-1440-es');
  await esperar(1900);
  s = await estado();
  chequear('después del amplificador: se abre DAC (el siguiente opcional)', s.activa === 'dac', s.activa);

  // ================= 4. DAC fuera del catálogo: internet sin elegir nada =================
  console.log('\n--- 4. DAC fuera del catálogo (búsqueda web simulada) ---');
  const p0 = pedidos.length;
  await escribir('Zzyx');
  await esperar(250);
  await escribir(' Qwfp 9', false);
  await esperar(250);
  chequear('web: mientras se escribe todavía no se llama', pedidos.length === p0, `pedidos=${pedidos.length - p0}`);
  await esperar(1400);
  chequear('web: una sola búsqueda, sola, a los ~600 ms sin tecleo', pedidos.length === p0 + 1, `pedidos=${pedidos.length - p0} ${JSON.stringify(pedidos.slice(p0))}`);
  chequear('web: la búsqueda pide un DAC con lo escrito', pedidos[p0]?.categoria === 'dac' && /Qwfp 9/.test(`${pedidos[p0]?.marca} ${pedidos[p0]?.modelo}`), JSON.stringify(pedidos[p0]));
  s = await estado();
  if (s.guardado?.dac !== FALSOS.dac.id) {
    lista = await items();
    info(`el equipo hallado quedó en la lista (había sugerencias del catálogo): ${lista.map((x) => x.id).join(', ')}`);
    if (lista.some((x) => x.id === FALSOS.dac.id)) await c.clic(`#res .resultado-item[data-elegir-id="${FALSOS.dac.id}"]`);
    await esperar(400);
    s = await estado();
  }
  chequear('web: el DAC hallado queda elegido', s.guardado?.dac === FALSOS.dac.id, `${s.guardado?.dac}`);
  const web = await c.evaluarSeguro(`(() => { const a = document.querySelector('#cuerpo .fuente-web a'); return { nota: !!document.querySelector('#cuerpo .nota-web'), href: a?.getAttribute('href') ?? null, rel: a?.getAttribute('rel') ?? null, host: a?.textContent ?? null }; })()`);
  chequear('web: se declara «no revisado» y la fuente es visible', web.nota && web.href === URL_FALSA && web.rel === 'noopener noreferrer', JSON.stringify(web));
  await c.captura('05-dac-web-1440-es');
  await esperar(1900);
  s = await estado();
  chequear('después del DAC: se abre Streamer', s.activa === 'streamer', s.activa);
  // Quitar: vuelve la silueta y el resultado se recalcula sin ese equipo.
  await c.clic('#chips [data-seccion="dac"]');
  await esperar(300);
  await c.clic('#cuerpo [data-quitar="dac"]');
  await esperar(400);
  s = await estado();
  chequear('Quitar el DAC: queda vacío, sin marca de completo, y el cursor en el buscador', s.guardado?.dac === null && !s.completas.includes('dac') && s.foco === 'q' && s.cur === null, `dac=${s.guardado?.dac} foco=${s.foco}`);
  chequear('Quitar el DAC: la frase sigue con el veredicto (el DAC es opcional)', ['ok', 'warn', 'alert'].includes(s.tono), s.titulo);

  // ================= 5. Mi sala =================
  console.log('\n--- 5. Mi sala ---');
  await c.clic('#chips [data-seccion="sala"]');
  await esperar(300);
  const anguloAntes = (await estado()).angulo;
  await deslizar('W', 4.2);
  s = await estado();
  chequear('frente: el valor se ve con su unidad', (await c.evaluarSeguro(`document.getElementById('o-W').textContent`)) === '4,2 m');
  chequear('frente: queda guardado', s.guardado?.W === 4.2, `${s.guardado?.W}`);
  info(`ángulo de escucha: ${anguloAntes} → ${s.angulo}`);
  await c.clic('#cuerpo button[data-campo="abiertaHacia"][data-valor="izquierda"]');
  await esperar(300);
  chequear('abierta hacia la izquierda: el botón queda marcado', (await pulsado('abiertaHacia', 'izquierda')) === 'true');
  chequear('abierta hacia la izquierda: aparece el tamaño de la zona abierta', await c.evaluarSeguro(`!!document.getElementById('r-tamanoAperturaM')`));
  await c.clic('#cuerpo button[data-campo="asiento"][data-valor="sofa"]');
  await esperar(250);
  chequear('asiento: sofá queda marcado y guardado', (await pulsado('asiento', 'sofa')) === 'true' && (await estado()).guardado?.asiento === 'sofa');
  await c.captura('06-mi-sala-1440-es');
  await c.clic('#cuerpo button[data-campo="abiertaHacia"][data-valor="cerrada"]');
  await esperar(250);
  chequear('cerrada: desaparece el tamaño de la zona abierta', await c.evaluarSeguro(`!document.getElementById('r-tamanoAperturaM')`));

  // ================= 6. Planta / Ver 3D y Centrar =================
  console.log('\n--- 6. Planta / Ver 3D ---');
  s = await estado();
  chequear('modo: el botón ofrece «Planta» al abrir', s.modo === es.sala3d.botonPlanta, s.modo);
  await c.clic('#btn-modo');
  await esperar(500);
  chequear('modo: en planta, el botón ofrece «Ver 3D»', (await estado()).modo === es.sala3d.botonVer3d);
  await c.captura('07-planta-1440-es');
  await c.clic('#btn-modo');
  await esperar(400);
  await c.clic('#btn-centrar');
  await esperar(400);

  // ================= 7. Recargar conserva lo elegido =================
  console.log('\n--- 7. recargar ---');
  const antesRecarga = (await estado()).guardado;
  await recargar();
  s = await estado();
  chequear('recargar: parlantes, amplificador, frente y asiento se conservan', s.guardado?.spk === antesRecarga.spk && s.guardado?.amp === antesRecarga.amp && s.guardado?.W === 4.2 && s.guardado?.asiento === 'sofa');
  chequear('recargar: la frase vuelve con el veredicto', ['ok', 'warn', 'alert'].includes(s.tono), s.titulo);

  // ================= 8. Arrastre: qué se mueve en cada modo =================
  console.log('\n--- 8. arrastre ---');
  const base = await c.evaluarSeguro(`localStorage.getItem(${JSON.stringify(CLAVE)})`);
  const blobs = await barrer();
  info(`objetos arrastrables a la vista al abrir: ${blobs.length} (celdas: ${blobs.map((b) => b.n).join(',')})`);
  const mapa = {};
  for (const b of blobs) {
    for (const p of b.candidatos) {
      await restaurar(base);
      await c.clic('#btn-libre');
      await esperar(150);
      const antes = (await estado()).guardado.posiciones;
      await c.arrastrar({ x: p.x, y: p.y }, { x: p.x + 26, y: p.y + 16 }, 6);
      await esperar(250);
      const k = cambiadas(antes, (await estado()).guardado.posiciones);
      if (k.length === 1 && !mapa[k[0]]) mapa[k[0]] = { x: p.x, y: p.y };
      else if (k.length !== 1) info(`punto (${Math.round(p.x)},${Math.round(p.y)}): cambió ${k.join(',') || 'nada'}`);
    }
  }
  chequear('al abrir se alcanzan los dos parlantes, el asiento y el rack', ['parlanteIzq', 'parlanteDer', 'asiento', 'rack'].every((k) => mapa[k]), Object.keys(mapa).join(','));
  chequear('sala cerrada: sin comedor (sólo aparece en la zona abierta)', !mapa.mesa);
  chequear('sin subwoofer: su silueta se ve pero no se toma (no le quita el toque al parlante derecho)', !mapa.sub1);

  if (mapa.parlanteIzq) {
    await restaurar(base);
    s = await estado();
    chequear('modo normal al abrir (nada movido)', s.libre === 'false');
    await c.arrastrar(mapa.parlanteIzq, { x: mapa.parlanteIzq.x - 30, y: mapa.parlanteIzq.y + 18 }, 6);
    await esperar(250);
    const g = (await estado()).guardado;
    const izq = g.posiciones.parlanteIzq;
    const der = g.posiciones.parlanteDer;
    chequear('modo normal: mover un parlante mueve el otro en espejo', !!izq && !!der && Math.abs(izq.x + der.x - g.W) < 1e-6 && Math.abs(izq.y - der.y) < 1e-6, JSON.stringify({ izq, der, W: g.W }));
  }
  if (mapa.asiento) {
    await restaurar(base);
    await c.arrastrar(mapa.asiento, { x: mapa.asiento.x + 40, y: mapa.asiento.y - 20 }, 6);
    await esperar(250);
    const g = (await estado()).guardado;
    chequear('modo normal: el asiento sólo se mueve sobre el eje', !!g.posiciones.asiento && Math.abs(g.posiciones.asiento.x - g.W / 2) < 1e-6, JSON.stringify(g.posiciones.asiento));
  }
  if (mapa.rack) {
    await restaurar(base);
    await c.arrastrar(mapa.rack, { x: mapa.rack.x + 30, y: mapa.rack.y + 20 }, 6);
    await esperar(250);
    chequear('modo normal: el rack no se mueve', !(await estado()).guardado.posiciones.rack);
  }
  if (mapa.parlanteIzq) {
    await restaurar(base);
    await c.clic('#btn-libre');
    await esperar(150);
    await c.arrastrar(mapa.parlanteIzq, { x: 2, y: mapa.parlanteIzq.y }, 10);
    await esperar(250);
    const g = (await estado()).guardado;
    const p = g.posiciones.parlanteIzq;
    chequear('mover libre: sólo se mueve el parlante tocado', !!p && !g.posiciones.parlanteDer, JSON.stringify(g.posiciones));
    chequear('mover libre: arrastrado más allá del muro, queda dentro de la sala', !!p && p.x >= 0.15 - 1e-9 && p.x <= g.W - 0.15 + 1e-9 && p.y >= 0.15 - 1e-9 && p.y <= g.L - 0.15 + 1e-9, JSON.stringify(p));
    await c.captura('08-libre-1440-es');
    await recargar();
    s = await estado();
    chequear('recargar: vuelve en «Mover libre» y con el parlante donde quedó', s.libre === 'true' && JSON.stringify(s.guardado.posiciones.parlanteIzq) === JSON.stringify(p));
    await c.clic('#btn-libre');
    await esperar(300);
    const g2 = (await estado()).guardado;
    const i2 = g2.posiciones.parlanteIzq;
    const d2 = g2.posiciones.parlanteDer;
    chequear('apagar «Mover libre»: los parlantes vuelven a quedar en espejo', !!i2 && !!d2 && Math.abs(i2.x + d2.x - g2.W) < 1e-6 && Math.abs(i2.y - d2.y) < 1e-6, JSON.stringify({ i2, d2 }));
  }

  // ================= 8b. Sala abierta: el comedor =================
  console.log('\n--- 8b. sala abierta: el comedor ---');
  await restaurar(base);
  await c.clic('#chips [data-seccion="sala"]');
  await esperar(300);
  await c.clic('#cuerpo button[data-campo="abiertaHacia"][data-valor="izquierda"]');
  await esperar(500);
  const abierta = await c.evaluarSeguro(`localStorage.getItem(${JSON.stringify(CLAVE)})`);
  info(`zona abierta: ${JSON.parse(abierta).tamanoAperturaM} m hacia la izquierda`);
  await c.captura('08b-abierta-1440-es');
  await recargar();
  const blobsA = await barrer();
  let mesaBlob = null;
  for (const b of blobsA.flatMap((x) => x.candidatos)) {
    await restaurar(abierta);
    await c.clic('#btn-libre');
    await esperar(150);
    const antes = (await estado()).guardado.posiciones;
    await c.arrastrar({ x: b.x, y: b.y }, { x: b.x + 26, y: b.y + 16 }, 6);
    await esperar(250);
    const k = cambiadas(antes, (await estado()).guardado.posiciones);
    if (k.length === 1 && k[0] === 'mesa') {
      mesaBlob = b;
      break;
    }
  }
  chequear('sala abierta: el comedor aparece y se puede tomar', !!mesaBlob, `${blobsA.length} objetos a la vista`);
  if (mesaBlob) {
    await restaurar(abierta);
    await c.clic('#btn-libre');
    await esperar(150);
    await c.arrastrar(mesaBlob, { x: 2, y: mesaBlob.y }, 10);
    await esperar(250);
    const g = (await estado()).guardado;
    const p = g.posiciones.mesa;
    const x0 = -g.tamanoAperturaM;
    chequear('comedor: llevado contra el borde, queda entero dentro de la zona abierta', !!p && p.x >= x0 + 0.6 - 1e-9 && p.y >= 0.6 - 1e-9 && p.y <= g.L - 0.6 + 1e-9, JSON.stringify({ p, x0 }));
    await c.captura('08c-comedor-movido-1440-es');
    await restaurar(abierta);
    await c.arrastrar(mesaBlob, { x: mesaBlob.x + 30, y: mesaBlob.y }, 6);
    await esperar(250);
    chequear('modo normal: el comedor no se mueve', !(await estado()).guardado.posiciones.mesa);
  }

  // ================= 8c. Giro, Muros, Ver el sonido, Medidas, Los números =================
  console.log('\n--- 8c. giro, Muros, Ver el sonido, Medidas, Los números ---');
  await restaurar(base);
  const guardadoAhora = async () => leerConfigurador(await c.evaluarSeguro(`localStorage.getItem(${JSON.stringify(CLAVE)})`), () => true);
  const texto = (sel) => c.evaluarSeguro(`document.querySelector(${JSON.stringify(sel)})?.textContent.trim() ?? null`);
  const presionado = (sel) => c.evaluarSeguro(`document.querySelector(${JSON.stringify(sel)})?.getAttribute('aria-pressed') ?? null`);

  // Mi sala: el giro de los parlantes (sólo dibujo) y dónde se cruzan sus ejes.
  await c.clic('#chips [data-seccion="sala"]');
  await esperar(300);
  chequear('Mi sala: ya no trae el material del piso (pasó a Muros)', await c.evaluarSeguro(`!document.querySelector('#cuerpo [data-campo="piso"]')`));
  chequear('Mi sala: mirando al asiento, los ejes se cruzan en el asiento', (await texto('#cruce-ejes')) === es.sala3d.cruce.enElAsiento, await texto('#cruce-ejes'));
  await c.clic('#cuerpo button[data-campo="giroParlantes"][data-valor="fijo"]');
  await esperar(300);
  let ee = await guardadoAhora();
  chequear('ángulo fijo: aparece su deslizador y parte del ángulo que tenían', ee.giroParlantes === 'fijo' && (await c.evaluarSeguro(`!!document.getElementById('r-giroParlantesGrados')`)) && ee.giroParlantesGrados > 0, `${ee.giroParlantesGrados}°`);
  await deslizar('giroParlantesGrados', 0);
  ee = await guardadoAhora();
  chequear('ángulo fijo en 0°: los ejes no se cruzan', ee.giroParlantesGrados === 0 && (await texto('#cruce-ejes')) === es.sala3d.cruce.noSeCruzan, await texto('#cruce-ejes'));
  await c.captura('15-giro-0-1440-es');
  await c.clic('#cuerpo button[data-campo="giroParlantes"][data-valor="asiento"]');
  await esperar(300);

  // Muros: seis superficies; material y lo que hay en cada muro, por separado.
  await c.clic('#chips [data-seccion="muros"]');
  await esperar(300);
  chequear('Muros: seis superficies (cuatro muros, piso y cielo)', (await c.evaluarSeguro(`document.querySelectorAll('#cuerpo [data-superficie]').length`)) === 6);
  chequear('Muros: sin ladrillo (no tiene coeficiente con fuente)', await c.evaluarSeguro(`!document.querySelector('#cuerpo [data-material="ladrillo"]')`));
  await c.clic('#cuerpo [data-superficie="izquierdo"]');
  await esperar(200);
  await c.clic('#cuerpo [data-material="hormigon"]');
  await esperar(300);
  await c.clic('#cuerpo [data-accion="materialEnTodos"]');
  await esperar(300);
  ee = await guardadoAhora();
  chequear('«en todos los muros»: los cuatro quedan de hormigón', ['muroFrontal', 'muroPosterior', 'muroIzquierdo', 'muroDerecho'].every((k) => ee[k] === 'hormigon'));
  await c.clic('#cuerpo [data-superficie="derecho"]');
  await esperar(200);
  // Lo que hay en cada muro: «Todo el muro» (uno por muro) y, encima, elementos sueltos (varios).
  chequear('Muros: «Todo el muro» con sus cuatro opciones', (await c.evaluarSeguro(`document.querySelectorAll('#cuerpo [data-cubierta]').length`)) === 4);
  chequear('Muros: «Agregar al muro» con seis elementos', (await c.evaluarSeguro(`document.querySelectorAll('#cuerpo [data-agregar]').length`)) === 6);
  await c.clic('#cuerpo [data-agregar="librero"]');
  await esperar(300);
  ee = await guardadoAhora();
  const libreros = ee.elementos.filter((x) => x.tipo === 'librero');
  chequear('librero en el muro derecho: guardado sólo en ese muro', libreros.length === 1 && libreros[0].muro === 'derecho', JSON.stringify(ee.elementos));
  chequear('librero: el material del muro no cambia (sólo dibujo)', ee.muroDerecho === 'hormigon');
  chequear('librero recién agregado: queda elegido en la tabla', (await presionado(`#cuerpo [data-elegir-elemento="${libreros[0]?.id}"]`)) === 'true');
  await c.captura('16-librero-1440-es');
  await c.clic('#cuerpo [data-cubierta="ventanalCompleto"]');
  await esperar(300);
  ee = await guardadoAhora();
  chequear('ventanal de muro a muro: cubre el muro y el librero sigue ahí', ee.elementoMuroDerecho === 'ventanalCompleto' && ee.elementos.some((x) => x.tipo === 'librero' && x.muro === 'derecho'), `${ee.elementoMuroDerecho} · ${ee.elementos.length}`);
  chequear('ventanal de muro a muro: el panel avisa que el cálculo sigue con hormigón', await c.evaluarSeguro(`!!document.querySelector('#cuerpo .aviso') && !!document.querySelector('#cuerpo [data-accion="usarVidrio"]')`));
  await c.captura('17-ventanal-1440-es');
  await c.clic('#cuerpo [data-accion="usarVidrio"]');
  await esperar(300);
  ee = await guardadoAhora();
  chequear('«usar vidrio en el cálculo»: el muro derecho pasa a vidrio y el aviso se va', ee.muroDerecho === 'vidrio' && (await c.evaluarSeguro(`!document.querySelector('#cuerpo [data-accion="usarVidrio"]')`)));

  // Varios elementos en un muro: televisor y dos paneles en el de los parlantes, sin montarse.
  await c.clic('#cuerpo [data-superficie="frontal"]');
  await esperar(200);
  chequear('otro muro: ningún elemento elegido', await c.evaluarSeguro(`!document.querySelector('#cuerpo [data-elegir-elemento][aria-pressed="true"]')`));
  for (const tipo of ['televisor', 'panel', 'panel']) {
    await c.clic(`#cuerpo [data-agregar="${tipo}"]`);
    await esperar(300);
  }
  ee = await guardadoAhora();
  chequear('«Agregar»: el foco sigue en el botón tocado después de repintar', await c.evaluarSeguro(`document.activeElement?.dataset.agregar === 'panel'`));
  let enFrontal = elementosDe(ee, 'frontal');
  const montados = enFrontal.some((a, i) => enFrontal.some((b, j) => j > i && seSolapan(a, b, ee.H)));
  chequear('muro de los parlantes: televisor y dos paneles, sin montarse', enFrontal.map((x) => x.tipo).join(',') === 'televisor,panel,panel' && !montados, JSON.stringify(enFrontal));
  const nombresFrontal = nombresElementos(ee, 'frontal', 'es');
  const filasEl = await c.evaluarSeguro(`[...document.querySelectorAll('#cuerpo [data-elegir-elemento]')].map((b) => b.textContent.trim())`);
  chequear('la tabla: una fila por elemento, con los nombres del panel', JSON.stringify(filasEl) === JSON.stringify(enFrontal.map((x) => nombresFrontal.get(x.id))), filasEl.join(' | '));
  const [panel1, panel2] = enFrontal.filter((x) => x.tipo === 'panel');
  // Escribir una distancia: el panel va al lugar libre más cercano, como dice el estado (corrido en Node).
  const esperadoPanel = conMedidaElemento(ee, panel1.id, 'desde', 0.4);
  await c.evaluarSeguro(`(() => { const i = document.getElementById('el-${panel1.id}-desde'); i.focus(); i.select(); return true; })()`);
  await c.send('Input.insertText', { text: '0,40' });
  await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await esperar(500);
  ee = await guardadoAhora();
  chequear('escribir 0,40 m: el panel queda donde lo deja el estado, sin montarse', JSON.stringify(ee.elementos) === JSON.stringify(esperadoPanel.elementos), JSON.stringify(elementosDe(ee, 'frontal').map((x) => [x.id, x.posM])));
  chequear('escribir una medida: ese elemento queda elegido (su marco se ve en la sala)', (await presionado(`#cuerpo [data-elegir-elemento="${panel1.id}"]`)) === 'true');
  await c.captura('18a-elementos-1440-es');
  // Elegir en la tabla y borrar con la tecla Supr (el foco queda en el botón, no en un campo).
  // Ya estaba elegido: el clic no lo suelta (antes era un interruptor y el Supr no borraba nada).
  await c.clic(`#cuerpo [data-elegir-elemento="${panel1.id}"]`);
  await esperar(250);
  chequear('elegir en la tabla: la fila queda marcada (un segundo clic no la suelta)', (await presionado(`#cuerpo [data-elegir-elemento="${panel1.id}"]`)) === 'true');
  await c.captura('18b-elegido-1440-es');
  await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Delete', code: 'Delete', windowsVirtualKeyCode: 46 });
  await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Delete', code: 'Delete', windowsVirtualKeyCode: 46 });
  await esperar(400);
  ee = await guardadoAhora();
  chequear('Supr: el elemento elegido se borra (y sólo ese)', !ee.elementos.some((x) => x.id === panel1.id) && elementosDe(ee, 'frontal').length === 2, JSON.stringify(elementosDe(ee, 'frontal').map((x) => x.id)));
  const anunciado = await c.evaluarSeguro(`[...document.querySelectorAll('#panel p[role="status"]')].map((x) => x.textContent).join(' | ')`);
  chequear('Supr: se anuncia a los lectores de pantalla', anunciado.includes(es.sala3d.quitado({ objeto: nombresFrontal.get(panel1.id) })), anunciado);
  // «Quitar» en la fila: lo mismo, sin teclado.
  await c.clic(`#cuerpo [data-quitar-elemento="${panel2.id}"]`);
  await esperar(300);
  ee = await guardadoAhora();
  enFrontal = elementosDe(ee, 'frontal');
  chequear('«Quitar»: borra ese elemento; el televisor sigue', enFrontal.length === 1 && enFrontal[0].tipo === 'televisor', JSON.stringify(enFrontal));
  // Esc suelta el elegido.
  await c.clic(`#cuerpo [data-elegir-elemento="${enFrontal[0].id}"]`);
  await esperar(250);
  await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await esperar(300);
  ee = await guardadoAhora();
  chequear('Esc: suelta el elegido y no borra nada', (await presionado(`#cuerpo [data-elegir-elemento="${enFrontal[0].id}"]`)) === 'false' && elementosDe(ee, 'frontal').length === 1);
  await c.clic('#cuerpo [data-superficie="posterior"]');
  await esperar(200);
  await c.clic('#cuerpo [data-agregar="cuadro"]');
  await esperar(300);
  ee = await guardadoAhora();
  chequear('muro del fondo: un cuadro, aparte del televisor', elementosDe(ee, 'posterior').map((x) => x.tipo).join(',') === 'cuadro' && elementosDe(ee, 'frontal').length === 1);
  await c.clic('#cuerpo [data-superficie="piso"]');
  await esperar(200);
  await c.clic('#cuerpo [data-material="porcelanato"]');
  await esperar(300);
  await c.clic('#cuerpo [data-alfombra="no"]');
  await esperar(300);
  ee = await guardadoAhora();
  chequear('piso de porcelanato y sin alfombra: guardado', ee.piso === 'porcelanato' && ee.alfombra === false);
  await c.clic('#cuerpo [data-alfombra="si"]');
  await esperar(300);
  chequear('la alfombra vuelve', (await guardadoAhora()).alfombra === true);
  await c.clic('#cuerpo [data-superficie="techo"]');
  await esperar(200);
  await c.clic('#cuerpo [data-material="hormigon"]');
  await esperar(300);
  chequear('cielo de hormigón: guardado', (await guardadoAhora()).techo === 'hormigon');
  await c.captura('18-muros-1440-es');

  // Elementos en la sala: el televisor del muro de los parlantes se encuentra barriendo el
  // cursor «grab» (ficha `sala3d`), se arrastra por su muro, queda elegido y Supr lo borra;
  // un toque lo elige y abre Muros en su fila.
  console.log('\n--- 8c. elementos del muro en la sala ---');
  const conTele = await c.evaluarSeguro(`localStorage.getItem(${JSON.stringify(CLAVE)})`);
  const tele = elementosDe(await guardadoAhora(), 'frontal')[0];
  await restaurar(conTele);
  const manchasEl = await barrer();
  let puntoTele = null;
  let movidoTele = null;
  for (const p of [...manchasEl.flatMap((b) => b.candidatos), ...manchasEl.flatMap((b) => b.puntos)]) {
    await restaurar(conTele);
    await c.arrastrar({ x: p.x, y: p.y }, { x: p.x + 40, y: p.y - 24 }, 8);
    await esperar(300);
    const despues = await guardadoAhora();
    const t2 = despues.elementos.find((x) => x.id === tele.id);
    if (t2 && (t2.posM !== tele.posM || t2.alturaM !== tele.alturaM)) {
      puntoTele = p;
      movidoTele = despues;
      break;
    }
  }
  chequear('el televisor se toma en la sala (cursor «grab») y se arrastra', !!puntoTele, `${manchasEl.length} manchas`);
  if (puntoTele && movidoTele) {
    const t2 = movidoTele.elementos.find((x) => x.id === tele.id);
    const r = rangoCentro('televisor', 'frontal', limitesDe(movidoTele), movidoTele.H);
    chequear(
      'arrastrado: sigue en su muro, dentro de él, y se corre y sube',
      t2.muro === 'frontal' && t2.posM >= r.posMin && t2.posM <= r.posMax && t2.alturaM >= r.altMin && t2.alturaM <= r.altMax && t2.posM !== tele.posM && t2.alturaM > tele.alturaM,
      `${tele.posM}, ${tele.alturaM} → ${t2.posM}, ${t2.alturaM}`
    );
    chequear('arrastrar un elemento no mueve ningún equipo', JSON.stringify(movidoTele.posiciones) === JSON.stringify(leerConfigurador(conTele, () => true).posiciones));
    await c.captura('18c-tele-arrastrado-1440-es');
    await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Delete', code: 'Delete', windowsVirtualKeyCode: 46 });
    await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Delete', code: 'Delete', windowsVirtualKeyCode: 46 });
    await esperar(400);
    chequear('lo arrastrado queda elegido: Supr lo borra', !(await guardadoAhora()).elementos.some((x) => x.id === tele.id));
    // Recargar conserva el lugar: la tabla de Muros lo dice igual que el estado.
    await restaurar(conTele);
    await c.arrastrar({ x: puntoTele.x, y: puntoTele.y }, { x: puntoTele.x + 40, y: puntoTele.y - 24 }, 8);
    await esperar(300);
    const otraVez = await guardadoAhora();
    await recargar();
    await c.clic('#chips [data-seccion="muros"]');
    await esperar(300);
    await c.clic('#cuerpo [data-superficie="frontal"]');
    await esperar(300);
    const valorDesde = await c.evaluarSeguro(`document.getElementById('el-${tele.id}-desde')?.value ?? null`);
    chequear('recargar: el televisor sigue donde quedó', valorDesde === num(medidaElemento(otraVez, tele.id).desdeM, 2, 'es'), `${valorDesde}`);
    // Un toque (sin arrastrar) lo elige y abre Muros en su muro.
    await restaurar(conTele);
    await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: puntoTele.x, y: puntoTele.y });
    await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: puntoTele.x, y: puntoTele.y, button: 'left', clickCount: 1 });
    await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: puntoTele.x, y: puntoTele.y, button: 'left', clickCount: 1 });
    await esperar(500);
    const tocado = await estado();
    chequear(
      'tocar el televisor: abre Muros en el muro de los parlantes con su fila elegida',
      tocado.activa === 'muros' && (await presionado('#cuerpo [data-superficie="frontal"]')) === 'true' && (await presionado(`#cuerpo [data-elegir-elemento="${tele.id}"]`)) === 'true',
      tocado.activa
    );
    await c.captura('18d-tele-tocado-1440-es');
    await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
    await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
    await esperar(400);
    chequear('Borrar (Mac): también lo quita', !(await guardadoAhora()).elementos.some((x) => x.id === tele.id));
    await restaurar(conTele);
  }

  // Tocar un muro en la sala abre Muros con ese muro.
  await c.clic('#chips [data-seccion="numeros"]');
  await esperar(300);
  const lienzo = await c.centroDe('#sala3d-canvas');
  let muroTocado = null;
  for (const [fx, fy] of [[0.5, 0.28], [0.35, 0.3], [0.62, 0.3], [0.2, 0.45], [0.8, 0.45], [0.5, 0.2]]) {
    const x = lienzo.left + lienzo.w * fx;
    const y = lienzo.top + lienzo.h * fy;
    await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    await esperar(300);
    if ((await estado()).activa === 'muros') {
      muroTocado = await c.evaluarSeguro(`document.querySelector('#cuerpo [data-superficie][aria-pressed="true"]')?.dataset.superficie ?? null`);
      break;
    }
  }
  chequear('tocar un muro en la sala abre Muros con ese muro elegido', ['frontal', 'posterior', 'izquierdo', 'derecho'].includes(muroTocado), String(muroTocado));

  // Ver el sonido: los rebotes de la regla del motor, superficie por superficie.
  await c.clic('#chips [data-seccion="sonido"]');
  await esperar(400);
  ee = await guardadoAhora();
  const filtro = evaluarFiltroPeine(disposicionDe(ee), materialesDe(ee));
  const grupos = reflexionesPorSuperficie(filtro);
  const puntos = await c.evaluarSeguro(`Object.fromEntries([...document.querySelectorAll('#cuerpo [data-superficie]')].map((b) => [b.dataset.superficie, b.querySelector('.punto')?.className.replace('punto', '').trim() ?? null]))`);
  chequear('Ver el sonido: cada superficie con el estado que da el motor', grupos.every((g) => puntos[g.superficie] === g.estado), JSON.stringify(puntos));
  // El asiento contra el muro de atrás (0,8 m, criterio del sitio): la misma regla, corrida en Node.
  const avisoMuroAhora = () => c.evaluarSeguro(`document.querySelector('#cuerpo [data-aviso="muro-trasero"]')?.textContent ?? null`);
  const muroEsp = evaluarAsientoMuroTrasero(salaDe(ee), disposicionDe(ee).puntoDulce.y, materialesDe(ee).muroPosterior);
  const avisoMuro = await avisoMuroAhora();
  info(`asiento → muro de atrás según el motor: ${muroEsp.distanciaM.toFixed(2)} m (${muroEsp.severidad})`);
  chequear('Ver el sonido: el aviso del muro de atrás aparece justo cuando la regla del motor lo da', (muroEsp.severidad === 'warn') === (avisoMuro !== null), `aviso: ${avisoMuro ? 'sí' : 'no'}`);
  if (avisoMuro !== null) chequear('el aviso dice la distancia que calcula el motor', avisoMuro.includes(`${num(muroEsp.distanciaM, 2, 'es')} m`), avisoMuro.slice(0, 140));
  if (avisoMuro !== null) {
    chequear(
      'el aviso rotula los 0,8 m como criterio del sitio y cita el ideal profesional, sin CEDIA',
      avisoMuro.includes('criterio del sitio') && avisoMuro.includes(`${num(muroEsp.idealM, 1, 'es')} m o más`) && !/CEDIA|RP22/.test(avisoMuro),
      avisoMuro.slice(0, 240)
    );
  }
  const fuertes = grupos.filter((g) => g.estado === 'fuerte').map((g) => g.superficie);
  info(`rebotes fuertes según el motor: ${fuertes.join(', ') || 'ninguno'}`);
  const abiertaEn = await c.evaluarSeguro(`document.querySelector('#cuerpo [data-superficie][aria-pressed="true"]')?.dataset.superficie ?? null`);
  chequear('Ver el sonido abre en un rebote fuerte, si hay', fuertes.length === 0 || fuertes.includes(abiertaEn), String(abiertaEn));
  await c.captura('19-sonido-1440-es');
  let tratable = fuertes.find((sup) => tratarResuelve(ee, disposicionDe(ee), sup));
  if (!tratable) {
    // Con 4,2 m de frente, los rebotes laterales caen bajo 200 Hz: se angosta la sala.
    info('ningún rebote que «Tratar» resuelva con este frente: se prueba con 3,0 m');
    await c.clic('#chips [data-seccion="sala"]');
    await esperar(300);
    await deslizar('W', 3.0);
    await c.clic('#chips [data-seccion="sonido"]');
    await esperar(400);
    ee = await guardadoAhora();
    const grupos3 = reflexionesPorSuperficie(evaluarFiltroPeine(disposicionDe(ee), materialesDe(ee)));
    const puntos3 = await c.evaluarSeguro(`Object.fromEntries([...document.querySelectorAll('#cuerpo [data-superficie]')].map((b) => [b.dataset.superficie, b.querySelector('.punto')?.className.replace('punto', '').trim() ?? null]))`);
    chequear('frente de 3,0 m: cada superficie con el estado que da el motor', grupos3.every((g) => puntos3[g.superficie] === g.estado), JSON.stringify(puntos3));
    tratable = grupos3.filter((g) => g.estado === 'fuerte').map((g) => g.superficie).find((sup) => tratarResuelve(ee, disposicionDe(ee), sup));
    if (tratable) {
      await c.clic(`#cuerpo [data-superficie="${tratable}"]`);
      await esperar(400);
      await c.captura('19b-sonido-3m-1440-es');
    }
  }
  chequear('hay un rebote fuerte que «Tratar» resuelve', !!tratable, String(tratable));
  if (tratable) {
    await c.clic(`#cuerpo [data-superficie="${tratable}"]`);
    await esperar(300);
    await c.clic(`#cuerpo [data-tratar="${tratable}"]`);
    await esperar(500);
    const tratado = await guardadoAhora();
    const esperado = tratarSuperficie(ee, tratable);
    chequear(`Tratar ${tratable}: cambia el material como dice el estado`, JSON.stringify(materialesDe(tratado)) === JSON.stringify(materialesDe(esperado)), JSON.stringify(materialesDe(tratado)));
    const despues = await c.evaluarSeguro(`document.querySelector('#cuerpo [data-superficie="${tratable}"] .punto')?.className ?? ''`);
    chequear(`Tratar ${tratable}: el rebote deja de ser fuerte`, !despues.includes('fuerte'), despues);
    await c.captura('20-tratado-1440-es');
  } else info('ningún rebote fuerte que «Tratar» resuelva en esta sala');

  // Graves (ADR-016): el mapa del motor en el piso; el panel dice lo mismo que el cálculo corrido en Node.
  console.log('\n--- 8c. graves ---');
  const antesGraves = await c.evaluarSeguro(`localStorage.getItem(${JSON.stringify(CLAVE)})`);
  chequear('Ver el sonido: «Reflexiones» encendido y «Graves» apagado al abrir', (await presTog('reflexiones')) === 'true' && (await presTog('graves')) === 'false', `${await presTog('reflexiones')}/${await presTog('graves')}`);
  await c.clic('#cuerpo [data-tog="graves"]');
  await esperar(600);
  chequear('«Graves»: el botón queda encendido y con el foco', (await presTog('graves')) === 'true' && (await c.evaluarSeguro(`document.activeElement?.dataset.tog === 'graves'`)) === true);
  const gravesALaVista = await c.evaluarSeguro(`(() => { const p = document.getElementById('cuerpo').getBoundingClientRect(); const f = document.querySelector('#cuerpo .fact.graves')?.getBoundingClientRect(); return f ? [Math.round(f.top), Math.round(p.top), Math.round(p.bottom)] : null; })()`);
  chequear('«Graves»: lo que dice del asiento queda a la vista, sin desplazar el panel', !!gravesALaVista && gravesALaVista[0] >= gravesALaVista[1] - 1 && gravesALaVista[0] < gravesALaVista[2] - 40, JSON.stringify(gravesALaVista));
  ee = await guardadoAhora();
  await revisarGraves(gravesDe(ee, disposicionDe(ee), subsDe(ee)), 'es', 'sin subwoofer');
  await c.captura('19c-graves-1440-es');
  if ((await estado()).modo === es.sala3d.botonPlanta) {
    await c.clic('#btn-modo');
    await esperar(700);
    await c.captura('19d-graves-planta-1440-es');
    await c.clic('#btn-modo');
    await esperar(500);
  }
  await c.clic('#cuerpo [data-tog="reflexiones"]');
  await esperar(400);
  chequear('sólo «Graves»: la lista de rebotes se va del panel', (await presTog('reflexiones')) === 'false' && (await c.evaluarSeguro(`document.querySelectorAll('#cuerpo [data-superficie]').length`)) === 0);
  const muroAhora = evaluarAsientoMuroTrasero(salaDe(ee), disposicionDe(ee).puntoDulce.y, materialesDe(ee).muroPosterior);
  chequear('sólo «Graves»: el aviso del muro de atrás sigue a la vista si la regla lo da', ((await avisoMuroAhora()) !== null) === (muroAhora.severidad === 'warn'), muroAhora.severidad);
  await c.captura('19e-solo-graves-1440-es');
  await c.clic('#cuerpo [data-tog="graves"]');
  await esperar(400);
  chequear('los dos apagados: el panel dice qué elegir', (await c.evaluarSeguro(`document.getElementById('cuerpo').textContent`)).includes(es.sala3d.verNada));
  // Con sólo «Graves», tocar un muro en la sala muestra sus rebotes y el panel baja hasta ellos.
  const lienzoG = await c.centroDe('#sala3d-canvas');
  let rebotesPorToque = null;
  for (const [fx, fy] of [[0.5, 0.28], [0.35, 0.3], [0.62, 0.3], [0.2, 0.45], [0.8, 0.45], [0.5, 0.2]]) {
    if ((await estado()).activa !== 'sonido') {
      await c.clic('#chips [data-seccion="sonido"]');
      await esperar(400);
    }
    if ((await presTog('graves')) !== 'true') {
      await c.clic('#cuerpo [data-tog="graves"]');
      await esperar(400);
    }
    if ((await presTog('reflexiones')) !== 'false') {
      await c.clic('#cuerpo [data-tog="reflexiones"]');
      await esperar(400);
    }
    const x = lienzoG.left + lienzoG.w * fx;
    const y = lienzoG.top + lienzoG.h * fy;
    await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    await esperar(900);
    if ((await estado()).activa === 'sonido' && (await presTog('reflexiones')) === 'true') {
      rebotesPorToque = await c.evaluarSeguro(`(() => { const p = document.getElementById('cuerpo').getBoundingClientRect(); const l = document.getElementById('lab-superficie')?.getBoundingClientRect(); return { superficie: document.querySelector('#cuerpo [data-superficie][aria-pressed="true"]')?.dataset.superficie ?? null, graves: !!document.querySelector('#cuerpo .fact.graves'), rotulo: l ? [Math.round(l.top), Math.round(p.top), Math.round(p.bottom)] : null }; })()`);
      break;
    }
  }
  chequear('sólo «Graves» y tocar un muro en la sala: aparecen sus rebotes, sin apagar el grave', !!rebotesPorToque && rebotesPorToque.graves && ['frontal', 'posterior', 'izquierdo', 'derecho'].includes(rebotesPorToque.superficie), JSON.stringify(rebotesPorToque));
  const rot = rebotesPorToque?.rotulo;
  chequear('… y el panel baja solo hasta «Rebote en»', !!rot && rot[0] >= rot[1] - 1 && rot[0] < rot[2] - 40, JSON.stringify(rot));
  await c.captura('19g-graves-toque-muro-1440-es');
  // Sin el muro de atrás en el cálculo, el modelo de sala cerrada no vale: el panel lo dice y no dibuja.
  await c.clic('#chips [data-seccion="muros"]');
  await esperar(300);
  await c.clic('#cuerpo [data-superficie="posterior"]');
  await esperar(200);
  chequear('Muros: el muro del fondo ofrece «vacío» (la abertura)', await c.evaluarSeguro(`!!document.querySelector('#cuerpo [data-material="vacio"]')`));
  await c.clic('#cuerpo [data-material="vacio"]');
  await esperar(300);
  await c.clic('#chips [data-seccion="sonido"]');
  await esperar(400);
  if ((await presTog('graves')) !== 'true') {
    await c.clic('#cuerpo [data-tog="graves"]');
    await esperar(500);
  }
  ee = await guardadoAhora();
  const gAbierta = gravesDe(ee, disposicionDe(ee), subsDe(ee));
  chequear('muro del fondo abierto: el motor no calcula el mapa', gAbierta.mapa.codigo === 'graves-muro-abierto', gAbierta.mapa.codigo);
  await revisarGraves(gAbierta, 'es', 'muro del fondo abierto');
  await c.captura('19f-graves-sin-muro-1440-es');
  await restaurar(antesGraves);

  // Medidas: cotas en la sala y la tabla editable.
  await c.clic('#chips [data-seccion="medidas"]');
  await esperar(400);
  chequear('Medidas: el botón «Medidas» queda encendido', (await presionado('#btn-medidas')) === 'true');
  const cotasVisibles = () => c.evaluarSeguro(`[...document.querySelectorAll('#etiquetas-cotas .cota')].filter((x) => !x.hidden).map((x) => x.textContent)`);
  let cv = await cotasVisibles();
  chequear('Medidas: dos cotas del objeto elegido, en metros', cv.length === 2 && cv.every((x) => / m$/.test(x)), cv.join(' | '));
  const filas = await c.evaluarSeguro(`document.querySelectorAll('#cuerpo table.mt tbody tr').length`);
  chequear('Medidas: una fila por objeto dibujado (parlantes, asiento y rack; sin comedor en sala cerrada)', filas === 4, String(filas));
  await c.clic('#cuerpo [data-cotas="todas"]');
  await esperar(400);
  cv = await cotasVisibles();
  chequear('cotas de todos: dos por objeto', cv.length >= 6, String(cv.length));
  await c.captura('21-cotas-todas-1440-es');
  await c.evaluarSeguro(`(() => { const i = document.getElementById('m-parlanteIzq-izq'); i.focus(); i.select(); return true; })()`);
  await c.send('Input.insertText', { text: '0,80' });
  await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await esperar(500);
  ee = await guardadoAhora();
  const pi = ee.posiciones.parlanteIzq;
  const pd = ee.posiciones.parlanteDer;
  chequear('escribir 0,80 m: el parlante izquierdo queda a 0,80 m del muro izquierdo', !!pi && Math.abs(pi.x - 0.8) < 1e-9, JSON.stringify(pi));
  chequear('modo normal: el derecho lo sigue en espejo', !!pd && Math.abs(pd.x - (ee.W - 0.8)) < 1e-9 && Math.abs(pd.y - pi.y) < 1e-9, JSON.stringify(pd));
  chequear('la tabla muestra el valor nuevo', (await c.evaluarSeguro(`document.getElementById('m-parlanteIzq-izq')?.value`)) === '0,80');
  await recargar();
  ee = await guardadoAhora();
  chequear('recargar conserva la medida escrita', !!ee.posiciones.parlanteIzq && Math.abs(ee.posiciones.parlanteIzq.x - 0.8) < 1e-9);
  await c.clic('#chips [data-seccion="medidas"]');
  await esperar(300);
  await c.clic('#btn-medidas');
  await esperar(300);
  chequear('apagar «Medidas»: no quedan cotas en la sala', (await cotasVisibles()).length === 0 && (await presionado('#btn-medidas')) === 'false');

  // Los números: las cifras del mismo análisis que la vista simple.
  await c.clic('#chips [data-seccion="numeros"]');
  await esperar(400);
  const spk = resolverEquipo('spk', ee.spk);
  const amp = resolverEquipo('amp', ee.amp);
  const dEsp = disposicionDe(ee);
  const aEsp = analizarCompartido({ spk, amp, dac: ee.dac ? resolverEquipo('dac', ee.dac) : null, streamer: ee.streamer ? resolverEquipo('streamer', ee.streamer) : null, sala: salaDe(ee), materiales: materialesDe(ee), lvl: ee.lvl }, 'es');
  const sEsp = construirSnapshot(aEsp, dEsp, ee.posiciones.asiento !== undefined, ee.lvl, ee.genero, 'es');
  const cifras = await c.evaluarSeguro(`Object.fromEntries([...document.querySelectorAll('#cuerpo dl.cifras dt')].map((dt) => [dt.textContent, dt.nextElementSibling?.firstChild?.textContent ?? '']))`);
  const splPantalla = cifras[es.sala3d.cifraSpl] ?? '';
  chequear('Los números: el nivel en el asiento es el del análisis de la vista simple', splPantalla.startsWith(`${num(sEsp.resPot.splDisponibleDb, 1, 'es')} dB`), `${splPantalla} vs ${num(sEsp.resPot.splDisponibleDb, 1, 'es')}`);
  const reglas = await c.evaluarSeguro(`[...document.querySelectorAll('#cuerpo details.regla')].map((d) => d.querySelector('.capa')?.textContent ?? '')`);
  chequear('Los números: cada regla con su capa a la vista', reglas.length >= 8 && reglas.every((x) => x.length > 0), `${reglas.length} reglas`);
  const cifraMuro = cifras[es.sala3d.cifraAsientoMuro] ?? '';
  const cifraEsp = sEsp.resMuroTrasero.codigo === 'sin-muro-trasero' ? es.sala3d.cifraSinMuro : `${num(sEsp.resMuroTrasero.distanciaM, 2, 'es')} m`;
  chequear('Los números: el asiento al muro de atrás es la cifra del análisis de la vista simple', cifraMuro === cifraEsp, `${cifraMuro} vs ${cifraEsp}`);
  await c.captura('22-numeros-1440-es');
  await revisarIdioma('es');
  await revisarAncho('1440 px ES (Los números)', 1440);

  // Más fondo: el asiento se aleja del muro de atrás y el aviso tiene que irse.
  await c.clic('#chips [data-seccion="sala"]');
  await esperar(300);
  await deslizar('L', 5.0);
  await c.clic('#chips [data-seccion="sonido"]');
  await esperar(400);
  ee = await guardadoAhora();
  const muroLejos = evaluarAsientoMuroTrasero(salaDe(ee), disposicionDe(ee).puntoDulce.y, materialesDe(ee).muroPosterior);
  const avisoLejos = await avisoMuroAhora();
  info(`fondo de 5,0 m: asiento → muro de atrás ${muroLejos.distanciaM.toFixed(2)} m (${muroLejos.severidad})`);
  chequear('fondo de 5,0 m: el aviso del muro de atrás sigue a la regla del motor', (muroLejos.severidad === 'warn') === (avisoLejos !== null), `aviso: ${avisoLejos ? 'sí' : 'no'}`);
  chequear('el aviso del muro de atrás se probó cerca y lejos (los dos estados)', new Set([muroEsp.severidad, muroLejos.severidad]).size === 2, `${muroEsp.severidad} / ${muroLejos.severidad}`);
  await c.captura('22b-sonido-fondo-5m-1440-es');

  // ================= 8d. Parlantes de columna, forma elegida, búsqueda sin servidor =================
  console.log('\n--- 8d. columna, forma elegida y búsqueda sin servidor ---');
  await restaurar(base);
  const miSala = () =>
    c.evaluarSeguro(`({ apoyo: !!document.querySelector('#cuerpo [data-campo="apoyoParlantes"]'), tipo: !!document.querySelector('#cuerpo [data-campo="formaParlante"]'), texto: document.getElementById('cuerpo').innerText })`);
  // a) «Sobre el mueble» elegido con un parlante de estante; después, uno de columna del catálogo.
  await c.clic('#chips [data-seccion="sala"]');
  await esperar(300);
  await c.clic('#cuerpo button[data-campo="apoyoParlantes"][data-valor="mueble"]');
  await esperar(400);
  chequear('columna: antes, «Sobre el mueble» con el parlante de estante', (await pulsado('apoyoParlantes', 'mueble')) === 'true');
  await c.clic('#chips [data-seccion="spk"]');
  await esperar(300);
  await escribir('sopra');
  await esperar(400);
  lista = await items();
  chequear('columna: «sopra» encuentra el Focal Sopra N°2', lista.some((x) => x.id === 'focal-sopra-n2'), lista.map((x) => x.id).join(', '));
  await c.clic('#res .resultado-item[data-elegir-id="focal-sopra-n2"]');
  await esperar(2300);
  await c.clic('#chips [data-seccion="sala"]');
  await esperar(300);
  let ms = await miSala();
  chequear('columna: Mi sala no ofrece atriles ni mueble, ni pregunta el tipo', !ms.apoyo && !ms.tipo, JSON.stringify({ apoyo: ms.apoyo, tipo: ms.tipo }));
  chequear('columna: lo explica en pantalla', ms.texto.includes(es.sala3d.apoyoColumna));
  await c.captura('24-columna-1440-es');
  await c.clic('#chips [data-seccion="medidas"]');
  await esperar(400);
  // En modo normal el rack no se mueve: su fila existe pero sin campos (solo `data-elegir`).
  chequear('columna: sin mueble, el rack vuelve a estar aparte (tiene su fila en Medidas)', await c.evaluarSeguro(`!!document.querySelector('#cuerpo table.mt button[data-elegir="rack"]')`));
  await c.clic('#btn-medidas');
  await esperar(200);
  // b) Un parlante hallado en internet, sin forma en su ficha: la persona elige.
  await c.clic('#chips [data-seccion="spk"]');
  await esperar(300);
  const p8 = pedidos.length;
  await escribir('Wxqz Torre 5');
  await esperar(2300);
  chequear('sin forma: la búsqueda en internet (simulada) sale sola', pedidos.length === p8 + 1, `pedidos=${pedidos.length - p8}`);
  let g8 = await guardadoAhora();
  if (g8.spk !== FALSO_PARLANTE.id) {
    lista = await items();
    if (lista.some((x) => x.id === FALSO_PARLANTE.id)) await c.clic(`#res .resultado-item[data-elegir-id="${FALSO_PARLANTE.id}"]`);
    await esperar(500);
    g8 = await guardadoAhora();
  }
  chequear('sin forma: el parlante hallado queda elegido', g8.spk === FALSO_PARLANTE.id, `${g8.spk}`);
  await esperar(1900);
  await c.clic('#chips [data-seccion="sala"]');
  await esperar(300);
  ms = await miSala();
  chequear('sin forma: Mi sala pregunta el tipo, con «De estante» por defecto', ms.tipo && (await pulsado('formaParlante', 'atril')) === 'true' && ms.texto.includes(es.sala3d.notaFormaParlante));
  chequear('sin forma, de estante: sigue la elección de atriles o mueble', ms.apoyo);
  await c.clic('#cuerpo button[data-campo="formaParlante"][data-valor="columna"]');
  await esperar(500);
  g8 = await guardadoAhora();
  ms = await miSala();
  chequear('«De columna»: queda guardado, y desaparecen atriles y mueble', g8.formaParlante === 'columna' && !ms.apoyo && ms.texto.includes(es.sala3d.apoyoColumna), JSON.stringify({ forma: g8.formaParlante, apoyo: ms.apoyo }));
  await c.captura('25-sin-forma-columna-1440-es');
  // c) Sin servidor de búsqueda (como la copia local): un solo aviso, claro, y qué hacer.
  await c.clic('#chips [data-seccion="spk"]');
  await esperar(300);
  await escribir('Nodisp 1');
  await esperar(2300);
  const fallo = await c.evaluarSeguro(`({ estado: document.querySelector('#res .resultado-estado')?.textContent ?? '', intro: document.querySelector('#res .manual-intro')?.textContent ?? '', texto: document.getElementById('res')?.innerText ?? '' })`);
  chequear('sin servidor: avisa que la búsqueda en internet no está disponible', fallo.estado === es.config.buscarEstadoNoDisponible, fallo.estado);
  chequear('sin servidor: dice qué hacer, sin prometer «avisar al sitio» ni datos a mano', fallo.intro === es.config.buscarSinResultadoSinAvisar && !/avis|a mano/i.test(fallo.texto), fallo.texto);
  await c.captura('26-sin-servidor-1440-es');

  // ================= 8e. Subwoofer: uno o dos, sólo dibujo =================
  console.log('\n--- 8e. subwoofer ---');
  await restaurar(base);
  /** Las tres distancias de la fila de un objeto en Medidas (izq · der · frente); `null` sin fila. */
  const filaMedidas = (objeto) =>
    c.evaluarSeguro(
      `(() => { const b = document.querySelector('#cuerpo table.mt button[data-elegir="${objeto}"]'); return b ? [...b.closest('tr').querySelectorAll('td')].map((td) => td.querySelector('input')?.value ?? td.textContent.trim()) : null; })()`
    );
  const textoCuerpo = () => c.evaluarSeguro(`document.getElementById('cuerpo').innerText`);
  await c.clic('#chips [data-seccion="sub"]');
  await esperar(300);
  s = await estado();
  chequear('Subwoofer: la sección abre con «Ninguno»', s.activa === 'sub' && (await pulsado('subwoofers', 'ninguno')) === 'true', s.activa);
  chequear('Subwoofer: dice que sólo se dibuja y cómo moverlo', (await textoCuerpo()).includes(es.sala3d.notaSub));
  chequear('Subwoofer: sin elegir, ni tamaño ni ubicación, y la sección sin completar', (await c.evaluarSeguro(`!document.querySelector('#cuerpo [data-campo="tamanoSubwoofer"]') && !document.querySelector('#cuerpo [data-campo="ubicacionSubwoofers"]')`)) && !s.completas.includes('sub'));
  await c.clic('#cuerpo button[data-campo="subwoofers"][data-valor="uno"]');
  await esperar(350);
  await c.captura('27-sub-cae-1440-es');
  ee = await guardadoAhora();
  s = await estado();
  chequear('«Uno»: queda guardado y la sección se marca completa', ee.subwoofers === 'uno' && s.completas.includes('sub'), `${ee.subwoofers} · ${s.completas.join(',')}`);
  chequear('«Uno»: aparece el tamaño, «Compacto» por defecto', (await pulsado('tamanoSubwoofer', 'chico')) === 'true');
  chequear('«Uno»: el foco queda en el botón tocado', await c.evaluarSeguro(`document.activeElement?.dataset.campo === 'subwoofers' && document.activeElement?.dataset.valor === 'uno'`));
  await esperar(1900);
  s = await estado();
  chequear('después de elegirlo: el panel sigue en Subwoofer (el tamaño se elige ahí)', s.activa === 'sub', s.activa);
  await c.captura('27b-sub-uno-1440-es');
  // En pantalla queda junto al parlante derecho: los dos se tienen que poder tomar.
  const conSub = await c.evaluarSeguro(`localStorage.getItem(${JSON.stringify(CLAVE)})`);
  const { mapa: mapaSub } = await mapearObjetos(conSub, ['parlanteDer', 'sub1']);
  chequear('con el subwoofer puesto: se alcanzan el parlante derecho y el subwoofer', !!mapaSub.parlanteDer && !!mapaSub.sub1, Object.keys(mapaSub).join(','));
  // Medidas: su fila, donde lo pone la maqueta (0,33 m del muro de los parlantes).
  await c.clic('#chips [data-seccion="medidas"]');
  await esperar(400);
  // Donde lo dibuja la sala: el lugar de la maqueta o, si ahí se monta en algo, el libre más cercano (ADR-018).
  const p1 = visualDelConfigurador(ee).subwoofers.sub1.posicion;
  const p1Maqueta = subwooferPorDefecto(salaDe(ee), 'lados', 'sub1');
  info(`subwoofer: la maqueta lo pone en (${p1Maqueta.x.toFixed(3)}, ${p1Maqueta.y.toFixed(3)}) m; la sala lo dibuja en (${p1.x.toFixed(3)}, ${p1.y.toFixed(3)}) m`);
  let f1 = await filaMedidas('sub1');
  chequear('Medidas: el subwoofer tiene su fila; el segundo, todavía no', !!f1 && (await filaMedidas('sub2')) === null, JSON.stringify(f1));
  chequear('Medidas: el subwoofer donde lo dibuja la sala, junto al parlante derecho', !!f1 && f1[0] === num(p1.x, 2, 'es') && f1[2] === num(p1.y, 2, 'es'), JSON.stringify({ f1, p1 }));
  chequear('el subwoofer por defecto no se monta en ningún objeto', montadosCon(ee, 'sub1').length === 0, montadosCon(ee, 'sub1').join(', '));
  chequear('Medidas, modo normal: el subwoofer no se escribe (quieto, como el rack)', await c.evaluarSeguro(`!document.getElementById('m-sub1-izq')`));
  // Dos iguales y esquinas opuestas.
  await c.clic('#chips [data-seccion="sub"]');
  await esperar(300);
  await c.clic('#cuerpo button[data-campo="subwoofers"][data-valor="dos"]');
  await esperar(500);
  ee = await guardadoAhora();
  chequear('«Dos iguales»: guardado, con «Uno a cada lado» por defecto', ee.subwoofers === 'dos' && (await pulsado('ubicacionSubwoofers', 'lados')) === 'true', ee.subwoofers);
  await c.captura('28-sub-dos-lados-1440-es');
  await c.clic('#cuerpo button[data-campo="ubicacionSubwoofers"][data-valor="opuestos"]');
  await esperar(500);
  ee = await guardadoAhora();
  chequear('«Esquinas opuestas»: guardado', ee.ubicacionSubwoofers === 'opuestos', ee.ubicacionSubwoofers);
  await c.captura('28b-sub-dos-opuestos-1440-es');
  // Graves con los dos: el mapa sale de los subwoofers y se compara con uno solo (la misma cuenta del motor).
  await c.clic('#chips [data-seccion="sonido"]');
  await esperar(400);
  if ((await presTog('graves')) !== 'true') {
    await c.clic('#cuerpo [data-tog="graves"]');
    await esperar(600);
  }
  ee = await guardadoAhora();
  await revisarGraves(gravesDe(ee, disposicionDe(ee), subsDe(ee)), 'es', 'dos subwoofers en esquinas opuestas');
  await c.captura('28c-graves-dos-opuestos-1440-es');
  await c.clic('#chips [data-seccion="sub"]');
  await esperar(300);
  await c.clic('#cuerpo button[data-campo="ubicacionSubwoofers"][data-valor="lados"]');
  await esperar(500);
  await c.clic('#chips [data-seccion="sonido"]');
  await esperar(400);
  ee = await guardadoAhora();
  await revisarGraves(gravesDe(ee, disposicionDe(ee), subsDe(ee)), 'es', 'dos subwoofers, uno a cada lado');
  await c.captura('28d-graves-dos-lados-1440-es');
  await c.clic('#chips [data-seccion="sub"]');
  await esperar(300);
  await c.clic('#cuerpo button[data-campo="ubicacionSubwoofers"][data-valor="opuestos"]');
  await esperar(500);
  ee = await guardadoAhora();
  chequear('de vuelta en «Esquinas opuestas» para seguir', ee.ubicacionSubwoofers === 'opuestos', ee.ubicacionSubwoofers);
  await c.clic('#chips [data-seccion="medidas"]');
  await esperar(400);
  const p2 = visualDelConfigurador(ee).subwoofers.sub2.posicion;
  const f2 = await filaMedidas('sub2');
  chequear('esquinas opuestas: el segundo, en la esquina del fondo a la izquierda', !!f2 && f2[0] === num(p2.x, 2, 'es') && f2[2] === num(p2.y, 2, 'es'), JSON.stringify({ f2, p2 }));
  chequear('esquinas opuestas: ninguno de los dos se monta en nada', montadosCon(ee, 'sub1').length === 0 && montadosCon(ee, 'sub2').length === 0, [...montadosCon(ee, 'sub1'), ...montadosCon(ee, 'sub2')].join(', '));
  // Mover libre: escribir una medida lo mueve, con el recorte de su tamaño.
  await c.clic('#btn-libre');
  await esperar(300);
  await c.evaluarSeguro(`(() => { const i = document.getElementById('m-sub2-izq'); i.focus(); i.select(); return true; })()`);
  await c.send('Input.insertText', { text: '0,05' });
  await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await esperar(500);
  ee = await guardadoAhora();
  const q2 = ee.posiciones.sub2;
  chequear('escribir 0,05 m: el subwoofer queda entero dentro de la sala (su centro a 0,22 m del muro)', !!q2 && Math.abs(q2.x - MARGEN_SUBWOOFER_M) < 1e-9, JSON.stringify(q2));
  await recargar();
  ee = await guardadoAhora();
  s = await estado();
  chequear('recargar: dos subwoofers, esquinas opuestas, el movido donde quedó y «Mover libre» encendido', ee.subwoofers === 'dos' && ee.ubicacionSubwoofers === 'opuestos' && !!ee.posiciones.sub2 && Math.abs(ee.posiciones.sub2.x - MARGEN_SUBWOOFER_M) < 1e-9 && s.libre === 'true', JSON.stringify({ n: ee.subwoofers, u: ee.ubicacionSubwoofers, p: ee.posiciones.sub2, libre: s.libre }));
  // Arrastre: el primero sigue donde lo encontró el mapeo (misma sala y misma cámara).
  if (mapaSub.sub1) {
    const antesSub = ee.posiciones.sub1 ?? null;
    await c.arrastrar(mapaSub.sub1, { x: mapaSub.sub1.x - 40, y: mapaSub.sub1.y + 25 }, 6);
    await esperar(300);
    ee = await guardadoAhora();
    const r1 = ee.posiciones.sub1;
    chequear('Mover libre: arrastrar el subwoofer lo mueve, dentro de la sala', !!r1 && JSON.stringify(r1) !== JSON.stringify(antesSub) && r1.x >= MARGEN_SUBWOOFER_M - 1e-9 && r1.x <= ee.W - MARGEN_SUBWOOFER_M + 1e-9 && r1.y >= MARGEN_SUBWOOFER_M - 1e-9, JSON.stringify(r1));
  } else info('el subwoofer no quedó a la vista al abrir: sin prueba de arrastre');
  // Tamaño grande; después, ninguno.
  await c.clic('#chips [data-seccion="sub"]');
  await esperar(300);
  await c.clic('#cuerpo button[data-campo="tamanoSubwoofer"][data-valor="grande"]');
  await esperar(500);
  ee = await guardadoAhora();
  chequear('«Grande»: guardado, sin perder dónde estaban', ee.tamanoSubwoofer === 'grande' && !!ee.posiciones.sub2, JSON.stringify({ t: ee.tamanoSubwoofer, p: ee.posiciones.sub2 }));
  await c.captura('29-sub-grandes-1440-es');
  await c.clic('#cuerpo button[data-campo="subwoofers"][data-valor="ninguno"]');
  await esperar(600);
  ee = await guardadoAhora();
  s = await estado();
  chequear('«Ninguno»: guardado, sin el segundo y sin tamaño a la vista', ee.subwoofers === 'ninguno' && !ee.posiciones.sub2 && !s.completas.includes('sub') && (await c.evaluarSeguro(`!document.querySelector('#cuerpo [data-campo="tamanoSubwoofer"]')`)), JSON.stringify({ n: ee.subwoofers, p2: ee.posiciones.sub2 ?? null }));
  await revisarIdioma('es');
  await revisarAncho('1440 px ES (Subwoofer)', 1440);

  // ================= 8f. Que los objetos no se atraviesen (ADR-018) =================
  console.log('\n--- 8f. los objetos no se atraviesan ---');
  /** Escribe una medida en la tabla de Medidas y la confirma con Enter; false si no está ese campo. */
  async function escribirMedida(id, texto) {
    const hay = await c.evaluarSeguro(`(() => { const i = document.getElementById(${JSON.stringify(id)}); if (!i) return false; i.focus(); i.select(); return true; })()`);
    if (!hay) return false;
    await c.send('Input.insertText', { text: texto });
    await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await esperar(500);
    return true;
  }
  // 1. El subwoofer, arrastrado contra el parlante derecho: frena al tocarlo, nunca se monta.
  if (mapaSub.sub1 && mapaSub.parlanteDer) {
    await restaurar(conSub);
    await c.clic('#btn-libre');
    await esperar(150);
    const p0 = visualDelConfigurador(leerConfigurador(conSub, () => true)).subwoofers.sub1.posicion;
    // De una vez hasta el otro lado del parlante en pantalla: sin choques, lo atravesaría. (Un
    // primer arrastre aparte no sirve: si el muro lo frena, el objeto ya no queda bajo el puntero.)
    const caja = await c.centroDe('#sala3d-canvas');
    const dentro = (v, a, b) => Math.min(b - 6, Math.max(a + 6, v));
    const masAlla = {
      x: dentro(2 * mapaSub.parlanteDer.x - mapaSub.sub1.x, caja.left, caja.left + caja.w),
      y: dentro(2 * mapaSub.parlanteDer.y - mapaSub.sub1.y, caja.top, caja.top + caja.h),
    };
    await c.arrastrar(mapaSub.sub1, masAlla, 12);
    await esperar(300);
    ee = await guardadoAhora();
    const r = ee.posiciones.sub1;
    const hs = huellasDe(visualDelConfigurador(ee));
    const hSub = hs.find((h) => h.id === 'sub1');
    const hDer = hs.find((h) => h.id === 'parlanteDer');
    const hueco = hSub && hDer ? -penetracion(hSub, hDer) : NaN;
    info(`subwoofer arrastrado a través del parlante derecho: de (${p0.x.toFixed(3)}, ${p0.y.toFixed(3)}) a (${r?.x.toFixed(3)}, ${r?.y.toFixed(3)}) m; separación con el parlante ${hueco.toFixed(3)} m`);
    chequear('arrastrar el subwoofer a través del parlante: frena al tocarlo, sin montarse en nada', !!r && Math.hypot(r.x - p0.x, r.y - p0.y) > 0.05 && montadosCon(ee, 'sub1').length === 0 && hueco < 0.05, JSON.stringify({ r, hueco, montados: montadosCon(ee, 'sub1') }));
    await c.captura('30-sub-contra-parlante-1440-es');
  } else info('el subwoofer o el parlante derecho no quedaron a la vista: sin prueba de arrastre contra el parlante');
  // 2. Modo normal: los parlantes, llevados al centro en espejo, frenan contra lo que encuentran.
  if (mapa.parlanteIzq && mapa.parlanteDer) {
    await restaurar(base);
    const b0 = visualDelConfigurador(leerConfigurador(base, () => true));
    const sep0 = b0.parlanteDer.posicion.x - b0.parlanteIzq.posicion.x;
    await c.arrastrar(mapa.parlanteIzq, mapa.parlanteDer, 14);
    await esperar(300);
    ee = await guardadoAhora();
    const v2 = visualDelConfigurador(ee);
    const sep = v2.parlanteDer.posicion.x - v2.parlanteIzq.posicion.x;
    const choques = ['parlanteIzq', 'parlanteDer', 'mueble'].flatMap((k) => montadosCon(ee, k));
    info(`modo normal: separación de los parlantes ${sep0.toFixed(3)} → ${sep.toFixed(3)} m${v2.mueble.visible ? ' (sobre el mueble)' : ''}`);
    chequear('modo normal: llevados al centro, los parlantes se acercan en espejo sin montarse en nada', sep < sep0 - 0.1 && Math.abs(v2.parlanteIzq.posicion.x + v2.parlanteDer.posicion.x - ee.W) < 1e-6 && choques.length === 0, JSON.stringify({ sep0, sep, choques }));
    await c.captura('31-parlantes-al-centro-1440-es');
  } else info('los parlantes no quedaron a la vista: sin prueba del espejo');
  // 3. Medidas: escribir el lugar de un objeto ocupado lo deja junto a él, igual que el cálculo en Node.
  await restaurar(conSub);
  await c.clic('#btn-libre');
  await esperar(150);
  await c.clic('#chips [data-seccion="medidas"]');
  await esperar(400);
  let antesM = await guardadoAhora();
  const vM = visualDelConfigurador(antesM);
  const pDer = vM.parlanteDer.posicion;
  for (const [eje, valor] of [['frente', pDer.y - vM.limites.y0], ['izq', pDer.x - vM.limites.x0]]) {
    const valorM = Math.round(valor * 100) / 100;
    const esperado = mobiliarioSinChoques(aMedidaSinAtravesar(antesM, 'sub1', eje, valorM, true, visualDelConfigurador), visualDelConfigurador);
    const destino = destinoDeMedida(visualDelConfigurador(antesM), 'sub1', eje, valorM, true);
    const hay = await escribirMedida(`m-sub1-${eje}`, num(valorM, 2, 'es'));
    ee = await guardadoAhora();
    const q = ee.posiciones.sub1;
    const qe = esperado.posiciones.sub1;
    const ocupado = !!destino && !!qe && Math.hypot(destino.x - qe.x, destino.y - qe.y) > 1e-6;
    info(`Medidas, subwoofer «${eje}» = ${num(valorM, 2, 'es')} m: el lugar escrito está ${ocupado ? 'ocupado' : 'libre'}; queda en (${q?.x.toFixed(3)}, ${q?.y.toFixed(3)}) m`);
    chequear(`Medidas, subwoofer «${eje}»: queda donde lo calcula Node (aMedidaSinAtravesar), sin montarse en nada`, hay && !!q && !!qe && Math.abs(q.x - qe.x) < 1e-9 && Math.abs(q.y - qe.y) < 1e-9 && montadosCon(ee, 'sub1').length === 0, JSON.stringify({ q, qe, montados: montadosCon(ee, 'sub1') }));
    if (eje === 'izq') chequear('Medidas: escribir el lugar del parlante no deja el subwoofer encima (queda junto a él)', ocupado, JSON.stringify({ destino, qe }));
    antesM = ee;
  }
  await c.captura('32-sub-medida-ocupada-1440-es');
  // 4. Un sistema guardado con el subwoofer encima del parlante: al abrir, pasa al lugar libre más cercano.
  const encimado = leerConfigurador(conSub, () => true);
  const vE = visualDelConfigurador(encimado);
  const montadoTexto = serializarConfigurador({ ...encimado, posiciones: { ...encimado.posiciones, sub1: { ...vE.parlanteDer.posicion } } });
  const corregido = mobiliarioSinChoques(leerConfigurador(montadoTexto, () => true), visualDelConfigurador);
  const pc = visualDelConfigurador(corregido).subwoofers.sub1.posicion;
  await restaurar(montadoTexto);
  await c.clic('#chips [data-seccion="medidas"]');
  await esperar(400);
  const fE = await filaMedidas('sub1');
  info(`guardado con el subwoofer en el centro del parlante derecho: al abrir, en (${pc.x.toFixed(3)}, ${pc.y.toFixed(3)}) m`);
  chequear('abrir un sistema con el subwoofer encima del parlante: queda junto a él, como lo calcula Node', !!fE && fE[0] === num(pc.x - vE.limites.x0, 2, 'es') && fE[2] === num(pc.y - vE.limites.y0, 2, 'es') && montadosCon(corregido, 'sub1').length === 0, JSON.stringify({ fE, pc }));
  await c.captura('33-sub-corregido-al-abrir-1440-es');

  // ================= 8g. Mis sistemas (ADR-019) =================
  console.log('\n--- 8g. Mis sistemas ---');
  const CLAVE_SISTEMAS = 'cadena.sistemas';
  /** Lo que muestra el cuadro de Mis sistemas de la sala 3D. */
  const cuadro = () =>
    c.evaluarSeguro(`(() => {
      const d = document.getElementById('dlg-sistema');
      const err = document.getElementById('gs-error');
      const b = d.getBoundingClientRect();
      return {
        abierto: d.open,
        titulo: document.getElementById('dlg-sistema-titulo').textContent,
        texto: document.getElementById('dlg-sistema-cuerpo').textContent,
        nombre: document.getElementById('gs-nombre')?.value ?? null,
        foco: document.activeElement?.id ?? null,
        error: err && !err.classList.contains('hidden') ? err.textContent : null,
        caja: [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)],
        ventana: [innerWidth, innerHeight],
      };
    })()`);
  /** La lista guardada, leída en Node con la misma función que usa la página (`leerSistemas`). */
  const textoSistemas = () => c.evaluarSeguro(`localStorage.getItem(${JSON.stringify(CLAVE_SISTEMAS)})`);
  const listaDe = (texto) => leerSistemas({ getItem: (k) => (k === CLAVE_SISTEMAS ? texto : null), setItem() {} });
  const existeEnCatalogo = (k, id) => resolverEquipo(k, id) !== null;
  /** Igualdad sin importar el orden de las claves ni las que valen `undefined`. */
  const igual = (a, b) => isDeepStrictEqual(JSON.parse(JSON.stringify(a ?? null)), JSON.parse(JSON.stringify(b ?? null)));
  const difiere = (a, b) => [...new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])].filter((k) => !igual(a?.[k], b?.[k])).join(', ');
  /** Una tecla de verdad. Enter necesita su carácter (`text: '\r'`): sin él, Chrome dispara el
   * keydown pero el formulario no se envía (el envío implícito sale del carácter, no del keydown). */
  async function tecla(key, code, windowsVirtualKeyCode, text) {
    await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode, ...(text ? { text, unmodifiedText: text } : {}) });
    await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode });
  }
  const enMisSistemas = `!location.pathname.endsWith('sala3d.html') && document.readyState === 'complete' && !!document.getElementById('s-sistemas')?.classList.contains('active')`;

  // 1. Sin parlantes ni amplificador: el cuadro dice qué falta.
  await c.evaluarSeguro(`localStorage.removeItem(${JSON.stringify(CLAVE_SISTEMAS)}); true`);
  await restaurar(serializarConfigurador(estadoPorDefecto()));
  const pie = await c.evaluarSeguro(`[document.getElementById('btn-guardar-sistema')?.textContent.trim(), document.getElementById('ir-sistemas')?.textContent.trim(), document.getElementById('ir-sistemas')?.getAttribute('href')].join('|')`);
  chequear('el pie ofrece «Guardar» y «Mis sistemas»', pie === `${es.sala3d.botonGuardar}|${es.sala3d.misSistemas}|./#sistemas`, pie);
  await c.clic('#btn-guardar-sistema');
  await esperar(300);
  let dq = await cuadro();
  chequear('Guardar sin parlantes ni amplificador: el cuadro dice qué falta, sin campo de nombre', dq.abierto && dq.titulo === es.sistemas.guardarTitulo && dq.texto.includes(es.sistemas.error['sin-equipos']) && dq.nombre === null, `${dq.titulo} · ${dq.texto.slice(0, 60)}`);
  await c.captura('34-guardar-sin-equipos-1440-es');
  await c.clic('#dlg-sistema [data-popup-accion="cerrar"]');
  await esperar(250);
  chequear('«Cerrar» cierra el cuadro', !(await cuadro()).abierto);

  // 2. Con un equipo hallado en internet: todavía no se puede guardar (como en la vista simple).
  await restaurar(base);
  await c.clic('#chips [data-seccion="dac"]');
  await esperar(300);
  await escribir('Zzyx');
  await esperar(250);
  await escribir(' Qwfp 9', false);
  await esperar(1400);
  if ((await estado()).guardado?.dac !== FALSOS.dac.id && (await items()).some((x) => x.id === FALSOS.dac.id)) await c.clic(`#res .resultado-item[data-elegir-id="${FALSOS.dac.id}"]`);
  await esperar(1900); // la vuelta sola a la vista general, antes de abrir el cuadro
  chequear('un DAC hallado en internet queda elegido', (await estado()).guardado?.dac === FALSOS.dac.id);
  await c.clic('#btn-guardar-sistema');
  await esperar(300);
  dq = await cuadro();
  chequear('Guardar con un equipo hallado en internet: el cuadro dice que todavía no se puede guardar', dq.abierto && dq.texto.includes(es.sistemas.error['equipo-fuera-de-catalogo']) && dq.nombre === null, dq.texto.slice(0, 80));
  await tecla('Escape', 'Escape', 27);
  await esperar(250);
  chequear('Esc cierra el cuadro y el sistema queda igual', !(await cuadro()).abierto && (await estado()).guardado?.dac === FALSOS.dac.id);
  chequear('ninguno de los dos intentos guardó algo', (await textoSistemas()) === null);

  // 3. Un sistema con todo lo de la sala 3D: lo guardado es lo que calcula Node.
  const rico = serializarConfigurador({
    ...leerConfigurador(base, () => true),
    dac: null,
    muroIzquierdo: 'madera',
    elementoMuroPosterior: 'cortina',
    elementos: [
      { id: 'e1', muro: 'frontal', tipo: 'televisor', posM: 2.1, alturaM: 1.2 },
      { id: 'e2', muro: 'izquierdo', tipo: 'librero', posM: 1.6, alturaM: 1 },
    ],
    alfombra: false,
    giroParlantes: 'fijo',
    giroParlantesGrados: 20,
    subwoofers: 'dos',
    tamanoSubwoofer: 'grande',
    ubicacionSubwoofers: 'opuestos',
    posiciones: { asiento: { x: 2.1, y: 2.3 }, sub1: { x: 0.4, y: 0.4 } },
  });
  const eRico = mobiliarioSinChoques(leerConfigurador(rico, existeEnCatalogo), visualDelConfigurador);
  await restaurar(rico);
  await c.clic('#btn-guardar-sistema');
  await esperar(300);
  dq = await cuadro();
  const sugerido = nombreSugerido(resolverEquipo('spk', eRico.spk).nombre, resolverEquipo('amp', eRico.amp).nombre);
  chequear('Guardar: propone «parlante + amplificador», con el foco en el nombre', dq.abierto && dq.nombre === sugerido && dq.foco === 'gs-nombre', JSON.stringify({ nombre: dq.nombre, sugerido, foco: dq.foco }));
  await c.evaluarSeguro(`(() => { document.getElementById('gs-nombre').value = '   '; return true; })()`);
  await c.clic('#dlg-sistema button[type="submit"]');
  await esperar(250);
  dq = await cuadro();
  chequear('un nombre vacío no se guarda: el cuadro lo dice y sigue abierto', dq.abierto && dq.error === es.sistemas.error['nombre-vacio'] && (await textoSistemas()) === null, dq.error ?? '(sin aviso)');
  const NOMBRE = 'Sala de prueba 3D';
  await c.evaluarSeguro(`(() => { const i = document.getElementById('gs-nombre'); i.focus(); i.select(); return true; })()`);
  await c.send('Input.insertText', { text: NOMBRE });
  await tecla('Enter', 'Enter', 13, '\r');
  await esperar(400);
  dq = await cuadro();
  chequear('Enter guarda y el cuadro lo confirma', dq.abierto && dq.titulo === es.sistemas.guardadoTitulo && dq.texto.includes(es.sistemas.guardadoTexto({ nombre: NOMBRE })), `${dq.titulo} · ${dq.texto.slice(0, 70)}`);
  await c.captura('35-sistema-guardado-1440-es');
  const lista3d = listaDe(await textoSistemas());
  const s3d = lista3d[0];
  const esperado3d = configDesdeConfigurador(eRico);
  chequear('lo guardado es el sistema de la sala, igual al cálculo en Node (configDesdeConfigurador)', lista3d.length === 1 && s3d?.nombre === NOMBRE && esperado3d.ok && igual(s3d.config, esperado3d.config), difiere(s3d?.config, esperado3d.config));
  const k3d = s3d?.config ?? {};
  chequear('lo guardado trae lo de la sala 3D: subwoofers, elementos del muro, alfombra, giro, asiento y subwoofer movidos', k3d.subwoofers === 'dos' && k3d.tamanoSubwoofer === 'grande' && k3d.elementos?.length === 2 && k3d.alfombra === false && k3d.giroParlantesGrados === 20 && k3d.candadoAbierto === true && !!k3d.posicionAsiento && !!k3d.posicionSub1, JSON.stringify({ subwoofers: k3d.subwoofers, elementos: k3d.elementos?.length, alfombra: k3d.alfombra, giro: k3d.giroParlantesGrados, candado: k3d.candadoAbierto, sub1: k3d.posicionSub1 }));

  // 4. «Ver mis sistemas»: la lista de la web, con «Abrir» (la sala 3D) y «Vista simple».
  await c.clic('#dlg-sistema [data-popup-accion="ir-sistemas"]');
  await c.esperarHasta(enMisSistemas, { etiqueta: 'Mis sistemas desde el cuadro' });
  await esperar(300);
  const enLista = await c.evaluarSeguro(`({ hash: location.hash, tarjetas: [...document.querySelectorAll('#sis-lista .sis-tarjeta')].map((a) => ({ nombre: a.querySelector('.sis-nombre')?.textContent ?? '', botones: [...a.querySelectorAll('.sis-acciones button')].map((b) => b.textContent.trim()) })) })`);
  chequear('«Ver mis sistemas» abre la lista de la web, sin «#sistemas» en la dirección', enLista.hash === '' && enLista.tarjetas.length === 1 && enLista.tarjetas[0].nombre === NOMBRE, JSON.stringify(enLista));
  chequear('la tarjeta ofrece «Abrir» (la sala 3D), «Vista simple» y «Eliminar»', igual(enLista.tarjetas[0]?.botones, [es.sistemas.abrir, es.sistemas.abrirSimple, es.sistemas.eliminar]), JSON.stringify(enLista.tarjetas[0]?.botones));
  await c.captura('36-mis-sistemas-web-1440-es');

  // 5. «Abrir»: la sala 3D con ese sistema, ya puesto, aunque el configurador tenga otra sala.
  await c.evaluarSeguro(`localStorage.setItem(${JSON.stringify(CLAVE)}, ${JSON.stringify(serializarConfigurador(estadoPorDefecto()))}); true`);
  await c.clic(`#sis-lista [data-sis-abrir="${s3d.id}"]`);
  await c.esperarHasta(`location.pathname.endsWith('sala3d.html') && document.readyState === 'complete'`, { etiqueta: 'la sala 3D desde Mis sistemas' });
  await esperarPagina();
  const nav = await c.evaluarSeguro(`({ pedida: performance.getEntriesByType('navigation')[0]?.name ?? '', ahora: location.href })`);
  chequear('«Abrir» lleva a la sala 3D con ese sistema (sala3d.html?sistema=…)', nav.pedida.endsWith(`/sala3d.html?sistema=${encodeURIComponent(s3d.id)}`), nav.pedida);
  chequear('la dirección queda sin la consulta: recargar no vuelve a abrir el guardado', nav.ahora === `${BASE}/sala3d.html`, nav.ahora);
  const abierto = await guardadoAhora();
  const esperadoAbierto = mobiliarioSinChoques(configuradorDesdeConfig(s3d.config, existeEnCatalogo), visualDelConfigurador);
  chequear('abre con todo lo guardado, igual al cálculo en Node (configuradorDesdeConfig)', igual(abierto, esperadoAbierto), difiere(abierto, esperadoAbierto));
  chequear('ida y vuelta sin perder nada: lo abierto es la sala que se guardó', igual(abierto, eRico), difiere(abierto, eRico));
  s = await estado();
  chequear('abre en Mi sala, con la frase del resultado', s.activa === 'sala' && ['ok', 'warn', 'alert'].includes(s.tono), `${s.activa} · ${s.titulo}`);
  await c.captura('37-abierto-desde-mis-sistemas-1440-es');
  await recargar();
  chequear('recargar conserva el sistema abierto', igual(await guardadoAhora(), esperadoAbierto));

  // 6. Un sistema guardado antes del cambio: sin lo de la sala 3D y con un librero como «elemento» del muro.
  const crudoLista = JSON.parse(await textoSistemas());
  const { formaParlante: _f, alfombra: _a, giroParlantes: _g, giroParlantesGrados: _gg, subwoofers: _su, tamanoSubwoofer: _t, ubicacionSubwoofers: _u, elementos: _el, posicionSub1: _p1, posicionSub2: _p2, ...previo } = s3d.config;
  const viejo = { id: 'sistema-de-antes', nombre: 'Guardado antes del cambio', guardadoEn: s3d.guardadoEn - 86400000, config: { ...previo, elementoMuroIzquierdo: 'librero' } };
  const listaConViejo = JSON.stringify({ version: crudoLista.version, sistemas: [...crudoLista.sistemas, viejo] });
  await c.evaluarSeguro(`localStorage.setItem(${JSON.stringify(CLAVE_SISTEMAS)}, ${JSON.stringify(listaConViejo)}); true`);
  const sViejo = listaDe(listaConViejo).find((x) => x.id === viejo.id);
  chequear('el sistema de antes sigue siendo válido, con la misma versión de la lista (2)', !!sViejo && crudoLista.version === 2, `versión ${crudoLista.version}`);
  await c.navegar(`${BASE}/sala3d.html?sistema=${encodeURIComponent(viejo.id)}`);
  await esperarPagina();
  const eViejo = await guardadoAhora();
  const esperadoViejo = sViejo ? mobiliarioSinChoques(configuradorDesdeConfig(sViejo.config, existeEnCatalogo), visualDelConfigurador) : null;
  const d0 = estadoPorDefecto();
  chequear('el sistema de antes abre en la sala 3D igual que el cálculo en Node', igual(eViejo, esperadoViejo), difiere(eViejo, esperadoViejo));
  chequear('lo que no guardaba toma lo de una sala nueva (subwoofer, alfombra, giro)', eViejo.subwoofers === d0.subwoofers && eViejo.alfombra === d0.alfombra && eViejo.giroParlantes === d0.giroParlantes && eViejo.giroParlantesGrados === d0.giroParlantesGrados, JSON.stringify({ subwoofers: eViejo.subwoofers, alfombra: eViejo.alfombra, giro: eViejo.giroParlantes }));
  chequear('su librero pasa a ser un elemento suelto del muro izquierdo, con el muro liso', eViejo.elementoMuroIzquierdo === 'liso' && eViejo.elementos.filter((x) => x.muro === 'izquierdo' && x.tipo === 'librero').length === 1, JSON.stringify({ cubierta: eViejo.elementoMuroIzquierdo, elementos: eViejo.elementos }));
  chequear('abrir un sistema no cambia la lista guardada', (await textoSistemas()) === listaConViejo);
  await c.captura('38-sistema-de-antes-1440-es');

  // 7. «Mis sistemas» del pie y «Vista simple»: el mismo sistema en la vista simple, en Resultado.
  await c.clic('#ir-sistemas');
  await c.esperarHasta(enMisSistemas, { etiqueta: 'Mis sistemas desde el pie' });
  await esperar(300);
  chequear('«Mis sistemas», en el pie de la sala 3D, abre la lista con los dos sistemas', (await c.evaluarSeguro(`document.querySelectorAll('#sis-lista .sis-tarjeta').length`)) === 2);
  await c.clic(`#sis-lista [data-sis-simple="${s3d.id}"]`);
  await c.esperarHasta(`!!document.getElementById('s-results')?.classList.contains('active')`, { etiqueta: 'Resultado de la vista simple' });
  await esperar(500);
  const enSimple = await c.evaluarSeguro(`({ ruta: location.pathname, cadena: document.querySelector('#res-sum dd[data-clave="cadena"]')?.textContent ?? '', espacio: document.querySelector('#res-sum dd[data-clave="espacio"]')?.textContent ?? '' })`);
  const spk3d = resolverEquipo('spk', s3d.config.spk).nombre;
  const amp3d = resolverEquipo('amp', s3d.config.amp).nombre;
  chequear('«Vista simple» abre ese sistema en la vista simple, en Resultado', !enSimple.ruta.endsWith('sala3d.html') && enSimple.cadena.includes(spk3d) && enSimple.cadena.includes(amp3d) && enSimple.espacio.startsWith(num(s3d.config.W, 1, 'es')), JSON.stringify(enSimple));
  await c.captura('39-vista-simple-desde-mis-sistemas-1440-es');

  // ================= 8h. La portada abre la sala 3D (ADR-020) =================
  console.log('\n--- 8h. la portada ---');
  const delMes = elegirMatchDelMes(new Date());
  const enSala3d = `location.pathname.endsWith('/sala3d.html') && document.readyState === 'complete' && document.querySelectorAll('#chips [data-seccion]').length > 0`;
  const pantalla = () => c.evaluarSeguro(`({ ruta: location.pathname, consulta: location.search, hash: location.hash, activa: document.querySelector('section.screen.active')?.id ?? null })`);
  const enIndex = (p) => !p.ruta.endsWith('sala3d.html');
  const textoGuardado = () => c.evaluarSeguro(`localStorage.getItem(${JSON.stringify(CLAVE)})`);
  const conEjemplo = `(() => { const g = JSON.parse(localStorage.getItem(${JSON.stringify(CLAVE)}) ?? 'null'); return !!g && g.spk === ${JSON.stringify(delMes.parlanteId)} && g.amp === ${JSON.stringify(delMes.amplificadorId)} && g.dac === ${JSON.stringify(delMes.dacId ?? null)} && g.streamer === ${JSON.stringify(delMes.streamerId ?? null)}; })()`;
  /** La portada recién cargada (nunca del bfcache): nadie entró todavía a la vista simple. */
  async function portadaNueva(idioma = 'es') {
    await c.navegar(`${BASE}/index.html?r=${Math.random().toString(36).slice(2)}`);
    await c.evaluarSeguro(`localStorage.setItem('cadena.idioma', ${JSON.stringify(idioma)}); true`);
    await c.navegar(`${BASE}/index.html?r=${Math.random().toString(36).slice(2)}`);
    await c.esperarHasta(`document.getElementById('s-splash').classList.contains('active') && !document.getElementById('btn-probar-ejemplo').hidden`, { etiqueta: 'portada' });
    await esperar(300);
  }
  /** Un clic que lleva a la sala 3D, y la sala lista. */
  async function aSala3d(selector, etiqueta) {
    await c.clic(selector);
    await c.esperarHasta(enSala3d, { etiqueta });
    await esperarPagina();
    return pantalla();
  }

  // 1. «Configurar mi sistema»: la sala 3D, con lo que tenía.
  const antesDePortada = await textoGuardado();
  await portadaNueva('es');
  chequear('la portada ofrece «Vista simple, sin 3D» junto a «Configurar mi sistema»', (await c.evaluarSeguro(`document.getElementById('btn-vista-simple')?.textContent.trim()`)) === es.splash.pcVistaSimple && (await c.evaluarSeguro(`document.getElementById('btn-vista-simple').closest('.pc-acciones') === document.getElementById('btn-entrar').closest('.pc-acciones')`)) === true);
  await c.captura('40-portada-1440-es');
  let p = await aSala3d('#btn-entrar', 'sala 3D desde «Configurar mi sistema»');
  chequear('«Configurar mi sistema» abre la sala 3D, sin consulta', p.ruta.endsWith('/sala3d.html') && p.consulta === '', JSON.stringify(p));
  chequear('la sala abre con lo que tenía', igual(JSON.parse(await textoGuardado()), JSON.parse(antesDePortada)));

  // 2. «Probar un ejemplo»: la sala 3D arma el sistema del mes, sin tocar la sala. Se parte
  // de una sala propia y sin equipos: así se ve que el ejemplo pone los equipos y deja la sala.
  await restaurar(serializarConfigurador({ ...estadoPorDefecto(), W: 4.2, L: 5.6, piso: 'porcelanato' }));
  await portadaNueva('es');
  p = await aSala3d('#btn-probar-ejemplo', 'sala 3D desde «Probar un ejemplo»');
  chequear('«Probar un ejemplo» abre la sala 3D y la consulta del ejemplo se va', p.ruta.endsWith('/sala3d.html') && p.consulta === '', JSON.stringify(p));
  try {
    await c.esperarHasta(conEjemplo, { etiqueta: 'el ejemplo armado', ms: 12000 });
  } catch {}
  const eEjemplo = await guardadoAhora();
  chequear('la sala arma el sistema del mes completo', (await c.evaluarSeguro(conEjemplo)) === true, JSON.stringify({ spk: eEjemplo.spk, amp: eEjemplo.amp, dac: eEjemplo.dac, streamer: eEjemplo.streamer }));
  chequear('el ejemplo no cambia la sala', eEjemplo.W === 4.2 && eEjemplo.L === 5.6 && eEjemplo.piso === 'porcelanato', JSON.stringify({ W: eEjemplo.W, L: eEjemplo.L, piso: eEjemplo.piso }));
  await c.captura('41-ejemplo-desde-la-portada-1440-es');
  const textoEjemplo = await textoGuardado();
  await recargar();
  chequear('recargar no vuelve a armar el ejemplo (sin consulta, todo igual)', (await c.evaluarSeguro('location.search')) === '' && (await textoGuardado()) === textoEjemplo);

  // 3. «Vista simple, sin 3D»: los formularios; ya dentro, «Configurar» del menú sigue en ellos.
  await portadaNueva('es');
  await c.clic('#btn-vista-simple');
  await esperar(500);
  p = await pantalla();
  chequear('«Vista simple, sin 3D» abre los formularios', enIndex(p) && p.activa === 's-config', JSON.stringify(p));
  await c.evaluarSeguro(`window.ir('info'); true`);
  await esperar(500);
  await c.clic('#s-info .head-nav-btn[data-nav-ir="config"]');
  await esperar(500);
  p = await pantalla();
  chequear('dentro de la vista simple, «Configurar» del menú vuelve a los formularios', enIndex(p) && p.activa === 's-config', JSON.stringify(p));
  await c.evaluarSeguro(`window.ir('splash'); true`);
  await esperar(500);
  p = await aSala3d('#btn-entrar', 'sala 3D desde la portada, después de la vista simple');
  chequear('y la portada sigue abriendo la sala 3D', p.ruta.endsWith('/sala3d.html'), JSON.stringify(p));

  // 4. Sin haber entrado a la vista simple: «Configurar» del menú, «Construye tu cadena» y Mis sistemas.
  await portadaNueva('es');
  p = await aSala3d('#s-splash .head-nav-btn[data-nav-ir="config"]', 'sala 3D desde el menú');
  chequear('«Configurar» del menú abre la sala 3D', p.ruta.endsWith('/sala3d.html') && p.consulta === '', JSON.stringify(p));
  await portadaNueva('es');
  p = await aSala3d('#s-splash .pc-banda [data-nav-ir="config"]', 'sala 3D desde «Construye tu cadena»');
  chequear('«Construye tu cadena» abre la sala 3D', p.ruta.endsWith('/sala3d.html'), JSON.stringify(p));
  await portadaNueva('es');
  await c.evaluarSeguro(`window.ir('sistemas'); true`);
  await esperar(500);
  p = await aSala3d('#s-sistemas .sis-cab [data-nav-ir="config"]', 'sala 3D desde «Nuevo sistema»');
  chequear('«Nuevo sistema +» de Mis sistemas abre la sala 3D', p.ruta.endsWith('/sala3d.html'), JSON.stringify(p));
  // Con la lista vacía: «Configurar ↗» y «Explorar ejemplo».
  const listaGuardada = await textoSistemas();
  await c.evaluarSeguro(`localStorage.removeItem(${JSON.stringify(CLAVE_SISTEMAS)}); true`);
  await portadaNueva('es');
  await c.evaluarSeguro(`window.ir('sistemas'); true`);
  await esperar(500);
  chequear('sin sistemas, Mis sistemas muestra su cuadro vacío', (await c.evaluarSeguro(`!document.getElementById('sis-vacio').classList.contains('hidden')`)) === true);
  p = await aSala3d('#sis-vacio [data-nav-ir="config"]', 'sala 3D desde «Configurar ↗»');
  chequear('«Configurar ↗» de Mis sistemas vacío abre la sala 3D', p.ruta.endsWith('/sala3d.html'), JSON.stringify(p));
  await restaurar(serializarConfigurador(estadoPorDefecto()));
  await portadaNueva('es');
  await c.evaluarSeguro(`window.ir('sistemas'); true`);
  await esperar(500);
  p = await aSala3d('#btn-sis-ejemplo', 'sala 3D desde «Explorar ejemplo»');
  try {
    await c.esperarHasta(conEjemplo, { etiqueta: 'el ejemplo desde Mis sistemas', ms: 12000 });
  } catch {}
  chequear('«Explorar ejemplo» abre la sala 3D con el sistema del mes', p.ruta.endsWith('/sala3d.html') && p.consulta === '' && (await c.evaluarSeguro(conEjemplo)) === true, JSON.stringify(p));
  if (listaGuardada !== null) await c.evaluarSeguro(`localStorage.setItem(${JSON.stringify(CLAVE_SISTEMAS)}, ${JSON.stringify(listaGuardada)}); true`);

  // 5. «Vista simple» del pie de la sala 3D: el mismo sistema, en Resultado, con lo movido.
  const eCompleto0 = { ...estadoPorDefecto(), spk: delMes.parlanteId, amp: delMes.amplificadorId };
  const dCompleto = disposicionDe(eCompleto0);
  const corrido = (q) => ({ x: q.x, y: Math.round((q.y + 0.2) * 1000) / 1000 });
  const eCompleto = { ...eCompleto0, posiciones: { parlanteIzq: corrido(dCompleto.parlanteIzq), parlanteDer: corrido(dCompleto.parlanteDer) } };
  await restaurar(serializarConfigurador(eCompleto));
  chequear('el pie de la sala 3D lleva a la vista simple (`./#vista-simple`)', (await c.evaluarSeguro(`document.getElementById('vista-simple').getAttribute('href')`)) === './#vista-simple');
  await c.clic('#vista-simple');
  await c.esperarHasta(`!location.pathname.endsWith('sala3d.html') && document.readyState === 'complete' && !!document.getElementById('s-results')?.classList.contains('active')`, { etiqueta: 'Resultado de la vista simple desde la sala 3D' });
  await esperar(600);
  const desde3d = await c.evaluarSeguro(`(() => {
    const mod = document.querySelector('[data-pestana="modificado"]');
    return {
      hash: location.hash,
      cadena: document.querySelector('#res-sum dd[data-clave="cadena"]')?.textContent ?? '',
      espacio: document.querySelector('#res-sum dd[data-clave="espacio"]')?.textContent ?? '',
      modificado: !!mod && !mod.classList.contains('hidden') && mod.getAttribute('aria-pressed') === 'true',
    };
  })()`);
  chequear('«Vista simple» lleva el mismo sistema a Resultado', desde3d.cadena.includes(resolverEquipo('spk', eCompleto.spk).nombre) && desde3d.cadena.includes(resolverEquipo('amp', eCompleto.amp).nombre) && desde3d.espacio.startsWith(num(eCompleto.W, 1, 'es')), JSON.stringify(desde3d));
  chequear('con los parlantes donde se dejaron (pestaña «Modificado») y sin la marca en la dirección', desde3d.modificado && desde3d.hash === '', JSON.stringify({ modificado: desde3d.modificado, hash: desde3d.hash }));
  await c.captura('42-vista-simple-desde-la-sala-1440-es');
  await c.clic('#s-results .head-nav-btn[data-nav-ir="config"]');
  await esperar(500);
  p = await pantalla();
  chequear('desde ese Resultado, «Configurar» del menú sigue en la vista simple', enIndex(p) && p.activa === 's-config', JSON.stringify(p));
  // Sin amplificador: los formularios, con lo que haya.
  await c.navegar(`${BASE}/sala3d.html`);
  await esperarPagina();
  await restaurar(serializarConfigurador({ ...estadoPorDefecto(), spk: delMes.parlanteId }));
  await c.clic('#vista-simple');
  await c.esperarHasta(`!location.pathname.endsWith('sala3d.html') && document.readyState === 'complete' && !!document.getElementById('s-config')?.classList.contains('active')`, { etiqueta: 'formularios desde la sala 3D' });
  await esperar(400);
  // El nombre del equipo elegido va en la tarjeta de su lugar (`#slot-nombre-*`); `#info-*` lleva su ficha.
  const parcial = await c.evaluarSeguro(`({ spk: document.getElementById('slot-nombre-spk').textContent, amp: document.getElementById('info-amp').textContent.trim(), hash: location.hash })`);
  chequear('sin amplificador, «Vista simple» abre los formularios con los parlantes puestos', parcial.spk.includes(resolverEquipo('spk', delMes.parlanteId).nombre) && parcial.amp === '' && parcial.hash === '', JSON.stringify(parcial));

  // 6. Sin WebGL: la portada lleva a la vista simple y la sala 3D ofrece la vista simple.
  const { identifier: sinWebglId } = await c.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => { const orig = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (tipo, ...resto) { return /webgl/i.test(String(tipo)) ? null : orig.call(this, tipo, ...resto); }; })();`,
  });
  await portadaNueva('es');
  await c.clic('#btn-entrar');
  await esperar(600);
  p = await pantalla();
  chequear('sin WebGL, «Configurar mi sistema» abre los formularios', enIndex(p) && p.activa === 's-config', JSON.stringify(p));
  await c.evaluarSeguro(`window.ir('splash'); true`);
  await esperar(400);
  await c.clic('#btn-probar-ejemplo');
  await esperar(600);
  const sinWebglEjemplo = await c.evaluarSeguro(`({ ruta: location.pathname, config: document.getElementById('s-config').classList.contains('active'), spk: document.getElementById('slot-nombre-spk').textContent, amp: document.getElementById('slot-nombre-amp').textContent })`);
  chequear('sin WebGL, «Probar un ejemplo» carga el ejemplo en los formularios', !sinWebglEjemplo.ruta.endsWith('sala3d.html') && sinWebglEjemplo.config && sinWebglEjemplo.spk.includes(resolverEquipo('spk', delMes.parlanteId).nombre) && sinWebglEjemplo.amp.includes(resolverEquipo('amp', delMes.amplificadorId).nombre), JSON.stringify(sinWebglEjemplo));
  await c.navegar(`${BASE}/sala3d.html`);
  await c.esperarHasta(`document.readyState === 'complete' && !document.getElementById('sin-webgl').hidden`, { etiqueta: 'aviso sin WebGL' });
  chequear('sin WebGL, la sala 3D ofrece la vista simple (`./#vista-simple`)', (await c.evaluarSeguro(`document.querySelector('#sin-webgl a').getAttribute('href')`)) === './#vista-simple');
  await c.captura('43-sin-webgl-1440-es');
  await c.clic('#sin-webgl a');
  await c.esperarHasta(`!location.pathname.endsWith('sala3d.html') && document.readyState === 'complete'`, { etiqueta: 'vista simple desde el aviso' });
  await esperar(400);
  p = await pantalla();
  chequear('y ese enlace abre la vista simple, sin la marca', enIndex(p) && (p.activa === 's-config' || p.activa === 's-results') && p.hash === '', JSON.stringify(p));
  await c.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: sinWebglId });

  // 7. La portada en inglés y en el teléfono: el enlace nuevo cabe.
  for (const [ancho, alto, movil] of [[1440, 900, false], [390, 844, true], [360, 740, true]]) {
    for (const idioma of ['es', 'en']) {
      if (ancho === 1440 && idioma === 'es') continue; // ya revisada en el punto 1
      await c.viewport(ancho, alto, movil);
      await portadaNueva(idioma);
      const caja = await c.evaluarSeguro(`(() => {
        const b = document.getElementById('btn-vista-simple').getBoundingClientRect();
        return { texto: document.getElementById('btn-vista-simple').textContent.trim(), izq: b.left, der: b.right, alto: b.height, ancho: innerWidth, desborde: document.documentElement.scrollWidth - innerWidth };
      })()`);
      const t = idioma === 'es' ? es : en;
      chequear(`portada ${ancho} px ${idioma.toUpperCase()}: «${t.splash.pcVistaSimple}» en su idioma, dentro de la pantalla y sin desplazamiento lateral`, caja.texto === t.splash.pcVistaSimple && caja.izq >= 0 && caja.der <= caja.ancho && caja.desborde <= 0, JSON.stringify(caja));
      await c.captura(`44-portada-${ancho}-${idioma}`);
    }
  }
  await c.viewport(1440, 900, false);
  await c.evaluarSeguro(`localStorage.setItem('cadena.idioma', 'es'); true`);

  // De vuelta al configurador, para lo que sigue.
  await c.navegar(`${BASE}/sala3d.html`);
  await esperarPagina();

  // ================= 9. Inglés en el lugar =================
  console.log('\n--- 9. inglés ---');
  await restaurar(base);
  const tituloEs = (await estado()).titulo;
  await c.evaluarSeguro('window.__sinRecarga = 1; true');
  await c.clic('#otro-idioma');
  await esperar(500);
  s = await estado();
  chequear('EN: cambia sin recargar la página', (await c.evaluarSeguro('window.__sinRecarga === 1')) === true);
  chequear('EN: idioma y título de la página', s.lang.startsWith('en') && s.title === en.sala3d.titulo, `${s.lang} · ${s.title}`);
  chequear('EN: la frase también cambia de idioma', s.titulo !== tituloEs, `${tituloEs} → ${s.titulo}`);
  chequear('EN: el botón de idioma ahora ofrece español', (await c.evaluarSeguro(`document.getElementById('otro-idioma').textContent.trim()`)) === en.sala3d.otroIdioma);
  await revisarIdioma('en');
  await c.captura('09-en-1440');
  await recargar();
  chequear('EN: recargar mantiene el inglés', (await estado()).lang.startsWith('en'));
  await c.clic('#chips [data-seccion="amp"]');
  await esperar(400);
  await revisarIdioma('en');
  await c.captura('10-en-amp-1440');
  await c.clic('#chips [data-seccion="sonido"]');
  await esperar(400);
  await c.clic('#cuerpo [data-tog="graves"]');
  await esperar(600);
  ee = await guardadoAhora();
  await revisarGraves(gravesDe(ee, disposicionDe(ee), subsDe(ee)), 'en', 'EN');
  await revisarIdioma('en');
  await c.captura('10b-en-graves-1440');
  await c.clic('#otro-idioma');
  await esperar(400);
  chequear('ES: vuelve al español', (await estado()).lang.startsWith('es'));

  // ================= 10. Ejemplo =================
  console.log('\n--- 10. Ejemplo ---');
  const m = elegirMatchDelMes(new Date());
  info(`sistema del mes: ${m.parlanteId} · ${m.amplificadorId} · ${m.dacId} · ${m.streamerId}`);
  await c.clic('#btn-ejemplo');
  await esperar(900);
  await c.captura('11-ejemplo-en-curso-1440-es');
  await esperar(3200);
  let g = (await estado()).guardado;
  chequear('Ejemplo: arma el sistema del mes completo', g.spk === m.parlanteId && g.amp === m.amplificadorId && g.dac === (m.dacId ?? null) && g.streamer === (m.streamerId ?? null), JSON.stringify({ spk: g.spk, amp: g.amp, dac: g.dac, streamer: g.streamer }));
  await c.captura('12-ejemplo-completo-1440-es');
  // tocar a mitad de camino termina todo de inmediato
  await cargarLimpio('es');
  await c.clic('#btn-ejemplo');
  await esperar(500);
  await c.clic('#chips [data-seccion="sala"]');
  await esperar(150);
  g = (await estado()).guardado;
  chequear('Ejemplo: tocar algo a mitad de camino deja todo puesto al instante', g.spk === m.parlanteId && g.amp === m.amplificadorId && g.dac === (m.dacId ?? null) && g.streamer === (m.streamerId ?? null), JSON.stringify({ spk: g.spk, amp: g.amp, dac: g.dac, streamer: g.streamer }));
  await revisarAncho('1440 px ES', 1440);

  // ================= 11. Teléfono =================
  console.log('\n--- 11. teléfono ---');
  for (const [ancho, alto] of [[390, 844], [360, 740]]) {
    for (const idioma of ['es', 'en']) {
      await c.viewport(ancho, alto, true);
      await c.evaluarSeguro(`localStorage.setItem('cadena.idioma', ${JSON.stringify(idioma)}); true`);
      await recargar();
      await revisarAncho(`${ancho} px ${idioma.toUpperCase()}`, ancho);
      await c.captura(`13-${ancho}-${idioma}-sala`);
      await c.clic('#chips [data-seccion="amp"]');
      await esperar(400);
      await revisarAncho(`${ancho} px ${idioma.toUpperCase()} (amplificador)`, ancho);
      await c.captura(`14-${ancho}-${idioma}-amp`);
      for (const seccion of ['sub', 'muros', 'medidas', 'sonido', 'numeros']) {
        await c.clic(`#chips [data-seccion="${seccion}"]`);
        await esperar(400);
        await revisarAncho(`${ancho} px ${idioma.toUpperCase()} (${seccion})`, ancho);
        if (ancho === 360) await c.captura(`23-${ancho}-${idioma}-${seccion}`);
        if (seccion === 'muros') {
          // La tabla de elementos (nombre, dos medidas y «Quitar») también cabe.
          if ((await c.evaluarSeguro(`document.querySelectorAll('#cuerpo [data-elegir-elemento]').length`)) === 0) {
            for (const tipo of ['panel', 'puerta']) {
              await c.clic(`#cuerpo [data-agregar="${tipo}"]`);
              await esperar(300);
            }
          }
          await revisarAncho(`${ancho} px ${idioma.toUpperCase()} (muros con elementos)`, ancho);
          if (ancho === 360) await c.captura(`23-${ancho}-${idioma}-muros-elementos`);
        }
        if (seccion === 'sonido') {
          await c.clic('#cuerpo [data-tog="graves"]');
          await esperar(600);
          await revisarAncho(`${ancho} px ${idioma.toUpperCase()} (graves)`, ancho);
          await c.captura(`23-${ancho}-${idioma}-graves`);
        }
      }
      await revisarIdioma(idioma);
      // El cuadro de Guardar (Mis sistemas) cabe en la pantalla y habla el idioma de la página.
      await c.clic('#btn-guardar-sistema');
      await esperar(300);
      const dqt = await cuadro();
      chequear(`${ancho} px ${idioma.toUpperCase()}: el cuadro de Guardar cabe en la pantalla, en su idioma`, dqt.abierto && dqt.titulo === (idioma === 'es' ? es : en).sistemas.guardarTitulo && dqt.caja[0] >= 0 && dqt.caja[1] >= 0 && dqt.caja[2] <= dqt.ventana[0] && dqt.caja[3] <= dqt.ventana[1], JSON.stringify({ titulo: dqt.titulo, caja: dqt.caja, ventana: dqt.ventana }));
      if (ancho === 360) await c.captura(`24-${ancho}-${idioma}-guardar`);
      await c.clic('#dlg-sistema [data-popup-accion="cerrar"]');
      await esperar(250);
    }
  }
  await c.viewport(1440, 900, false);
} catch (e) {
  fallas++;
  console.log('EXCEPCIÓN DEL SCRIPT:', e.message);
  try {
    await c.captura('zz-excepcion');
  } catch {}
} finally {
  console.log('\n--- consola del navegador (errores y advertencias; sin los 404 del servidor de prueba ni el 404 simulado del bloque 8d) ---');
  const util = c.consola.filter((l) => !/_vercel\/insights|favicon\.ico|api\/buscar-equipo/.test(l));
  console.log(util.length ? util.join('\n') : '(vacía)');
  console.log(`\npedidos a la búsqueda web simulada: ${pedidos.length}`);
  console.log(`FALLAS: ${fallas}`);
  c.cerrar();
  srv.close();
  process.exit(fallas ? 1 : 0);
}
