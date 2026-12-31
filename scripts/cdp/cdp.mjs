// Plomería mínima de CDP (Chrome real sin ventana) para verificar las páginas con
// `three` sobre el build servido por HTTP (ficha `sala3d`, sección verificar). Sin
// dependencias nuevas: `ws` ya viene en node_modules. Chrome: variable CHROME o la
// ruta habitual de Windows.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

/** Raíz del repositorio (este archivo vive en scripts/cdp/). */
export const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
const { default: WebSocket } = await import(pathToFileURL(join(RAIZ, 'node_modules/ws/wrapper.mjs')).href);

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

export const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
/** Lo más que se espera la respuesta de una orden a Chrome (ninguna prueba espera tanto a propósito);
 * `CDP_LIMITE_MS` lo acorta para probar el límite. */
const LIMITE_ORDEN_MS = Number(process.env.CDP_LIMITE_MS) || 120000;

/** Servidor estático sobre una carpeta (el build de producción), sin HMR: así el
 * bfcache de Chrome se comporta como en el sitio real. */
export function servirCarpeta(carpeta, puerto) {
  const raiz = resolve(carpeta);
  const srv = createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    let ruta = decodeURIComponent(url.pathname);
    if (ruta === '/') ruta = '/index.html';
    const archivo = resolve(join(raiz, ruta));
    if (!archivo.startsWith(raiz) || !existsSync(archivo) || statSync(archivo).isDirectory()) {
      res.writeHead(404, { 'content-type': 'text/plain' });
      res.end('404');
      return;
    }
    res.writeHead(200, { 'content-type': TIPOS[extname(archivo)] ?? 'application/octet-stream' });
    res.end(readFileSync(archivo));
  });
  return new Promise((ok) => srv.listen(puerto, '127.0.0.1', () => ok(srv)));
}

function conectar(wsUrl) {
  return new Promise((resolver, rechazar) => {
    const ws = new WebSocket(wsUrl, { maxPayload: 256 * 1024 * 1024 });
    ws.once('open', () => resolver(ws));
    ws.once('error', rechazar);
  });
}

export async function lanzar({ puerto, ancho = 1440, alto = 900, carpetaSalida }) {
  const userDataDir = mkdtempSync(join(tmpdir(), 'cdp-cableado-'));
  const proc = spawn(
    CHROME,
    [`--remote-debugging-port=${puerto}`, '--headless=new', `--user-data-dir=${userDataDir}`, '--no-first-run', '--disable-gpu', `--window-size=${ancho},${alto}`, 'about:blank'],
    { stdio: 'ignore' }
  );
  await esperar(1000);
  const targets = await (await fetch(`http://127.0.0.1:${puerto}/json`)).json();
  const page = targets.find((t) => t.type === 'page');
  const ws = await conectar(page.webSocketDebuggerUrl);

  const consola = [];
  const eventos = [];
  ws.on('message', (data) => {
    const msg = JSON.parse(data.toString());
    if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(msg.params.type)) {
      consola.push(`[${msg.params.type}] ` + msg.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      consola.push('[exception] ' + (msg.params.exceptionDetails.exception?.description ?? JSON.stringify(msg.params.exceptionDetails)));
    }
    if (msg.method === 'Page.backForwardCacheNotUsed') eventos.push('bfcacheNoUsado: ' + JSON.stringify(msg.params.notRestoredExplanations?.map((e) => e.reason)));
    if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') consola.push('[log.error] ' + msg.params.entry.text + ' ' + (msg.params.entry.url ?? ''));
  });

  const pendientes = new Map();
  ws.on('message', (data) => {
    const msg = JSON.parse(data.toString());
    if (msg.id && pendientes.has(msg.id)) {
      const { ok, ko } = pendientes.get(msg.id);
      pendientes.delete(msg.id);
      if (msg.error) ko(new Error(JSON.stringify(msg.error)));
      else ok(msg.result);
    }
  });
  let seq = 0;
  /** Sin respuesta de Chrome en `LIMITE_ORDEN_MS`, falla con el nombre de la orden: sin el límite,
   * una respuesta que no llegó (un clic, 2026-12-28) dejó la prueba esperando para siempre. */
  const send = (method, params = {}) =>
    new Promise((ok, ko) => {
      const id = ++seq;
      const reloj = setTimeout(() => {
        if (!pendientes.has(id)) return;
        pendientes.delete(id);
        const e = new Error(`Chrome no respondió en ${LIMITE_ORDEN_MS / 1000} s: ${method}`);
        e.sinRespuesta = true;
        ko(e);
      }, LIMITE_ORDEN_MS);
      pendientes.set(id, {
        ok: (v) => (clearTimeout(reloj), ok(v)),
        ko: (e) => (clearTimeout(reloj), ko(e)),
      });
      ws.send(JSON.stringify({ id, method, params }));
    });

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: ancho, height: alto, deviceScaleFactor: 1, mobile: false });
  // La sala 3D apaga las sombras y ofrece la vista simple si dibuja lento (ADR-023); este Chrome
  // sin tarjeta gráfica tarda unos 100 ms por cuadro a 1440 px: sin fijarla, cambiaría lo que se
  // prueba (y el aviso taparía la sala). `permitirFluidez()` la suelta desde la página siguiente.
  const { identifier: fluidezFija } = await send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__cadenaFluidezFija = true;' });
  async function permitirFluidez() {
    await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: fluidezFija });
  }

  async function evaluar(expression) {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (exceptionDetails) throw new Error('evaluar: ' + (exceptionDetails.exception?.description ?? exceptionDetails.text));
    return result.value;
  }
  /** Reintenta mientras el contexto se destruye por una navegación en curso. */
  async function evaluarSeguro(expression, intentos = 40) {
    let ultimo;
    for (let i = 0; i < intentos; i++) {
      try {
        return await evaluar(expression);
      } catch (e) {
        if (e.sinRespuesta) throw e; // reintentar sólo sirve mientras se navega
        ultimo = e;
        await esperar(150);
      }
    }
    throw ultimo;
  }
  async function esperarHasta(expression, { ms = 15000, cada = 150, etiqueta = expression } = {}) {
    const limite = Date.now() + ms;
    let ultimo;
    while (Date.now() < limite) {
      try {
        const v = await evaluar(expression);
        if (v) return v;
      } catch (e) {
        ultimo = e;
      }
      await esperar(cada);
    }
    throw new Error(`timeout esperando: ${etiqueta}${ultimo ? ' (' + ultimo.message + ')' : ''}`);
  }
  async function navegar(url) {
    await send('Page.navigate', { url });
    await esperarHasta(`document.readyState === 'complete' && location.href.startsWith(${JSON.stringify(url.split('?')[0])})`, { etiqueta: 'carga ' + url });
  }
  async function centroDe(selector) {
    return await evaluarSeguro(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; el.scrollIntoView({block:'center', inline:'center'}); const r = el.getBoundingClientRect(); return {x: r.left + r.width/2, y: r.top + r.height/2, w: r.width, h: r.height, left: r.left, top: r.top}; })()`);
  }
  async function clic(selector) {
    // Espera a que la caja deje de moverse (transiciones entre pantallas).
    let c = await centroDe(selector);
    for (let i = 0; i < 20; i++) {
      await esperar(150);
      const c2 = await centroDe(selector);
      if (c && c2 && Math.abs(c.x - c2.x) < 0.5 && Math.abs(c.y - c2.y) < 0.5 && c2.w > 0) {
        c = c2;
        break;
      }
      c = c2;
    }
    if (!c) throw new Error('clic: no existe ' + selector);
    // Y a que el clic llegue al elemento: durante una View Transition (`ir()`,
    // vista/pantallas.ts) cae en <html>, y en este Chrome sin GPU la
    // transición puede pasar de 400 ms. Si a los 2 s algo lo sigue tapando,
    // hace clic igual (como antes).
    for (let i = 0; i < 20; i++) {
      const recibe = await evaluarSeguro(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); const e = document.elementFromPoint(${c.x}, ${c.y}); return !!el && !!e && (el === e || el.contains(e)); })()`);
      if (recibe) break;
      await esperar(100);
    }
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: c.x, y: c.y });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: c.x, y: c.y, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: c.x, y: c.y, button: 'left', clickCount: 1 });
  }
  async function arrastrar(desde, hasta, pasos = 8) {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: desde.x, y: desde.y });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: desde.x, y: desde.y, button: 'left', clickCount: 1 });
    for (let i = 1; i <= pasos; i++) {
      const t = i / pasos;
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: desde.x + (hasta.x - desde.x) * t, y: desde.y + (hasta.y - desde.y) * t, buttons: 1 });
      await esperar(30);
    }
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: hasta.x, y: hasta.y, button: 'left', clickCount: 1 });
  }
  async function captura(nombre) {
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    const ruta = join(carpetaSalida ?? userDataDir, `${nombre}.png`);
    writeFileSync(ruta, Buffer.from(shot.data, 'base64'));
    return ruta;
  }
  async function viewport(a, h, movil = false) {
    await send('Emulation.setDeviceMetricsOverride', { width: a, height: h, deviceScaleFactor: 1, mobile: movil });
  }
  function cerrar() {
    try {
      ws.close();
    } catch {}
    proc.kill();
  }
  return { send, evaluar, evaluarSeguro, esperarHasta, navegar, centroDe, clic, arrastrar, captura, viewport, cerrar, permitirFluidez, consola, eventos, userDataDir, ws };
}

/** Agrupa celdas contiguas (4-vecindad) en blobs. */
export function agruparBlobs(celdas) {
  const claves = new Set(celdas.map(([i, j]) => `${i},${j}`));
  const vistas = new Set();
  const blobs = [];
  for (const [i, j] of celdas) {
    if (vistas.has(`${i},${j}`)) continue;
    const pila = [[i, j]];
    const miembros = [];
    vistas.add(`${i},${j}`);
    while (pila.length) {
      const [ci, cj] = pila.pop();
      miembros.push([ci, cj]);
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = `${ci + di},${cj + dj}`;
        if (claves.has(k) && !vistas.has(k)) {
          vistas.add(k);
          pila.push([ci + di, cj + dj]);
        }
      }
    }
    blobs.push(miembros);
  }
  return blobs;
}
