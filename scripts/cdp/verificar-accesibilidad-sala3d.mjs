// Accesibilidad de la sala 3D (etapa 4; sala3d-especificacion.md, «Accesibilidad»), con Chrome
// real por CDP sobre el BUILD servido por HTTP. En cada sección del panel y a 1440, 390 y 360 px:
// todo control de 44 × 44 px o más; con Tab, cada control a la vista, con su anillo de foco
// entero y sin quedar atrapado; nombre y estado para lectores de pantalla; la vista 3D con el
// teclado; «reducir movimiento»; los avisos (el resultado y la búsqueda) y que todo lo que se
// arrastra tenga su control en el panel. Lo esperado se calcula en Node con las mismas funciones
// puras que la página. La búsqueda en internet se simula (Fetch.fulfillRequest): cero llamadas
// pagadas. Antes: `npm run build`. uso → node scripts/cdp/verificar-accesibilidad-sala3d.mjs [sección]
import { servirCarpeta, lanzar, esperar, RAIZ } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const imp = (p) => import(pathToFileURL(join(RAIZ, p)).href);
const { es } = await imp('apps/web/src/idioma/es.ts');
const { en } = await imp('apps/web/src/idioma/en.ts');
const { CATALOGO } = await imp('packages/data/src/catalogo.ts');
const { elegirMatchDelMes } = await imp('apps/web/src/datos/matchDelMes.ts');
const { textoEstadoBusqueda } = await imp('apps/web/src/datos/busquedaEquipos.ts');
const { CLAVE_CONFIGURADOR, estadoPorDefecto, serializarConfigurador, leerConfigurador, conElementoAgregado, conSubwoofers, conMedidaElemento } = await imp('apps/web/src/sala3d/estadoConfigurador.ts');
const { SECCIONES: SECCIONES_PANEL, resolverEquipo, visualDelConfigurador, textoAnuncioFrase } = await imp('apps/web/src/sala3d/panelConfigurador.ts');
const { filasMedidas, EJES } = await imp('apps/web/src/sala3d/medidas.ts');
const { aMedidaSinAtravesar, mobiliarioSinChoques } = await imp('apps/web/src/sala3d/colisiones.ts');

const PUERTO_WEB = 4185;
const PUERTO_CDP = 9445;
const SALIDA = join(tmpdir(), 'capturas-accesibilidad-sala3d');
mkdirSync(SALIDA, { recursive: true });
const BASE = `http://127.0.0.1:${PUERTO_WEB}`;
const SOLO = process.argv[2] ?? 'todo';
// El argumento es una sección: con un nombre desconocido el script no probaría nada y diría «FALLAS: 0».
const SECCIONES = ['todo', 'tamanos', 'foco', 'nombres', 'teclado', 'movimiento', 'anuncios', 'arrastre', 'en'];
if (!SECCIONES.includes(SOLO)) {
  console.error(`Sección desconocida: «${SOLO}». Usa una de estas: ${SECCIONES.join(', ')} (sin argumento: todo).`);
  process.exit(2);
}
const corre = (s) => SOLO === 'todo' || SOLO === s;

let fallas = 0;
function chequear(nombre, ok, detalle = '') {
  if (!ok) fallas++;
  console.log(`${ok ? 'OK   ' : 'FALLA'} ${nombre}${detalle ? ' — ' + detalle : ''}`);
}
const info = (texto) => console.log(`     ${texto}`);
const igual = (a, b) => isDeepStrictEqual(JSON.parse(JSON.stringify(a ?? null)), JSON.parse(JSON.stringify(b ?? null)));
const existe = (k, id) => resolverEquipo(k, id) !== null;
/** Lo que dice el aviso para lectores de pantalla con la frase que se ve (o un texto que delata que falta). */
const anuncioDe = (titulo, subtitulo) => (typeof textoAnuncioFrase === 'function' ? textoAnuncioFrase({ titulo, subtitulo }) : '(falta textoAnuncioFrase)');

const delMes = elegirMatchDelMes(new Date());
const SPK = CATALOGO.parlantes.find((p) => p.id === delMes.parlanteId);
const AMP = CATALOGO.amplificadores.find((a) => a.id === delMes.amplificadorId);

/** Un sistema con todo lo que el panel puede mostrar: los cuatro equipos, la sala abierta con el
 * comedor, dos subwoofers y un elemento en tres muros (no en el izquierdo: es el lado abierto, que
 * no se dibuja ni ofrece elementos). */
function estadoCompleto() {
  let e = { ...estadoPorDefecto(), spk: SPK.id, amp: AMP.id, dac: delMes.dacId, streamer: delMes.streamerId, W: 4, L: 5.2, abiertaHacia: 'izquierda', tamanoAperturaM: 3, apoyoParlantes: 'atril' };
  e = conSubwoofers(e, 'subwoofers', 'dos');
  for (const [muro, tipo] of [['frontal', 'televisor'], ['derecho', 'panel'], ['posterior', 'cuadro']]) e = conElementoAgregado(e, muro, tipo)?.e ?? e;
  return e;
}
const E_COMPLETO = estadoCompleto();
const ANCHOS = [
  [1440, 900],
  [390, 844],
  [360, 740],
];

const srv = await servirCarpeta(join(RAIZ, 'apps/web/dist'), PUERTO_WEB);
const c = await lanzar({ puerto: PUERTO_CDP, ancho: 1440, alto: 900, carpetaSalida: SALIDA });

// Búsqueda web simulada: nada se encuentra (sale la ficha manual con su aviso).
c.ws.on('message', async (data) => {
  const msg = JSON.parse(data.toString());
  if (msg.method !== 'Fetch.requestPaused') return;
  await c.send('Fetch.fulfillRequest', {
    requestId: msg.params.requestId,
    responseCode: 200,
    responseHeaders: [{ name: 'Content-Type', value: 'application/json' }],
    body: Buffer.from(JSON.stringify({ ok: false, codigo: 'sin-resultado' })).toString('base64'),
  });
});
await c.send('Fetch.enable', { patterns: [{ urlPattern: '*api/buscar-equipo*' }] });
// Cuenta los cuadros pedidos: con «reducir movimiento», nada se anima.
await c.send('Page.addScriptToEvaluateOnNewDocument', {
  source: `window.__raf = 0; const __rafOriginal = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => { window.__raf++; return __rafOriginal(f); };`,
});
await c.send('DOM.enable');
await c.send('Accessibility.enable');

// ---------- ayudas ----------
async function esperarPagina() {
  const cargando = [es.sala3d.cargando, en.sala3d.cargando];
  await c.esperarHasta(
    `document.readyState === 'complete' && document.querySelectorAll('#chips [data-seccion]').length > 0 && !${JSON.stringify(cargando)}.includes(document.getElementById('frase-titulo').textContent)`,
    { etiqueta: 'configurador listo' }
  );
  await esperar(900);
}
async function recargar() {
  await c.evaluarSeguro('window.__viva = 1; true');
  await c.send('Page.reload', {});
  await c.esperarHasta(`!window.__viva && document.readyState === 'complete'`, { etiqueta: 'recarga' });
  await esperarPagina();
}
async function abrirSala(e, idioma = 'es') {
  await c.navegar(`${BASE}/sala3d.html`);
  const guardar = e ? `localStorage.setItem(${JSON.stringify(CLAVE_CONFIGURADOR)}, ${JSON.stringify(serializarConfigurador(e))})` : `localStorage.removeItem(${JSON.stringify(CLAVE_CONFIGURADOR)})`;
  await c.evaluarSeguro(`${guardar}; localStorage.setItem('cadena.idioma', ${JSON.stringify(idioma)}); sessionStorage.clear(); true`);
  await recargar();
}
async function seccion(s) {
  await c.clic(`#chips [data-seccion="${s}"]`);
  await c.esperarHasta(`document.querySelector('#chips [aria-pressed="true"]')?.dataset.seccion === ${JSON.stringify(s)}`, { etiqueta: 'sección ' + s });
  await esperar(250);
}
const VK = { Tab: 9, Enter: 13, Escape: 27, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Delete: 46 };
async function tecla(key, { shift = false, code, vk, text } = {}) {
  const base = { key, code: code ?? key, windowsVirtualKeyCode: vk ?? VK[key], modifiers: shift ? 8 : 0 };
  await c.send('Input.dispatchKeyEvent', { type: 'keyDown', ...base, ...(text ? { text } : {}) });
  await c.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
}
const MAS = { code: 'NumpadAdd', vk: 107, text: '+' };
const MENOS = { code: 'NumpadSubtract', vk: 109, text: '-' };
async function escribir(texto) {
  await c.evaluarSeguro(`(() => { const q = document.getElementById('q'); q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true })); q.focus(); return true; })()`);
  await c.send('Input.insertText', { text: texto });
}
const selResultado = (id) => `#res [data-elegir-id=${JSON.stringify(id)}]`;
async function elegirEquipo(id, texto) {
  await escribir(texto);
  await c.esperarHasta(`!!document.querySelector(${JSON.stringify(selResultado(id))})`, { etiqueta: 'resultado ' + id });
  await c.clic(selResultado(id));
}
const guardado = async () => leerConfigurador(await c.evaluarSeguro(`localStorage.getItem(${JSON.stringify(CLAVE_CONFIGURADOR)})`), existe);
/** Espera a que la sala deje de pedir cuadros (nada se anima). */
async function esperarQuieta(ms = 8000) {
  const fin = Date.now() + ms;
  let antes = await c.evaluarSeguro('window.__raf');
  while (Date.now() < fin) {
    await esperar(300);
    const ahora = await c.evaluarSeguro('window.__raf');
    if (ahora === antes) return true;
    antes = ahora;
  }
  return false;
}
/** La vista 3D en pantalla, como imagen (lo que dibuja el compositor). */
async function imagenSala() {
  const r = await c.evaluarSeguro(`(() => { const b = document.getElementById('sala3d-canvas').getBoundingClientRect(); return { x: b.left, y: b.top, width: b.width, height: b.height }; })()`);
  const shot = await c.send('Page.captureScreenshot', { format: 'png', clip: { ...r, scale: 0.5 } });
  return shot.data;
}
/** La imagen de la sala ya quieta: dos capturas seguidas iguales. Sin esto, algo que termina de
 * dibujarse solo (una textura, una sombra) pasa por el efecto de una tecla. `null` si no se aquieta. */
async function imagenQuieta() {
  await esperarQuieta();
  let previa = await imagenSala();
  for (let i = 0; i < 8; i++) {
    await esperar(350);
    const ahora = await imagenSala();
    if (ahora === previa) return ahora;
    previa = ahora;
  }
  return null;
}
const enfocarLienzo = () => c.evaluarSeguro(`document.getElementById('sala3d-canvas').focus(); true`);

// Lo que corre en la página: qué es un control, cuándo se ve y cómo se nombra en el informe.
const AYUDAS = `
  const __sel = 'button, a[href], input:not([type="hidden"]), select, textarea, summary, [tabindex]';
  const __visible = (el) => { if (el.closest('.oculto, [hidden], [inert]')) return false; const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none' && el.getClientRects().length > 0; };
  const __desc = (el) => (el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.getAttribute('class') ? '.' + el.getAttribute('class').split(' ')[0] : '')) + ' «' + (el.getAttribute('aria-label') || el.textContent || el.value || '').trim().replace(/\\s+/g, ' ').slice(0, 28) + '»';
  const __controles = (raiz) => [...raiz.querySelectorAll(__sel)].filter((el) => __visible(el) && el.tabIndex >= 0 && !el.disabled);
  // El área para el dedo: la caja del control más lo que agrega su «::after» con márgenes negativos (los
  // botones de la barra de arriba se ven de 32 px y suman 6 px arriba y abajo). Sólo cuenta si un toque en
  // el borde de esa área llega de verdad al control («elementFromPoint»): si algo la tapa, no suma nada.
  const __toque = (el) => {
    const b = el.getBoundingClientRect();
    const a = getComputedStyle(el, "::after");
    const px = (v) => (/px$/.test(v) ? Math.max(0, -parseFloat(v)) : 0);
    if (a.content === "none" || a.position !== "absolute" || a.pointerEvents === "none") return { w: b.width, h: b.height, ok: true };
    // La caja absoluta parte de dentro del borde: lo que sale del botón es el inset menos el borde.
    const cs = getComputedStyle(el);
    const fuera = (v, borde) => Math.max(0, px(v) - (parseFloat(borde) || 0));
    const e = { t: fuera(a.top, cs.borderTopWidth), b: fuera(a.bottom, cs.borderBottomWidth), l: fuera(a.left, cs.borderLeftWidth), r: fuera(a.right, cs.borderRightWidth) };
    const cx = (b.left + b.right) / 2, cy = (b.top + b.bottom) / 2;
    const llega = (x, y) => { const d = document.elementFromPoint(x, y); return !!d && (d === el || el.contains(d)); };
    const ok = (!e.t || llega(cx, b.top - e.t + 1)) && (!e.b || llega(cx, b.bottom + e.b - 1)) && (!e.l || llega(b.left - e.l + 1, cy)) && (!e.r || llega(b.right + e.r - 1, cy));
    return ok ? { w: b.width + e.l + e.r, h: b.height + e.t + e.b, ok } : { w: b.width, h: b.height, ok };
  };
`;
const enPagina = (cuerpo) => c.evaluarSeguro(`(() => { ${AYUDAS} ${cuerpo} })()`);

/** Controles visibles de menos de 44 px por lado. Los enlaces dentro de un texto (la fuente de
 * una regla) se informan aparte: WCAG los exceptúa y la especificación habla de botones. */
const medirTamanos = (raiz = 'document') =>
  enPagina(`
    const raiz = ${raiz === 'document' ? 'document' : `document.querySelector(${JSON.stringify(raiz)})`};
    const enTexto = (el) => el.tagName === 'A' && !!el.closest('p, li, dd, dt, small');
    const todos = __controles(raiz);
    const chicos = [];
    const enLinea = [];
    for (const el of todos) {
      const b = __toque(el);
      if (b.w >= 43.5 && b.h >= 43.5) continue;
      (enTexto(el) ? enLinea : chicos).push(__desc(el) + ' ' + Math.round(b.w) + '×' + Math.round(b.h) + (b.ok ? '' : ' (su área de toque no responde)'));
    }
    return { n: todos.length, chicos, enLinea };
  `);

/** Lo que muestra el control con el foco: si se ve enfocado, si el anillo queda entero dentro
 * de lo que lo recorta (el panel que se desplaza, la sala, la ventana) y si algo lo tapa. */
const MEDIR_FOCO = `
  const el = document.activeElement;
  if (!el || el === document.body || el === document.documentElement) return null;
  const k = (window.__a11y ?? []).indexOf(el);
  const cs = getComputedStyle(el);
  const ancho = parseFloat(cs.outlineWidth) || 0;
  const sep = parseFloat(cs.outlineOffset) || 0;
  const anillo = cs.outlineStyle !== 'none' && ancho >= 2;
  const b = el.getBoundingClientRect();
  const e = { l: b.left - sep - ancho, t: b.top - sep - ancho, r: b.right + sep + ancho, b: b.bottom + sep + ancho };
  const cortes = [];
  for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) {
    const s = getComputedStyle(p);
    if (!/(auto|scroll|hidden|clip)/.test(s.overflowX + ' ' + s.overflowY)) continue;
    const q = p.getBoundingClientRect();
    const caja = { l: q.left + parseFloat(s.borderLeftWidth), t: q.top + parseFloat(s.borderTopWidth), r: q.right - parseFloat(s.borderRightWidth), b: q.bottom - parseFloat(s.borderBottomWidth) };
    const lados = [e.l < caja.l - 0.5 && 'izq', e.t < caja.t - 0.5 && 'arriba', e.r > caja.r + 0.5 && 'der', e.b > caja.b + 0.5 && 'abajo'].filter(Boolean);
    if (lados.length) cortes.push((p.id || p.tagName.toLowerCase()) + ':' + lados.join('+'));
  }
  if (e.l < -0.5 || e.t < -0.5 || e.r > innerWidth + 0.5 || e.b > innerHeight + 0.5) cortes.push('ventana');
  const cx = Math.min(innerWidth - 1, Math.max(0, (b.left + b.right) / 2));
  const cy = Math.min(innerHeight - 1, Math.max(0, (b.top + b.bottom) / 2));
  const arriba = document.elementFromPoint(cx, cy);
  const tapado = !!arriba && arriba !== el && !el.contains(arriba);
  return { k, d: __desc(el), fv: el.matches(':focus-visible'), anillo, cortes, tapado, tapadoPor: tapado ? __desc(arriba) : '', corrida: Math.round(Math.max(window.scrollY, document.documentElement.scrollTop, document.body.scrollTop)) };
`;

/** Recorre la página con Tab hasta dar la vuelta. */
async function recorrerConTab() {
  const lista = await enPagina(`window.__a11y = __controles(document); if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); return window.__a11y.map(__desc);`);
  const n = lista.length;
  const vistos = new Set();
  const sinAnillo = [];
  const cortados = [];
  const orden = [];
  let corrida = 0;
  let atrapado = false;
  let previo = -2;
  let ajenos = 0;
  for (let paso = 0; paso < n + 8; paso++) {
    await tecla('Tab');
    const f = await enPagina(MEDIR_FOCO);
    if (!f) continue; // el foco salió de la página (da la vuelta)
    corrida = Math.max(corrida, f.corrida);
    if (f.k < 0) {
      ajenos++;
      continue;
    }
    if (f.k === previo) {
      atrapado = true;
      break;
    }
    previo = f.k;
    if (vistos.has(f.k)) break;
    vistos.add(f.k);
    orden.push(f.d);
    if (!f.fv || !f.anillo) sinAnillo.push(f.d + (f.fv ? '' : ' (sin :focus-visible)') + (f.anillo ? '' : ' (sin anillo)'));
    if (f.cortes.length || f.tapado) cortados.push(f.d + ' ' + f.cortes.join(',') + (f.tapado ? ' tapado por ' + f.tapadoPor : ''));
  }
  return { n, faltan: lista.filter((_, i) => !vistos.has(i)), sinAnillo, cortados, corrida, atrapado, orden, ajenos };
}

/** Lo que el árbol de accesibilidad de Chrome ofrece para enfocar sin un nombre que leer. */
async function sinNombre() {
  const { nodes } = await c.send('Accessibility.getFullAXTree');
  const malos = [];
  for (const nodo of nodes) {
    if (nodo.ignored) continue;
    if (!(nodo.properties ?? []).some((p) => p.name === 'focusable' && p.value?.value === true)) continue;
    const rol = nodo.role?.value ?? '';
    if (rol === 'RootWebArea' || rol === 'WebArea') continue;
    if ((nodo.name?.value ?? '').trim()) continue;
    let d = rol;
    if (nodo.backendDOMNodeId) {
      try {
        const { node } = await c.send('DOM.describeNode', { backendNodeId: nodo.backendDOMNodeId });
        const at = node.attributes ?? [];
        const i = at.indexOf('id');
        d += ' ' + node.nodeName.toLowerCase() + (i >= 0 ? '#' + at[i + 1] : '');
      } catch {}
    }
    malos.push(d);
  }
  return malos;
}

/** Los botones que eligen u encienden algo dicen si están pulsados; los deslizadores, su valor
 * con la unidad; la sección, su título. */
const estados = () =>
  enPagina(`
    const pulsables = '#btn-libre, #btn-medidas, #chips .chip, #cuerpo [data-tog], #cuerpo button[data-campo][data-valor], #cuerpo [data-elegir], #cuerpo [data-elegir-elemento], #cuerpo [data-superficie], #cuerpo [data-material], #cuerpo [data-cubierta], #cuerpo [data-alfombra], #cuerpo [data-cotas]';
    const sinEstado = [...document.querySelectorAll(pulsables)].filter((b) => !['true', 'false'].includes(b.getAttribute('aria-pressed'))).map((b) => __desc(b));
    const rangos = [...document.querySelectorAll('#cuerpo input[type=range]')].map((r) => ({ id: r.id, vt: r.getAttribute('aria-valuetext'), salida: document.getElementById('o-' + r.dataset.campo)?.textContent ?? null }));
    const chip = document.querySelector('#chips [aria-pressed="true"]');
    return { sinEstado, rangos, h2: document.querySelector('#cuerpo h2')?.textContent.trim() ?? null, pulsado: chip ? chip.firstChild.textContent.trim() : null };
  `);

try {
  // ================= tamaños =================
  if (corre('tamanos')) {
    console.log('--- tamaños: todo control de 44 × 44 px o más ---');
    await abrirSala(E_COMPLETO);
    for (const [ancho, alto] of ANCHOS) {
      await c.viewport(ancho, alto, ancho < 820);
      await esperar(400);
      for (const s of SECCIONES_PANEL) {
        await seccion(s);
        const r = await medirTamanos();
        chequear(`${ancho} px · ${s}: todo control mide 44 × 44 px o más (${r.n})`, r.chicos.length === 0, r.chicos.join(' | '));
        if (r.enLinea.length) info(`${ancho} px · ${s}: enlaces dentro de un texto (exceptuados): ${r.enLinea.join(' | ')}`);
      }
      // Mover libre: Medidas muestra todos sus campos.
      await c.clic('#btn-libre');
      await seccion('medidas');
      const libre = await medirTamanos();
      chequear(`${ancho} px · Medidas con Mover libre: todo control mide 44 × 44 px o más (${libre.n})`, libre.chicos.length === 0, libre.chicos.join(' | '));
      await c.clic('#btn-libre');
      // El cuadro «Guardar».
      await c.clic('#btn-guardar-sistema');
      await c.esperarHasta(`document.getElementById('dlg-sistema').open`, { etiqueta: 'cuadro abierto' });
      const d = await medirTamanos('#dlg-sistema');
      chequear(`${ancho} px · cuadro «Guardar»: todo control mide 44 × 44 px o más (${d.n})`, d.n > 0 && d.chicos.length === 0, d.chicos.join(' | '));
      await tecla('Escape');
      await c.esperarHasta(`!document.getElementById('dlg-sistema').open`, { etiqueta: 'cuadro cerrado' });
      // El aviso sin 3D (sólo sin WebGL): se mide mostrándolo un instante.
      const sw = await enPagina(`const caja = document.getElementById('sin-webgl'); const antes = caja.hidden; caja.hidden = false; const a = caja.querySelector('a').getBoundingClientRect(); caja.hidden = antes; return [Math.round(a.width), Math.round(a.height)];`);
      chequear(`${ancho} px · el enlace «Vista simple» del aviso sin 3D mide 44 × 44 px o más`, sw[0] >= 44 && sw[1] >= 44, sw.join('×'));
    }
    await c.viewport(1440, 900);
  }

  // ================= foco =================
  if (corre('foco')) {
    console.log('--- foco: con Tab, cada control a la vista, con su anillo entero ---');
    await abrirSala(E_COMPLETO);
    for (const [ancho, alto] of ANCHOS) {
      await c.viewport(ancho, alto, ancho < 820);
      await esperar(400);
      for (const s of SECCIONES_PANEL) {
        await seccion(s);
        const r = await recorrerConTab();
        chequear(`${ancho} px · ${s}: Tab llega a cada control y no queda atrapado (${r.n})`, r.faltan.length === 0 && !r.atrapado && r.ajenos === 0, (r.atrapado ? 'atrapado · ' : '') + (r.ajenos ? `${r.ajenos} fuera de la lista · ` : '') + r.faltan.slice(0, 6).join(' | '));
        chequear(`${ancho} px · ${s}: cada control enfocado muestra su anillo`, r.sinAnillo.length === 0, r.sinAnillo.slice(0, 6).join(' | '));
        chequear(`${ancho} px · ${s}: ningún anillo de foco queda cortado ni tapado`, r.cortados.length === 0, r.cortados.slice(0, 6).join(' | '));
        chequear(`${ancho} px · ${s}: la página no se corre al moverse con Tab`, r.corrida === 0, `corrida=${r.corrida}`);
        if (ancho === 1440 && s === 'sala') info(`orden con Tab (Mi sala, 1440 px): ${r.orden.join(' → ')}`);
      }
    }
    await c.viewport(1440, 900);
  }

  // ================= nombres =================
  if (corre('nombres')) {
    console.log('--- nombres y estados para lectores de pantalla ---');
    await abrirSala(E_COMPLETO);
    const h = await enPagina(`return { h1: [...document.querySelectorAll('h1')].map((x) => x.textContent.trim()), lang: document.documentElement.lang };`);
    chequear('un solo título principal (h1), con texto', h.h1.length === 1 && h.h1[0].length > 0, JSON.stringify(h.h1));
    chequear('ES: la página se declara en español (html lang)', h.lang === es.meta.lang, h.lang);
    for (const s of SECCIONES_PANEL) {
      await seccion(s);
      const malos = await sinNombre();
      chequear(`${s}: todo lo que se enfoca tiene nombre para lectores de pantalla`, malos.length === 0, malos.slice(0, 8).join(' | '));
      const st = await estados();
      chequear(`${s}: cada botón de opción o de encendido dice si está pulsado`, st.sinEstado.length === 0, st.sinEstado.slice(0, 4).join(' | '));
      chequear(`${s}: la sección empieza con su título (h2), el de su botón`, st.h2 !== null && st.h2 === st.pulsado, `h2=${st.h2} botón=${st.pulsado}`);
      if (st.rangos.length) chequear(`${s}: cada deslizador dice su valor con la unidad, igual que lo que se ve`, st.rangos.every((r) => r.vt && r.vt === r.salida), JSON.stringify(st.rangos.filter((r) => r.vt !== r.salida)));
    }
    // El valor del deslizador sigue a la flecha.
    await seccion('sala');
    await c.evaluarSeguro(`document.getElementById('r-W').focus(); true`);
    await tecla('ArrowRight');
    await esperar(200);
    const w = await c.evaluarSeguro(`(() => { const r = document.getElementById('r-W'); return { vt: r.getAttribute('aria-valuetext'), salida: document.getElementById('o-W').textContent }; })()`);
    chequear('una flecha en el deslizador del frente: el valor que se lee cambia con lo que se ve', !!w.vt && w.vt === w.salida, JSON.stringify(w));
    const lz = await c.evaluarSeguro(`(() => { const k = document.getElementById('sala3d-canvas'); return { tab: k.tabIndex, rol: k.getAttribute('role'), nombre: k.getAttribute('aria-label') }; })()`);
    chequear('la vista 3D se alcanza con el teclado y su nombre dice cómo moverla', lz.tab === 0 && lz.rol === 'img' && !!es.sala3d.lienzoAria3d && lz.nombre === es.sala3d.lienzoAria3d, JSON.stringify(lz));
  }

  // ================= teclado =================
  if (corre('teclado')) {
    console.log('--- la vista 3D y el cuadro con el teclado ---');
    await abrirSala(E_COMPLETO);
    await seccion('sala');
    await enfocarLienzo();
    await esperarQuieta();
    const corrimiento = () => c.evaluarSeguro(`[Math.round(scrollY), Math.round(document.getElementById('cuerpo').scrollTop)]`);
    const scroll0 = await corrimiento();
    const pasos = [
      ['flecha izquierda', 'gira', () => tecla('ArrowLeft')],
      ['flecha derecha', 'gira', () => tecla('ArrowRight')],
      ['flecha arriba', 'sube', () => tecla('ArrowUp')],
      ['flecha abajo', 'baja', () => tecla('ArrowDown')],
      ['«+»', 'acerca', () => tecla('+', MAS)],
      ['«−»', 'aleja', () => tecla('-', MENOS)],
      ['Mayús + flecha', 'desplaza', () => tecla('ArrowLeft', { shift: true })],
    ];
    for (const [nombre, que, pulsar] of pasos) {
      const antes = await imagenQuieta();
      await pulsar();
      const despues = await imagenQuieta();
      chequear(`3D: con el foco en la vista, ${nombre} ${que} la vista`, antes !== null && despues !== null && antes !== despues, antes === null || despues === null ? 'la imagen no se aquietó' : '');
    }
    chequear('las teclas de la vista no desplazan la página ni el panel', igual(scroll0, await corrimiento()), `${scroll0} → ${await corrimiento()}`);
    await c.clic('#btn-modo');
    await esperarQuieta();
    const enPlanta = await c.evaluarSeguro(`document.getElementById('sala3d-canvas').getAttribute('aria-label')`);
    chequear('en planta, el nombre de la vista dice que las flechas la desplazan', !!es.sala3d.lienzoAriaPlanta && enPlanta === es.sala3d.lienzoAriaPlanta, enPlanta);
    await enfocarLienzo();
    for (const [nombre, pulsar] of [
      ['flecha derecha', () => tecla('ArrowRight')],
      ['«+»', () => tecla('+', MAS)],
    ]) {
      const antes = await imagenQuieta();
      await pulsar();
      const despues = await imagenQuieta();
      chequear(`planta: ${nombre} mueve la vista`, antes !== null && despues !== null && antes !== despues, antes === null || despues === null ? 'la imagen no se aquietó' : '');
    }
    // Y sin tecla, nada cambia: lo de arriba fue la tecla.
    const quieta = await imagenQuieta();
    await esperar(600);
    chequear('planta: sin tecla, la vista no cambia sola', quieta !== null && quieta === (await imagenSala()));
    await c.clic('#btn-modo');
    await esperarQuieta();
    // Tab sale de la vista: no la atrapa.
    await enfocarLienzo();
    await tecla('Tab');
    const tras = await c.evaluarSeguro(`document.activeElement?.className ?? ''`);
    chequear('Tab sale de la vista 3D al control siguiente (la marca)', String(tras).includes('marca-nombre'), String(tras));
    // El cuadro «Guardar».
    await c.evaluarSeguro(`document.getElementById('btn-guardar-sistema').focus(); true`);
    await tecla('Enter', { text: '\r' });
    await c.esperarHasta(`document.getElementById('dlg-sistema').open`, { etiqueta: 'cuadro abierto' });
    chequear('Enter en «Guardar» abre el cuadro con el foco adentro', await c.evaluarSeguro(`document.getElementById('dlg-sistema').contains(document.activeElement)`));
    // Con el cuadro abierto (showModal), lo de detrás queda inerte: Tab recorre el cuadro y,
    // pasado el último control, puede ir a la barra del navegador (así lo hace Chrome con un
    // <dialog> modal; no es una trampa de teclado) y vuelve al cuadro. Nunca llega a la página
    // de detrás.
    const pasosCuadro = [];
    for (let i = 0; i < 8; i++) {
      await tecla('Tab');
      pasosCuadro.push(
        await c.evaluarSeguro(`(() => { const a = document.activeElement; const d = document.getElementById('dlg-sistema'); return !a || a === document.body ? 'navegador' : d.contains(a) ? 'cuadro' : 'detrás:' + (a.id || a.tagName); })()`)
      );
    }
    chequear(
      'con el cuadro abierto, Tab nunca llega a lo que quedó detrás',
      pasosCuadro.every((p) => p === 'cuadro' || p === 'navegador') && pasosCuadro.filter((p) => p === 'cuadro').length >= 4,
      pasosCuadro.join(' → ')
    );
    await tecla('Escape');
    await c.esperarHasta(`!document.getElementById('dlg-sistema').open`, { etiqueta: 'cuadro cerrado' });
    const vuelta = await c.evaluarSeguro(`document.activeElement?.id ?? null`);
    chequear('Esc cierra el cuadro y el foco vuelve a «Guardar»', vuelta === 'btn-guardar-sistema', String(vuelta));
    // Supr con el foco en la vista quita el elemento elegido en Muros.
    const tele = E_COMPLETO.elementos.find((x) => x.muro === 'frontal');
    await seccion('muros');
    await c.clic('#cuerpo [data-superficie="frontal"]');
    await esperar(200);
    await c.clic(`#cuerpo [data-elegir-elemento="${tele.id}"]`);
    await esperar(200);
    await enfocarLienzo();
    await tecla('Delete');
    await esperar(400);
    const quedan = (await guardado()).elementos.map((x) => x.id);
    chequear('Supr con el foco en la vista 3D quita el elemento elegido', !quedan.includes(tele.id), quedan.join(', '));
    // Repintar el panel no pierde el foco: Enter en un chip lo deja en el chip.
    const focoAhora = `(() => { const a = document.activeElement; return !a || a === document.body ? 'página' : a.dataset.seccion ? 'chip:' + a.dataset.seccion : a.dataset.quitar ? 'quitar:' + a.dataset.quitar : a.id || a.tagName; })()`;
    await c.evaluarSeguro(`document.querySelector('#chips [data-seccion="numeros"]').focus(); true`);
    await tecla('Enter', { text: '\r' });
    await esperar(300);
    const trasChip = { activa: await c.evaluarSeguro(`document.querySelector('#chips [aria-pressed="true"]')?.dataset.seccion ?? null`), foco: await c.evaluarSeguro(focoAhora) };
    chequear('Enter en un chip abre su sección y el foco sigue en el chip', trasChip.activa === 'numeros' && trasChip.foco === 'chip:numeros', JSON.stringify(trasChip));
    // Elegir un equipo con Enter: la fila desaparece al repintar, el foco no se pierde.
    const otroAmp = CATALOGO.amplificadores.find((a) => a.id !== AMP.id);
    await seccion('amp');
    await escribir(otroAmp.nombre);
    await c.esperarHasta(`!!document.querySelector(${JSON.stringify(selResultado(otroAmp.id))})`, { etiqueta: 'resultado ' + otroAmp.id });
    await c.evaluarSeguro(`document.querySelector(${JSON.stringify(selResultado(otroAmp.id))}).focus(); true`);
    await tecla('Enter', { text: '\r' });
    await esperar(400);
    const trasElegir = { amp: (await guardado()).amp, foco: await c.evaluarSeguro(focoAhora) };
    chequear('Enter en un resultado lo elige y el foco sigue en el panel (el buscador o «Quitar»)', trasElegir.amp === otroAmp.id && (trasElegir.foco === 'q' || trasElegir.foco === 'quitar:amp'), JSON.stringify(trasElegir));
  }

  // ================= movimiento =================
  if (corre('movimiento')) {
    console.log('--- «reducir movimiento» ---');
    const vacia = estadoPorDefecto();
    async function elegirParlantes() {
      await abrirSala(vacia);
      await escribir(SPK.nombre);
      await c.esperarHasta(`!!document.querySelector(${JSON.stringify(selResultado(SPK.id))})`, { etiqueta: 'resultado parlantes' });
      await esperarQuieta();
      const r0 = await c.evaluarSeguro('window.__raf');
      await c.clic(selResultado(SPK.id));
      await esperar(1800);
      const r1 = await c.evaluarSeguro('window.__raf');
      return { cuadros: r1 - r0, spk: (await guardado()).spk };
    }
    await c.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    const normal = await elegirParlantes();
    await c.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    const calma = await elegirParlantes();
    info(`cuadros pedidos al elegir los parlantes: ${normal.cuadros} sin preferencia, ${calma.cuadros} con «reducir movimiento»`);
    // Chrome sin ventana dibuja con la CPU: pocos cuadros por segundo. Lo que cuenta es la
    // diferencia con «reducir movimiento» (abajo).
    chequear('sin preferencia: los parlantes entran con su animación', normal.spk === SPK.id && normal.cuadros >= 10, `cuadros=${normal.cuadros}`);
    chequear('con «reducir movimiento»: aparecen en su lugar, sin caída ni viaje de cámara', calma.spk === SPK.id && calma.cuadros <= 12 && calma.cuadros * 3 < normal.cuadros, `cuadros=${calma.cuadros}`);
    // «Ejemplo»: todos los equipos de una vez.
    await abrirSala(vacia);
    await esperarQuieta();
    await c.clic('#btn-ejemplo');
    await esperar(400);
    const g = await guardado();
    chequear('con «reducir movimiento», «Ejemplo» pone todos los equipos de una vez', g.spk === delMes.parlanteId && g.amp === delMes.amplificadorId && g.dac === delMes.dacId && g.streamer === delMes.streamerId, JSON.stringify([g.spk, g.amp, g.dac, g.streamer]));
    // Las flechas en la vista: un paso, sin deslizarse.
    await enfocarLienzo();
    await esperarQuieta();
    const a0 = await imagenSala();
    await tecla('ArrowLeft');
    await esperar(150);
    const a1 = await imagenSala();
    await esperar(900);
    const a2 = await imagenSala();
    chequear('con «reducir movimiento», una flecha gira la vista de un paso, sin deslizarse', a0 !== a1 && a1 === a2, `cambió=${a0 !== a1} siguió=${a1 !== a2}`);
    await c.send('Emulation.setEmulatedMedia', { features: [] });
  }

  // ================= avisos =================
  if (corre('anuncios')) {
    console.log('--- avisos para lectores de pantalla ---');
    await abrirSala(E_COMPLETO);
    const r = await c.evaluarSeguro(`(() => { const f = document.getElementById('frase'); const a = document.getElementById('frase-anuncio'); return { fraseRol: f.getAttribute('role'), fraseVivo: f.getAttribute('aria-live'), existe: !!a, rol: a?.getAttribute('role') ?? null, oculto: !!a?.classList.contains('oculto'), texto: a?.textContent ?? null }; })()`);
    chequear('la frase que se ve no se lee sola en cada cambio (sin role ni aria-live)', !r.fraseRol && !r.fraseVivo, JSON.stringify(r));
    chequear('el resultado tiene su aviso aparte (role=status), oculto y vacío al abrir', r.existe && r.rol === 'status' && r.oculto && r.texto === '', JSON.stringify(r));
    const vigilar = () =>
      c.evaluarSeguro(`(() => { window.__avisos = []; const a = document.getElementById('frase-anuncio'); if (!a) return false; if (!window.__obs) { window.__obs = new MutationObserver(() => window.__avisos.push(a.textContent)); window.__obs.observe(a, { childList: true, characterData: true, subtree: true }); } return true; })()`);
    const leerAvisos = () => c.evaluarSeguro(`({ avisos: (window.__avisos ?? []).filter(Boolean), titulo: document.getElementById('frase-titulo').textContent, sub: document.getElementById('frase-sub').textContent })`);
    await vigilar();
    // 1. Un cambio del resultado se anuncia una vez, con la frase que se ve.
    await seccion('amp');
    await c.clic('#cuerpo [data-quitar]');
    await esperar(1700);
    const t1 = await leerAvisos();
    chequear('quitar el amplificador: se anuncia la frase nueva, una vez', t1.avisos.length === 1 && t1.avisos[0] === anuncioDe(t1.titulo, t1.sub), JSON.stringify(t1));
    // 2. Dos cambios seguidos que vuelven a lo anunciado: nada.
    await vigilar();
    await elegirEquipo(AMP.id, AMP.nombre);
    await esperar(150);
    await c.clic('#cuerpo [data-quitar]');
    await esperar(1700);
    const t2 = await leerAvisos();
    chequear('elegir y quitar enseguida (vuelve a lo ya anunciado): no se anuncia nada', t2.avisos.length === 0, JSON.stringify(t2.avisos));
    // 3. Elegir: se anuncia el resultado.
    await vigilar();
    await elegirEquipo(AMP.id, AMP.nombre);
    await esperar(1700);
    const t3 = await leerAvisos();
    chequear('elegir el amplificador: se anuncia el resultado, una vez', t3.avisos.length === 1 && t3.avisos[0] === anuncioDe(t3.titulo, t3.sub), JSON.stringify(t3));
    // 4. Muchos pasos seguidos de un deslizador: a lo más un aviso, al final.
    await seccion('sala');
    await vigilar();
    await c.evaluarSeguro(`document.getElementById('r-W').focus(); true`);
    for (let i = 0; i < 14; i++) {
      await tecla('ArrowLeft');
      await esperar(40);
    }
    await esperar(1700);
    const t4 = await leerAvisos();
    chequear('catorce pasos seguidos del deslizador: a lo más un aviso, con la frase final', t4.avisos.length <= 1 && (t4.avisos.length === 0 || t4.avisos[0] === anuncioDe(t4.titulo, t4.sub)), JSON.stringify(t4));
    // 5. La búsqueda: un aviso corto, nunca la lista entera.
    await seccion('spk');
    const b = await c.evaluarSeguro(`(() => { const x = document.getElementById('res-estado'); return { vivo: document.getElementById('res')?.getAttribute('aria-live') ?? null, existe: !!x, rol: x?.getAttribute('role') ?? null, fuera: !!x && !document.getElementById('cuerpo').contains(x) }; })()`);
    chequear('la lista de resultados no se lee entera en cada tecla (sin aria-live)', b.vivo === null, JSON.stringify(b));
    chequear('la búsqueda tiene su aviso corto (role=status), fuera de lo que se repinta', b.existe && b.rol === 'status' && b.fuera, JSON.stringify(b));
    await c.evaluarSeguro(`(() => { window.__busq = []; const x = document.getElementById('res-estado'); if (x) new MutationObserver(() => window.__busq.push(x.textContent)).observe(x, { childList: true, characterData: true, subtree: true }); return true; })()`);
    await escribir(SPK.marca);
    const cuantos = `document.querySelectorAll('#res .resultado-item').length`;
    try {
      await c.esperarHasta(`${cuantos} > 0 && (document.getElementById('res-estado')?.textContent ?? '').startsWith(${cuantos} + ' ')`, { ms: 3000, etiqueta: 'aviso de la lista' });
    } catch {}
    const n = await c.evaluarSeguro(`({ n: ${cuantos}, aviso: document.getElementById('res-estado')?.textContent ?? null })`);
    const esperadoN = typeof es.sala3d.resultadosEnLista === 'function' ? es.sala3d.resultadosEnLista({ n: String(n.n) }) : '(falta resultadosEnLista)';
    chequear('buscar una marca: el aviso dice cuántos equipos hay en la lista', n.n > 0 && n.aviso === esperadoN, JSON.stringify({ ...n, esperadoN }));
    await escribir('Zzqxw 77');
    const sinResultado = textoEstadoBusqueda('sin-resultado', 'es');
    try {
      await c.esperarHasta(`document.getElementById('res-estado')?.textContent === ${JSON.stringify(sinResultado)}`, { ms: 6000, etiqueta: 'aviso sin resultado' });
    } catch {}
    const seq = await c.evaluarSeguro(`(window.__busq ?? []).filter(Boolean)`);
    chequear('un equipo que no está: se anuncia «buscando en internet» y después que no se encontró', seq.includes(es.config.buscarEstadoBuscando) && seq.at(-1) === sinResultado, JSON.stringify(seq.slice(-3)));
  }

  // ================= lo que se arrastra, desde el panel =================
  if (corre('arrastre')) {
    console.log('--- todo lo que se arrastra tiene su control en el panel ---');
    let eAct = mobiliarioSinChoques(leerConfigurador(serializarConfigurador(E_COMPLETO), existe), visualDelConfigurador);
    await abrirSala(E_COMPLETO);
    await c.clic('#btn-libre');
    await seccion('medidas');
    const filas = filasMedidas(visualDelConfigurador(eAct), true);
    const objetos = filas.map((f) => f.objeto);
    chequear('Mover libre · Medidas: una fila por cada objeto que se arrastra', ['parlanteIzq', 'parlanteDer', 'asiento', 'rack', 'mesa', 'sub1', 'sub2'].every((o) => objetos.includes(o)), objetos.join(', '));
    const ids = filas.flatMap((f) => EJES.filter((eje) => f.editable[eje]).map((eje) => `m-${f.objeto}-${eje}`));
    const faltan = await c.evaluarSeguro(`${JSON.stringify(ids)}.filter((id) => { const i = document.getElementById(id); return !i || i.disabled || !i.getAttribute('aria-label'); })`);
    chequear(`Mover libre · Medidas: cada objeto tiene sus campos, con nombre (${ids.length})`, ids.length > 0 && faltan.length === 0, faltan.join(', '));
    // Escribir con el teclado mueve como arrastrar (mismas cuentas en Node).
    for (const [objeto, eje, valor, texto] of [
      ['rack', 'izq', 1.2, '1,2'],
      ['sub2', 'frente', 1.0, '1'],
      ['asiento', 'frente', 2.6, '2,6'],
    ]) {
      await c.evaluarSeguro(`(() => { const i = document.getElementById('m-${objeto}-${eje}'); i.focus(); i.select(); return true; })()`);
      await c.send('Input.insertText', { text: texto });
      await tecla('Enter', { text: '\r' });
      await esperar(400);
      eAct = mobiliarioSinChoques(aMedidaSinAtravesar(eAct, objeto, eje, valor, true, visualDelConfigurador), visualDelConfigurador);
      const g = await guardado();
      chequear(`escribir ${texto} m en «${objeto} · ${eje}» y Enter: queda donde lo deja arrastrarlo`, igual(g.posiciones, eAct.posiciones), JSON.stringify({ pagina: g.posiciones[objeto], node: eAct.posiciones[objeto] }));
    }
    // Muros: cada elemento con sus campos y su «Quitar»; cada superficie se elige en el panel.
    await seccion('muros');
    const superficies = await c.evaluarSeguro(`document.querySelectorAll('#cuerpo [data-superficie]').length`);
    chequear('Muros: los cuatro muros, el piso y el cielo se eligen desde el panel', superficies === 6, String(superficies));
    for (const el of eAct.elementos) {
      await c.clic(`#cuerpo [data-superficie="${el.muro}"]`);
      await esperar(250);
      const hay = await c.evaluarSeguro(`['el-${el.id}-desde', 'el-${el.id}-altura'].every((id) => { const i = document.getElementById(id); return !!i && !i.disabled && !!i.getAttribute('aria-label'); }) && !!document.querySelector('[data-quitar-elemento="${el.id}"]')`);
      chequear(`Muros · ${el.muro}: «${el.tipo}» se mueve y se quita desde el panel`, hay);
    }
    const tele = eAct.elementos.find((x) => x.muro === 'frontal');
    await c.clic('#cuerpo [data-superficie="frontal"]');
    await esperar(250);
    await c.evaluarSeguro(`(() => { const i = document.getElementById('el-${tele.id}-desde'); i.focus(); i.select(); return true; })()`);
    await c.send('Input.insertText', { text: '0,6' });
    await tecla('Enter', { text: '\r' });
    await esperar(400);
    eAct = mobiliarioSinChoques(conMedidaElemento(eAct, tele.id, 'desde', 0.6), visualDelConfigurador);
    chequear('escribir 0,6 m en la distancia del televisor: queda donde lo deja arrastrarlo', igual((await guardado()).elementos, eAct.elementos));
  }

  // ================= inglés, en el teléfono =================
  if (corre('en')) {
    console.log('--- EN, 390 px ---');
    await c.viewport(390, 844, true);
    await abrirSala(E_COMPLETO, 'en');
    const lang = await c.evaluarSeguro('document.documentElement.lang');
    chequear('EN: la página se declara en inglés (html lang)', lang === en.meta.lang, lang);
    const lz = await c.evaluarSeguro(`document.getElementById('sala3d-canvas').getAttribute('aria-label')`);
    chequear('EN: el nombre de la vista 3D, en inglés', !!en.sala3d.lienzoAria3d && lz === en.sala3d.lienzoAria3d, lz);
    for (const s of SECCIONES_PANEL) {
      await seccion(s);
      const malos = await sinNombre();
      chequear(`EN · ${s}: todo lo que se enfoca tiene nombre`, malos.length === 0, malos.slice(0, 8).join(' | '));
      const st = await estados();
      chequear(`EN · ${s}: la sección empieza con su título (h2)`, st.h2 !== null && st.h2 === st.pulsado, `h2=${st.h2} botón=${st.pulsado}`);
    }
    await c.evaluarSeguro(`(() => { window.__avisos = []; const a = document.getElementById('frase-anuncio'); if (a) new MutationObserver(() => window.__avisos.push(a.textContent)).observe(a, { childList: true, characterData: true, subtree: true }); return true; })()`);
    await seccion('amp');
    await c.clic('#cuerpo [data-quitar]');
    await esperar(1700);
    const t = await c.evaluarSeguro(`({ avisos: (window.__avisos ?? []).filter(Boolean), titulo: document.getElementById('frase-titulo').textContent, sub: document.getElementById('frase-sub').textContent })`);
    chequear('EN: quitar el amplificador anuncia la frase nueva, en inglés', t.avisos.length === 1 && t.avisos[0] === anuncioDe(t.titulo, t.sub), JSON.stringify(t));
    await c.captura('en-390-amp');
    await c.viewport(1440, 900);
  }

  // Lo de este servidor de prueba (sin favicon ni las métricas de Vercel), como en las otras dos.
  const errores = c.consola.filter((l) => !/X4122|_vercel\/insights|favicon\.ico/.test(l));
  chequear('consola sin errores (salvo el aviso conocido X4122 de three)', errores.length === 0, errores.slice(0, 4).join(' | '));
} catch (err) {
  fallas++;
  console.log('FALLA (excepción) ' + (err?.stack ?? err));
} finally {
  c.cerrar();
  srv.close();
}
console.log(`\nFALLAS: ${fallas} · capturas en ${SALIDA}`);
process.exit(fallas > 0 ? 1 : 0);
