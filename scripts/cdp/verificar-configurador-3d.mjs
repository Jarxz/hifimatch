// Verifica el configurador 3D (sala3d.html sin consulta) con Chrome real por CDP, sobre el
// BUILD servido por HTTP. La búsqueda en internet se simula interceptando /api/buscar-equipo
// (Fetch.fulfillRequest): cero llamadas pagadas. Antes: `npm run build`.
// uso → node scripts/cdp/verificar-configurador-3d.mjs [carpeta-capturas]
import { servirCarpeta, lanzar, esperar, agruparBlobs, RAIZ } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const imp = (p) => import(pathToFileURL(join(RAIZ, p)).href);
const { es } = await imp('apps/web/src/idioma/es.ts');
const { en } = await imp('apps/web/src/idioma/en.ts');
const { elegirMatchDelMes } = await imp('apps/web/src/datos/matchDelMes.ts');
const { construirFuenteWeb } = await imp('packages/buscador/src/buscador.ts');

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
  const equipo = FALSOS[cuerpo.categoria];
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
    return { n: m.length, ...px(ci, cj), candidatos };
  });
}
const OBJETOS = ['parlanteIzq', 'parlanteDer', 'asiento', 'rack', 'mesa'];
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
    const sel = '#panel button, #panel label, #panel p, #panel output, #panel a, #tools button, #tb button, #frase b, #frase small, .marca a, .marca p';
    const cortados = [...document.querySelectorAll(sel)].filter((el) => visible(el) && el.scrollWidth > el.clientWidth + 1 && !el.closest('#chips'))
      .map((el) => (el.id || el.className || el.tagName) + ':' + el.textContent.trim().slice(0, 24) + ' (' + el.scrollWidth + '>' + el.clientWidth + ')');
    const fuera = [...document.querySelectorAll('#top *, #tools *, #frase *, #pie *')].filter((el) => visible(el)).filter((el) => { const b = el.getBoundingClientRect(); return b.width > 0 && (b.left < -1 || b.right > innerWidth + 1); })
      .map((el) => (el.id || el.className || el.tagName) + ':' + el.textContent.trim().slice(0, 20));
    const chicos = [...document.querySelectorAll('#panel button, #tools button, #tb button, #pie a')].filter(visible).filter((el) => { const b = el.getBoundingClientRect(); return b.height < 44 || b.width < 44; }).length;
    const v = document.getElementById('vista').getBoundingClientRect();
    const p = document.getElementById('panel').getBoundingClientRect();
    return { desborde: doc.scrollWidth - doc.clientWidth, cortados, fuera, chicos, vista: [Math.round(v.left), Math.round(v.top), Math.round(v.width), Math.round(v.height)], panel: [Math.round(p.left), Math.round(p.top), Math.round(p.width), Math.round(p.height)] };
  })()`);
  chequear(`${nombre}: sin desplazamiento lateral`, r.desborde <= 1, `desborde=${r.desborde}px`);
  chequear(`${nombre}: ningún texto cortado`, r.cortados.length === 0, r.cortados.join(' | '));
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
  chequear('vacía: cinco secciones (Parlantes, Amplificador, DAC, Streamer, Mi sala)', s.chips.length === 5, s.chips.join(' · '));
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
  console.log('\n--- consola del navegador (errores y advertencias; sin los 404 del servidor de prueba) ---');
  const util = c.consola.filter((l) => !/_vercel\/insights|favicon\.ico/.test(l));
  console.log(util.length ? util.join('\n') : '(vacía)');
  console.log(`\npedidos a la búsqueda web simulada: ${pedidos.length}`);
  console.log(`FALLAS: ${fallas}`);
  c.cerrar();
  srv.close();
  process.exit(fallas ? 1 : 0);
}
