// La lista de aceptación de la sala 3D (sala3d-especificacion.md, Etapa 1: «Lista de aceptación» y
// «Rendimiento»), con Chrome real por CDP sobre el BUILD servido por HTTP. Cada punto se comprueba
// con lo que se ve: la escena por dentro (three la entrega a las herramientas de desarrollo,
// `__THREE_DEVTOOLS__`, sin tocar el código del producto) y lo que dibuja la pantalla (pasadas de
// máscara leídas con `readPixels`). Lo esperado se calcula en Node con las mismas funciones puras
// que la página. La búsqueda en internet se simula (Fetch.fulfillRequest): cero llamadas pagadas.
// El punto 4 (la captura al lado de la maqueta) queda para mirar: arma las imágenes lado a lado.
// Antes: `npm run build`. uso → node scripts/cdp/verificar-aceptacion-sala3d.mjs [todo|1…14|rendimiento]
import { servirCarpeta, lanzar, esperar, RAIZ } from './cdp.mjs';
import { mkdirSync, readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { spawnSync } from 'node:child_process';

const imp = (p) => import(pathToFileURL(join(RAIZ, p)).href);
const { es } = await imp('apps/web/src/idioma/es.ts');
const { en } = await imp('apps/web/src/idioma/en.ts');
const { CATALOGO } = await imp('packages/data/src/catalogo.ts');
const { elegirMatchDelMes } = await imp('apps/web/src/datos/matchDelMes.ts');
const { construirParlanteWeb } = await imp('packages/buscador/src/buscador.ts');
const { registrarEquipo } = await imp('apps/web/src/datos/registroEquipos.ts');
const { CLAVE_CONFIGURADOR, estadoPorDefecto, serializarConfigurador, leerConfigurador, disposicionDe, salaDe, materialesDe, LIMITES, conSubwoofers, conElementoAgregado, siguienteTras, elementosDe, MUROS } = await imp('apps/web/src/sala3d/estadoConfigurador.ts');
const { SECCIONES: SECCIONES_PANEL, resolverEquipo, visualDelConfigurador, fraseResultado } = await imp('apps/web/src/sala3d/panelConfigurador.ts');
const { aMedidaSinAtravesar, mobiliarioSinChoques } = await imp('apps/web/src/sala3d/colisiones.ts');
const { RACK } = await imp('apps/web/src/sala3d/tamanos.ts');
const { analizarCompartido, construirSnapshot } = await imp('apps/web/src/vista/analisis.ts');
const { tituloYSubtextoVeredicto } = await imp('apps/web/src/vista/resultado.ts');
const { peorSeveridad } = await imp('packages/engine/src/tipos.ts');
const { leerSistemas, CLAVE_ALMACEN } = await imp('apps/web/src/datos/sistemasGuardados.ts');
const { configuradorDesdeConfig } = await imp('apps/web/src/sala3d/sistemasSala3d.ts');
const { num } = await imp('apps/web/src/formato/numeros.ts');
const { CLAVE_FLUIDEZ, CUADRO_LARGO_MS, VENTANA_CUADROS, GUARDADO_SIN_SOMBRAS, GUARDADO_SEGUIR_EN_3D } = await imp('apps/web/src/sala3d/fluidez.ts');

const PUERTO_WEB = 4186;
const PUERTO_CDP = 9446;
const SALIDA = join(tmpdir(), 'capturas-aceptacion-sala3d');
mkdirSync(SALIDA, { recursive: true });
const BASE = `http://127.0.0.1:${PUERTO_WEB}`;
const SOLO = process.argv[2] ?? 'todo';
const PUNTOS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', 'rendimiento'];
// El argumento es un punto: con uno desconocido el script no probaría nada y diría «FALLAS: 0».
if (SOLO !== 'todo' && !PUNTOS.includes(SOLO)) {
  console.error(`Punto desconocido: «${SOLO}». Usa uno de estos: ${PUNTOS.join(', ')} (sin argumento: todo).`);
  process.exit(2);
}
const corre = (s) => SOLO === 'todo' || SOLO === s;

const LISTA = {
  1: 'Al abrir, se ven ambos parlantes, el rack y el asiento sin girar la cámara.',
  2: 'Ningún objeto se ve negro, flota ni atraviesa a otro.',
  3: 'Al elegir un equipo ocurre la secuencia completa: acercamiento, caída, apoyo, encendido y cable.',
  4: 'La captura, puesta al lado del prototipo, se ve igual o mejor.',
  5: 'En un teléfono de 360 px de ancho no hay desplazamiento lateral ni textos cortados.',
  6: 'Buscar un equipo del catálogo y verlo en la sala toma menos de tres toques.',
  7: 'Un equipo fuera del catálogo se busca en la web sin elegir nada.',
  8: 'Cambiar una medida actualiza sala y resultado al instante.',
  9: 'Cada muro guarda su propio material y elemento.',
  10: 'Escribir una medida mueve el objeto, y recargar la página conserva todo.',
  11: 'El mismo sistema da el mismo resultado en la sala 3D y en la vista simple.',
  12: 'Los sistemas guardados antes del cambio siguen abriendo.',
  13: 'Español e inglés completos.',
  14: 'Pruebas automáticas para cálculos, límites de la sala y conversión de sistemas antiguos.',
  rendimiento: 'Rendimiento (motor 3D sólo en el configurador, dibujar sólo al cambiar, densidad ≤ 2, liberar memoria, respaldo si no hay fluidez).',
};
const resultados = new Map(); // punto → { ok, falla, revisar, pendiente }
const de = (p) => {
  if (!resultados.has(p)) resultados.set(p, { ok: 0, falla: 0, revisar: [], pendiente: [] });
  return resultados.get(p);
};
let punto = '';
function chequear(nombre, ok, detalle = '') {
  const r = de(punto);
  if (ok) r.ok++;
  else r.falla++;
  console.log(`${ok ? 'OK   ' : 'FALLA'} [${punto}] ${nombre}${detalle ? ' — ' + detalle : ''}`);
}
const info = (texto) => console.log(`     ${texto}`);
function revisar(nota) {
  de(punto).revisar.push(nota);
  console.log(`MIRAR [${punto}] ${nota}`);
}
function pendiente(nota) {
  de(punto).pendiente.push(nota);
  console.log(`FALTA [${punto}] ${nota}`);
}
const igual = (a, b) => isDeepStrictEqual(JSON.parse(JSON.stringify(a ?? null)), JSON.parse(JSON.stringify(b ?? null)));
const difiere = (a, b) => [...new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])].filter((k) => !igual(a?.[k], b?.[k])).join(', ');
const existe = (k, id) => resolverEquipo(k, id) !== null;
const alAbrir = (e) => mobiliarioSinChoques(leerConfigurador(serializarConfigurador(e), existe), visualDelConfigurador);
const numero = (t) => {
  const m = /[-−+]?\d+(?:[.,]\d+)?/.exec(String(t ?? '').replace(/ /g, ' '));
  return m ? Number(m[0].replace('−', '-').replace(',', '.')) : NaN;
};

// ---------- equipos y estados ----------
const delMes = elegirMatchDelMes(new Date());
const SPK = CATALOGO.parlantes.find((p) => p.id === delMes.parlanteId);
const AMP = CATALOGO.amplificadores.find((a) => a.id === delMes.amplificadorId);
const DAC = CATALOGO.dacs?.find((d) => d.id === delMes.dacId) ?? CATALOGO.dacs?.[0] ?? null;
const COLUMNA = CATALOGO.parlantes.find((p) => p.forma === 'columna');
const FALSO_PARLANTE = construirParlanteWeb('Wxqz', 'Torre 5', { sensibilidadDb: 88, impedanciaNominalOhm: 8, impedanciaMinOhm: null, potenciaRecMinW: null, potenciaRecMaxW: null }, 'https://example.com/wxqz');
registrarEquipo(FALSO_PARLANTE);
// El nombre del catálogo ya trae la marca («Hegel H190»).
const textoDe = (x) => x.nombre;

const BASE_EQUIPOS = { spk: SPK.id, amp: AMP.id, dac: delMes.dacId ?? null, streamer: delMes.streamerId ?? null };
const E_EJEMPLO = { ...estadoPorDefecto(), ...BASE_EQUIPOS };
function estadoCompleto() {
  let e = { ...E_EJEMPLO, W: 4, L: 5.2, abiertaHacia: 'izquierda', tamanoAperturaM: 3, apoyoParlantes: 'atril' };
  e = conSubwoofers(e, 'subwoofers', 'dos');
  for (const [muro, tipo] of [['frontal', 'televisor'], ['derecho', 'panel'], ['posterior', 'cuadro']]) e = conElementoAgregado(e, muro, tipo)?.e ?? e;
  return e;
}
const E_COMPLETO = estadoCompleto();
const ESTADOS = {
  vacia: estadoPorDefecto(),
  ejemplo: E_EJEMPLO,
  grande: { ...E_EJEMPLO, W: LIMITES.W.max, L: LIMITES.L.max, H: LIMITES.H.max },
  chica: { ...E_EJEMPLO, W: LIMITES.W.min, L: LIMITES.L.min, H: LIMITES.H.min },
  abierta: { ...E_EJEMPLO, W: 4, L: 5.2, abiertaHacia: 'izquierda', tamanoAperturaM: 3, asiento: 'sofa' },
  mueble: { ...E_EJEMPLO, apoyoParlantes: 'mueble' },
  columna: { ...E_EJEMPLO, spk: COLUMNA?.id ?? SPK.id },
  subs: conSubwoofers(E_EJEMPLO, 'subwoofers', 'dos'),
};
const ANCHOS = [
  [1440, 900, false],
  [390, 844, true],
  [360, 740, true],
];

function analisisDe(e, idioma = 'es') {
  const spk = e.spk ? resolverEquipo('spk', e.spk) : null;
  const amp = e.amp ? resolverEquipo('amp', e.amp) : null;
  if (!spk || !amp) return null;
  const dac = e.dac ? resolverEquipo('dac', e.dac) : null;
  const streamer = e.streamer ? resolverEquipo('streamer', e.streamer) : null;
  const a = analizarCompartido({ spk, amp, dac, streamer, sala: salaDe(e), materiales: materialesDe(e), lvl: e.lvl }, idioma);
  const s = construirSnapshot(a, disposicionDe(e), (e.posiciones ?? {}).asiento !== undefined, e.lvl, e.genero, idioma);
  return { a, s };
}
/** La frase que la sala 3D debe mostrar para un estado: el veredicto del motor (ADR-013). */
function fraseEsperada(e, idioma = 'es') {
  const r = analisisDe(e, idioma);
  return fraseResultado({ spk: !!e.spk, amp: !!e.amp }, r ? r.s.veredicto : null, idioma);
}
// Los colores de la escena (no se exportan): del código, para que la prueba no tenga copia propia.
const FUENTE_ESCENA = readFileSync(join(RAIZ, 'apps/web/src/sala3d/escenaSala3d.ts'), 'utf8');
const mTono = /const TONO[^=]*=\s*\{\s*ok:\s*0x([0-9a-f]+),\s*warn:\s*0x([0-9a-f]+),\s*alert:\s*0x([0-9a-f]+),\s*nulo:\s*0x([0-9a-f]+)/i.exec(FUENTE_ESCENA);
const TONO = mTono ? { ok: mTono[1], warn: mTono[2], alert: mTono[3], nulo: mTono[4] } : null;
/** El color que debe tener el cable de los parlantes: el de `extrasDe` en `configurador.ts`. */
function colorCableEsperado(e) {
  const r = analisisDe(e);
  if (!r || !TONO) return null;
  const v = r.s.veredicto;
  const tono = v.acopleElectrico === 'sin-datos' ? v.potencia : peorSeveridad(v.potencia, v.acopleElectrico);
  return (tono ? TONO[tono] : TONO.nulo)?.toLowerCase() ?? null;
}

// ---------- lo que corre en la página ----------
/** Antes que cualquier script: el gancho de three (devuelve la escena, la cámara y el renderer de
 * cada cuadro dibujado en pantalla), el contador de cuadros pedidos y la hora del último toque. */
function ganchoPagina() {
  window.__raf = 0;
  const rafOriginal = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (f) => {
    window.__raf++;
    return rafOriginal(f);
  };
  const gancho = new EventTarget();
  gancho.addEventListener('observe', (ev) => {
    const o = ev.detail;
    if (!o || !o.isWebGLRenderer || o.__envuelto) return;
    o.__envuelto = true;
    window.__renderer = o;
    const original = o.render.bind(o);
    o.render = function (escena, camara) {
      const propio = !!window.__pasadaPropia || o.getRenderTarget() !== null;
      if (!propio) window.__inicioRender = performance.now();
      const r = original(escena, camara);
      if (!propio) {
        window.__escena = escena;
        window.__camara = camara;
        window.__renders = (window.__renders || 0) + 1;
        window.__ultimoRender = performance.now();
        if (typeof window.__grabar === 'function') {
          try {
            window.__grabar(escena, camara);
          } catch (e) {
            window.__errorGrabar = String((e && e.stack) || e);
          }
        }
      }
      return r;
    };
  });
  window.__THREE_DEVTOOLS__ = gancho;
  document.addEventListener('pointerdown', () => (window.__tClic = performance.now()), true);
}

/** Inspección de la escena: qué es cada objeto, sus cajas y lo que se ve de él en pantalla. */
function paginaInsp() {
  const mats = (n) => (Array.isArray(n.material) ? n.material : n.material ? [n.material] : []);
  const visibleEnCadena = (n) => {
    for (let x = n; x; x = x.parent) if (!x.visible) return false;
    return true;
  };
  const esLinea = (n) => !!(n.isLine || n.isLineSegments || n.isLineLoop);
  /** Una malla que pinta: visible, con material visible y opaca (salvo que se pidan las líneas o
   * lo transparente, como en las siluetas de los lugares vacíos). */
  function dibujado(n, op = {}) {
    if (!visibleEnCadena(n)) return false;
    if (esLinea(n)) return !!op.lineas;
    if (!(n.isMesh || n.isInstancedMesh)) return false;
    if (n.userData.sinToque && !op.sinToque) return false;
    const ms = mats(n);
    if (!ms.length || ms.every((m) => !m.visible)) return false;
    if (!op.transparentes && ms.every((m) => m.transparent && (m.opacity < 0.95 || !m.depthWrite))) return false;
    return true;
  }
  const nodos = (raiz, op = {}) => {
    const r = [];
    raiz.traverse((n) => {
      if (dibujado(n, op) && n.geometry) r.push(n);
    });
    return r;
  };
  /** La caja de una lista de mallas, en el mundo o en el marco local de `marco`. */
  function cajaDe(lista, marco = null) {
    let b = null;
    if (marco) marco.updateWorldMatrix(true, false);
    const inv = marco ? marco.matrixWorld.clone().invert() : null;
    for (const n of lista) {
      n.updateWorldMatrix(true, false);
      let bb;
      if (n.isInstancedMesh) {
        n.computeBoundingBox();
        bb = n.boundingBox.clone();
      } else {
        if (!n.geometry.boundingBox) n.geometry.computeBoundingBox();
        bb = n.geometry.boundingBox.clone();
      }
      bb.applyMatrix4(inv ? inv.clone().multiply(n.matrixWorld) : n.matrixWorld);
      b = b ? b.union(bb) : bb;
    }
    return b;
  }
  const plano = (b) => (b ? { min: [b.min.x, b.min.y, b.min.z], max: [b.max.x, b.max.y, b.max.z] } : null);
  const posMundo = (n) => {
    n.updateWorldMatrix(true, false);
    const p = n.position.clone().setFromMatrixPosition(n.matrixWorld);
    return [p.x, p.y, p.z];
  };
  function grupoDe(escena) {
    let a = null;
    escena.traverse((n) => {
      if (!a && n.userData.arrastrable === 'asiento') a = n;
    });
    return a ? a.parent : null;
  }
  /** Un lugar de equipo (`slotVacio` en escenaSala3d.ts): [contenido, sombra, silueta, …]. La silueta
   * lleva la opacidad de reposo en sus hijos directos (líneas y relleno); mirar más abajo confundía
   * el rack (cuyo tercer hijo es el lugar del amplificador) con un lugar. */
  function esSlot(n) {
    if (!n.isGroup || n.children.length < 3) return false;
    const [c, s, f] = n.children;
    if (!c.isGroup || !s.isMesh || !f.isGroup) return false;
    return f.children.some((x) => mats(x).some((m) => typeof m.userData.opacidadBase === 'number'));
  }
  function slotsDe(g) {
    const r = {};
    const propios = g.children.filter(esSlot);
    for (const n of propios) if (n.userData.arrastrable === 'parlanteIzq' || n.userData.arrastrable === 'parlanteDer') r[n.userData.arrastrable] = n;
    const subs = propios.filter((n) => n.userData.arrastrable !== 'parlanteIzq' && n.userData.arrastrable !== 'parlanteDer');
    if (subs[0]) r.sub1 = subs[0];
    if (subs[1]) r.sub2 = subs[1];
    for (const h of g.children) {
      const e = h.children.filter((n) => esSlot(n) && n.position.y > 0.1);
      if (e.length < 3) continue;
      e.sort((a, b) => b.position.y - a.position.y);
      r.amplificador = e[0];
      const medio = e.slice(1).sort((a, b) => a.position.x - b.position.x);
      r.streamer = medio[0];
      r.dac = medio[1];
      r.rack = h;
      break;
    }
    return r;
  }
  const contiene = (raiz, pred) => {
    let si = false;
    raiz.traverse((x) => {
      if (pred(x)) si = true;
    });
    return si;
  };
  /** Las repisas de un mueble: tablas del grosor del rack, en el marco del mueble. */
  function repisasDe(mueble, grosor) {
    const r = [];
    for (const x of nodos(mueble)) {
      if (!x.isMesh) continue;
      const b = cajaDe([x], mueble);
      if (Math.abs(b.max.y - b.min.y - grosor) < 0.002 && b.max.x - b.min.x > 0.3) r.push(b);
    }
    return r;
  }
  function muebleDe(g, s, grosor) {
    for (const h of g.children) {
      if (!h.isGroup || h === s.rack || esSlot(h) || h.userData.arrastrable) continue;
      if (contiene(h, (x) => x.userData.superficie || x.userData.elementoMuro)) continue;
      if (repisasDe(h, grosor).length >= 3) return h;
    }
    return null;
  }
  const presenteEn = (raiz) => raiz.children[0].children.length > 0;
  /** Los objetos de la sala con sus mallas: un lugar vacío cuenta por su silueta. */
  function objetos(g, grosor) {
    const s = slotsDe(g);
    const o = {};
    const poner = (k, raiz, marco, presente) => {
      const lista = presente ? nodos(raiz) : nodos(raiz, { lineas: true, transparentes: true });
      if (lista.length) o[k] = { lista, marco, presente };
    };
    for (const k of ['parlanteIzq', 'parlanteDer']) if (s[k]) poner(k, presenteEn(s[k]) ? s[k].children[0] : s[k].children[2], s[k], presenteEn(s[k]));
    const asiento = g.children.find((n) => n.userData.arrastrable === 'asiento');
    if (asiento) poner('asiento', asiento, asiento, true);
    const mueble = muebleDe(g, s, grosor);
    if (mueble) poner('mueble', mueble, mueble, true);
    else if (s.rack) {
      const modelo = s.rack.children.find((n) => n.isGroup && !esSlot(n));
      if (modelo) poner('rack', modelo, s.rack, true);
    }
    for (const k of ['amplificador', 'streamer', 'dac']) if (s[k]) poner(k, presenteEn(s[k]) ? s[k].children[0] : s[k].children[2], s[k], presenteEn(s[k]));
    const mesa = g.children.find((n) => n.userData.arrastrable === 'mesa');
    if (mesa && visibleEnCadena(mesa)) poner('mesa', mesa, mesa, true);
    for (const k of ['sub1', 'sub2']) if (s[k] && visibleEnCadena(s[k])) poner(k, presenteEn(s[k]) ? s[k].children[0] : s[k].children[2], s[k], presenteEn(s[k]));
    return { o, s, mueble };
  }
  function leer(r) {
    const gl = r.getContext();
    const w = gl.drawingBufferWidth;
    const h = gl.drawingBufferHeight;
    const buf = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    return { w, h, buf };
  }
  /** Dibuja la escena con colores planos (`asignar`: color o null = no se dibuja) y lee los píxeles. */
  function pasada(escena, camara, asignar) {
    const r = window.__renderer;
    let Basico = null;
    escena.traverse((n) => {
      if (!Basico) for (const m of mats(n)) if (m.type === 'MeshBasicMaterial') Basico = m.constructor;
    });
    const hechos = new Map();
    const materialDe = (n, color) => {
      const m0 = mats(n)[0];
      const clave = `${esLinea(n) ? 'l' : 'm'}${color}:${m0?.side ?? 0}`;
      if (!hechos.has(clave)) hechos.set(clave, esLinea(n) ? new m0.constructor({ color, toneMapped: false, fog: false }) : new Basico({ color, toneMapped: false, fog: false, side: m0?.side ?? 0 }));
      return hechos.get(clave);
    };
    const guardado = [];
    escena.traverse((n) => {
      if (!(n.isMesh || n.isInstancedMesh || esLinea(n) || n.isPoints || n.isSprite)) return;
      guardado.push([n, n.material, n.visible]);
      const color = asignar(n);
      if (color === null || color === undefined) n.visible = false;
      else n.material = materialDe(n, color);
    });
    const fondo = escena.background;
    const niebla = escena.fog;
    escena.background = null;
    escena.fog = null;
    const cc = new Basico().color;
    r.getClearColor(cc);
    const ca = r.getClearAlpha();
    r.setClearColor(0x000000, 1);
    window.__pasadaPropia = true;
    r.render(escena, camara);
    const px = leer(r);
    window.__pasadaPropia = false;
    for (const [n, m, v] of guardado) {
      n.material = m;
      n.visible = v;
    }
    escena.background = fondo;
    escena.fog = niebla;
    r.setClearColor(cc, ca);
    for (const m of hechos.values()) m.dispose();
    return px;
  }
  const PALETA = [0xff0000, 0x00ff00, 0x0000ff, 0xffff00, 0xff00ff, 0x00ffff, 0xffffff];
  const codigoDe = (c) => ((c >> 16) & 255 ? 4 : 0) | ((c >> 8) & 255 ? 2 : 0) | (c & 255 ? 1 : 0);
  /** Cuánto se ve de cada objeto al abrir: píxeles propios (solo) contra los que quedan a la vista
   * (con todo lo demás delante), si toca el borde del cuadro, si la interfaz lo tapa, y su brillo
   * en la imagen normal. */
  function medir(cfg) {
    const escena = window.__escena;
    const camara = window.__camara;
    const r = window.__renderer;
    const g = grupoDe(escena);
    const { o } = objetos(g, cfg.grosor);
    const claves = Object.keys(o);
    const deNodo = new Map();
    for (const k of claves) for (const n of o[k].lista) deNodo.set(n, k);
    const auto = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;
    const res = {};
    try {
      window.__pasadaPropia = true;
      r.render(escena, camara);
      const normal = leer(r);
      window.__pasadaPropia = false;
      const { w, h } = normal;
      const lienzo = r.domElement;
      const rect = lienzo.getBoundingClientRect();
      for (let i = 0; i < claves.length; i += PALETA.length) {
        const lote = claves.slice(i, i + PALETA.length);
        const colorDe = new Map(lote.map((k, j) => [k, PALETA[j]]));
        const porCodigo = new Map(lote.map((k, j) => [codigoDe(PALETA[j]), k]));
        const ids = pasada(escena, camara, (n) => {
          const k = deNodo.get(n);
          if (k && colorDe.has(k)) return colorDe.get(k);
          return dibujado(n, { sinToque: true }) ? 0x000000 : null;
        });
        const cuenta = new Map(lote.map((k) => [k, 0]));
        const claro = (v) => v > 200;
        const oscuro = (v) => v < 55;
        const codigoPx = (j) => {
          const R = ids.buf[j];
          const G = ids.buf[j + 1];
          const B = ids.buf[j + 2];
          if (!(claro(R) || oscuro(R)) || !(claro(G) || oscuro(G)) || !(claro(B) || oscuro(B))) return 0;
          return (claro(R) ? 4 : 0) | (claro(G) ? 2 : 0) | (claro(B) ? 1 : 0);
        };
        for (let j = 0; j < ids.buf.length; j += 4) {
          const k = porCodigo.get(codigoPx(j));
          if (k) cuenta.set(k, cuenta.get(k) + 1);
        }
        const paso = new Map(lote.map((k) => [k, Math.max(1, Math.floor(cuenta.get(k) / 240))]));
        // Las etiquetas de la vista (el ángulo, las cotas) no toman clics (`pointer-events: none`):
        // `elementFromPoint` las atraviesa, pero se ven encima. Cuentan como lo que tapa.
        const etiquetas = [...document.querySelectorAll('.etiqueta')]
          .filter((el) => !el.hidden && el.closest('[hidden]') === null && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden')
          .map((el) => ({ quien: el.id || (el.classList.contains('cota') ? 'etiqueta.cota' : 'etiqueta'), r: el.getBoundingClientRect() }))
          .filter((x) => x.r.width > 0 && x.r.height > 0);
        const etiquetaEn = (x, y) => etiquetas.find((e) => x >= e.r.left && x <= e.r.right && y >= e.r.top && y <= e.r.bottom);
        const vistos = new Map(lote.map((k) => [k, 0]));
        const muestras = new Map(lote.map((k) => [k, { n: 0, tapadas: 0, fuera: 0, tapan: {} }]));
        const hist = new Map(lote.map((k) => [k, new Uint32Array(256)]));
        for (let j = 0; j < ids.buf.length; j += 4) {
          const k = porCodigo.get(codigoPx(j));
          if (!k) continue;
          const l = Math.round(0.2126 * normal.buf[j] + 0.7152 * normal.buf[j + 1] + 0.0722 * normal.buf[j + 2]);
          hist.get(k)[l]++;
          const v = vistos.get(k);
          vistos.set(k, v + 1);
          if (v % paso.get(k) !== 0) continue;
          const p = j / 4;
          const x = rect.left + ((p % w) + 0.5) * (rect.width / w);
          const y = rect.top + (h - 1 - Math.floor(p / w) + 0.5) * (rect.height / h);
          const m = muestras.get(k);
          m.n++;
          if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) {
            m.fuera++;
            continue;
          }
          const el = document.elementFromPoint(x, y);
          const encima = el === lienzo ? etiquetaEn(x, y) : null;
          if (el !== lienzo || encima) {
            m.tapadas++;
            const quien = encima ? encima.quien : el ? el.id || el.className || el.tagName : 'nada';
            m.tapan[quien] = (m.tapan[quien] ?? 0) + 1;
          }
        }
        const pct = (hs, n, q) => {
          let acc = 0;
          for (let l = 0; l < 256; l++) {
            acc += hs[l];
            if (acc >= q * n) return l;
          }
          return 255;
        };
        for (const k of lote) {
          const n = cuenta.get(k);
          const hs = hist.get(k);
          let suma = 0;
          for (let l = 0; l < 256; l++) suma += l * hs[l];
          res[k] = { presente: o[k].presente, B: n, muestras: muestras.get(k), luma: n ? { media: suma / n, p10: pct(hs, n, 0.1), p50: pct(hs, n, 0.5), p90: pct(hs, n, 0.9) } : null };
        }
      }
      for (const k of claves) {
        const solo = pasada(escena, camara, (n) => (deNodo.get(n) === k ? 0xffffff : null));
        let A = 0;
        let borde = false;
        for (let j = 0; j < solo.buf.length; j += 4) {
          if (solo.buf[j] <= 127) continue;
          A++;
          const p = j / 4;
          const x = p % solo.w;
          const y = Math.floor(p / solo.w);
          if (x === 0 || y === 0 || x === solo.w - 1 || y === solo.h - 1) borde = true;
        }
        res[k].A = A;
        res[k].borde = borde;
      }
    } finally {
      window.__pasadaPropia = true;
      r.render(escena, camara);
      window.__pasadaPropia = false;
      r.shadowMap.autoUpdate = auto;
    }
    return res;
  }
  /** Dónde se apoya cada cosa: los objetos del piso, los parlantes sobre el mueble, los equipos en
   * sus repisas, y la huella (cuatro esquinas en el piso) de cada objeto, en su propio giro. */
  function apoyos(cfg) {
    const g = grupoDe(window.__escena);
    const { o, s, mueble } = objetos(g, cfg.grosor);
    const out = { piso: {}, mueble: null, repisas: [], equipos: {}, sobreMueble: {}, huellas: {} };
    for (const k of ['parlanteIzq', 'parlanteDer', 'asiento', 'rack', 'mueble', 'mesa', 'sub1', 'sub2']) {
      const x = o[k];
      if (!x || !x.presente) continue;
      const b = cajaDe(x.lista);
      out.piso[k] = { minY: b.min.y, maxY: b.max.y };
      const bl = cajaDe(x.lista, x.marco);
      const V = bl.min.constructor;
      out.huellas[k] = [
        [bl.min.x, bl.min.z],
        [bl.max.x, bl.min.z],
        [bl.max.x, bl.max.z],
        [bl.min.x, bl.max.z],
      ].map(([px, pz]) => {
        const p = new V(px, 0, pz).applyMatrix4(x.marco.matrixWorld);
        return [p.x, p.z];
      });
    }
    const marco = mueble ?? (s.rack ? s.rack.children.find((n) => n.isGroup && !esSlot(n)) : null);
    if (marco) {
      out.repisas = repisasDe(marco, cfg.grosor).map(plano);
      out.mueble = plano(cajaDe(nodos(marco), marco));
      const inv = marco.matrixWorld.clone().invert();
      for (const k of ['amplificador', 'streamer', 'dac']) {
        const raiz = s[k];
        if (!raiz) continue;
        if (!presenteEn(raiz)) {
          out.equipos[k] = { presente: false };
          continue;
        }
        raiz.updateWorldMatrix(true, false);
        const pr = raiz.position.clone().setFromMatrixPosition(raiz.matrixWorld).applyMatrix4(inv);
        out.equipos[k] = { presente: true, ...plano(cajaDe(nodos(raiz.children[0]), marco)), raizY: pr.y };
      }
      if (mueble) for (const k of ['parlanteIzq', 'parlanteDer']) if (o[k]?.presente) out.sobreMueble[k] = plano(cajaDe(o[k].lista, mueble));
    }
    return out;
  }
  /** La cara interior de un muro (oculto o no): la losa más grande con su `superficie`. */
  function caraMuro(nombre) {
    const g = grupoDe(window.__escena);
    let mejor = null;
    let vol = -1;
    g.traverse((n) => {
      if (!n.isMesh || n.userData.superficie !== nombre || !n.geometry) return;
      const b = cajaDe([n]);
      const v = (b.max.x - b.min.x) * (b.max.y - b.min.y) * (b.max.z - b.min.z);
      if (v > vol) {
        vol = v;
        mejor = b;
      }
    });
    if (!mejor) return null;
    return { posterior: mejor.min.z, derecho: mejor.min.x, frontal: mejor.max.z, izquierdo: mejor.max.x }[nombre];
  }
  /** Los elementos sueltos de los muros en la escena: id → caja en el mundo. */
  function elementos() {
    const g = grupoDe(window.__escena);
    const por = {};
    g.traverse((n) => {
      const id = n.userData.elementoMuro;
      if (id && n.isMesh && dibujado(n, { transparentes: true })) (por[id] ??= []).push(n);
    });
    return Object.fromEntries(Object.entries(por).map(([id, lista]) => [id, plano(cajaDe(lista))]));
  }
  /** Un cuadro de la entrada de un equipo: cada lugar (altura, sombra, silueta, luces) y los cables. */
  function cuadro(escena, camara) {
    const g = grupoDe(escena);
    if (!g) return null;
    const sl = slotsDe(g);
    const f = { t: performance.now(), cam: [camara.position.x, camara.position.y, camara.position.z], slots: {}, cables: [], chip: document.querySelector('#chips [aria-pressed="true"]')?.dataset.seccion ?? null, frase: document.getElementById('frase-titulo')?.textContent ?? '' };
    for (const k of ['parlanteIzq', 'parlanteDer', 'amplificador', 'streamer', 'dac', 'sub1', 'sub2']) {
      const raiz = sl[k];
      if (!raiz) continue;
      const [contenido, sombra, fantasma] = raiz.children;
      let luz = null;
      contenido.traverse((n) => {
        for (const m of mats(n)) {
          const obj = m.userData.intensidadObjetivo;
          if (typeof obj === 'number' && obj > 0) luz = luz === null ? m.emissiveIntensity / obj : Math.min(luz, m.emissiveIntensity / obj);
        }
        if (n.isLight && typeof n.userData.intensidadObjetivo === 'number' && n.userData.intensidadObjetivo > 0) {
          const q = n.intensity / n.userData.intensidadObjetivo;
          luz = luz === null ? q : Math.min(luz, q);
        }
      });
      f.slots[k] = { y: contenido.position.y, presente: contenido.children.length > 0, sombra: sombra.visible ? sombra.material.opacity : 0, fantasma: visibleEnCadena(fantasma), luz, pos: posMundo(raiz) };
    }
    g.traverse((n) => {
      if (!n.isMesh || !n.userData.slot || n.geometry?.type !== 'TubeGeometry') return;
      const gg = n.geometry;
      const total = gg.index ? gg.index.count : gg.attributes.position.count;
      f.cables.push({ slot: n.userData.slot, n: gg.drawRange.count === Infinity ? -1 : gg.drawRange.count, total, color: n.material.color.getHexString() });
    });
    // Lo que sale (`actualizar` en iniciarSala3d.ts): el contenido reemplazado queda suelto en la
    // escena, con la opacidad de antes guardada en cada material (`opacidadSalida`).
    let raizGrupo = g;
    while (raizGrupo.parent && raizGrupo.parent !== escena) raizGrupo = raizGrupo.parent;
    f.salen = [];
    for (const ch of escena.children) {
      if (ch === raizGrupo) continue;
      let op = null;
      ch.traverse((n) => {
        for (const m of mats(n)) {
          const o = m.userData.opacidadSalida;
          if (typeof o === 'number' && o > 0) op = Math.max(op ?? 0, m.opacity / o);
        }
      });
      if (op !== null) f.salen.push({ y: ch.position.y, op });
    }
    return f;
  }
  return { medir, apoyos, caraMuro, elementos, cuadro, grupoDe };
}

// ---------- Chrome ----------
const srv = await servirCarpeta(join(RAIZ, 'apps/web/dist'), PUERTO_WEB);
const c = await lanzar({ puerto: PUERTO_CDP, ancho: 1440, alto: 900, carpetaSalida: SALIDA });

// Búsqueda web simulada: «Wxqz Torre 5» existe; lo demás, nada.
const pedidos = [];
c.ws.on('message', async (data) => {
  const msg = JSON.parse(data.toString());
  if (msg.method !== 'Fetch.requestPaused') return;
  let cuerpo = {};
  try {
    cuerpo = JSON.parse(msg.params.request.postData ?? '{}');
  } catch {}
  pedidos.push({ ...cuerpo, hora: Date.now() });
  const texto = `${cuerpo.marca ?? ''} ${cuerpo.modelo ?? ''}`;
  const equipo = cuerpo.categoria === 'parlante' && /wxqz/i.test(texto) ? FALSO_PARLANTE : undefined;
  await c.send('Fetch.fulfillRequest', {
    requestId: msg.params.requestId,
    responseCode: 200,
    responseHeaders: [{ name: 'Content-Type', value: 'application/json' }],
    body: Buffer.from(JSON.stringify(equipo ? { ok: true, equipo, cacheado: false } : { ok: false, codigo: 'sin-resultado' })).toString('base64'),
  });
});
await c.send('Fetch.enable', { patterns: [{ urlPattern: '*api/buscar-equipo*' }] });
await c.send('Page.addScriptToEvaluateOnNewDocument', { source: `(${ganchoPagina.toString()})(); window.__insp = (${paginaInsp.toString()})();` });

async function esperarPagina() {
  const cargando = [es.sala3d.cargando, en.sala3d.cargando];
  await c.esperarHasta(
    `document.readyState === 'complete' && document.querySelectorAll('#chips [data-seccion]').length > 0 && !${JSON.stringify(cargando)}.includes(document.getElementById('frase-titulo').textContent) && !!window.__escena`,
    { etiqueta: 'configurador listo', ms: 30000 }
  );
  await esperar(700);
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
/** Espera a que la sala deje de pedir cuadros (nada se anima). */
async function esperarQuieta(ms = 12000) {
  const fin = Date.now() + ms;
  let antes = await c.evaluarSeguro('window.__raf');
  while (Date.now() < fin) {
    await esperar(350);
    const ahora = await c.evaluarSeguro('window.__raf');
    if (ahora === antes) return true;
    antes = ahora;
  }
  return false;
}
async function seccion(s) {
  await c.clic(`#chips [data-seccion="${s}"]`);
  await c.esperarHasta(`document.querySelector('#chips [aria-pressed="true"]')?.dataset.seccion === ${JSON.stringify(s)}`, { etiqueta: 'sección ' + s });
  await esperar(250);
}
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
const frasePantalla = () => c.evaluarSeguro(`({ titulo: document.getElementById('frase-titulo').textContent, subtitulo: document.getElementById('frase-sub').textContent })`);
async function viewport(ancho, alto, movil) {
  await c.viewport(ancho, alto, movil);
}
/** Las cifras de «Los números» (la sección abierta): rótulo → el texto antes de la nota. */
const cifras = () =>
  c.evaluarSeguro(`Object.fromEntries([...document.querySelectorAll('#cuerpo dl.cifras dt')].map((dt) => [dt.textContent.trim(), (dt.nextElementSibling?.firstChild?.textContent ?? '').trim()]))`);
async function tecla(key, { code, vk, text } = {}) {
  const base = { key, code: code ?? key, windowsVirtualKeyCode: vk };
  await c.send('Input.dispatchKeyEvent', { type: 'keyDown', ...base, ...(text ? { text } : {}) });
  await c.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
}
/** Escribe en un campo de la tabla y Enter (con el carácter: lección 018). */
async function escribirCampo(id, texto) {
  await c.evaluarSeguro(`(() => { const i = document.getElementById(${JSON.stringify(id)}); i.focus(); i.select(); return true; })()`);
  await c.send('Input.insertText', { text: texto });
  await tecla('Enter', { vk: 13, text: '\r' });
  await esperar(500);
}

// Separación de dos huellas convexas (cuatro esquinas): profundidad de solape por ejes separadores.
function penetracion(a, b) {
  let min = Infinity;
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const [x1, z1] = poly[i];
      const [x2, z2] = poly[(i + 1) % poly.length];
      const L = Math.hypot(x2 - x1, z2 - z1);
      if (L < 1e-9) continue;
      const ax = -(z2 - z1) / L;
      const az = (x2 - x1) / L;
      const pa = a.map(([x, z]) => x * ax + z * az);
      const pb = b.map(([x, z]) => x * ax + z * az);
      const o = Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb));
      if (o <= 0) return 0;
      min = Math.min(min, o);
    }
  }
  return min;
}
const r3 = (x) => (Number.isFinite(x) ? x.toFixed(3) : String(x));

try {
  // ================= 1 y 2. Al abrir: se ve todo, nada negro, nada flota ni atraviesa =================
  if (corre('1') || corre('2')) {
    console.log('\n--- 1 y 2. al abrir: lo que se ve, dónde se apoya y si algo se atraviesa ---');
    // Criterios de esta prueba (no del motor): un objeto «se ve» si al menos la mitad de sus
    // píxeles quedan a la vista con todo lo demás delante, no lo corta el borde y la interfaz
    // (botones, frase y también las etiquetas de la vista) tapa menos de un cuarto; con menos de
    // 150 px, se ve pero chico: queda para mirar en la captura. «Se ve negro» si la mediana de su
    // brillo baja de 25/255 o el 90 % más claro no llega a 45/255 (el fondo es #0b0c0c, brillo 12).
    const CORTE = { visible: 0.5, descubierto: 0.75, minimoPx: 150, medianaNegro: 25, p90Negro: 45, apoyoM: 0.003, solapeM: 0.005 };
    for (const [ancho, alto, movil] of ANCHOS) {
      if (!corre('1') && ancho !== 1440) continue;
      await viewport(ancho, alto, movil);
      for (const [nombre, e0] of Object.entries(ESTADOS)) {
        punto = '1';
        await abrirSala(e0);
        await esperarQuieta();
        const e = alAbrir(e0);
        const v = visualDelConfigurador(e);
        const m = await c.evaluarSeguro(`window.__insp.medir(${JSON.stringify({ grosor: RACK.grosor })})`);
        await c.captura(`01-${nombre}-${ancho}`);
        const principales = ['parlanteIzq', 'parlanteDer', 'asiento', v.mueble.visible ? 'mueble' : 'rack'];
        if (corre('1')) {
          for (const k of principales) {
            const x = m[k];
            if (!x) {
              chequear(`${nombre} ${ancho}: ${k} está en la escena`, false);
              continue;
            }
            const visible = x.A ? x.B / x.A : 0;
            const mu = x.muestras;
            const descubierto = mu.n ? (mu.n - mu.tapadas - mu.fuera) / mu.n : 0;
            // «Se ve» (falla si no): en el cuadro, sin cortar, con la mitad a la vista y tres cuartos
            // sin tapar. «Se ve bien» (a mirar en la captura si no): 150 px o más.
            const ok = x.A > 0 && visible >= CORTE.visible && descubierto >= CORTE.descubierto && !x.borde;
            const detalle = `${x.A} px, a la vista ${(visible * 100).toFixed(0)} %, sin tapar ${(descubierto * 100).toFixed(0)} %${x.borde ? ', CORTADO POR EL BORDE' : ''}${mu.tapadas ? ' · tapa: ' + JSON.stringify(mu.tapan) : ''}`;
            chequear(`${nombre} ${ancho}: se ve ${k}${x.presente ? '' : ' (su silueta)'}`, ok, detalle);
            if (ok && x.A < CORTE.minimoPx) revisar(`${nombre} ${ancho}: ${k} se ve, pero chico — ${detalle} (captura 01-${nombre}-${ancho}.png)`);
          }
        }
        if (corre('2') && ancho === 1440) {
          punto = '2';
          // Negro: sólo objetos presentes (las siluetas son líneas a propósito).
          for (const [k, x] of Object.entries(m)) {
            if (!x.presente || !x.luma || x.B < 40) continue;
            const l = x.luma;
            chequear(`${nombre}: ${k} no se ve negro`, l.p50 >= CORTE.medianaNegro && l.p90 >= CORTE.p90Negro, `brillo mediana ${l.p50}, p10 ${l.p10}, p90 ${l.p90} (${x.B} px)`);
          }
          const ap = await c.evaluarSeguro(`window.__insp.apoyos(${JSON.stringify({ grosor: RACK.grosor })})`);
          // Flota: lo del piso toca el piso; sobre el mueble, los parlantes tocan su cubierta.
          for (const [k, p] of Object.entries(ap.piso)) {
            if (v.mueble.visible && (k === 'parlanteIzq' || k === 'parlanteDer')) continue;
            chequear(`${nombre}: ${k} apoyado en el piso`, Math.abs(p.minY) <= CORTE.apoyoM, `abajo en ${r3(p.minY)} m`);
          }
          if (v.mueble.visible && ap.mueble) {
            // La cubierta es la repisa de arriba: los parantes laterales suben 7,5 mm más
            // (`construirMueble`), así que la caja del mueble no sirve de referencia.
            const tope = ap.repisas.length ? Math.max(...ap.repisas.map((r) => r.max[1])) : ap.mueble.max[1];
            for (const [k, b] of Object.entries(ap.sobreMueble)) {
              const dentro = b.min[0] >= ap.mueble.min[0] - CORTE.solapeM && b.max[0] <= ap.mueble.max[0] + CORTE.solapeM && b.min[2] >= ap.mueble.min[2] - CORTE.solapeM && b.max[2] <= ap.mueble.max[2] + CORTE.solapeM;
              chequear(`${nombre}: ${k} apoyado sobre el mueble y dentro de él`, Math.abs(b.min[1] - tope) <= CORTE.apoyoM && dentro, `abajo en ${r3(b.min[1])}, cubierta en ${r3(tope)}; x ${r3(b.min[0])}…${r3(b.max[0])} de ${r3(ap.mueble.min[0])}…${r3(ap.mueble.max[0])}`);
            }
          }
          // Los equipos, apoyados en una repisa, dentro del mueble, sin tocar la repisa de arriba
          // ni al de al lado.
          const solapanXZ = (a, b, tol = 0) => a.min[0] < b.max[0] - tol && b.min[0] < a.max[0] - tol && a.min[2] < b.max[2] - tol && b.min[2] < a.max[2] - tol;
          for (const [k, q] of Object.entries(ap.equipos)) {
            if (!q.presente) continue;
            const repisa = ap.repisas.find((r) => Math.abs(r.max[1] - q.min[1]) <= CORTE.apoyoM && solapanXZ(r, q));
            chequear(`${nombre}: ${k} apoyado en una repisa`, !!repisa && Math.abs(q.raizY - q.min[1]) <= CORTE.apoyoM, `abajo en ${r3(q.min[1])} m; repisas en ${ap.repisas.map((r) => r3(r.max[1])).join(', ')}`);
            const cruza = ap.repisas.filter((r) => r.min[1] < q.max[1] - CORTE.apoyoM && r.max[1] > q.min[1] + CORTE.apoyoM && solapanXZ(r, q));
            chequear(`${nombre}: ${k} no atraviesa una repisa`, cruza.length === 0, `de ${r3(q.min[1])} a ${r3(q.max[1])} m`);
            const dentro = q.min[0] >= ap.mueble.min[0] - CORTE.solapeM && q.max[0] <= ap.mueble.max[0] + CORTE.solapeM && q.min[2] >= ap.mueble.min[2] - CORTE.solapeM && q.max[2] <= ap.mueble.max[2] + CORTE.solapeM;
            chequear(`${nombre}: ${k} dentro del mueble`, dentro, `x ${r3(q.min[0])}…${r3(q.max[0])}, z ${r3(q.min[2])}…${r3(q.max[2])}`);
          }
          const eqs = Object.entries(ap.equipos).filter(([, q]) => q.presente);
          for (let i = 0; i < eqs.length; i++)
            for (let j = i + 1; j < eqs.length; j++) {
              const [ka, a] = eqs[i];
              const [kb, b] = eqs[j];
              const mismaAltura = Math.abs(a.min[1] - b.min[1]) < 0.01;
              if (mismaAltura) chequear(`${nombre}: ${ka} y ${kb} no se montan en su repisa`, !solapanXZ(a, b, 0.002));
            }
          // Atraviesa: las huellas en el piso, cada una en su giro. El mueble lleva los parlantes.
          const hs = Object.entries(ap.huellas);
          for (let i = 0; i < hs.length; i++)
            for (let j = i + 1; j < hs.length; j++) {
              const [ka, a] = hs[i];
              const [kb, b] = hs[j];
              if ((ka === 'mueble' && kb.startsWith('parlante')) || (kb === 'mueble' && ka.startsWith('parlante'))) continue;
              const p = penetracion(a, b);
              chequear(`${nombre}: ${ka} y ${kb} no se atraviesan`, p <= CORTE.solapeM, `solape ${r3(p)} m`);
            }
          // Nada sale de la sala: la sala cerrada; el comedor, la zona abierta.
          for (const [k, h] of hs) {
            const lim = k === 'mesa' ? v.limites : { x0: 0, x1: e.W, y0: 0, y1: e.L };
            const fuera = h.filter(([x, z]) => x < lim.x0 - CORTE.solapeM || x > lim.x1 + CORTE.solapeM || z < lim.y0 - CORTE.solapeM || z > lim.y1 + CORTE.solapeM);
            chequear(`${nombre}: ${k} dentro de la sala`, fuera.length === 0, fuera.map(([x, z]) => `(${r3(x)}, ${r3(z)})`).join(' '));
          }
        }
      }
    }
    await viewport(1440, 900, false);
  }

  // ================= 3. La secuencia de entrada de un equipo =================
  if (corre('3')) {
    punto = '3';
    console.log('\n--- 3. al elegir: acercamiento, caída, apoyo, encendido, cable, frase y lo que sigue; y al cambiar un equipo ---');
    await viewport(390, 844, true);
    await abrirSala(null);
    await esperarQuieta();
    const seccionDe = { parlanteIzq: 'spk', parlanteDer: 'spk', amplificador: 'amp', dac: 'dac', streamer: 'streamer' };
    const tInf = (y) => 600 * (1 - Math.cbrt(Math.max(0, y) / 0.8)); // ms desde el inicio de la caída
    const distancia = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    let e = estadoPorDefecto();
    const pasos = [
      { cat: 'spk', id: SPK.id, texto: textoDe(SPK), slots: ['parlanteIzq', 'parlanteDer'] },
      { cat: 'amp', id: AMP.id, texto: textoDe(AMP), slots: ['amplificador'] },
      ...(DAC ? [{ cat: 'dac', id: DAC.id, texto: textoDe(DAC), slots: ['dac'] }] : []),
    ];
    for (const paso of pasos) {
      const actual = await c.evaluarSeguro(`document.querySelector('#chips [aria-pressed="true"]')?.dataset.seccion`);
      chequear(`${paso.cat}: el panel ya está en su sección al empezar`, actual === paso.cat, actual);
      await escribir(paso.texto);
      await c.esperarHasta(`!!document.querySelector(${JSON.stringify(selResultado(paso.id))})`, { etiqueta: 'resultado ' + paso.id });
      const antes = await c.evaluarSeguro(`window.__insp.cuadro(window.__escena, window.__camara)`);
      await c.evaluarSeguro(`window.__grabacion = []; window.__grabar = (e, c) => { const f = window.__insp.cuadro(e, c); if (f && window.__grabacion) window.__grabacion.push(f); }; true`);
      await c.clic(selResultado(paso.id));
      await esperar(2900);
      const { frames, tClic, error } = await c.evaluarSeguro(`(() => { const r = { frames: window.__grabacion, tClic: window.__tClic, error: window.__errorGrabar ?? null }; window.__grabacion = null; window.__grabar = null; return r; })()`);
      await esperarQuieta();
      e = { ...e, [paso.cat]: paso.id };
      const intervalos = frames.slice(1).map((f, i) => f.t - frames[i].t).sort((a, b) => a - b);
      const medianaMs = intervalos[Math.floor(intervalos.length / 2)] ?? NaN;
      info(`${paso.cat}: ${frames.length} cuadros grabados, uno cada ${medianaMs.toFixed(0)} ms (mediana)${error ? ' · error al grabar: ' + error : ''}`);
      chequear(`${paso.cat}: se grabaron los cuadros de la entrada`, frames.length >= 8 && !error, `${frames.length}`);
      for (const k of paso.slots) {
        const fs = frames.filter((f) => f.slots[k]?.presente).map((f) => ({ t: f.t - tClic, ...f.slots[k] }));
        chequear(`${k}: antes de elegir, su lugar muestra la silueta`, antes.slots[k]?.fantasma === true && antes.slots[k]?.presente === false);
        if (fs.length < 3) {
          chequear(`${k}: aparece en la sala`, false, `${fs.length} cuadros`);
          continue;
        }
        info(`${k}: altura por cuadro (ms → cm): ${fs.filter((f) => f.t < 1400).map((f) => `${f.t.toFixed(0)}→${(f.y * 100).toFixed(2)}`).join(' ')}`);
        const y0 = fs[0].y;
        // El primer cuadro que se ve, arriba: a 0,6 m o más es a lo sumo 55 ms de caída. Antes, el
        // reloj corría durante la reconstrucción y la compilación del primer cuadro, y el parlante
        // aparecía a medio camino (47 cm) y en el cuadro siguiente ya estaba en el piso.
        chequear(`${k}: aparece arriba (unos 80 cm)`, y0 >= 0.6 && Math.max(...fs.map((f) => f.y)) <= 0.801, `primer cuadro a ${r3(y0)} m (t=${fs[0].t.toFixed(0)} ms)`);
        // El apoyo: el primer cuadro desde el que vuelve a subir (el rebote) o que ya está en el piso.
        let iAp = fs.findIndex((f, i) => f.y <= 1e-9 || (i + 1 < fs.length && fs[i + 1].y > f.y + 1e-9));
        if (iAp < 0) iAp = fs.length - 1;
        const cae = fs.slice(0, iAp + 1).every((f, i, arr) => i === 0 || f.y <= arr[i - 1].y + 1e-9);
        const enElAire = fs.slice(0, iAp).filter((f) => f.y > 0.01 && f.y < 0.75).length;
        chequear(`${k}: se le ve caer`, enElAire >= 5, `${enElAire} cuadros entre 1 y 75 cm`);
        const inicio = fs[0].t - tInf(y0);
        const duracion = fs[iAp].t - inicio;
        chequear(`${k}: baja sin volver a subir, en unos 0,6 s`, cae && duracion >= 420 && duracion <= 850, `se apoya (${(fs[iAp].y * 100).toFixed(2)} cm) a los ${duracion.toFixed(0)} ms de empezar`);
        const despues = fs.slice(iAp + 1).filter((f) => f.t < fs[iAp].t + 400);
        const rebote = despues.length ? Math.max(...despues.map((f) => f.y)) - fs[iAp].y : 0;
        if (medianaMs <= 70) chequear(`${k}: un rebote mínimo, de 1 a 2 cm`, rebote >= 0.005 && rebote <= 0.021, `${(rebote * 100).toFixed(1)} cm`);
        else info(`${k}: cuadros muy espaciados para ver el rebote (${(rebote * 100).toFixed(1)} cm visto)`);
        const ult = fs[fs.length - 1];
        chequear(`${k}: termina apoyado`, Math.abs(ult.y) < 1e-9, `${ult.y}`);
        chequear(`${k}: la sombra se define al acercarse`, fs[0].sombra < 0.7 && ult.sombra >= 0.999 && fs.every((f, i, arr) => i === 0 || f.sombra >= arr[i - 1].sombra - 1e-9), `${r3(fs[0].sombra)} → ${r3(ult.sombra)}`);
        chequear(`${k}: la silueta se desvanece`, ult.fantasma === false);
        if (ult.luz !== null) {
          const cayendo = fs.filter((f) => f.y > 0.05);
          chequear(`${k}: sus luces se prenden al apoyarse`, cayendo.every((f) => (f.luz ?? 0) <= 0.1) && ult.luz >= 0.999, `cayendo ≤ ${r3(Math.max(0, ...cayendo.map((f) => f.luz ?? 0)))}, al final ${r3(ult.luz)}`);
        }
      }
      if (paso.slots.length === 2) {
        const [a, b] = paso.slots;
        const lag = frames
          .filter((f) => f.slots[a]?.presente && f.slots[b]?.presente && f.slots[a].y > 0.02 && f.slots[a].y < 0.78 && f.slots[b].y > 0.02 && f.slots[b].y < 0.78)
          .map((f) => tInf(f.slots[a].y) - tInf(f.slots[b].y));
        const medio = lag.length ? lag.reduce((s, x) => s + x, 0) / lag.length : NaN;
        chequear('los dos parlantes caen casi juntos, el segundo 0,1 s después', lag.length > 0 && medio >= 60 && medio <= 140, `${medio.toFixed(0)} ms (${lag.length} cuadros)`);
      }
      // Acercamiento y vuelta de la cámara.
      const objetivoCam = paso.slots.length === 2 ? [0, 1, 2].map((i) => (antes.slots.parlanteIzq.pos[i] + antes.slots.parlanteDer.pos[i]) / 2) : antes.slots[paso.slots[0]].pos;
      const d0 = distancia(antes.cam, objetivoCam);
      const cerca = Math.min(...frames.filter((f) => f.t - tClic < 1400).map((f) => distancia(f.cam, objetivoCam)));
      chequear(`${paso.cat}: la cámara se acerca a ese lugar`, cerca <= 0.85 * d0, `de ${d0.toFixed(2)} m a ${cerca.toFixed(2)} m`);
      const final = frames[frames.length - 1];
      chequear(`${paso.cat}: la cámara vuelve a la vista general`, distancia(final.cam, antes.cam) < 0.05, `queda a ${distancia(final.cam, antes.cam).toFixed(3)} m de donde estaba`);
      // Cable de los parlantes, con el color del resultado.
      if (paso.cat === 'amp') {
        chequear('amp: antes del amplificador no hay cables', antes.cables.length === 0, `${antes.cables.length}`);
        const color = colorCableEsperado(e);
        for (const k of ['parlanteIzq', 'parlanteDer']) {
          const cs = frames.map((f) => f.cables.find((x) => x.slot === k)).filter(Boolean);
          const parcial = cs.some((x) => x.n > 0 && x.n < x.total);
          const ult = cs[cs.length - 1];
          chequear(`cable a ${k}: se dibuja de a poco y queda entero`, parcial && ult?.n === -1, `${cs.length} cuadros; al final ${ult?.n}`);
          chequear(`cable a ${k}: color del resultado del motor`, !!ult && ult.color === color, `${ult?.color} (esperado ${color})`);
        }
      }
      // La frase cambia y, a los 1,5 s, se abre lo que falta.
      const fe = fraseEsperada(e);
      const fp = await frasePantalla();
      chequear(`${paso.cat}: la frase es la del motor`, fp.titulo === fe.titulo && fp.subtitulo === fe.subtitulo, fp.titulo);
      const sig = siguienteTras(e, paso.cat);
      const primero = frames.find((f) => f.chip !== paso.cat && f.t > tClic);
      const tSig = primero ? primero.t - tClic : NaN;
      chequear(`${paso.cat}: cerca de 1,5 s después se abre ${sig}`, !!primero && primero.chip === sig && tSig >= 1300 && tSig <= 2400, `${primero?.chip} a los ${tSig.toFixed(0)} ms`);
      await c.captura(`03-${paso.cat}-390`);
    }
    // Al cambiar un equipo, el anterior sube y se desvanece en 0,3 s, y entra el nuevo (especificación,
    // «Cómo entran los equipos»). La salida contaba con el mismo reloj que la caída (lección 021).
    const AMP2 = CATALOGO.amplificadores.find((a) => a.id !== AMP.id && a.nombre !== AMP.nombre);
    if (AMP2) {
      await seccion('amp');
      await escribir(textoDe(AMP2));
      await c.esperarHasta(`!!document.querySelector(${JSON.stringify(selResultado(AMP2.id))})`, { etiqueta: 'resultado ' + AMP2.id });
      await c.evaluarSeguro(`window.__grabacion = []; window.__grabar = (e, c) => { const f = window.__insp.cuadro(e, c); if (f && window.__grabacion) window.__grabacion.push(f); }; true`);
      await c.clic(selResultado(AMP2.id));
      await esperar(2900);
      const { frames, tClic, error } = await c.evaluarSeguro(`(() => { const r = { frames: window.__grabacion, tClic: window.__tClic, error: window.__errorGrabar ?? null }; window.__grabacion = null; window.__grabar = null; return r; })()`);
      await esperarQuieta();
      e = { ...e, amp: AMP2.id };
      const sal = frames.filter((f) => f.salen.length > 0).map((f) => ({ t: f.t - tClic, y: f.salen[0].y, op: f.salen[0].op }));
      const y0s = sal[0]?.y ?? 0;
      info(`amp cambiado por ${AMP2.nombre}: el anterior por cuadro (ms → sube cm / opacidad): ${sal.map((f) => `${f.t.toFixed(0)}→${((f.y - y0s) * 100).toFixed(1)}/${f.op.toFixed(2)}`).join(' ')}${error ? ' · error al grabar: ' + error : ''}`);
      const enMedio = sal.filter((f) => f.op > 0.05 && f.op < 0.95).length;
      chequear('al cambiar el amplificador, se ve al anterior desvanecerse', enMedio >= 3, `${enMedio} cuadros a medio desvanecer`);
      const parejo = sal.every((f, i, a) => i === 0 || (f.y >= a[i - 1].y - 1e-9 && f.op <= a[i - 1].op + 1e-9));
      const subio = sal.length ? sal[sal.length - 1].y - y0s : 0;
      chequear('el anterior sube mientras se desvanece', parejo && subio > 0.05, `sube ${r3(subio)} m`);
      const iFin = sal.length ? frames.findIndex((f) => f.t - tClic > sal[sal.length - 1].t && f.salen.length === 0) : -1;
      const durSalida = iFin >= 0 ? frames[iFin].t - tClic - sal[0].t : NaN;
      chequear('el anterior se va en unos 0,3 s', durSalida >= 240 && durSalida <= 700, `${durSalida.toFixed(0)} ms desde su primer cuadro hasta que ya no está`);
      // El nuevo entra en la misma reconstrucción en que empieza la salida. Antes de eso, el toque
      // termina las animaciones y dibuja un cuadro con el anterior todavía en su lugar (apoyado).
      const tInicioSalida = sal.length ? sal[0].t : Infinity;
      const nuevo = frames.filter((f) => f.t - tClic >= tInicioSalida && f.slots.amplificador?.presente).map((f) => ({ t: f.t - tClic, ...f.slots.amplificador }));
      info(`amp nuevo, altura por cuadro (ms → cm): ${nuevo.filter((f) => f.t < 1400).map((f) => `${f.t.toFixed(0)}→${(f.y * 100).toFixed(2)}`).join(' ')}`);
      chequear('entra el nuevo, desde arriba, y queda apoyado', nuevo.length >= 3 && nuevo[0].y >= 0.6 && Math.abs(nuevo[nuevo.length - 1].y) < 1e-9, `primer cuadro a ${r3(nuevo[0]?.y ?? NaN)} m, al final ${r3(nuevo.at(-1)?.y ?? NaN)} m`);
    } else info('no hay un segundo amplificador en el catálogo para probar el cambio');
    await viewport(1440, 900, false);
  }

  // ================= 4. Al lado de la maqueta =================
  if (corre('4')) {
    punto = '4';
    console.log('\n--- 4. la captura al lado de la maqueta ---');
    const urlMaqueta = pathToFileURL(join(RAIZ, 'sala3d-prototipo.html')).href;
    // La sala de la maqueta al abrir (`S` en sala3d-prototipo.html): 3,2 × 4 × 2,4 m, abierta
    // atrás 4,4 m, ventanal en el muro derecho, sillón y atriles; su «Ejemplo» pone también un
    // subwoofer.
    const eSitio = conSubwoofers({ ...estadoPorDefecto(), W: 3.2, L: 4, H: 2.4, abiertaHacia: 'atras', tamanoAperturaM: 4.4, elementoMuroDerecho: 'ventanalCompleto', piso: 'maderaLaminado', asiento: 'sillon', apoyoParlantes: 'atril' }, 'subwoofers', 'uno');
    const pares = [];
    for (const [ancho, alto, movil] of [ANCHOS[0], ANCHOS[1]]) {
      await viewport(ancho, alto, movil);
      await c.navegar(urlMaqueta);
      await esperar(6000); // three r128 viene de cdnjs
      const three = await c.evaluarSeguro(`typeof THREE !== 'undefined' ? THREE.REVISION : null`);
      if (!three) {
        revisar(`la maqueta no cargó three desde cdnjs a ${ancho} px (¿sin internet?)`);
        continue;
      }
      await c.clic('#demo');
      await esperar(7000);
      const maqueta = await c.captura(`04-maqueta-${ancho}`);
      await abrirSala(eSitio);
      await esperarQuieta();
      await c.clic('#btn-ejemplo');
      await esperar(5000);
      await esperarQuieta();
      const sitio = await c.captura(`04-sitio-${ancho}`);
      pares.push({ ancho, alto, maqueta, sitio });
    }
    await viewport(1440, 900, false);
    await c.navegar('about:blank');
    for (const p of pares) {
      const a = readFileSync(p.maqueta).toString('base64');
      const b = readFileSync(p.sitio).toString('base64');
      const escala = p.ancho > 800 ? 0.5 : 1;
      const datos = await c.evaluarSeguro(`(async () => {
        const carga = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = src; });
        const [a, b] = await Promise.all([carga('data:image/png;base64,${a}'), carga('data:image/png;base64,${b}')]);
        const w = Math.round(a.width * ${escala}), h = Math.round(a.height * ${escala}), cab = 34;
        const k = document.createElement('canvas'); k.width = w * 2 + 12; k.height = h + cab;
        const x = k.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, k.width, k.height);
        x.drawImage(a, 0, cab, w, h); x.drawImage(b, w + 12, cab, w, h);
        x.fillStyle = '#c9a26d'; x.font = '600 18px sans-serif'; x.fillText('Maqueta (sala3d-prototipo.html)', 8, 23); x.fillText('Sitio (sala3d.html)', w + 20, 23);
        return k.toDataURL('image/png').split(',')[1];
      })()`);
      const ruta = join(SALIDA, `04-lado-a-lado-${p.ancho}.png`);
      writeFileSync(ruta, Buffer.from(datos, 'base64'));
      revisar(`lado a lado a ${p.ancho} px: ${ruta}`);
    }
  }

  // ================= 5. Teléfono de 360 px =================
  /** Lo del configurador que no debe salirse ni cortarse (como `revisarAncho` del configurador). */
  async function revisarAncho(nombre, ancho) {
    const r = await c.evaluarSeguro(`(() => {
      const doc = document.documentElement;
      const visible = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
      const sel = '#panel button, #panel label, #panel p, #panel output, #panel a, #panel th, #panel td, #panel dt, #panel dd, #tools button, #tb button, #frase b, #frase small, .marca a, .marca h1, #pie a, #pie button';
      const cortados = [...document.querySelectorAll(sel)].filter((el) => visible(el) && el.scrollWidth > el.clientWidth + 1 && !el.closest('#chips') && !el.closest('.oculto'))
        .map((el) => (el.id || el.className || el.tagName) + ':' + el.textContent.trim().slice(0, 24) + ' (' + el.scrollWidth + '>' + el.clientWidth + ')');
      const fuera = [...document.querySelectorAll('#top *, #tools *, #frase *, #pie *, #panel *')].filter((el) => visible(el) && !el.closest('#chips') && !el.closest('.oculto')).filter((el) => { const b = el.getBoundingClientRect(); return b.width > 0 && (b.left < -1 || b.right > innerWidth + 1); })
        .map((el) => (el.id || el.className || el.tagName) + ':' + el.textContent.trim().slice(0, 20));
      return { desborde: doc.scrollWidth - doc.clientWidth, alto: doc.scrollHeight - doc.clientHeight, corrida: Math.round(window.scrollY), cortados, fuera };
    })()`);
    chequear(`${nombre}: sin desplazamiento lateral`, r.desborde <= 1, `desborde=${r.desborde}px`);
    chequear(`${nombre}: la página no queda más alta que la pantalla ni corrida`, r.alto <= 1 && r.corrida === 0, `sobra=${r.alto}px corrida=${r.corrida}px`);
    chequear(`${nombre}: ningún texto cortado`, r.cortados.length === 0, r.cortados.slice(0, 6).join(' | '));
    chequear(`${nombre}: nada fuera de la pantalla`, r.fuera.length === 0, r.fuera.slice(0, 6).join(' | '));
  }
  if (corre('5')) {
    punto = '5';
    console.log('\n--- 5. teléfono de 360 px ---');
    await viewport(360, 740, true);
    for (const idioma of ['es', 'en']) {
      await abrirSala(E_COMPLETO, idioma);
      await esperarQuieta();
      for (const s of SECCIONES_PANEL) {
        await seccion(s);
        if (s === 'sonido') {
          await c.clic('#cuerpo [data-tog="graves"]');
          await esperar(600);
        }
        if (s === 'numeros') await c.evaluarSeguro(`document.querySelectorAll('#cuerpo details').forEach((d) => (d.open = true)); true`);
        await revisarAncho(`${idioma.toUpperCase()} 360 ${s}`, 360);
        if (s === 'muros' || s === 'numeros') await c.captura(`05-${idioma}-360-${s}`);
      }
      // El cuadro de Guardar.
      await c.clic('#btn-guardar-sistema');
      await c.esperarHasta(`!!document.querySelector('#dlg-sistema[open]')`, { etiqueta: 'cuadro Guardar' });
      await esperar(300);
      // Un campo de texto se desplaza por dentro a propósito: no cuenta como texto cortado, pero
      // tiene que caber en el cuadro (y se anota cuánto del nombre propuesto se ve).
      const d = await c.evaluarSeguro(`(() => {
        const dlg = document.getElementById('dlg-sistema'); const b = dlg.getBoundingClientRect();
        const cortados = [...dlg.querySelectorAll('button, label, p, h2, a')].filter((el) => el.getClientRects().length && el.scrollWidth > el.clientWidth + 1).map((el) => (el.id || el.tagName) + ':' + el.textContent.trim().slice(0, 20));
        const campos = [...dlg.querySelectorAll('input')].filter((el) => el.getClientRects().length).map((el) => { const r = el.getBoundingClientRect(); return { id: el.id, dentro: r.left >= b.left - 0.5 && r.right <= b.right + 0.5, visible: Math.round((100 * el.clientWidth) / Math.max(el.clientWidth, el.scrollWidth)), valor: el.value }; });
        return { izq: b.left, der: b.right, ancho: innerWidth, desborde: document.documentElement.scrollWidth - document.documentElement.clientWidth, cortados, campos };
      })()`);
      chequear(`${idioma.toUpperCase()} 360 cuadro Guardar: dentro de la pantalla y sin textos cortados`, d.izq >= 0 && d.der <= d.ancho + 0.5 && d.desborde <= 1 && d.cortados.length === 0 && d.campos.every((x) => x.dentro), JSON.stringify({ ...d, campos: d.campos.map((x) => ({ id: x.id, dentro: x.dentro })) }));
      for (const x of d.campos) info(`${idioma.toUpperCase()} 360 cuadro Guardar: el campo ${x.id} muestra el ${x.visible} % del nombre propuesto («${x.valor}»); el resto se ve al desplazar dentro del campo`);
      await c.captura(`05-${idioma}-360-guardar`);
      await tecla('Escape', { vk: 27 });
      await esperar(300);
      // La portada y Mis sistemas.
      for (const [nombre, url] of [
        ['portada', `${BASE}/`],
        ['Mis sistemas', `${BASE}/#sistemas`],
      ]) {
        await c.send('Page.navigate', { url });
        await c.esperarHasta(`document.readyState === 'complete' && !location.pathname.endsWith('sala3d.html')`, { etiqueta: nombre });
        await esperar(1200);
        const p = await c.evaluarSeguro(`(() => {
          const visible = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('[hidden], .hidden');
          const cortados = [...document.querySelectorAll('section.screen.active button, section.screen.active a, section.screen.active h1, section.screen.active h2, section.screen.active h3, section.screen.active p, header a, header button')].filter((el) => visible(el) && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible')
            .map((el) => (el.id || el.className || el.tagName) + ':' + el.textContent.trim().slice(0, 24));
          return { desborde: document.documentElement.scrollWidth - document.documentElement.clientWidth, cortados, pantalla: document.querySelector('section.screen.active')?.id ?? null };
        })()`);
        chequear(`${idioma.toUpperCase()} 360 ${nombre}: sin desplazamiento lateral ni textos cortados`, p.desborde <= 1 && p.cortados.length === 0, `pantalla ${p.pantalla}, desborde ${p.desborde}px ${p.cortados.slice(0, 4).join(' | ')}`);
        await c.captura(`05-${idioma}-360-${nombre === 'portada' ? 'portada' : 'sistemas'}`);
      }
    }
    await viewport(1440, 900, false);
  }

  // ================= 6. Menos de tres toques =================
  if (corre('6')) {
    punto = '6';
    console.log('\n--- 6. buscar en el catálogo y verlo en la sala: los toques ---');
    for (const [ancho, alto, movil] of [ANCHOS[1], ANCHOS[0]]) {
      await viewport(ancho, alto, movil);
      await abrirSala(null);
      await esperarQuieta();
      const q = await c.evaluarSeguro(`(() => { const q = document.getElementById('q'); const b = q?.getBoundingClientRect(); return { hay: !!q, enPantalla: !!b && b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth, foco: document.activeElement === q, seccion: document.querySelector('#chips [aria-pressed="true"]')?.dataset.seccion }; })()`);
      chequear(`${ancho}: al abrir, Parlantes abierta y el buscador a la vista, sin desplazar nada`, q.hay && q.enPantalla && q.seccion === 'spk', JSON.stringify(q));
      let toques = 0;
      if (!q.foco) {
        await c.clic('#q');
        toques++;
      }
      await c.send('Input.insertText', { text: textoDe(SPK) });
      await c.esperarHasta(`!!document.querySelector(${JSON.stringify(selResultado(SPK.id))})`, { etiqueta: 'resultado del catálogo' });
      await c.clic(selResultado(SPK.id));
      toques++;
      await esperar(1200);
      const g = await guardado();
      const enSala = await c.evaluarSeguro(`(() => { const f = window.__insp.cuadro(window.__escena, window.__camara); return f && f.slots.parlanteIzq.presente && f.slots.parlanteDer.presente; })()`);
      chequear(`${ancho}: con ${toques} toque${toques === 1 ? '' : 's'} (menos de tres) los parlantes quedan elegidos y en la sala`, toques < 3 && g?.spk === SPK.id && enSala, `toques ${toques}, elegido ${g?.spk}, en la sala ${enSala}`);
      info(`${ancho}: el buscador ${q.foco ? 'ya tiene el foco al abrir' : 'pide un toque para escribir'}`);
    }
    await viewport(1440, 900, false);
  }

  // ================= 7. Fuera del catálogo, en la web, sin elegir nada =================
  if (corre('7')) {
    punto = '7';
    console.log('\n--- 7. un equipo fuera del catálogo: la web sola ---');
    await abrirSala(null);
    await esperarQuieta();
    const p0 = pedidos.length;
    await escribir('Wxqz Torre 5');
    const fin = Date.now();
    await esperar(2600);
    const nuevos = pedidos.slice(p0);
    chequear('una sola búsqueda en internet, sin tocar nada', nuevos.length === 1 && nuevos[0].categoria === 'parlante', JSON.stringify(nuevos.map((x) => ({ categoria: x.categoria, marca: x.marca, modelo: x.modelo }))));
    const demora = nuevos[0] ? nuevos[0].hora - fin : NaN;
    chequear('sale sola a unos 600 ms sin tipeo', demora >= 450 && demora <= 1600, `${demora} ms`);
    let g = await guardado();
    const opciones = await c.evaluarSeguro(`[...document.querySelectorAll('#cuerpo button, #cuerpo [role="tab"], #cuerpo input[type="radio"]')].filter((b) => /cat[aá]logo|web|internet/i.test(b.textContent + ' ' + (b.getAttribute('aria-label') ?? ''))).map((b) => b.textContent.trim().slice(0, 30))`);
    chequear('no hay que elegir entre catálogo y web', opciones.length === 0, opciones.join(' | '));
    let toques = 0;
    if (g?.spk !== FALSO_PARLANTE.id) {
      const hay = await c.evaluarSeguro(`!!document.querySelector(${JSON.stringify(selResultado(FALSO_PARLANTE.id))})`);
      info(`lo hallado ${hay ? 'queda en la lista para elegirlo' : 'NO aparece en la lista'}`);
      if (hay) {
        await c.clic(selResultado(FALSO_PARLANTE.id));
        toques++;
        await esperar(800);
      }
      g = await guardado();
    }
    // A los 1,5 s el panel pasa solo a la sección que falta (Amplificador): la nota y la fuente
    // están en la de Parlantes. `leerConfigurador` descarta los `web:` (no se guardan): se lee lo
    // que muestra la página.
    const seccionAhora = await c.evaluarSeguro(`document.querySelector('#chips [aria-pressed="true"]')?.dataset.seccion ?? null`);
    info(`después de la búsqueda, el panel quedó en «${seccionAhora}»`);
    if (seccionAhora !== 'spk') await seccion('spk');
    const ahora = await c.evaluarSeguro(`(() => { const a = document.querySelector('#cuerpo .fuente-web a'); const f = window.__insp.cuadro(window.__escena, window.__camara); return { nota: document.querySelector('#cuerpo .nota-web')?.textContent ?? null, href: a?.getAttribute('href') ?? null, enSala: !!f && f.slots.parlanteIzq.presente, guardado: JSON.parse(localStorage.getItem(${JSON.stringify(CLAVE_CONFIGURADOR)}) ?? 'null')?.spk ?? null }; })()`);
    chequear(`lo hallado queda en la sala con ${toques} toque${toques === 1 ? '' : 's'}`, ahora.enSala, JSON.stringify(ahora));
    chequear('entra con su fuente visible y declarado como no revisado', ahora.nota === es.config.notaNoCurado && ahora.href === 'https://example.com/wxqz', `${ahora.nota} · ${ahora.href}`);
    chequear('entra con confianza baja (la ficha de la búsqueda)', JSON.stringify(FALSO_PARLANTE).includes('"confianza":"baja"'));
    await c.captura('07-web-1440');
  }

  // ================= 8. Cambiar una medida: sala y resultado al instante =================
  if (corre('8')) {
    punto = '8';
    console.log('\n--- 8. cambiar una medida: sala y resultado al instante ---');
    // Un sistema del catálogo cuya frase cambia con el tamaño de la sala: así «el resultado
    // cambió» se ve en la frase, no sólo en una cifra.
    let elegido = null;
    for (const campo of ['L', 'W']) {
      for (const amp of CATALOGO.amplificadores) {
        const e1 = alAbrir({ ...estadoPorDefecto(), spk: SPK.id, amp: amp.id, lvl: 'ref', [campo]: LIMITES[campo].min });
        const e2 = { ...e1, [campo]: LIMITES[campo].max };
        const f1 = fraseEsperada(e1);
        const f2 = fraseEsperada(e2);
        if (f1.titulo !== f2.titulo || f1.subtitulo !== f2.subtitulo) {
          elegido = { campo, amp, e1, e2, f2 };
          break;
        }
      }
      if (elegido) break;
    }
    if (!elegido) {
      elegido = { campo: 'L', amp: AMP, e1: alAbrir({ ...E_EJEMPLO, L: LIMITES.L.min }), e2: null, f2: null };
      elegido.e2 = { ...elegido.e1, L: LIMITES.L.max };
      elegido.f2 = fraseEsperada(elegido.e2);
      info('ningún amplificador del catálogo cambia de frase con el tamaño: se mide igual, sin cambio de frase');
    }
    const { campo, e1, e2, f2 } = elegido;
    const muro = campo === 'L' ? 'posterior' : 'derecho';
    info(`sistema: ${textoDe(SPK)} + ${textoDe(elegido.amp)}, nivel de referencia; ${campo} de ${e1[campo]} a ${e2[campo]} m; frase esperada: «${f2.titulo}»`);
    await abrirSala(e1);
    await esperarQuieta();
    await seccion('sala');
    const antes = await c.evaluarSeguro(`window.__insp.caraMuro(${JSON.stringify(muro)})`);
    chequear(`el muro ${muro} empieza en ${e1[campo]} m`, Math.abs(antes - e1[campo]) < 0.002, r3(antes));
    const r = await c.evaluarSeguro(`(async () => {
      const el = document.getElementById('r-${campo}');
      const ini = window.__renders;
      const t0 = performance.now();
      el.value = ${JSON.stringify(String(e2[campo]))};
      el.dispatchEvent(new Event('input', { bubbles: true }));
      const manejo = performance.now() - t0;
      let frase = null, dibujo = null, inicioDibujo = null;
      while (performance.now() - t0 < 3000 && (frase === null || dibujo === null)) {
        await new Promise((ok) => requestAnimationFrame(ok));
        if (frase === null && document.getElementById('frase-titulo').textContent === ${JSON.stringify(f2.titulo)} && document.getElementById('frase-sub').textContent === ${JSON.stringify(f2.subtitulo)}) frase = performance.now() - t0;
        if (dibujo === null && window.__renders > ini && Math.abs(window.__insp.caraMuro(${JSON.stringify(muro)}) - ${e2[campo]}) < 0.002) { dibujo = window.__ultimoRender - t0; inicioDibujo = window.__inicioRender - t0; }
      }
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return { manejo, frase, dibujo, inicioDibujo, salida: document.getElementById('o-${campo}')?.textContent ?? null };
    })()`);
    info(`tiempos desde el cambio: el manejo ${r.manejo.toFixed(1)} ms; la frase ${r.frase?.toFixed(0)} ms; la sala nueva empieza a dibujarse a los ${r.inicioDibujo?.toFixed(0)} ms y queda en pantalla a los ${r.dibujo?.toFixed(0)} ms (Chrome sin GPU dibuja por software)`);
    // Criterio de esta prueba: 0,1 s, el límite para sentir que el sistema responde al instante
    // (Nielsen, Usability Engineering, 1993, cap. 5). El dibujo por software de Chrome sin GPU no
    // es el de un teléfono: se exige al trabajo de la página (hasta que empieza a dibujar).
    chequear('la frase cambia a la del motor en menos de 0,1 s', r.frase !== null && r.frase <= 100, `${r.frase?.toFixed(0)} ms`);
    chequear('la sala nueva empieza a dibujarse en menos de 0,1 s', r.inicioDibujo !== null && r.inicioDibujo <= 100, `${r.inicioDibujo?.toFixed(0)} ms`);
    chequear(`el muro ${muro} queda en ${e2[campo]} m`, r.dibujo !== null);
    chequear('el número junto al deslizador ya dice la medida nueva', !!r.salida && numero(r.salida) === e2[campo], r.salida);
    await esperarQuieta();
    const g = await guardado();
    chequear('al soltarlo queda guardado', g?.[campo] === e2[campo], `${g?.[campo]}`);
    await seccion('numeros');
    const cf = await cifras();
    const esperadoA = analisisDe(e2).a;
    const sup = `${num(esperadoA.resReverb.superficiePisoM2, 1, 'es')} m²`;
    const vol = `${num(esperadoA.resReverb.volumenM3, 1, 'es')} m³`;
    chequear('Los números: superficie y volumen nuevos, los del motor', cf[es.sala3d.cifraSuperficie] === sup && cf[es.sala3d.cifraVolumen] === vol, `${cf[es.sala3d.cifraSuperficie]} · ${cf[es.sala3d.cifraVolumen]} (esperado ${sup} · ${vol})`);
  }

  // ================= 9. Cada muro con lo suyo =================
  if (corre('9')) {
    punto = '9';
    console.log('\n--- 9. cada muro guarda su material y su elemento ---');
    await abrirSala(E_EJEMPLO);
    await esperarQuieta();
    await seccion('muros');
    const plan = {
      izquierdo: { material: 'hormigon', cubierta: 'cortina', agregar: 'ventana' },
      derecho: { material: 'madera', agregar: 'librero' },
      frontal: { material: 'panelAcustico', agregar: 'televisor' },
      posterior: { material: 'vidrio', agregar: 'puerta' },
      piso: { material: 'porcelanato' },
      techo: { material: 'madera' },
    };
    for (const [sup, p] of Object.entries(plan)) {
      await c.clic(`#cuerpo [data-superficie="${sup}"]`);
      await esperar(350);
      await c.clic(`#cuerpo [data-material="${p.material}"]`);
      await esperar(350);
      if (p.cubierta) {
        await c.clic(`#cuerpo [data-cubierta="${p.cubierta}"]`);
        await esperar(350);
      }
      if (p.agregar) {
        await c.clic(`#cuerpo [data-agregar="${p.agregar}"]`);
        await esperar(450);
      }
    }
    await esperarQuieta();
    await recargar();
    await esperarQuieta();
    const g = await guardado();
    const campoMaterial = { izquierdo: 'muroIzquierdo', derecho: 'muroDerecho', frontal: 'muroFrontal', posterior: 'muroPosterior', piso: 'piso', techo: 'techo' };
    for (const [sup, p] of Object.entries(plan)) chequear(`al recargar, ${sup} conserva su material (${p.material})`, g[campoMaterial[sup]] === p.material, `${g[campoMaterial[sup]]}`);
    chequear('al recargar, el muro izquierdo conserva «Todo el muro»: cortina', g.elementoMuroIzquierdo === 'cortina', `${g.elementoMuroIzquierdo}`);
    for (const m of MUROS) {
      const tipos = elementosDe(g, m).map((x) => x.tipo);
      chequear(`al recargar, el muro ${m} conserva su elemento (${plan[m].agregar}) y sólo ese`, tipos.length === 1 && tipos[0] === plan[m].agregar, tipos.join(', '));
    }
    // El panel muestra lo de cada uno, y la escena pone cada elemento en su muro.
    await seccion('muros');
    for (const [sup, p] of Object.entries(plan)) {
      await c.clic(`#cuerpo [data-superficie="${sup}"]`);
      await esperar(350);
      const pul = await c.evaluarSeguro(`({ material: document.querySelector('#cuerpo [data-material][aria-pressed="true"]')?.dataset.material ?? null, cubierta: document.querySelector('#cuerpo [data-cubierta][aria-pressed="true"]')?.dataset.cubierta ?? null })`);
      chequear(`el panel muestra el material de ${sup}`, pul.material === p.material && (!p.cubierta || pul.cubierta === p.cubierta), JSON.stringify(pul));
    }
    // Cada elemento, con su muro elegido: la cámara gira para mostrarlo (los muros cercanos se
    // ocultan con lo que cuelga de ellos, como pide la especificación).
    const W = g.W;
    const L = g.L;
    const pegado = { izquierdo: (b) => b.min[0] <= 0.06, derecho: (b) => b.max[0] >= W - 0.06, frontal: (b) => b.min[2] <= 0.06, posterior: (b) => b.max[2] >= L - 0.06 };
    for (const el of g.elementos) {
      await c.clic(`#cuerpo [data-superficie="${el.muro}"]`);
      await esperar(350);
      await esperarQuieta();
      const b = (await c.evaluarSeguro('window.__insp.elementos()'))[el.id];
      chequear(`en la sala, con su muro elegido, ${el.tipo} se ve en el muro ${el.muro}`, !!b && pegado[el.muro](b), b ? `x ${r3(b.min[0])}…${r3(b.max[0])}, z ${r3(b.min[2])}…${r3(b.max[2])}` : 'no se ve');
    }
    await c.captura('09-muros-1440');
  }

  // ================= 10. Escribir una medida y recargar =================
  if (corre('10')) {
    punto = '10';
    console.log('\n--- 10. escribir una medida mueve el objeto; recargar conserva todo ---');
    const e0 = alAbrir({ ...E_EJEMPLO, W: 4, L: 5 });
    await abrirSala(e0);
    await esperarQuieta();
    await seccion('medidas');
    const esperado = mobiliarioSinChoques(aMedidaSinAtravesar(e0, 'parlanteIzq', 'izq', 0.9, false, visualDelConfigurador), visualDelConfigurador);
    await escribirCampo('m-parlanteIzq-izq', '0,9');
    await esperarQuieta();
    const g = await guardado();
    chequear('el parlante izquierdo va a 0,9 m (y el derecho en espejo), como en Node', igual(g.posiciones, esperado.posiciones), `${JSON.stringify(g.posiciones)} · esperado ${JSON.stringify(esperado.posiciones)}`);
    const escena = await c.evaluarSeguro(`(() => { const f = window.__insp.cuadro(window.__escena, window.__camara); return { izq: f.slots.parlanteIzq.pos, der: f.slots.parlanteDer.pos }; })()`);
    const vEsp = visualDelConfigurador(esperado);
    const cerca = (p, q) => Math.abs(p[0] - q.x) < 0.002 && Math.abs(p[2] - q.y) < 0.002;
    chequear('en la sala, los parlantes están donde dice la medida', cerca(escena.izq, vEsp.parlanteIzq.posicion) && cerca(escena.der, vEsp.parlanteDer.posicion), `izq (${r3(escena.izq[0])}, ${r3(escena.izq[2])}) der (${r3(escena.der[0])}, ${r3(escena.der[2])})`);
    const fila = await c.evaluarSeguro(`document.getElementById('m-parlanteIzq-izq')?.value ?? null`);
    chequear('la tabla dice la medida escrita', numero(fila) === 0.9, fila);
    const fraseAntes = await frasePantalla();
    await recargar();
    await esperarQuieta();
    const g2 = await guardado();
    chequear('al recargar, el estado es el mismo', igual(g2, g), difiere(g2, g));
    const escena2 = await c.evaluarSeguro(`(() => { const f = window.__insp.cuadro(window.__escena, window.__camara); return { izq: f.slots.parlanteIzq.pos, der: f.slots.parlanteDer.pos }; })()`);
    chequear('al recargar, los parlantes siguen en su lugar', cerca(escena2.izq, vEsp.parlanteIzq.posicion) && cerca(escena2.der, vEsp.parlanteDer.posicion));
    const fraseDespues = await frasePantalla();
    chequear('al recargar, la frase es la misma', igual(fraseAntes, fraseDespues), fraseDespues.titulo);
    await seccion('medidas');
    const fila2 = await c.evaluarSeguro(`document.getElementById('m-parlanteIzq-izq')?.value ?? null`);
    chequear('al recargar, la tabla sigue diciendo 0,9 m', numero(fila2) === 0.9, fila2);
  }

  // ================= 11. El mismo resultado en las dos vistas =================
  if (corre('11')) {
    punto = '11';
    console.log('\n--- 11. el mismo sistema, el mismo resultado en la sala 3D y en la vista simple ---');
    const e11 = alAbrir({ ...E_EJEMPLO, W: 4.2, L: 5, piso: 'maderaLaminado', lvl: 'alto' });
    const { a, s } = analisisDe(e11);
    const f3 = fraseResultado({ spk: true, amp: true }, s.veredicto, 'es');
    const fs = tituloYSubtextoVeredicto(s.veredicto, 'es');
    await abrirSala(e11);
    await esperarQuieta();
    const frase3d = await frasePantalla();
    chequear('sala 3D: la frase es la del motor', frase3d.titulo === f3.titulo && frase3d.subtitulo === f3.subtitulo, frase3d.titulo);
    await seccion('numeros');
    const cf = await cifras();
    const n = es.sala3d;
    const spl3 = numero(cf[n.cifraSpl]);
    const margen3 = numero(cf[n.cifraMargen]);
    const modos3 = (cf[n.cifraModos] ?? '').match(/\d+(?:[.,]\d+)?/g)?.map((x) => Number(x.replace(',', '.'))) ?? [];
    await c.clic('#vista-simple');
    await c.esperarHasta(`!location.pathname.endsWith('sala3d.html') && document.readyState === 'complete' && document.getElementById('s-results')?.classList.contains('active')`, { etiqueta: 'vista simple, Resultado' });
    await esperar(800);
    const simple = await c.evaluarSeguro(`({ titulo: document.getElementById('vd-titulo').textContent, sub: document.getElementById('vd-subtexto').textContent, metricas: Object.fromEntries([...document.querySelectorAll('#res-metricas .res-metrica')].map((m) => [m.querySelector('.res-metrica-et').textContent.trim(), m.querySelector('.res-metrica-valor').textContent.trim()])) })`);
    const t = es.resultado;
    const splS = numero(simple.metricas[t.pcMetricaNivelEtiqueta]);
    const margenS = numero(simple.metricas[t.pcMetricaMargenEtiqueta]);
    const modoS = numero(simple.metricas[t.pcMetricaModoEtiqueta]);
    chequear('vista simple: el veredicto es el del motor', simple.titulo === fs.tituloHtml && simple.sub === fs.subtextoHtml, simple.titulo);
    chequear('el nivel en el asiento es el mismo en las dos y el del motor', spl3 === splS && spl3 === numero(num(s.resPot.splDisponibleDb, 1, 'es')), `3D ${spl3} · simple ${splS} · motor ${s.resPot.splDisponibleDb.toFixed(2)}`);
    chequear('el margen es el mismo en las dos y el del motor', margen3 === margenS && margen3 === numero(num(s.resPot.margenDb, 1, 'es')), `3D ${margen3} · simple ${margenS} · motor ${s.resPot.margenDb.toFixed(2)}`);
    chequear('el primer modo de la vista simple es el más bajo de la sala 3D', modos3.length === 3 && modoS === Math.min(...modos3), `3D ${modos3.join(' · ')} · simple ${modoS}`);
    await c.captura('11-vista-simple-1440');
    // Y de vuelta: «Mover en 3D» (en la pantalla del plano) abre la sala 3D con el mismo resultado.
    await c.evaluarSeguro(`window.ir('sala')`);
    await c.esperarHasta(`!!document.querySelector('#plan svg')`, { etiqueta: 'plano' });
    await esperar(700); // la transición entre pantallas
    await c.clic('#btn-mover-3d');
    await c.esperarHasta(`location.pathname.endsWith('sala3d.html') && document.readyState === 'complete'`, { etiqueta: 'sala 3D desde «Mover en 3D»' });
    await esperarPagina();
    const vuelta = await frasePantalla();
    chequear('de vuelta en la sala 3D, la misma frase', vuelta.titulo === frase3d.titulo && vuelta.subtitulo === frase3d.subtitulo, vuelta.titulo);
    void a;
  }

  // ================= 12. Los sistemas de antes =================
  if (corre('12')) {
    punto = '12';
    console.log('\n--- 12. un sistema guardado con el sitio de antes (versión 1) ---');
    // El formato que guarda hoy el sitio publicado (`master`): versión 1, sin nada de la sala 3D.
    const v1 = {
      version: 1,
      sistemas: [
        {
          id: 'sistema-de-antes',
          nombre: 'Living de antes',
          guardadoEn: Date.now() - 86400000,
          config: { spk: SPK.id, amp: AMP.id, streamer: delMes.streamerId ?? null, dac: delMes.dacId ?? null, W: 3.8, L: 4.6, H: 2.5, lvl: 'alto', genero: 'jazzvocal', muroFrontal: 'yesoCarton', muroPosterior: 'madera', muroIzquierdo: 'hormigon', muroDerecho: 'yesoCarton', piso: 'maderaLaminado', techo: 'yesoCarton' },
        },
      ],
    };
    const texto = JSON.stringify(v1);
    const leidos = leerSistemas({ getItem: (k) => (k === CLAVE_ALMACEN ? texto : null), setItem() {} });
    chequear('Node lee el sistema de la versión 1', leidos.length === 1, `${leidos.length}`);
    const esperado = configuradorDesdeConfig(leidos[0].config, existe);
    const esperadoAbierto = mobiliarioSinChoques(esperado, visualDelConfigurador);
    await c.navegar(`${BASE}/sala3d.html`);
    await c.evaluarSeguro(`localStorage.setItem(${JSON.stringify(CLAVE_ALMACEN)}, ${JSON.stringify(texto)}); localStorage.removeItem(${JSON.stringify(CLAVE_CONFIGURADOR)}); localStorage.setItem('cadena.idioma', 'es'); true`);
    await c.send('Page.navigate', { url: `${BASE}/#sistemas` });
    await c.esperarHasta(`!!document.querySelector('[data-sis-abrir="sistema-de-antes"]')`, { etiqueta: 'tarjeta del sistema de antes' });
    await esperar(500);
    const tarjeta = await c.evaluarSeguro(`document.querySelector('[data-sis-abrir="sistema-de-antes"]').closest('.sis-tarjeta')?.textContent.replace(/\\s+/g, ' ').trim().slice(0, 120)`);
    chequear('Mis sistemas muestra la tarjeta', /Living de antes/.test(tarjeta ?? ''), tarjeta);
    await c.captura('12-mis-sistemas-1440');
    await c.clic('[data-sis-abrir="sistema-de-antes"]');
    await c.esperarHasta(`location.pathname.endsWith('sala3d.html') && document.readyState === 'complete'`, { etiqueta: 'sala 3D con el sistema' });
    await esperarPagina();
    await esperarQuieta();
    const g = await guardado();
    chequear('«Abrir» lleva a la sala 3D con ese sistema (lo que calcula Node)', igual(g, esperadoAbierto) || igual(g, esperado), difiere(g, esperadoAbierto));
    const fe = fraseEsperada(esperadoAbierto);
    const fp = await frasePantalla();
    chequear('la frase es la del motor', fp.titulo === fe.titulo && fp.subtitulo === fe.subtitulo, fp.titulo);
    await c.captura('12-abierto-en-3d-1440');
    await c.send('Page.navigate', { url: `${BASE}/#sistemas` });
    await c.esperarHasta(`!!document.querySelector('[data-sis-simple="sistema-de-antes"]')`, { etiqueta: 'tarjeta, otra vez' });
    await esperar(400);
    await c.clic('[data-sis-simple="sistema-de-antes"]');
    await c.esperarHasta(`document.getElementById('s-results')?.classList.contains('active')`, { etiqueta: 'vista simple, Resultado' });
    await esperar(600);
    const titulo = await c.evaluarSeguro(`document.getElementById('vd-titulo').textContent`);
    const r = analisisDe(esperadoAbierto);
    chequear('«Vista simple» lo abre con el veredicto del motor', titulo === tituloYSubtextoVeredicto(r.s.veredicto, 'es').tituloHtml, titulo);
    const lista = await c.evaluarSeguro(`localStorage.getItem(${JSON.stringify(CLAVE_ALMACEN)})`);
    chequear('abrirlo no reescribe la lista guardada (el sitio de antes la sigue leyendo)', lista === texto);
  }

  // ================= 13. Español e inglés completos =================
  if (corre('13')) {
    punto = '13';
    console.log('\n--- 13. español e inglés completos ---');
    /** Las hojas de texto de un diccionario (las funciones redactan con números: van aparte). */
    function hojas(o, pre = '', out = new Map()) {
      for (const [k, v] of Object.entries(o)) {
        const p = pre ? `${pre}.${k}` : k;
        if (typeof v === 'string') out.set(p, v);
        else if (v && typeof v === 'object') hojas(v, p, out);
      }
      return out;
    }
    const limpiar = (s) => s.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
    const H = { es: hojas(es), en: hojas(en) };
    /** Frases de `otro` que no deben verse en una página en `propio`. */
    function ajenas(otro, propio) {
      const propias = [...H[propio].values()].map(limpiar);
      const r = [];
      for (const [p, v] of H[otro]) {
        const x = limpiar(v);
        if (x.length < 12 || !/[a-záéíóúñ]{4}/i.test(x)) continue;
        if (limpiar(H[propio].get(p) ?? '') === x) continue;
        if (propias.some((y) => y.includes(x))) continue;
        r.push({ p, x });
      }
      return r;
    }
    const AJENAS = { es: ajenas('en', 'es'), en: ajenas('es', 'en') };
    info(`frases comparadas: ${AJENAS.es.length} del inglés y ${AJENAS.en.length} del español`);
    const textoPagina = () =>
      c.evaluarSeguro(`(() => {
        document.querySelectorAll('details').forEach((d) => (d.open = true));
        const vis = (el) => el.getClientRects().length > 0;
        const attrs = [];
        for (const el of document.querySelectorAll('*')) { if (!vis(el)) continue; for (const a of ['aria-label', 'title', 'placeholder', 'alt', 'aria-valuetext', 'aria-description']) { const v = el.getAttribute(a); if (v) attrs.push(v); } }
        return { lang: document.documentElement.lang, texto: [document.title, document.body.innerText, ...attrs].join('\\n').replace(/\\s+/g, ' ') };
      })()`);
    async function revisarPagina(idioma, nombre) {
      const { lang, texto } = await textoPagina();
      const halladas = AJENAS[idioma].filter(({ x }) => texto.includes(x));
      chequear(`${idioma.toUpperCase()} ${nombre}: ningún texto del otro idioma`, halladas.length === 0, halladas.slice(0, 4).map(({ p, x }) => `${p}: «${x.slice(0, 50)}»`).join(' | '));
      const raros = texto.match(/\bundefined\b|\bNaN\b|\[object Object\]|\bsala3d\.[a-zA-Z]+/g) ?? [];
      chequear(`${idioma.toUpperCase()} ${nombre}: sin textos rotos (undefined, NaN, claves)`, raros.length === 0, raros.slice(0, 4).join(' | '));
      // El sitio declara «es-CL» (como el formato de números, `formato/numeros.ts`): vale el idioma, no la región.
      chequear(`${idioma.toUpperCase()} ${nombre}: la página declara su idioma`, String(lang).split('-')[0] === idioma, lang);
    }
    for (const idioma of ['es', 'en']) {
      await abrirSala(E_COMPLETO, idioma);
      await esperarQuieta();
      for (const s of SECCIONES_PANEL) {
        await seccion(s);
        if (s === 'sonido') {
          await c.clic('#cuerpo [data-tog="graves"]');
          await esperar(600);
        }
        await revisarPagina(idioma, `sala 3D, ${s}`);
      }
      await c.clic('#btn-guardar-sistema');
      await c.esperarHasta(`!!document.querySelector('#dlg-sistema[open]')`, { etiqueta: 'cuadro Guardar' });
      await esperar(300);
      await revisarPagina(idioma, 'cuadro Guardar');
      await tecla('Escape', { vk: 27 });
      await esperar(300);
      await c.clic('#vista-simple');
      await c.esperarHasta(`document.getElementById('s-results')?.classList.contains('active')`, { etiqueta: 'vista simple, Resultado' });
      await esperar(800);
      await revisarPagina(idioma, 'vista simple, Resultado');
      for (const [nombre, url] of [
        ['portada', `${BASE}/`],
        ['Mis sistemas', `${BASE}/#sistemas`],
      ]) {
        await c.send('Page.navigate', { url });
        await c.esperarHasta(`document.readyState === 'complete' && !location.pathname.endsWith('sala3d.html')`, { etiqueta: nombre });
        await esperar(1200);
        await revisarPagina(idioma, nombre);
      }
    }
  }

  // ================= 14. Pruebas automáticas =================
  if (corre('14')) {
    punto = '14';
    console.log('\n--- 14. pruebas automáticas de cálculos, límites y sistemas antiguos ---');
    const dir = (d) => readdirSync(join(RAIZ, d)).filter((f) => f.endsWith('.test.ts')).map((f) => `${d}/${f}`);
    const grupos = {
      'cálculos (motor, análisis compartido, Ver el sonido, Los números)': [...dir('packages/engine/src'), 'apps/web/src/vista/analisis.test.ts', 'apps/web/src/sala3d/panelSonido.test.ts', 'apps/web/src/sala3d/panelNumeros.test.ts'],
      'límites de la sala y choques': ['estadoConfigurador', 'huellas', 'colisiones', 'medidas', 'geometriaSala3d', 'elementosMuro', 'tamanos'].map((x) => `apps/web/src/sala3d/${x}.test.ts`),
      'conversión de sistemas antiguos': ['apps/web/src/datos/sistemasGuardados.test.ts', 'apps/web/src/sala3d/sistemasSala3d.test.ts'],
    };
    for (const [nombre, archivos] of Object.entries(grupos)) {
      const hay = archivos.filter((f) => existsSync(join(RAIZ, f)));
      const faltan = archivos.filter((f) => !existsSync(join(RAIZ, f)));
      if (faltan.length) info(`${nombre}: no existen ${faltan.join(', ')}`);
      const r = spawnSync(process.execPath, ['--test', ...hay], { cwd: RAIZ, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
      const salida = `${r.stdout}\n${r.stderr}`;
      const dato = (k) => Number(new RegExp(`ℹ ${k} (\\d+)`).exec(salida)?.[1] ?? NaN);
      chequear(`${nombre}: ${hay.length} archivos, ${dato('tests')} pruebas, todas pasan`, r.status === 0 && dato('fail') === 0 && dato('pass') > 0, `pass ${dato('pass')} · fail ${dato('fail')}`);
    }
    const v1 = readFileSync(join(RAIZ, 'apps/web/src/datos/sistemasGuardados.test.ts'), 'utf8');
    chequear('hay pruebas que leen un sistema de la versión 1', /version:\s*1\b/.test(v1) && /v1/.test(v1));
  }

  // ================= Rendimiento =================
  if (corre('rendimiento')) {
    punto = 'rendimiento';
    console.log('\n--- rendimiento ---');
    await viewport(1440, 900, false);
    // El motor 3D no se carga en la portada.
    await c.send('Page.navigate', { url: `${BASE}/` });
    await c.esperarHasta(`document.readyState === 'complete' && !location.pathname.endsWith('sala3d.html')`, { etiqueta: 'portada' });
    await esperar(1500);
    const portada = await c.evaluarSeguro(`({ recursos: performance.getEntriesByType('resource').map((r) => r.name).filter((n) => /three|sala3d-|sala-/i.test(n)), renderer: !!window.__renderer, three: document.documentElement.outerHTML.includes('THREE.') })`);
    chequear('la portada no carga el motor 3D', portada.recursos.length === 0 && !portada.renderer && !portada.three, JSON.stringify(portada));
    // Sin ciclo permanente: en reposo no se pide ningún cuadro.
    await abrirSala(E_EJEMPLO);
    await esperarQuieta();
    const raf0 = await c.evaluarSeguro('window.__raf');
    const ren0 = await c.evaluarSeguro('window.__renders');
    await esperar(2500);
    const raf1 = await c.evaluarSeguro('window.__raf');
    const ren1 = await c.evaluarSeguro('window.__renders');
    chequear('en reposo no se dibuja (2,5 s sin cuadros)', raf1 === raf0 && ren1 === ren0, `cuadros pedidos ${raf1 - raf0}, dibujados ${ren1 - ren0}`);
    // Memoria: dos vueltas iguales de cambios de sala dejan la misma cantidad de geometrías y texturas.
    await seccion('sala');
    const memoria = () => c.evaluarSeguro(`({ geometrias: window.__renderer.info.memory.geometries, texturas: window.__renderer.info.memory.textures, programas: window.__renderer.info.programs?.length ?? null })`);
    const vuelta = async () => {
      for (const valor of [5, 3.2, 6, E_EJEMPLO.W]) {
        await c.evaluarSeguro(`(() => { const r = document.getElementById('r-W'); r.value = ${JSON.stringify(String(valor))}; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
        await esperarQuieta();
      }
      await seccion('sonido');
      await c.clic('#cuerpo [data-tog="graves"]');
      await esperarQuieta();
      await c.clic('#cuerpo [data-tog="graves"]');
      await esperarQuieta();
      await seccion('sala');
      await esperarQuieta();
    };
    const m0 = await memoria();
    await vuelta();
    const m1 = await memoria();
    await vuelta();
    const m2 = await memoria();
    info(`memoria del renderer: al abrir ${JSON.stringify(m0)}, tras una vuelta ${JSON.stringify(m1)}, tras dos ${JSON.stringify(m2)}`);
    chequear('liberar al reemplazar: la segunda vuelta no deja geometrías ni texturas de más', m2.geometrias === m1.geometrias && m2.texturas === m1.texturas, `${JSON.stringify(m1)} → ${JSON.stringify(m2)}`);
    // Densidad de píxeles máxima de 2, en un teléfono de densidad 3.
    await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
    await abrirSala(E_EJEMPLO);
    const dpr = await c.evaluarSeguro(`({ dispositivo: devicePixelRatio, renderer: window.__renderer.getPixelRatio(), ancho: document.getElementById('sala3d-canvas').width, css: document.getElementById('sala3d-canvas').clientWidth })`);
    chequear('densidad de píxeles máxima de 2 (teléfono de densidad 3)', dpr.dispositivo === 3 && dpr.renderer === 2 && dpr.ancho <= 2 * dpr.css + 1, JSON.stringify(dpr));
    await viewport(1440, 900, false);

    // ---- Sin fluidez (ADR-023): sin sombras y, si sigue lenta, el aviso con la vista simple ----
    // Este Chrome sin tarjeta gráfica tarda unos 100 ms por cuadro a 1440 px: un equipo lento de
    // verdad. Todas las pruebas abren con la fluidez fija (cdp.mjs); desde aquí se mide (es lo último
    // de la lista: lo que corra después ya no la tiene fija).
    await c.permitirFluidez();
    const claveF = JSON.stringify(CLAVE_FLUIDEZ);
    const AVISO_VISIBLE = `!document.getElementById('aviso-fluidez').hidden`;
    const estadoFluidez = () =>
      c.evaluarSeguro(`(() => {
        let luces = 0;
        window.__escena?.traverse((n) => { if (n.isLight && n.castShadow) luces++; });
        return { guardado: sessionStorage.getItem(${claveF}), mapa: window.__renderer.shadowMap.enabled, luces, llamadas: window.__renderer.info.render.calls, aviso: ${AVISO_VISIBLE}, anuncio: document.getElementById('fluidez-anuncio').textContent };
      })()`);
    /** Gira la vista con las flechas (cada una empieza una animación de la órbita), ida y vuelta para no
     * alejar la cámara, hasta que `hasta` se cumpla o pasen `ms`. Devuelve cuánto se dibujó. */
    async function girar({ ms, hasta }) {
      await c.evaluarSeguro(`document.getElementById('sala3d-canvas').focus({ preventScroll: true }); true`);
      const r0 = await c.evaluarSeguro('window.__renders');
      const t0 = Date.now();
      let i = 0;
      let logrado = false;
      while (Date.now() - t0 < ms) {
        const izquierda = i++ % 8 < 4;
        await tecla(izquierda ? 'ArrowLeft' : 'ArrowRight', { vk: izquierda ? 37 : 39 });
        await esperar(200);
        if (await c.evaluarSeguro(hasta)) {
          logrado = true;
          break;
        }
      }
      const cuadros = (await c.evaluarSeguro('window.__renders')) - r0;
      const segundos = (Date.now() - t0) / 1000;
      return { logrado, cuadros, segundos, texto: `${cuadros} cuadros en ${segundos.toFixed(1)} s, unos ${cuadros ? Math.round((1000 * segundos) / cuadros) : '?'} ms por cuadro` };
    }
    /** Lo que estaría mal del aviso a la vista: tapa la barra o la frase, se sale, texto cortado,
     * botones de menos de 44 px o desplazamiento lateral de la página. */
    const problemasAviso = () =>
      c.evaluarSeguro(`(() => {
        const p = [];
        const a = document.getElementById('aviso-fluidez');
        const ra = a.getBoundingClientRect();
        const rv = document.getElementById('vista').getBoundingClientRect();
        if (ra.left < rv.left - 0.5 || ra.right > rv.right + 0.5 || ra.top < rv.top - 0.5 || ra.bottom > rv.bottom + 0.5) p.push('se sale de la sala');
        const cruza = (r) => r.width > 0 && r.height > 0 && r.left < ra.right && r.right > ra.left && r.top < ra.bottom && r.bottom > ra.top;
        for (const el of document.querySelectorAll('#top a, #top button, #tools button')) if (cruza(el.getBoundingClientRect())) p.push('tapa ' + (el.id || el.className));
        for (const id of ['frase-titulo', 'frase-sub']) {
          const r = document.createRange();
          r.selectNodeContents(document.getElementById(id));
          if ([...r.getClientRects()].some(cruza)) p.push('tapa el texto de #' + id);
        }
        for (const el of a.querySelectorAll('p, a, button')) if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) p.push('texto cortado en ' + el.tagName);
        for (const el of a.querySelectorAll('a, button')) {
          const r = el.getBoundingClientRect();
          if (r.height < 44 || r.width < 44) p.push(el.tagName + ' de ' + Math.round(r.width) + '×' + Math.round(r.height) + ' px');
        }
        if (document.documentElement.scrollWidth > innerWidth) p.push('desplazamiento lateral');
        return p;
      })()`);
    const densidad = (d) => c.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: d, mobile: false });

    await abrirSala(E_EJEMPLO);
    await esperarQuieta();
    const f0 = await estadoFluidez();
    chequear('al abrir, con sombras, sin nada guardado y sin aviso', f0.guardado === null && f0.mapa && f0.luces === 1 && !f0.aviso, JSON.stringify(f0));
    const g1 = await girar({ ms: 60000, hasta: `sessionStorage.getItem(${claveF}) === ${JSON.stringify(GUARDADO_SIN_SOMBRAS)}` });
    info(`girando a 1440 px con sombras: ${g1.texto} (el límite es ${CUADRO_LARGO_MS} ms)`);
    await esperar(800); // al menos un cuadro dibujado sin sombras
    const f1 = await estadoFluidez();
    chequear(`lenta (más de ${CUADRO_LARGO_MS} ms por cuadro): se apagan las sombras de la luz principal`, g1.logrado && !f1.mapa && f1.luces === 0, JSON.stringify(f1));
    chequear('sin sombras, cada cuadro hace menos llamadas de dibujo', f1.llamadas < f0.llamadas, `${f0.llamadas} → ${f1.llamadas}`);
    chequear('apagar las sombras no muestra ni anuncia nada', !f1.aviso && f1.anuncio === '', JSON.stringify(f1));
    chequear(`se apagan después de unos ${VENTANA_CUADROS} cuadros seguidos, no de uno`, g1.cuadros >= VENTANA_CUADROS, g1.texto);
    await c.captura('rendimiento-sin-sombras-1440');
    let g2 = await girar({ ms: 45000, hasta: AVISO_VISIBLE });
    info(`girando a 1440 px sin sombras: ${g2.texto}`);
    if (!g2.logrado) {
      // Sin sombras ya es fluida a densidad 1 (y no ofrece nada, bien hecho): a densidad 2 se dibujan
      // cuatro veces los píxeles, así se prueba el segundo paso.
      await densidad(2);
      await recargar();
      await esperarQuieta();
      const fr = await estadoFluidez();
      chequear('al recargar con las sombras ya apagadas, abre sin ellas y sigue midiendo', !fr.mapa && fr.luces === 0 && !fr.aviso && fr.guardado === GUARDADO_SIN_SOMBRAS, JSON.stringify(fr));
      g2 = await girar({ ms: 60000, hasta: AVISO_VISIBLE });
      info(`girando a 1440 px y densidad 2, sin sombras: ${g2.texto}`);
    }
    const av = await c.evaluarSeguro(`(() => { const a = document.getElementById('aviso-fluidez'); const enlace = a.querySelector('a'); return { texto: a.querySelector('p').textContent.trim(), enlace: enlace.textContent.trim(), href: enlace.getAttribute('href'), boton: document.getElementById('btn-seguir-3d').textContent.trim(), anuncio: document.getElementById('fluidez-anuncio').textContent, guardado: sessionStorage.getItem(${claveF}) }; })()`);
    chequear('sigue lenta sin sombras: aparece el aviso sobre la sala', g2.logrado, g2.texto);
    chequear('el aviso dice qué pasa y ofrece «Vista simple» y «Seguir en 3D»', av.texto === es.sala3d.fluidezAviso && av.enlace === es.sala3d.vistaSimple && av.href === './#vista-simple' && av.boton === es.sala3d.fluidezSeguir, JSON.stringify(av));
    chequear('el aviso se anuncia a los lectores de pantalla', av.anuncio === es.sala3d.fluidezAviso, av.anuncio);
    chequear('lo ofrecido sin respuesta queda como «sin sombras» en la pestaña', av.guardado === GUARDADO_SIN_SOMBRAS, String(av.guardado));
    await densidad(1);
    await esperar(800);
    const p1440 = await problemasAviso();
    chequear('a 1440 px el aviso no tapa la barra ni la frase, cabe y sus botones miden 44 px', p1440.length === 0, p1440.join(' · '));
    await c.captura('rendimiento-aviso-1440');
    for (const [ancho, alto] of [
      [390, 844],
      [360, 740],
    ]) {
      await viewport(ancho, alto, true);
      await esperar(800);
      const pr = await problemasAviso();
      chequear(`a ${ancho} px el aviso no tapa la barra ni la frase, cabe y sus botones miden 44 px`, pr.length === 0, pr.join(' · '));
      await c.captura(`rendimiento-aviso-${ancho}`);
    }
    await c.clic('#otro-idioma');
    await esperar(600);
    const avEn = await c.evaluarSeguro(`({ texto: document.querySelector('#aviso-fluidez p').textContent.trim(), enlace: document.querySelector('#aviso-fluidez a').textContent.trim(), boton: document.getElementById('btn-seguir-3d').textContent.trim(), anuncio: document.getElementById('fluidez-anuncio').textContent })`);
    chequear('en inglés, el aviso entero (y lo ya anunciado se borra)', avEn.texto === en.sala3d.fluidezAviso && avEn.enlace === en.sala3d.vistaSimple && avEn.boton === en.sala3d.fluidezSeguir && avEn.anuncio === '', JSON.stringify(avEn));
    const pEn = await problemasAviso();
    chequear('en inglés a 360 px, el aviso cabe y no tapa nada', pEn.length === 0, pEn.join(' · '));
    await c.captura('rendimiento-aviso-360-en');
    await c.clic('#otro-idioma');
    await esperar(600);
    await viewport(1440, 900, false);
    await esperar(800);
    await c.clic('#btn-seguir-3d');
    await esperar(500);
    const f3 = await estadoFluidez();
    const foco = await c.evaluarSeguro('document.activeElement?.id ?? null');
    chequear('«Seguir en 3D» quita el aviso, deja las sombras apagadas y lo guarda en la pestaña', !f3.aviso && !f3.mapa && f3.luces === 0 && f3.guardado === GUARDADO_SEGUIR_EN_3D, JSON.stringify(f3));
    chequear('después de «Seguir en 3D», el foco queda en la sala', foco === 'sala3d-canvas', String(foco));
    const g3 = await girar({ ms: 6000, hasta: AVISO_VISIBLE });
    chequear('elegido «Seguir en 3D», no vuelve a preguntar en la visita', !g3.logrado, g3.texto);
    await recargar();
    await esperarQuieta();
    const f4 = await estadoFluidez();
    chequear('al recargar, sigue sin sombras y sin aviso', !f4.aviso && !f4.mapa && f4.luces === 0 && f4.guardado === GUARDADO_SEGUIR_EN_3D, JSON.stringify(f4));
    // «Vista simple» del aviso lleva el sistema a la vista simple, como la del pie (ADR-021). Siempre a
    // densidad 2 (cuatro veces los píxeles): a densidad 1 y sin sombras, este Chrome dibujó de 45 a
    // 78 ms por cuadro en la misma prueba según la carga (2026-12-28), a veces bajo el límite.
    await c.evaluarSeguro(`sessionStorage.setItem(${claveF}, ${JSON.stringify(GUARDADO_SIN_SOMBRAS)}); true`);
    await densidad(2);
    await recargar();
    await esperarQuieta();
    const f7 = await estadoFluidez();
    chequear('al recargar con las sombras ya apagadas, abre sin ellas, sin aviso y sigue midiendo', !f7.mapa && f7.luces === 0 && !f7.aviso && f7.guardado === GUARDADO_SIN_SOMBRAS, JSON.stringify(f7));
    const g4 = await girar({ ms: 60000, hasta: AVISO_VISIBLE });
    info(`girando a 1440 px y densidad 2, sin sombras, después de recargar: ${g4.texto}`);
    chequear('con las sombras ya apagadas al recargar, vuelve a medir y vuelve a ofrecer', g4.logrado, g4.texto);
    await densidad(1);
    await esperar(800);
    await c.clic('#aviso-fluidez a');
    await c.esperarHasta(`!location.pathname.endsWith('sala3d.html') && document.readyState === 'complete' && document.getElementById('s-results')?.classList.contains('active')`, { etiqueta: 'vista simple desde el aviso' });
    await esperar(800);
    const tituloSimple = await c.evaluarSeguro(`document.getElementById('vd-titulo').textContent`);
    const esperadoSimple = tituloYSubtextoVeredicto(analisisDe(alAbrir(E_EJEMPLO)).s.veredicto, 'es').tituloHtml;
    chequear('«Vista simple» del aviso abre el mismo sistema, en el Resultado', tituloSimple === esperadoSimple, `${tituloSimple} · esperado ${esperadoSimple}`);
    // Un equipo fluido: el reloj de los cuadros, fijo en 16,7 ms (60 por segundo). Este Chrome no sirve
    // de equipo fluido: según la carga del computador dibuja de 17 a 100 ms por cuadro, también a
    // 390 px (medido 2026-12-28, la misma página y las mismas flechas en minutos distintos).
    const { identifier: relojFluido } = await c.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `(() => { const raf = window.requestAnimationFrame.bind(window); let t = 0; window.requestAnimationFrame = (f) => raf(() => { t = t ? t + 1000 / 60 : performance.now(); f(t); }); })();`,
    });
    await viewport(390, 844, true);
    await abrirSala(E_EJEMPLO);
    await esperarQuieta();
    const g5 = await girar({ ms: 8000, hasta: `sessionStorage.getItem(${claveF}) !== null || ${AVISO_VISIBLE}` });
    const f5 = await estadoFluidez();
    info(`girando a 390 px con los cuadros a 16,7 ms: ${g5.texto} (en tiempo real)`);
    chequear('fluida (cuadros de 16,7 ms): ni sombras apagadas, ni aviso, ni nada guardado', !g5.logrado && g5.cuadros >= 2 * VENTANA_CUADROS && f5.mapa && f5.luces === 1 && !f5.aviso && f5.guardado === null, `${g5.texto} · ${JSON.stringify(f5)}`);
    await c.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: relojFluido });
    // La fluidez fija de las demás pruebas: lenta, pero nada cambia.
    await c.send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__cadenaFluidezFija = true;' });
    await viewport(1440, 900, false);
    await abrirSala(E_EJEMPLO);
    await esperarQuieta();
    const g6 = await girar({ ms: 6000, hasta: `sessionStorage.getItem(${claveF}) !== null || ${AVISO_VISIBLE}` });
    const f6 = await estadoFluidez();
    chequear('con la fluidez fija (las demás pruebas en Chrome), nada cambia aunque dibuje lento', !g6.logrado && f6.mapa && f6.luces === 1 && !f6.aviso, `${g6.texto} · ${JSON.stringify(f6)}`);
  }
} catch (e) {
  punto = punto || '?';
  chequear('la prueba corrió hasta el final', false, e.stack ?? String(e));
} finally {
  const consola = c.consola.filter((l) => !/X4122|_vercel\/insights|favicon\.ico/.test(l));
  punto = 'consola';
  chequear('consola sin errores ni avisos', consola.length === 0, consola.slice(0, 5).join(' | '));
  console.log('\n=== Lista de aceptación (sala3d-especificacion.md, Etapa 1) ===');
  let fallas = 0;
  for (const p of PUNTOS) {
    const r = resultados.get(p);
    if (!r) continue;
    fallas += r.falla;
    const estado = r.falla ? 'FALLA' : r.revisar.length ? 'MIRAR' : r.pendiente.length ? 'FALTA' : 'OK';
    console.log(`${p.padStart(2)} ${estado.padEnd(5)} ${LISTA[p]} (${r.ok} OK, ${r.falla} fallas${r.revisar.length ? ', ' + r.revisar.length + ' para mirar' : ''}${r.pendiente.length ? ', ' + r.pendiente.length + ' sin hacer' : ''})`);
  }
  const rc = resultados.get('consola');
  if (rc) fallas += rc.falla;
  console.log(`FALLAS: ${fallas}`);
  console.log(`capturas: ${SALIDA}`);
  c.cerrar();
  srv.close();
  process.exit(fallas ? 1 : 0);
}
