// Viaje completo desde la vista simple: «Mover en 3D» → arrastrar en sala3d.html (modo
// traspaso, ADR-012) → «Listo» → pestaña «Modificado» → Mis sistemas, con Chrome real por
// CDP sobre el BUILD servido por HTTP (sin el WebSocket de Vite, que anularía el bfcache).
// Antes: `npm run build`. uso → node scripts/cdp/verificar-mover-en-3d.mjs [escenario]
//
// OJO con el arnés: el Chrome sin ventana vacía el bfcache a los pocos segundos (medido:
// restaura a 5 s, no a 20 s; Chrome documenta 10 min para el real). Por eso la calibración
// de píxeles (lenta) se hace UNA vez en una carga aparte, y cada escenario hace su viaje de
// ida y vuelta en unos pocos segundos.
import { servirCarpeta, lanzar, esperar, agruparBlobs, RAIZ } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const PUERTO_WEB = 4184;
const PUERTO_CDP = 9444;
const SALIDA = join(tmpdir(), 'capturas-mover-en-3d');
mkdirSync(SALIDA, { recursive: true });
const BASE = `http://127.0.0.1:${PUERTO_WEB}`;
const SOLO = process.argv[2] ?? 'todo';
// El argumento es una sección, no una carpeta (las capturas van siempre a
// SALIDA): con un nombre desconocido el script no probaba nada y aun así
// decía «FALLAS: 0».
const SECCIONES = ['todo', 'parlante', 'sincambios', 'rack', 'asiento', 'candado', 'fria', 'en', 'file'];
if (!SECCIONES.includes(SOLO)) {
  console.error(`Sección desconocida: «${SOLO}». Usa una de estas: ${SECCIONES.join(', ')} (sin argumento: todo).`);
  process.exit(2);
}

let fallas = 0;
function chequear(nombre, ok, detalle = '') {
  if (!ok) fallas++;
  console.log(`${ok ? 'OK   ' : 'FALLA'} ${nombre}${detalle ? ' — ' + detalle : ''}`);
}

const srv = await servirCarpeta(join(RAIZ, 'apps/web/dist'), PUERTO_WEB);
const c = await lanzar({ puerto: PUERTO_CDP, carpetaSalida: SALIDA });

const PARES = { parlanteIzq: ['pix', 'piy'], parlanteDer: ['pdx', 'pdy'], asiento: ['pax', 'pay'], rack: ['rkx', 'rky'], mesa: ['msx', 'msy'] };
const queryDe = async () => new URLSearchParams(await c.evaluarSeguro('location.search'));
function claveMovida(antes, despues) {
  for (const [k, [kx, ky]] of Object.entries(PARES)) if (antes.get(kx) !== despues.get(kx) || antes.get(ky) !== despues.get(ky)) return k;
  return null;
}

const leerEstado = () =>
  c.evaluarSeguro(`(() => {
    const mod = document.querySelector('[data-pestana="modificado"]');
    const ori = document.querySelector('[data-pestana="original"]');
    return {
      modificadoVisible: mod ? !mod.classList.contains('hidden') : null,
      modificadoActivo: mod ? mod.getAttribute('aria-pressed') === 'true' : null,
      originalActivo: ori ? ori.getAttribute('aria-pressed') === 'true' : null,
      avisoModificado: !document.getElementById('res-modificado-aviso').classList.contains('hidden'),
      candado: document.getElementById('btn-candado').getAttribute('aria-pressed'),
      candadoTexto: document.getElementById('btn-candado-texto').textContent,
      avisoCandado: !document.getElementById('candado-comparador-aviso').classList.contains('hidden'),
      ubicacion: document.getElementById('plan-ubicacion').textContent.replace(/\\s+/g, ' ').trim(),
      planoHash: (() => { let h = 5381; const t = document.getElementById('plan').innerHTML; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return h; })(),
      retorno: localStorage.getItem('cadena.sala3dRetorno'),
      marca: window.__marca ?? null,
      path: location.pathname,
    };
  })()`);

/** Carga limpia + idioma + ejemplo + Analizar + pantalla del plano. */
async function nuevoAnalisis(idioma = 'es') {
  await c.navegar(`${BASE}/index.html`);
  await c.evaluarSeguro(`localStorage.setItem('cadena.idioma', ${JSON.stringify(idioma)}); localStorage.removeItem('cadena.sala3dRetorno');`);
  await c.navegar(`${BASE}/index.html?r=${Math.random().toString(36).slice(2)}`);
  await c.esperarHasta(`!!document.getElementById('btn-probar-ejemplo')`);
  await c.evaluarSeguro(`document.getElementById('btn-probar-ejemplo').click()`);
  await esperar(300);
  await c.evaluarSeguro(`document.getElementById('btn-an').click()`);
  await esperar(500);
  await c.evaluarSeguro(`window.ir('sala')`);
  await c.esperarHasta(`!!document.querySelector('#plan svg')`);
  await esperar(700); // la transición entre pantallas
  await c.evaluarSeguro(`window.__marca = 'viva'`);
}

/** Barrido de la grilla del canvas 3D: celdas con cursor 'grab' → blobs (centros en px). */
async function barrer(cols = 30, filas = 22) {
  const caja = await c.centroDe('#sala3d-canvas');
  const celdas = [];
  for (let j = 0; j < filas; j++) {
    for (let i = 0; i < cols; i++) {
      const x = caja.left + (caja.w * (i + 0.5)) / cols;
      const y = caja.top + (caja.h * (j + 0.5)) / filas;
      await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
      await esperar(18);
      const cursor = await c.evaluarSeguro("getComputedStyle(document.getElementById('sala3d-canvas')).cursor");
      if (cursor === 'grab') celdas.push([i, j]);
    }
  }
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

async function esperarEscena3d() {
  await c.esperarHasta(`location.pathname.endsWith('sala3d.html') && !!document.getElementById('sala3d-canvas')`);
  await esperar(700); // primer render (la cámara debe tener su matriz antes del primer raycast)
}

/** Va a la vista 3D desde el plano y devuelve la query con que abrió. */
async function irA3d() {
  await c.clic('#btn-mover-3d');
  await esperarEscena3d();
  return await queryDe();
}

async function volverConListo() {
  await c.clic('#btn-listo');
  await c.esperarHasta(`location.pathname.endsWith('index.html') && document.readyState === 'complete' && !!document.getElementById('plan')`);
  await esperar(400);
}

/** Calibración LENTA, una sola vez, en una carga de la vista 3D con la MISMA URL que arma
 * main.ts: identifica empíricamente (arrastrando y leyendo qué par de la URL cambió) dónde está
 * cada objeto en pantalla. Nada se deriva a mano. */
async function calibrar() {
  await nuevoAnalisis('es');
  const q0 = await irA3d();
  const urlInicial = await c.evaluarSeguro('location.href');
  const blobs = await barrer();
  const mapa = {};
  for (const b of blobs) {
    for (const p of b.candidatos) {
      const antes = await queryDe();
      await c.arrastrar({ x: p.x, y: p.y }, { x: p.x + 34, y: p.y + 20 });
      await esperar(250);
      const despues = await queryDe();
      const k = claveMovida(antes, despues);
      if (k && !mapa[k]) mapa[k] = { n: b.n, x: p.x, y: p.y };
      await c.evaluarSeguro(`location.replace(${JSON.stringify(urlInicial)})`);
      await esperar(600);
      await esperarEscena3d();
    }
  }
  return { urlInicial, q0, mapa, blobs };
}

/** Viaje corto: (ya en la vista 3D) arrastra un objeto calibrado y devuelve la query resultante. */
async function arrastrarCalibrado(mapa, clave, dx, dy) {
  const b = mapa[clave];
  await c.arrastrar({ x: b.x, y: b.y }, { x: b.x + dx, y: b.y + dy }, 5);
  await esperar(120);
  return await queryDe();
}

try {
  console.log('--- calibración (una vez) ---');
  const cal = await calibrar();
  console.log('     objetos identificados empíricamente:', Object.keys(cal.mapa).join(', '), '| blobs:', cal.blobs.map((b) => b.n).join(','));
  chequear('3D: la URL que arma main.ts trae las posiciones de los parlantes del plano', ['pix', 'piy', 'pdx', 'pdy'].every((k) => cal.q0.has(k)), `pix=${cal.q0.get('pix')} piy=${cal.q0.get('piy')}`);
  chequear('3D: sin posición de asiento (candado cerrado)', !cal.q0.has('pax'));
  chequear('3D: los parlantes, el asiento y el rack se identificaron (la sala de la vista simple llega cerrada: sin comedor)', ['parlanteIzq', 'parlanteDer', 'asiento', 'rack'].every((k) => cal.mapa[k]), Object.keys(cal.mapa).join(','));
  await c.captura('02-sala3d-1440-es');

  // ============ 1. Ida y vuelta moviendo un PARLANTE ============
  if (SOLO === 'todo' || SOLO === 'parlante') {
    console.log('\n--- 1. mover un parlante en 3D → Listo → «Modificado» ---');
    await nuevoAnalisis('es');
    const e0 = await leerEstado();
    const cajaBoton = await c.centroDe('#btn-mover-3d');
    chequear('plano: botón «Mover en 3D» visible', cajaBoton?.w > 0, JSON.stringify({ w: cajaBoton?.w, h: cajaBoton?.h }));
    chequear('plano: sin pestaña «Modificado» al empezar', e0.modificadoVisible === false && e0.avisoModificado === false);
    chequear('plano: no existen #btn-recalcular / #plan-hint / #plan-hint-asiento', (await c.evaluarSeguro(`!document.getElementById('btn-recalcular') && !document.getElementById('plan-hint') && !document.getElementById('plan-hint-asiento')`)) === true);
    await c.captura('01-plano-1440-es-antes');
    const q0 = await irA3d();
    chequear('3D: la URL es la misma que en la calibración (los píxeles calibrados valen)', (await c.evaluarSeguro('location.href')) === cal.urlInicial);
    const q1 = await arrastrarCalibrado(cal.mapa, 'parlanteIzq', 40, 24);
    const nuevo = { x: Number(q1.get('pix')), y: Number(q1.get('piy')) };
    chequear('3D: el arrastre cambió la posición del parlante izquierdo en la URL', q1.get('pix') !== q0.get('pix') || q1.get('piy') !== q0.get('piy'), `${q0.get('pix')},${q0.get('piy')} → ${nuevo.x},${nuevo.y}`);
    chequear('3D: sólo se movió el parlante izquierdo (el derecho y el asiento no)', q1.get('pdx') === q0.get('pdx') && q1.get('pdy') === q0.get('pdy') && !q1.has('pax'));
    await volverConListo();
    const e1 = await leerEstado();
    chequear('vuelta: la página se RESTAURÓ desde el bfcache (la marca en memoria sobrevivió)', e1.marca === 'viva', `marca=${e1.marca} ${c.eventos.join(';')}`);
    chequear('vuelta: aparece la pestaña «Modificado», activa', e1.modificadoVisible === true && e1.modificadoActivo === true, JSON.stringify({ vis: e1.modificadoVisible, act: e1.modificadoActivo }));
    chequear('vuelta: el aviso de «Modificado» en Resultado está visible', e1.avisoModificado === true);
    chequear('vuelta: la clave de localStorage se consumió (de un solo uso)', e1.retorno === null);
    chequear('vuelta: moviendo sólo un parlante, el candado sigue cerrado y sin aviso', e1.candado === 'false' && e1.avisoCandado === false);
    chequear('vuelta: el texto de ubicación cambió y trae la distancia nueva', e1.ubicacion !== e0.ubicacion, `ahora="${e1.ubicacion.slice(0, 90)}…"`);
    chequear('vuelta: el plano se redibujó con la disposición nueva', e1.planoHash !== e0.planoHash);
    await c.captura('04-plano-1440-es-despues');

    // ---- Mis sistemas: guardar lo que se ve y restaurarlo ----
    console.log('\n--- 1b. «Mis sistemas»: guardar y restaurar ---');
    await c.evaluarSeguro(`window.ir('results')`);
    await esperar(300);
    await c.evaluarSeguro(`document.getElementById('btn-guardar-res').click()`);
    await c.esperarHasta(`!!document.getElementById('form-guardar-sistema')`);
    await c.evaluarSeguro(`document.getElementById('form-guardar-sistema').requestSubmit()`);
    await esperar(500);
    const guardado = JSON.parse(await c.evaluarSeguro(`localStorage.getItem('cadena.sistemas')`));
    const cfg = guardado.sistemas?.[0]?.config ?? guardado[0]?.config;
    chequear('guardado: hay un sistema en localStorage', !!cfg);
    if (cfg) {
      const p = cfg.posicionParlanteIzq;
      chequear('guardado: la posición del parlante izquierdo coincide con la de la vista 3D (±0,6 mm)', !!p && Math.abs(p.x - nuevo.x) < 6e-4 && Math.abs(p.y - nuevo.y) < 6e-4, `guardado=${JSON.stringify(p)} 3d=${JSON.stringify(nuevo)}`);
      chequear('guardado: el otro parlante también se guardó (disposición completa)', !!cfg.posicionParlanteDer);
      chequear('guardado: candado cerrado y sin posición de asiento', cfg.candadoAbierto === false && cfg.posicionAsiento === undefined, `candadoAbierto=${cfg.candadoAbierto} asiento=${JSON.stringify(cfg.posicionAsiento)}`);
      chequear('guardado: sin rack ni mesa (no se movieron)', cfg.posicionRack === undefined && cfg.posicionMesa === undefined);
    }
    // restaurar en una carga NUEVA (sin memoria)
    await c.navegar(`${BASE}/index.html?r=${Math.random().toString(36).slice(2)}`);
    await c.esperarHasta(`!!document.getElementById('btn-probar-ejemplo')`);
    await c.evaluarSeguro(`window.ir('sistemas')`);
    await c.esperarHasta(`!!document.querySelector('[data-sis-abrir]')`);
    await c.captura('05-mis-sistemas');
    await c.evaluarSeguro(`document.querySelector('[data-sis-abrir]').click()`);
    await esperar(800);
    await c.evaluarSeguro(`window.ir('sala')`);
    await c.esperarHasta(`!!document.querySelector('#plan svg')`);
    await esperar(600);
    const e2 = await leerEstado();
    chequear('restaurado: aparece la pestaña «Modificado», activa', e2.modificadoVisible === true && e2.modificadoActivo === true);
    chequear('restaurado: el plano dibujado es idéntico al de antes de guardar', e2.planoHash === e1.planoHash);
    chequear('restaurado: el texto de ubicación es idéntico al de antes de guardar', e2.ubicacion === e1.ubicacion, e2.ubicacion === e1.ubicacion ? '' : `\n   antes   ="${e1.ubicacion}"\n   después ="${e2.ubicacion}"`);
    await c.captura('06-restaurado');
  }

  // ============ 2. Entrar y salir SIN arrastrar ============
  if (SOLO === 'todo' || SOLO === 'sincambios') {
    console.log('\n--- 2. entrar a 3D y volver sin arrastrar ---');
    await nuevoAnalisis('es');
    const e0 = await leerEstado();
    await irA3d();
    await volverConListo();
    const e1 = await leerEstado();
    chequear('sin cambios: la página se restauró (bfcache)', e1.marca === 'viva', `marca=${e1.marca}`);
    chequear('sin cambios: no aparece la pestaña «Modificado»', e1.modificadoVisible === false && e1.avisoModificado === false);
    chequear('sin cambios: el análisis sigue el mismo (ubicación idéntica)', e1.ubicacion === e0.ubicacion);
    chequear('sin cambios: no hay clave de retorno', e1.retorno === null);
  }

  // ============ 3. Mover sólo el RACK (sin efecto acústico) ============
  if (SOLO === 'todo' || SOLO === 'rack') {
    console.log('\n--- 3. mover sólo el rack: no recalcula, pero se recuerda ---');
    await nuevoAnalisis('es');
    const e0 = await leerEstado();
    await irA3d();
    const q1 = await arrastrarCalibrado(cal.mapa, 'rack', -30, 18);
    chequear('3D: el rack cambió de posición en la URL', q1.has('rkx') && q1.has('rky'), `rk=${q1.get('rkx')},${q1.get('rky')}`);
    await volverConListo();
    const e1 = await leerEstado();
    chequear('rack: la página se restauró (bfcache)', e1.marca === 'viva');
    chequear('rack: NO aparece una pestaña «Modificado» (sin efecto acústico)', e1.modificadoVisible === false && e1.avisoModificado === false);
    chequear('rack: el análisis no cambió', e1.ubicacion === e0.ubicacion);
    const q2 = await irA3d();
    chequear('rack: al volver a entrar a 3D, la posición del rack se conserva', q2.get('rkx') === q1.get('rkx') && q2.get('rky') === q1.get('rky'), `rk=${q1.get('rkx')},${q1.get('rky')} → ${q2.get('rkx')},${q2.get('rky')}`);
    await volverConListo();
  }

  // ============ 4. Arrastrar el ASIENTO abre el candado ============
  if (SOLO === 'todo' || SOLO === 'asiento') {
    console.log('\n--- 4. arrastrar el asiento en 3D → candado abierto ---');
    await nuevoAnalisis('es');
    await irA3d();
    await arrastrarCalibrado(cal.mapa, 'asiento', 30, -22);
    await volverConListo();
    const e1 = await leerEstado();
    chequear('asiento: la página se restauró (bfcache)', e1.marca === 'viva');
    chequear('asiento: aparece «Modificado»', e1.modificadoVisible === true && e1.modificadoActivo === true);
    chequear('asiento: el candado quedó abierto', e1.candado === 'true' && /abierto/i.test(e1.candadoTexto), `${e1.candado} / ${e1.candadoTexto}`);
    chequear('asiento: se muestra el aviso de método distinto (candado)', e1.avisoCandado === true);
    await c.captura('07-asiento-candado-abierto');
    const q2 = await irA3d();
    chequear('asiento: la siguiente ida a 3D lleva la posición del asiento por la URL', q2.has('pax') && q2.has('pay'), `pa=${q2.get('pax')},${q2.get('pay')}`);
    // mover un parlante con el candado abierto: el asiento NO debe moverse
    const q3 = await arrastrarCalibrado(cal.mapa, 'parlanteDer', -30, 20);
    chequear('asiento: mover un parlante con el candado abierto deja el asiento donde estaba (en la URL)', q3.get('pax') === q2.get('pax') && q3.get('pay') === q2.get('pay'));
    await volverConListo();
    const e2 = await leerEstado();
    chequear('asiento: tras mover un parlante con el candado abierto, el candado sigue abierto', e2.candado === 'true' && e2.modificadoVisible === true, `${e2.candado}`);
    // cerrar el candado: confirma de inmediato; reabrirlo restituye el asiento manual
    await c.clic('#btn-candado');
    await esperar(400);
    const e3 = await leerEstado();
    chequear('candado: cerrarlo recalcula de inmediato (queda cerrado, sin aviso de método)', e3.candado === 'false' && e3.avisoCandado === false, `${e3.candado}`);
    chequear('candado: cerrarlo mueve el asiento al punto simétrico (el plano dibujado cambia)', e3.planoHash !== e2.planoHash);
    await c.clic('#btn-candado');
    await esperar(400);
    const e4 = await leerEstado();
    chequear('candado: reabrirlo restituye el MISMO punto de escucha que había dejado el 3D (plano idéntico)', e4.candado === 'true' && e4.planoHash === e2.planoHash, `hash antes=${e2.planoHash} ahora=${e4.planoHash}`);
  }

  // ============ 5. Candado sin 3D: confirma solo ============
  if (SOLO === 'todo' || SOLO === 'candado') {
    console.log('\n--- 5. alternar el candado confirma de inmediato ---');
    await nuevoAnalisis('es');
    await c.clic('#btn-candado');
    await esperar(500);
    const e1 = await leerEstado();
    chequear('candado: abrirlo crea y activa «Modificado» sin ningún botón RECALCULAR', e1.modificadoVisible === true && e1.modificadoActivo === true && e1.candado === 'true');
    chequear('candado: muestra el aviso de método distinto entre Original y Modificado', e1.avisoCandado === true);
  }

  // ============ 6. Clave vieja con página en frío ============
  if (SOLO === 'todo' || SOLO === 'fria') {
    console.log('\n--- 6. clave de retorno vieja + carga en frío ---');
    await c.navegar(`${BASE}/index.html?r=${Math.random().toString(36).slice(2)}`);
    await c.evaluarSeguro(`localStorage.setItem('cadena.sala3dRetorno', JSON.stringify({parlanteIzq:{x:1,y:1}}))`);
    await c.navegar(`${BASE}/index.html?r=${Math.random().toString(36).slice(2)}`);
    await c.esperarHasta(`!!document.getElementById('btn-probar-ejemplo')`);
    await esperar(300);
    chequear('en frío: la clave vieja se borró sin aplicarse', (await c.evaluarSeguro(`localStorage.getItem('cadena.sala3dRetorno')`)) === null);
    await c.evaluarSeguro(`localStorage.setItem('cadena.sala3dRetorno', '{esto no es json')`);
    await c.navegar(`${BASE}/index.html?r=${Math.random().toString(36).slice(2)}`);
    await c.esperarHasta(`!!document.getElementById('btn-probar-ejemplo')`);
    await esperar(300);
    chequear('en frío: una clave corrupta tampoco rompe nada y se borra', (await c.evaluarSeguro(`localStorage.getItem('cadena.sala3dRetorno')`)) === null);
  }

  // ============ 7. Inglés + móvil ============
  if (SOLO === 'todo' || SOLO === 'en') {
    console.log('\n--- 7. inglés y 390 px ---');
    await nuevoAnalisis('en');
    chequear('EN: el botón dice «Move in 3D»', (await c.evaluarSeguro(`document.getElementById('btn-mover-3d').textContent.trim()`)) === 'Move in 3D');
    await c.captura('08-plano-1440-en');
    await c.viewport(390, 844, true);
    await esperar(500);
    await c.captura('09-plano-390-en');
    const caja = await c.centroDe('#btn-mover-3d');
    chequear('390 px: el botón «Move in 3D» cabe en pantalla', caja && caja.left >= 0 && caja.left + caja.w <= 390 + 1, `left=${Math.round(caja?.left)} w=${Math.round(caja?.w)}`);
    await irA3d();
    const titulo = await c.evaluarSeguro('document.title');
    chequear('EN: título de la página 3D en inglés', /3D/.test(titulo) && !titulo.includes('Mover'), titulo);
    const textos = await c.evaluarSeguro(`[...document.querySelectorAll('#panel button, #tools button')].map(b => b.textContent.trim())`);
    chequear('EN: botones de la página 3D en inglés', textos.includes('Done') && textos.includes('Center'), JSON.stringify(textos));
    await c.captura('10-sala3d-390-en');
    const desborde = await c.evaluarSeguro(`document.documentElement.scrollWidth - document.documentElement.clientWidth`);
    chequear('390 px: la página 3D no desborda en horizontal', desborde <= 1, `desborde=${desborde}`);
    await c.viewport(1440, 900, false);
  }

  // ============ 8. file:// ============
  if (SOLO === 'todo' || SOLO === 'file') {
    console.log('\n--- 8. file:// no navega: avisa ---');
    await c.navegar(pathToFileURL(join(RAIZ, 'apps/web/dist/index.html')).href);
    await c.evaluarSeguro(`localStorage.setItem('cadena.idioma','es')`);
    await c.navegar(pathToFileURL(join(RAIZ, 'apps/web/dist/index.html')).href);
    await c.esperarHasta(`!!document.getElementById('btn-probar-ejemplo')`);
    await c.evaluarSeguro(`document.getElementById('btn-probar-ejemplo').click()`);
    await esperar(300);
    await c.evaluarSeguro(`document.getElementById('btn-an').click()`);
    await esperar(500);
    await c.evaluarSeguro(`window.ir('sala')`);
    await c.esperarHasta(`!!document.querySelector('#plan svg')`);
    await esperar(600);
    await c.clic('#btn-mover-3d');
    await esperar(500);
    const info = await c.evaluarSeguro(`({proto: location.protocol, abierto: !!document.querySelector('dialog[open]'), texto: (document.querySelector('dialog[open]')?.textContent ?? '').replace(/\\s+/g,' ').trim().slice(0, 150)})`);
    chequear('file://: sigue en file:// y muestra el aviso', info.proto === 'file:' && info.abierto && /en línea/.test(info.texto), JSON.stringify(info));
  }
} catch (e) {
  fallas++;
  console.log('EXCEPCIÓN DEL SCRIPT:', e.message);
} finally {
  console.log('\n--- consola del navegador (errores/advertencias; sin los 404 del servidor de prueba) ---');
  const util = c.consola.filter((l) => !/_vercel\/insights|favicon\.ico/.test(l));
  console.log(util.length ? util.join('\n') : '(vacía)');
  console.log(`\nFALLAS: ${fallas}`);
  c.cerrar();
  srv.close();
  process.exit(fallas ? 1 : 0);
}
