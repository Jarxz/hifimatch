// Viaje entre la vista simple y la sala 3D (ADR-021): «Mover en 3D» abre la sala 3D con el
// mismo sistema y su «Vista simple» lo devuelve, con Chrome real por CDP sobre el BUILD servido
// por HTTP. Lo esperado se calcula en Node con las mismas funciones puras que la página. La
// búsqueda en internet se simula (Fetch.fulfillRequest): cero llamadas pagadas.
// Antes: `npm run build`. uso → node scripts/cdp/verificar-mover-en-3d.mjs [sección]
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
const { estado: POR_DEFECTO_SIMPLE } = await imp('apps/web/src/estado.ts');
const { elegirMatchDelMes } = await imp('apps/web/src/datos/matchDelMes.ts');
const { construirParlanteWeb } = await imp('packages/buscador/src/buscador.ts');
const { registrarEquipo } = await imp('apps/web/src/datos/registroEquipos.ts');
const { CLAVE_EQUIPOS_EN_VIAJE } = await imp('apps/web/src/datos/equiposEnViaje.ts');
const { guardarSistema } = await imp('apps/web/src/datos/sistemasGuardados.ts');
const { CLAVE_CONFIGURADOR, leerConfigurador, serializarConfigurador, estadoPorDefecto, disposicionDe, salaDe, materialesDe } = await imp('apps/web/src/sala3d/estadoConfigurador.ts');
const { configuradorDesdeVistaSimple, configDesdeConfigurador, configuradorDesdeConfig } = await imp('apps/web/src/sala3d/sistemasSala3d.ts');
const { resolverEquipo, visualDelConfigurador, fraseResultado } = await imp('apps/web/src/sala3d/panelConfigurador.ts');
const { mobiliarioSinChoques, aMedidaSinAtravesar } = await imp('apps/web/src/sala3d/colisiones.ts');
const { analizarCompartido, construirSnapshot } = await imp('apps/web/src/vista/analisis.ts');

const PUERTO_WEB = 4184;
const PUERTO_CDP = 9444;
const SALIDA = join(tmpdir(), 'capturas-mover-en-3d');
mkdirSync(SALIDA, { recursive: true });
const BASE = `http://127.0.0.1:${PUERTO_WEB}`;
const CLAVE_SISTEMAS = 'cadena.sistemas';
const SOLO = process.argv[2] ?? 'todo';
// El argumento es una sección, no una carpeta (las capturas van siempre a SALIDA): con un
// nombre desconocido el script no probaba nada y aun así decía «FALLAS: 0».
const SECCIONES = ['todo', 'ida', 'vuelta', 'asiento', 'rack', 'web', 'sistema', 'candado', 'en', 'file', 'webgl', 'vieja'];
if (!SECCIONES.includes(SOLO)) {
  console.error(`Sección desconocida: «${SOLO}». Usa una de estas: ${SECCIONES.join(', ')} (sin argumento: todo).`);
  process.exit(2);
}
const corre = (s) => SOLO === 'todo' || SOLO === s;

// Un parlante hallado en internet (simulado). Node lo conoce igual que la página, para
// calcular lo mismo en los dos lados.
const FALSO_PARLANTE = construirParlanteWeb('Wxqz', 'Torre 5', { sensibilidadDb: 88, impedanciaNominalOhm: 8, impedanciaMinOhm: null, potenciaRecMinW: null, potenciaRecMaxW: null }, 'https://example.com/wxqz');
registrarEquipo(FALSO_PARLANTE);
const existe = (k, id) => resolverEquipo(k, id) !== null;

let fallas = 0;
function chequear(nombre, ok, detalle = '') {
  if (!ok) fallas++;
  console.log(`${ok ? 'OK   ' : 'FALLA'} ${nombre}${detalle ? ' — ' + detalle : ''}`);
}
/** Igualdad sin importar el orden de las claves ni las que valen `undefined`. */
const igual = (a, b) => isDeepStrictEqual(JSON.parse(JSON.stringify(a ?? null)), JSON.parse(JSON.stringify(b ?? null)));
const difiere = (a, b) => [...new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])].filter((k) => !igual(a?.[k], b?.[k])).join(', ');
const cerca = (p, q, tol = 1e-9) => !!p && !!q && Math.abs(p.x - q.x) <= tol && Math.abs(p.y - q.y) <= tol;
const sinPosiciones = (e) => ({ ...e, posiciones: null });
const azar = () => Math.random().toString(36).slice(2);

// Lo que la sala 3D hace al abrir con un estado: lo lee y corre el mobiliario montado (ADR-018).
const alAbrir = (e) => mobiliarioSinChoques(leerConfigurador(serializarConfigurador(e), existe), visualDelConfigurador);
// La frase que la sala 3D debe mostrar para un estado: el veredicto del motor (ADR-013).
function fraseEsperada(e, idioma) {
  const spk = resolverEquipo('spk', e.spk);
  const amp = resolverEquipo('amp', e.amp);
  const dac = e.dac ? resolverEquipo('dac', e.dac) : null;
  const streamer = e.streamer ? resolverEquipo('streamer', e.streamer) : null;
  const a = analizarCompartido({ spk, amp, dac, streamer, sala: salaDe(e), materiales: materialesDe(e), lvl: e.lvl }, idioma);
  const s = construirSnapshot(a, disposicionDe(e), e.posiciones.asiento !== undefined, e.lvl, e.genero, idioma);
  return fraseResultado({ spk: true, amp: true }, s.veredicto, idioma);
}

const delMes = elegirMatchDelMes(new Date());
/** Lo que la vista simple tiene puesto: su sala por defecto, el ejemplo y `ajustes`. */
function sistemaSimple(ajustes = {}) {
  const d = POR_DEFECTO_SIMPLE;
  return {
    spk: delMes.parlanteId,
    amp: delMes.amplificadorId,
    dac: delMes.dacId ?? null,
    streamer: delMes.streamerId ?? null,
    W: d.W,
    L: d.L,
    H: d.H,
    lvl: d.lvl,
    genero: d.genero,
    muroFrontal: d.muroFrontal,
    muroPosterior: d.muroPosterior,
    muroIzquierdo: d.muroIzquierdo,
    muroDerecho: d.muroDerecho,
    piso: d.piso,
    techo: d.techo,
    posicionParlanteIzq: undefined,
    posicionParlanteDer: undefined,
    posicionAsiento: undefined,
    ...ajustes,
  };
}

const srv = await servirCarpeta(join(RAIZ, 'apps/web/dist'), PUERTO_WEB);
const c = await lanzar({ puerto: PUERTO_CDP, carpetaSalida: SALIDA });

// Búsqueda web simulada: sólo «Wxqz» encuentra algo.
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
  const equipo = cuerpo.categoria === 'parlante' && /wxqz/i.test(texto) ? FALSO_PARLANTE : undefined;
  const json = JSON.stringify(equipo ? { ok: true, equipo, cacheado: false } : { ok: false, codigo: 'sin-resultado' });
  await c.send('Fetch.fulfillRequest', {
    requestId: msg.params.requestId,
    responseCode: 200,
    responseHeaders: [{ name: 'Content-Type', value: 'application/json' }],
    body: Buffer.from(json).toString('base64'),
  });
});
await c.send('Fetch.enable', { patterns: [{ urlPattern: '*api/buscar-equipo*' }] });

// ---------- ayudas ----------
const cargando = JSON.stringify([es.sala3d.cargando, en.sala3d.cargando]);
const EN_SALA3D = `location.pathname.endsWith('/sala3d.html') && document.readyState === 'complete' && document.querySelectorAll('#chips [data-seccion]').length > 0 && !${cargando}.includes(document.getElementById('frase-titulo')?.textContent ?? '')`;
async function esperarSala3d(etiqueta) {
  await c.esperarHasta(EN_SALA3D, { etiqueta });
  await esperar(900); // primer render
}
/** El estado de la sala 3D, leído en Node con la misma función que usa la página. */
async function guardado3d() {
  const t = await c.evaluarSeguro(`localStorage.getItem(${JSON.stringify(CLAVE_CONFIGURADOR)})`);
  return t === null ? null : leerConfigurador(t, existe);
}
const sala3dAhora = () =>
  c.evaluarSeguro(`({
    ruta: location.pathname,
    consulta: location.search,
    hash: location.hash,
    titulo: document.getElementById('frase-titulo').textContent,
    sub: document.getElementById('frase-sub').textContent,
    completas: [...document.querySelectorAll('#chips .chip.on')].map((b) => b.dataset.seccion),
    viaje: sessionStorage.getItem(${JSON.stringify(CLAVE_EQUIPOS_EN_VIAJE)}),
    lang: document.documentElement.lang,
    title: document.title,
    desborde: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    listo: !!document.getElementById('btn-listo'),
  })`);

/** La portada recién cargada, con `sembrar` en localStorage (null = borrar), y la vista simple. */
async function vistaSimpleNueva(idioma = 'es', sembrar = {}) {
  await c.navegar(`${BASE}/index.html?r=${azar()}`);
  const claves = { 'cadena.idioma': idioma, ...sembrar };
  await c.evaluarSeguro(`(() => { for (const [k, v] of Object.entries(${JSON.stringify(claves)})) { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } sessionStorage.clear(); return true; })()`);
  await c.navegar(`${BASE}/index.html?r=${azar()}`);
  await c.esperarHasta(`!!document.getElementById('btn-vista-simple') && !document.getElementById('btn-cargar-ejemplo').hidden`, { etiqueta: 'portada' });
  await c.evaluarSeguro(`document.getElementById('btn-vista-simple').click()`);
  await c.esperarHasta(`document.getElementById('s-config').classList.contains('active')`, { etiqueta: 'vista simple' });
}
/** El ejemplo de la vista simple, con `ajustes` puestos en sus controles, analizado; queda en el plano. */
async function analizarEjemplo(ajustes = null) {
  await c.evaluarSeguro(`document.getElementById('btn-cargar-ejemplo').click()`);
  await esperar(300);
  if (ajustes) {
    await c.evaluarSeguro(`(() => {
      const a = ${JSON.stringify(ajustes)};
      for (const d of ['W', 'L', 'H']) { if (a[d] === undefined) continue; const i = document.getElementById('in-' + d); i.value = String(a[d]); i.dispatchEvent(new Event('input', { bubbles: true })); }
      if (a.piso) { const s = document.getElementById('sel-piso'); s.value = a.piso; s.dispatchEvent(new Event('change', { bubbles: true })); }
      if (a.lvl) document.querySelector('.cfg-seg3 button[data-lvl="' + a.lvl + '"]').click();
      if (a.genero) document.querySelector('.cfg-seg3 button[data-genero="' + a.genero + '"]').click();
      return true;
    })()`);
    await esperar(200);
  }
  await c.evaluarSeguro(`document.getElementById('btn-an').click()`);
  await esperar(500);
  await alPlano();
}
async function alPlano() {
  await c.evaluarSeguro(`window.ir('sala')`);
  await c.esperarHasta(`!!document.querySelector('#plan svg')`, { etiqueta: 'plano' });
  await esperar(700); // la transición entre pantallas
}
async function moverEn3d(etiqueta = 'sala 3D desde «Mover en 3D»') {
  await c.clic('#btn-mover-3d');
  await esperarSala3d(etiqueta);
}
async function aVistaSimple(etiqueta = 'vista simple desde la sala 3D') {
  await c.clic('#vista-simple');
  await c.esperarHasta(
    `!location.pathname.endsWith('sala3d.html') && document.readyState === 'complete' && (document.getElementById('s-results')?.classList.contains('active') || document.getElementById('s-config')?.classList.contains('active'))`,
    { etiqueta }
  );
  await esperar(600);
}
const vistaSimpleAhora = () =>
  c.evaluarSeguro(`(() => {
    const mod = document.querySelector('[data-pestana="modificado"]');
    const visible = !!mod && !mod.classList.contains('hidden');
    return {
      ruta: location.pathname,
      activa: document.querySelector('section.screen.active')?.id ?? null,
      hash: location.hash,
      modificadoVisible: visible,
      modificadoActivo: visible && mod.getAttribute('aria-pressed') === 'true',
      candado: document.getElementById('btn-candado').getAttribute('aria-pressed'),
      avisoCandado: !document.getElementById('candado-comparador-aviso').classList.contains('hidden'),
      cadena: document.querySelector('#res-sum dd[data-clave="cadena"]')?.textContent ?? '',
      ubicacion: (document.getElementById('plan-ubicacion')?.textContent ?? '').replace(/\\s+/g, ' ').trim(),
      viaje: sessionStorage.getItem(${JSON.stringify(CLAVE_EQUIPOS_EN_VIAJE)}),
      dialogo: (document.querySelector('dialog[open]')?.textContent ?? '').replace(/\\s+/g, ' ').trim(),
    };
  })()`);
/** Escribe una medida en la tabla de Medidas (la sección ya abierta) y Enter. */
async function escribirMedida(id, texto) {
  await c.evaluarSeguro(`(() => { const i = document.getElementById(${JSON.stringify(id)}); i.focus(); i.select(); return true; })()`);
  await c.send('Input.insertText', { text: texto });
  await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await esperar(500);
}
async function abrirMedidas() {
  await c.clic('#chips [data-seccion="medidas"]');
  await esperar(400);
}

try {
  // ============ 1. Ida: la vista simple abre la sala 3D con su sistema ============
  if (corre('ida')) {
    console.log('--- 1. «Mover en 3D» abre la sala 3D con el sistema de la vista simple ---');
    // Lo último de la sala 3D: otros equipos y otra sala, y lo que sólo ella conoce.
    const otroSpk = CATALOGO.parlantes.find((p) => p.id !== delMes.parlanteId && p.forma !== 'columna').id;
    const otroAmp = CATALOGO.amplificadores.find((a) => a.id !== delMes.amplificadorId).id;
    const base = leerConfigurador(
      serializarConfigurador({
        ...estadoPorDefecto(),
        spk: otroSpk,
        amp: otroAmp,
        W: 3.6,
        L: 4.4,
        H: 2.5,
        piso: 'hormigon',
        lvl: 'ref',
        genero: 'rockpop',
        muroIzquierdo: 'madera',
        abiertaHacia: 'izquierda',
        tamanoAperturaM: 1.5,
        elementoMuroPosterior: 'cortina',
        elementos: [{ id: 'e1', muro: 'frontal', tipo: 'televisor', posM: 1.8, alturaM: 1.2 }],
        asiento: 'sofa',
        alfombra: false,
        giroParlantes: 'fijo',
        giroParlantesGrados: 20,
        subwoofers: 'dos',
        tamanoSubwoofer: 'grande',
        ubicacionSubwoofers: 'opuestos',
        posiciones: { parlanteIzq: { x: 0.7, y: 0.9 }, parlanteDer: { x: 2.9, y: 0.9 }, asiento: { x: 1.8, y: 3.1 }, rack: { x: 1.8, y: 0.5 } },
      }),
      existe
    );
    const AJUSTES = { W: 4.1, L: 5.3, H: 2.6, piso: 'porcelanato', lvl: 'alto', genero: 'clasica' };
    const esperado = alAbrir(configuradorDesdeVistaSimple(sistemaSimple(AJUSTES), base, existe));

    await vistaSimpleNueva('es', { [CLAVE_CONFIGURADOR]: serializarConfigurador(base) });
    await analizarEjemplo(AJUSTES);
    const cajaBoton = await c.centroDe('#btn-mover-3d');
    chequear('plano: el botón «Mover en 3D» se ve', cajaBoton?.w > 0, JSON.stringify({ w: cajaBoton?.w, h: cajaBoton?.h }));
    chequear('plano: sin pestaña «Modificado» al empezar', (await vistaSimpleAhora()).modificadoVisible === false);
    await c.captura('01-plano-1440-es');
    await moverEn3d();
    const s = await sala3dAhora();
    chequear('abre la sala 3D, sin consulta ni marca en la dirección, y sin el modo antiguo («Listo»)', s.ruta.endsWith('/sala3d.html') && s.consulta === '' && s.hash === '' && !s.listo, JSON.stringify({ ruta: s.ruta, consulta: s.consulta, hash: s.hash, listo: s.listo }));
    const recibido = mobiliarioSinChoques(await guardado3d(), visualDelConfigurador);
    chequear('llegan los equipos de la vista simple (el ejemplo)', recibido.spk === delMes.parlanteId && recibido.amp === delMes.amplificadorId && recibido.dac === (delMes.dacId ?? null) && recibido.streamer === (delMes.streamerId ?? null), JSON.stringify([recibido.spk, recibido.amp, recibido.dac, recibido.streamer]));
    chequear('llega la sala de la vista simple (medidas, piso, nivel y género), no la de antes', recibido.W === AJUSTES.W && recibido.L === AJUSTES.L && recibido.H === AJUSTES.H && recibido.piso === AJUSTES.piso && recibido.lvl === AJUSTES.lvl && recibido.genero === AJUSTES.genero && recibido.muroIzquierdo === POR_DEFECTO_SIMPLE.muroIzquierdo, JSON.stringify({ W: recibido.W, L: recibido.L, H: recibido.H, piso: recibido.piso, lvl: recibido.lvl, genero: recibido.genero, muroIzquierdo: recibido.muroIzquierdo }));
    const solo3d = (e) => ({ abiertaHacia: e.abiertaHacia, tamanoAperturaM: e.tamanoAperturaM, elementoMuroPosterior: e.elementoMuroPosterior, elementos: e.elementos.map((x) => `${x.muro}:${x.tipo}`), asiento: e.asiento, alfombra: e.alfombra, giro: [e.giroParlantes, e.giroParlantesGrados], subwoofers: [e.subwoofers, e.tamanoSubwoofer, e.ubicacionSubwoofers] });
    chequear('lo que sólo conoce la sala 3D sigue como estaba (apertura, cortina, televisor, sofá, alfombra, giro, dos subwoofers)', igual(solo3d(recibido), solo3d(base)), JSON.stringify(solo3d(recibido)));
    chequear('parlantes y asiento en su lugar automático (la pestaña «Análisis original», candado cerrado): no se cuelan los de antes', recibido.posiciones.parlanteIzq === undefined && recibido.posiciones.parlanteDer === undefined && recibido.posiciones.asiento === undefined, JSON.stringify(recibido.posiciones));
    chequear('el estado es el que calcula Node (`configuradorDesdeVistaSimple`, ADR-021)', igual(recibido, esperado), difiere(recibido, esperado));
    chequear('nada viaja por la pestaña sin equipos de internet', s.viaje === null, String(s.viaje));
    const f = fraseEsperada(recibido, 'es');
    chequear('la frase sobre la sala es el veredicto del motor para ese sistema (ADR-013)', s.titulo === f.titulo && s.sub === f.subtitulo, JSON.stringify({ pantalla: [s.titulo, s.sub], motor: [f.titulo, f.subtitulo] }));
    chequear('Parlantes y Amplificador quedan completos', s.completas.includes('spk') && s.completas.includes('amp'), s.completas.join(','));
    await c.captura('02-sala3d-desde-vista-simple-1440-es');
  }

  // ============ 2. Vuelta: lo movido en la sala 3D llega a la vista simple, y vuelve ============
  if (corre('vuelta')) {
    console.log('\n--- 2. mover un parlante en la sala 3D → «Vista simple» → «Mover en 3D» ---');
    await vistaSimpleNueva('es', { [CLAVE_CONFIGURADOR]: null, [CLAVE_SISTEMAS]: null });
    await analizarEjemplo();
    const r0 = await vistaSimpleAhora();
    await moverEn3d();
    await abrirMedidas();
    await escribirMedida('m-parlanteIzq-izq', '0,90');
    const e1 = await guardado3d();
    chequear('3D: el parlante izquierdo queda a 0,90 m del muro izquierdo, y el derecho en espejo', Math.abs(e1.posiciones.parlanteIzq?.x - 0.9) < 1e-9 && Math.abs(e1.posiciones.parlanteDer?.x - (e1.W - 0.9)) < 1e-9, JSON.stringify(e1.posiciones));
    await c.captura('03-sala3d-parlante-movido-1440-es');
    await aVistaSimple();
    const r1 = await vistaSimpleAhora();
    chequear('vuelta: Resultado, con la pestaña «Modificado» activa y sin la marca en la dirección', r1.activa === 's-results' && r1.modificadoActivo && r1.hash === '', JSON.stringify({ activa: r1.activa, mod: r1.modificadoActivo, hash: r1.hash }));
    chequear('vuelta: moviendo sólo los parlantes, el candado sigue cerrado', r1.candado === 'false' && !r1.avisoCandado, `${r1.candado}`);
    await alPlano();
    const r1p = await vistaSimpleAhora();
    chequear('vuelta: el plano describe la ubicación nueva', r1p.ubicacion !== r0.ubicacion, r1p.ubicacion.slice(0, 90));
    await c.captura('04-plano-tras-la-vuelta-1440-es');
    await moverEn3d('sala 3D, segunda ida');
    const e2 = await guardado3d();
    chequear('ida otra vez: los parlantes llegan donde se dejaron, sin deriva', cerca(e2.posiciones.parlanteIzq, e1.posiciones.parlanteIzq) && cerca(e2.posiciones.parlanteDer, e1.posiciones.parlanteDer), JSON.stringify([e2.posiciones.parlanteIzq, e1.posiciones.parlanteIzq]));
    chequear('ida otra vez: todo lo demás queda igual', igual(sinPosiciones(e2), sinPosiciones(e1)) && e2.posiciones.asiento === undefined, difiere(sinPosiciones(e2), sinPosiciones(e1)));
    // Guardar desde la vista simple lo que llegó de la sala 3D.
    await aVistaSimple();
    await c.evaluarSeguro(`document.getElementById('btn-guardar-res').click()`);
    await c.esperarHasta(`!!document.getElementById('form-guardar-sistema')`, { etiqueta: 'cuadro Guardar' });
    await c.evaluarSeguro(`document.getElementById('form-guardar-sistema').requestSubmit()`);
    await esperar(500);
    const lista = JSON.parse((await c.evaluarSeguro(`localStorage.getItem(${JSON.stringify(CLAVE_SISTEMAS)})`)) ?? 'null');
    const cfg = lista?.sistemas?.[0]?.config ?? lista?.[0]?.config ?? null;
    chequear('Guardar en la vista simple: guarda los parlantes donde quedaron en la sala 3D', cerca(cfg?.posicionParlanteIzq, e1.posiciones.parlanteIzq, 6e-4) && cerca(cfg?.posicionParlanteDer, e1.posiciones.parlanteDer, 6e-4), JSON.stringify(cfg?.posicionParlanteIzq));
    chequear('… con el candado cerrado y sin asiento', cfg?.candadoAbierto === false && cfg?.posicionAsiento === undefined, JSON.stringify({ candado: cfg?.candadoAbierto, asiento: cfg?.posicionAsiento }));
  }

  // ============ 3. El asiento movido abre el candado ============
  if (corre('asiento')) {
    console.log('\n--- 3. mover el asiento en la sala 3D → candado abierto ---');
    await vistaSimpleNueva('es', { [CLAVE_CONFIGURADOR]: null });
    await analizarEjemplo();
    await moverEn3d();
    await abrirMedidas();
    await escribirMedida('m-asiento-frente', '2,20');
    const e1 = await guardado3d();
    chequear('3D: el asiento queda a 2,20 m del muro de los parlantes', Math.abs(e1.posiciones.asiento?.y - 2.2) < 1e-9, JSON.stringify(e1.posiciones.asiento));
    await aVistaSimple();
    const r1 = await vistaSimpleAhora();
    chequear('vuelta: «Modificado» activa y el candado abierto, con su aviso', r1.activa === 's-results' && r1.modificadoActivo && r1.candado === 'true' && r1.avisoCandado, JSON.stringify({ mod: r1.modificadoActivo, candado: r1.candado, aviso: r1.avisoCandado }));
    await alPlano();
    await c.captura('05-asiento-candado-abierto-1440-es');
    await moverEn3d('sala 3D con el asiento movido');
    const e2 = await guardado3d();
    chequear('ida otra vez: el asiento llega donde se dejó', cerca(e2.posiciones.asiento, e1.posiciones.asiento), JSON.stringify([e2.posiciones.asiento, e1.posiciones.asiento]));
  }

  // ============ 4. El rack: se recuerda en la sala 3D, sin efecto acústico ============
  if (corre('rack')) {
    console.log('\n--- 4. mover sólo el rack: no recalcula, y la sala 3D lo recuerda ---');
    await vistaSimpleNueva('es', { [CLAVE_CONFIGURADOR]: null });
    await analizarEjemplo();
    const r0 = await vistaSimpleAhora();
    await moverEn3d();
    await c.clic('#btn-libre');
    await esperar(200);
    await abrirMedidas();
    const antes = await guardado3d();
    await escribirMedida('m-rack-izq', '1,40');
    const e1 = await guardado3d();
    const esperadoRack = mobiliarioSinChoques(aMedidaSinAtravesar(antes, 'rack', 'izq', 1.4, true, visualDelConfigurador), visualDelConfigurador).posiciones.rack;
    chequear('3D (Mover libre): el rack va adonde dice Node (`aMedidaSinAtravesar`)', cerca(e1.posiciones.rack, esperadoRack), JSON.stringify([e1.posiciones.rack, esperadoRack]));
    await aVistaSimple();
    const r1 = await vistaSimpleAhora();
    chequear('vuelta: Resultado sin pestaña «Modificado» (el rack no cambia el cálculo)', r1.activa === 's-results' && !r1.modificadoVisible, JSON.stringify({ activa: r1.activa, mod: r1.modificadoVisible }));
    await alPlano();
    chequear('vuelta: el análisis no cambió', (await vistaSimpleAhora()).ubicacion === r0.ubicacion);
    await moverEn3d('sala 3D, el rack');
    const e2 = await guardado3d();
    chequear('ida otra vez: el rack sigue donde se dejó en la sala 3D', cerca(e2.posiciones.rack, e1.posiciones.rack), JSON.stringify([e2.posiciones.rack, e1.posiciones.rack]));
  }

  // ============ 5. Un parlante hallado en internet hace el viaje ============
  if (corre('web')) {
    console.log('\n--- 5. un parlante de internet viaja en los dos sentidos ---');
    await vistaSimpleNueva('es', { [CLAVE_CONFIGURADOR]: serializarConfigurador({ ...estadoPorDefecto(), amp: delMes.amplificadorId }) });
    await c.navegar(`${BASE}/sala3d.html`);
    await esperarSala3d('sala 3D con el amplificador');
    await c.clic('#chips [data-seccion="spk"]');
    await esperar(300);
    const p0 = pedidos.length;
    await c.evaluarSeguro(`(() => { const q = document.getElementById('q'); q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true })); q.focus(); return true; })()`);
    await c.send('Input.insertText', { text: 'Wxqz Torre 5' });
    await esperar(2300);
    let g = await guardado3d();
    if (g.spk !== FALSO_PARLANTE.id) {
      const hay = await c.evaluarSeguro(`!!document.querySelector('#res .resultado-item[data-elegir-id="${FALSO_PARLANTE.id}"]')`);
      if (hay) await c.clic(`#res .resultado-item[data-elegir-id="${FALSO_PARLANTE.id}"]`);
      await esperar(500);
      g = await guardado3d();
    }
    chequear('3D: el parlante hallado en internet (simulado) queda elegido', pedidos.length > p0 && g.spk === FALSO_PARLANTE.id, `pedidos=${pedidos.length - p0} spk=${g.spk}`);
    await esperar(1900); // la vuelta a la vista general
    await aVistaSimple();
    const r1 = await vistaSimpleAhora();
    chequear('«Vista simple»: llega a Resultado con el parlante de internet, analizado', r1.activa === 's-results' && r1.cadena.includes(FALSO_PARLANTE.nombre), JSON.stringify({ activa: r1.activa, cadena: r1.cadena }));
    chequear('… y lo que viajó por la pestaña se usó una sola vez', r1.viaje === null, String(r1.viaje));
    await alPlano();
    await moverEn3d('sala 3D con el parlante de internet');
    const g2 = await guardado3d();
    const s2 = await sala3dAhora();
    chequear('«Mover en 3D»: el parlante de internet vuelve a la sala 3D', g2.spk === FALSO_PARLANTE.id && s2.completas.includes('spk') && s2.viaje === null, JSON.stringify({ spk: g2.spk, completas: s2.completas, viaje: s2.viaje }));
    await c.clic('#chips [data-seccion="spk"]');
    await esperar(300);
    const elegido = await c.evaluarSeguro(`document.querySelector('#cuerpo .cur b')?.textContent ?? ''`);
    chequear('… con su nombre en Parlantes', elegido.includes(FALSO_PARLANTE.nombre), elegido);
    await c.captura('06-sala3d-parlante-de-internet-1440-es');
    await c.evaluarSeguro('window.__viva = 1; true');
    await c.send('Page.reload', {});
    await c.esperarHasta(`!window.__viva && document.readyState === 'complete'`, { etiqueta: 'recarga' });
    await esperarSala3d('sala 3D recargada');
    const s3 = await sala3dAhora();
    chequear('recargar pierde el equipo de internet, como estaba decidido', !s3.completas.includes('spk') && s3.titulo === es.sala3d.fraseFaltaSpk, JSON.stringify({ completas: s3.completas, titulo: s3.titulo }));
  }

  // ============ 6. Un sistema abierto en la vista simple lleva lo suyo a la sala 3D ============
  if (corre('sistema')) {
    console.log('\n--- 6. Mis sistemas «Vista simple» → «Mover en 3D» ---');
    const sis = leerConfigurador(
      serializarConfigurador({
        ...estadoPorDefecto(),
        spk: delMes.parlanteId,
        amp: delMes.amplificadorId,
        W: 3.8,
        L: 4.6,
        subwoofers: 'dos',
        ubicacionSubwoofers: 'lados',
        alfombra: false,
        elementos: [{ id: 'e1', muro: 'frontal', tipo: 'televisor', posM: 1.9, alturaM: 1.2 }],
      }),
      existe
    );
    const r = configDesdeConfigurador(sis);
    let textoLista = null;
    const almacen = { getItem: () => textoLista, setItem: (_k, v) => (textoLista = v) };
    const gs = r.ok ? guardarSistema(almacen, [], 'Sala con dos subwoofers', r.config, Date.now(), 'sis-prueba') : { ok: false };
    chequear('Node: el sistema de prueba se guarda', r.ok && gs.ok && textoLista !== null);
    const deLaSala = serializarConfigurador({ ...estadoPorDefecto(), subwoofers: 'ninguno', alfombra: true });
    await vistaSimpleNueva('es', { [CLAVE_SISTEMAS]: textoLista, [CLAVE_CONFIGURADOR]: deLaSala });
    await c.evaluarSeguro(`window.ir('sistemas'); true`);
    await c.esperarHasta(`!!document.querySelector('[data-sis-simple]')`, { etiqueta: 'Mis sistemas' });
    await c.evaluarSeguro(`document.querySelector('[data-sis-simple]').click()`);
    await c.esperarHasta(`document.getElementById('s-results').classList.contains('active')`, { etiqueta: 'Resultado del sistema' });
    await esperar(500);
    await alPlano();
    await moverEn3d('sala 3D desde un sistema guardado');
    const e = mobiliarioSinChoques(await guardado3d(), visualDelConfigurador);
    chequear('la sala 3D recibe lo del sistema abierto (dos subwoofers, sin alfombra, el televisor), no lo último de la sala 3D', e.subwoofers === 'dos' && e.ubicacionSubwoofers === 'lados' && e.alfombra === false && e.elementos.some((x) => x.tipo === 'televisor'), JSON.stringify({ subwoofers: e.subwoofers, alfombra: e.alfombra, elementos: e.elementos.map((x) => x.tipo) }));
    const simpleDeSis = { ...sistemaSimple({ W: sis.W, L: sis.L, H: sis.H, lvl: sis.lvl, genero: sis.genero, piso: sis.piso, techo: sis.techo, muroFrontal: sis.muroFrontal, muroPosterior: sis.muroPosterior, muroIzquierdo: sis.muroIzquierdo, muroDerecho: sis.muroDerecho }), dac: sis.dac, streamer: sis.streamer };
    const esperado = alAbrir(configuradorDesdeVistaSimple(simpleDeSis, configuradorDesdeConfig(r.config, existe), existe));
    chequear('el estado es el que calcula Node', igual(e, esperado), difiere(e, esperado));
    await c.captura('07-sala3d-desde-mis-sistemas-1440-es');
  }

  // ============ 7. El candado de la vista simple confirma solo ============
  if (corre('candado')) {
    console.log('\n--- 7. alternar el candado confirma de inmediato ---');
    await vistaSimpleNueva('es', { [CLAVE_CONFIGURADOR]: null });
    await analizarEjemplo();
    await c.clic('#btn-candado');
    await esperar(500);
    const r1 = await vistaSimpleAhora();
    chequear('candado: abrirlo crea y activa «Modificado», sin botón RECALCULAR', r1.modificadoActivo && r1.candado === 'true' && (await c.evaluarSeguro(`!document.getElementById('btn-recalcular')`)) === true);
    chequear('candado: muestra el aviso de método distinto entre Original y Modificado', r1.avisoCandado === true);
  }

  // ============ 8. Inglés y teléfono ============
  if (corre('en')) {
    console.log('\n--- 8. inglés y 390 px ---');
    await vistaSimpleNueva('en', { [CLAVE_CONFIGURADOR]: null });
    await analizarEjemplo();
    chequear('EN: el botón dice «Move in 3D»', (await c.evaluarSeguro(`document.getElementById('btn-mover-3d').textContent.trim()`)) === en.resultado.plano.moverEn3dBoton);
    await c.captura('08-plano-1440-en');
    await c.viewport(390, 844, true);
    await esperar(500);
    const caja = await c.centroDe('#btn-mover-3d');
    chequear('390 px: el botón «Move in 3D» cabe en pantalla', caja && caja.left >= 0 && caja.left + caja.w <= 391, `left=${Math.round(caja?.left)} w=${Math.round(caja?.w)}`);
    await c.captura('09-plano-390-en');
    await moverEn3d('sala 3D en inglés');
    const s = await sala3dAhora();
    const f = fraseEsperada(await guardado3d(), 'en');
    chequear('EN: la sala 3D abre en inglés, con la frase del motor en inglés', s.lang === 'en' && s.title === en.sala3d.titulo && s.titulo === f.titulo, JSON.stringify({ lang: s.lang, title: s.title, titulo: s.titulo, motor: f.titulo }));
    chequear('390 px: la sala 3D no desborda en horizontal', s.desborde <= 1, `desborde=${s.desborde}`);
    await c.captura('10-sala3d-390-en');
    await aVistaSimple('vista simple en inglés');
    const r = await vistaSimpleAhora();
    chequear('EN: «Simple view» vuelve a Resultado', r.activa === 's-results' && r.hash === '', JSON.stringify({ activa: r.activa, hash: r.hash }));
    await c.viewport(1440, 900, false);
  }

  // ============ 9. Como archivo (file://): avisa y no navega ============
  if (corre('file')) {
    console.log('\n--- 9. file:// no navega: avisa ---');
    const archivo = pathToFileURL(join(RAIZ, 'apps/web/dist/index.html')).href;
    await c.navegar(archivo);
    await c.evaluarSeguro(`localStorage.setItem('cadena.idioma','es')`);
    await c.navegar(archivo);
    await c.esperarHasta(`!!document.getElementById('btn-probar-ejemplo') && !document.getElementById('btn-probar-ejemplo').hidden`, { etiqueta: 'portada como archivo' });
    // Como archivo, la sala 3D no abre (ADR-020): los botones de la portada llevan a la vista simple.
    const pantallaYRuta = `({ proto: location.protocol, ruta: location.pathname, config: document.getElementById('s-config').classList.contains('active') })`;
    await c.evaluarSeguro(`document.getElementById('btn-entrar').click()`);
    await esperar(400);
    const trasEntrar = await c.evaluarSeguro(pantallaYRuta);
    chequear('file://: «Configurar mi sistema» se queda en la vista simple', trasEntrar.proto === 'file:' && trasEntrar.ruta.endsWith('/index.html') && trasEntrar.config, JSON.stringify(trasEntrar));
    await c.evaluarSeguro(`window.ir('splash')`);
    await esperar(400);
    await c.evaluarSeguro(`document.getElementById('btn-probar-ejemplo').click()`);
    await esperar(400);
    const trasEjemplo = await c.evaluarSeguro(`({ ...${pantallaYRuta}, spk: !!document.querySelector('#info-spk *'), amp: !!document.querySelector('#info-amp *') })`);
    chequear('file://: «Probar un ejemplo» carga el ejemplo en la vista simple', trasEjemplo.proto === 'file:' && trasEjemplo.ruta.endsWith('/index.html') && trasEjemplo.config && trasEjemplo.spk && trasEjemplo.amp, JSON.stringify(trasEjemplo));
    await c.evaluarSeguro(`document.getElementById('btn-an').click()`);
    await esperar(500);
    await alPlano();
    await c.clic('#btn-mover-3d');
    await esperar(500);
    const r = await vistaSimpleAhora();
    const proto = await c.evaluarSeguro('location.protocol');
    chequear('file://: sigue en el archivo y avisa que hace falta el sitio en línea', proto === 'file:' && r.dialogo.includes(es.sala3d.noSoportadoTitulo) && r.dialogo.includes(es.sala3d.noSoportadoCuerpo), JSON.stringify({ proto, dialogo: r.dialogo.slice(0, 150) }));
    await c.captura('11-file-aviso-1440-es');
  }

  // ============ 10. Sin WebGL: avisa y no navega ============
  if (corre('webgl')) {
    console.log('\n--- 10. sin WebGL: avisa y se queda en la vista simple ---');
    const { identifier } = await c.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `(() => { const orig = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (tipo, ...resto) { return /webgl/i.test(String(tipo)) ? null : orig.call(this, tipo, ...resto); }; })();`,
    });
    await vistaSimpleNueva('es', { [CLAVE_CONFIGURADOR]: null });
    await analizarEjemplo();
    await c.clic('#btn-mover-3d');
    await esperar(600);
    const r = await vistaSimpleAhora();
    chequear('sin WebGL: sigue en la vista simple y dice por qué, sin hablar de archivos', !r.ruta.endsWith('sala3d.html') && r.dialogo.includes(es.sala3d.noSoportadoTitulo) && r.dialogo.includes(es.sala3d.noSoportadoSinWebgl) && !r.dialogo.includes(es.sala3d.noSoportadoCuerpo), JSON.stringify({ ruta: r.ruta, dialogo: r.dialogo.slice(0, 160) }));
    await c.captura('12-sin-webgl-aviso-1440-es');
    await c.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  }

  // ============ 11. Una dirección del «Mover en 3D» antiguo ============
  if (corre('vieja')) {
    console.log('\n--- 11. una dirección antigua (?W=…) abre el configurador ---');
    const propio = leerConfigurador(serializarConfigurador({ ...estadoPorDefecto(), spk: delMes.parlanteId, amp: delMes.amplificadorId, W: 3.8 }), existe);
    await c.navegar(`${BASE}/index.html?r=${azar()}`);
    await c.evaluarSeguro(`localStorage.setItem(${JSON.stringify(CLAVE_CONFIGURADOR)}, ${JSON.stringify(serializarConfigurador(propio))}); localStorage.setItem('cadena.idioma', 'es'); true`);
    await c.navegar(`${BASE}/sala3d.html?W=4&L=5&H=2.5&pix=1&piy=1&pdx=3&pdy=1`);
    await esperarSala3d('sala 3D con una dirección antigua');
    const s = await sala3dAhora();
    const e = mobiliarioSinChoques(await guardado3d(), visualDelConfigurador);
    chequear('abre el configurador con lo suyo: la consulta antigua no cambia nada', !s.listo && igual(e, alAbrir(propio)), difiere(e, alAbrir(propio)));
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
