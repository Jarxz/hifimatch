// Revisión del sitio PUBLICADO, después de un despliegue: portada → sala 3D, «Probar un ejemplo»,
// recarga a 390 px, la vista simple con el mismo sistema, que la función de búsqueda responda y la
// consola (seguridad, archivos que faltan, excepciones). Sin búsqueda en internet (cero llamadas
// pagadas): sólo equipos del catálogo, y la función con GET (405 antes de tocar nada pagado).
// uso → node scripts/cdp/verificar-produccion.mjs [https://www.thehifimatch.com] [carpeta-capturas]
import { lanzar, esperar, RAIZ } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const base = (process.argv[2] ?? 'https://www.thehifimatch.com').replace(/\/$/, '');
const salida = process.argv[3] ?? join(tmpdir(), 'capturas-produccion');
mkdirSync(salida, { recursive: true });
const imp = (r) => import(pathToFileURL(join(RAIZ, r)).href);
const { es } = await imp('apps/web/src/idioma/es.ts');
const { en } = await imp('apps/web/src/idioma/en.ts');

const c = await lanzar({ puerto: 9347, ancho: 1440, alto: 900, carpetaSalida: salida });
let fallas = 0;
const chequear = (n, ok, d = '') => {
  if (!ok) fallas++;
  console.log(`${ok ? 'OK   ' : 'FALLA'} ${n}${d ? ' — ' + d : ''}`);
};
try {
  // Cuenta los dibujos de la escena por el gancho de three para sus herramientas (sin tocar el sitio).
  await c.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => { const g = new EventTarget(); g.addEventListener('observe', (ev) => { const o = ev.detail; if (!o || !o.isWebGLRenderer || o.__envuelto) return; o.__envuelto = true; const r0 = o.render.bind(o); o.render = function (e, cam) { const r = r0(e, cam); if (o.getRenderTarget() === null) { window.__escena = e; window.__renders = (window.__renders || 0) + 1; } return r; }; }); window.__THREE_DEVTOOLS__ = g; })();`,
  });

  await c.navegar(`${base}/`);
  await c.esperarHasta(`document.readyState === 'complete' && !!document.getElementById('btn-entrar')`, { ms: 30000, etiqueta: 'portada' });
  const portada = await c.evaluarSeguro(`({ vistaSimple: document.getElementById('btn-vista-simple')?.textContent.trim() ?? null, ejemplo: !!document.getElementById('btn-probar-ejemplo'), idioma: document.documentElement.lang })`);
  chequear('la portada nueva, con «Vista simple, sin 3D»', [es.splash.pcVistaSimple, en.splash.pcVistaSimple].includes(portada.vistaSimple) && portada.ejemplo, JSON.stringify(portada));
  await c.captura('prod-portada-1440');

  await c.clic('#btn-entrar');
  await c.esperarHasta(`location.pathname.endsWith('sala3d.html') && document.readyState === 'complete'`, { ms: 30000, etiqueta: 'Configurar mi sistema → sala 3D' });
  await c.esperarHasta(`(window.__renders || 0) > 0`, { ms: 30000, etiqueta: 'la sala se dibuja' });
  chequear('«Configurar mi sistema» abre la sala 3D y la dibuja', true, await c.evaluarSeguro('location.pathname'));

  await c.navegar(`${base}/`);
  await c.esperarHasta(`document.readyState === 'complete' && !!document.getElementById('btn-probar-ejemplo')`, { ms: 30000, etiqueta: 'portada otra vez' });
  await c.clic('#btn-probar-ejemplo');
  await c.esperarHasta(`location.pathname.endsWith('sala3d.html') && location.search === '' && document.readyState === 'complete'`, { ms: 30000, etiqueta: 'Probar un ejemplo → sala 3D' });
  await esperar(10000); // el ejemplo en cadena, con sus caídas
  const sala = await c.evaluarSeguro(`(() => { let mallas = 0; window.__escena?.traverse((n) => { if (n.isMesh) mallas++; }); return { frase: document.getElementById('frase-titulo').textContent.trim(), sub: document.getElementById('frase-sub').textContent.trim(), renders: window.__renders || 0, mallas, listos: [...document.querySelectorAll('#chips .chip.on')].map((b) => b.dataset.seccion) }; })()`);
  chequear('«Probar un ejemplo» arma el sistema: equipos marcados y la frase del resultado', sala.frase.length > 0 && sala.listos.length >= 2 && sala.renders > 0 && sala.mallas > 50, JSON.stringify(sala));
  await c.captura('prod-ejemplo-1440');

  await c.viewport(390, 844, true);
  await c.navegar(`${base}/sala3d.html`);
  await c.esperarHasta(`document.readyState === 'complete' && (window.__renders || 0) > 0`, { ms: 30000, etiqueta: 'sala 3D a 390 px' });
  await esperar(3000);
  const s390 = await c.evaluarSeguro(`({ frase: document.getElementById('frase-titulo').textContent.trim(), lateral: document.documentElement.scrollWidth > innerWidth })`);
  chequear('a 390 px, al recargar: el mismo sistema y sin desplazamiento lateral', s390.frase === sala.frase && !s390.lateral, JSON.stringify(s390));
  await c.captura('prod-sala3d-390');
  await c.viewport(1440, 900, false);

  await c.send('Page.navigate', { url: `${base}/#vista-simple` }); // el sitio quita el «#vista-simple» de la dirección al llegar
  await c.esperarHasta(`document.readyState === 'complete' && !!document.getElementById('s-results')?.classList.contains('active')`, { ms: 30000, etiqueta: 'vista simple con el sistema' });
  await esperar(1500);
  const vs = await c.evaluarSeguro(`document.getElementById('vd-titulo')?.textContent.trim() ?? null`);
  chequear('«Vista simple» abre el mismo sistema, en el Resultado', !!vs, String(vs));
  await c.captura('prod-vista-simple-1440');

  const api = await fetch(`${base}/api/buscar-equipo`, { method: 'GET' });
  chequear('la función de búsqueda responde (GET → 405, antes de tocar nada pagado)', api.status === 405, `HTTP ${api.status}`);
} catch (e) {
  chequear('la revisión corrió hasta el final', false, e.stack ?? String(e));
} finally {
  const consola = c.consola.filter((l) => !/X4122|favicon\.ico/.test(l)); // el sitio nunca tuvo ícono de pestaña: lo ignoran también las otras pruebas
  chequear('consola sin errores ni avisos (seguridad, archivos que faltan, excepciones)', consola.length === 0, consola.slice(0, 6).join(' | '));
  c.cerrar();
  console.log(`FALLAS: ${fallas} · capturas en ${salida}`);
}
