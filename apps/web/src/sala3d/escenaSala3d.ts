/**
 * Construye la escena Three.js a partir de una `DisposicionVisualSala3d`
 * (ver `geometriaSala3d.ts`, puro) — único archivo de `sala3d/` que importa
 * `three`, mismo principio que `ar/escenaThree.ts` para AR. A diferencia de
 * AR (wireframe honesto, sin fingir opacidad: se superpone a una cámara
 * real), esta escena es fotorrealista a propósito — el dueño ya eligió ese
 * estilo (sala3d-especificacion.md): no hay cámara real que esta geometría
 * pueda contradecir.
 *
 * Formas genéricas por categoría, nunca réplicas de un modelo real ni datos
 * físicos (spec, "Equipos en 3D") — tamaños y colores son ilustrativos. El
 * tamaño del parlante reusa a propósito los mismos valores que ya declara
 * `vista/plano.ts` (duplicados, no extraídos a un helper compartido — mismo
 * criterio chico que ya aplica `ar/geometriaAr.ts` con su propia lista
 * duplicada de `plano.ts`).
 *
 * Reconstrucción completa en cada cambio de sala/equipo (`construirEscenaSala3d`
 * + `dispose()` de la anterior) — pero durante un arrastre (parlante izq/der,
 * asiento, rack, mesa) se usa en cambio `moverEquipos` en cada pointermove,
 * que sólo toca `.position`/`.rotation` de los objetos ya construidos, sin
 * tocar geometría/material/textura: una reconstrucción completa 60+ veces
 * por segundo sería demasiado cara (ver `posicionarMovibles`/`RefsMovibles`
 * más abajo). La reconstrucción completa corre una sola vez, al soltar.
 */
import * as THREE from 'three';
import type { DisposicionVisualSala3d, MuroDescriptor, LimitesSala } from './geometriaSala3d.ts';
import type { MaterialMuro, MaterialPiso } from '../../../../packages/engine/src/reverberacion.ts';
import type { FormaParlante, FormaAmplificador, FormaFuente } from '../../../../packages/data/src/forma.ts';
import type { AsientoTipo } from '../estado.ts';

/** Mismo dorado que ya declara `ar/escenaThree.ts` para geometría/reflexiones
 * — deliberadamente distinto del acento de interfaz `#c9a26d` (CLAUDE.md).
 * Silueta de un cupo de equipo sin elegir ("Lugar vacío", spec). */
const COLOR_FANTASMA = 0xc7ad7c;
const OPACIDAD_FANTASMA = 0.5;

/** Tamaño ilustrativo del parlante de atril — mismos valores que
 * `ANCHO_PARLANTE_M`/`PROFUNDIDAD_PARLANTE_M`/`ALTO_PARLANTE_M` en
 * `vista/plano.ts` (duplicado a propósito, ver cabecera del archivo). */
const PARLANTE_ATRIL_ANCHO_M = 0.2;
const PARLANTE_ATRIL_PROFUNDIDAD_M = 0.25;
const PARLANTE_ATRIL_ALTO_M = 0.34;
const PARLANTE_COLUMNA_ANCHO_M = 0.24;
const PARLANTE_COLUMNA_PROFUNDIDAD_M = 0.32;
const PARLANTE_COLUMNA_ALTO_M = 1.0;
/** Altura del mueble cuando `apoyoParlantes==='mueble'` — el parlante de
 * atril se planta encima en vez de sobre un pie propio. Ilustrativo. */
const ALTO_MUEBLE_M = 0.45;

const AMPLI_ANCHO_M = 0.42;
const AMPLI_PROFUNDIDAD_M = 0.33;
const AMPLI_ALTO_TUBOS_M = 0.16;
const AMPLI_ALTO_SOLIDO_M = 0.13;
const FUENTE_ANCHO_M = 0.42;
const FUENTE_ANCHO_COMPACTO_M = 0.22;
const FUENTE_PROFUNDIDAD_M = 0.28;
const FUENTE_ALTO_M = 0.07;

/** Mesa genérica ("comedor", spec) — mobiliario, nunca dato de producto. */
const MESA_ANCHO_M = 1.2;
const MESA_PROFUNDIDAD_M = 0.7;
const MESA_ALTO_M = 0.75;
const MESA_TAPA_GROSOR_M = 0.04;
const MESA_PATA_LADO_M = 0.05;

function srgb(hex: number): THREE.Color {
  return new THREE.Color(hex).convertSRGBToLinear();
}

function caja(anchoM: number, altoM: number, profundidadM: number, material: THREE.Material): THREE.Mesh {
  const malla = new THREE.Mesh(new THREE.BoxGeometry(anchoM, altoM, profundidadM), material);
  malla.castShadow = true;
  malla.receiveShadow = true;
  return malla;
}

function fantasma(anchoM: number, altoM: number, profundidadM: number): THREE.Object3D {
  const grupo = new THREE.Group();
  const bordes = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(anchoM, altoM, profundidadM)),
    new THREE.LineBasicMaterial({ color: srgb(COLOR_FANTASMA), transparent: true, opacity: OPACIDAD_FANTASMA })
  );
  grupo.add(bordes);
  return grupo;
}

// ---------------------------------------------------------------------
// Texturas procedurales por material — canvas 2D, sin assets externos
// (misma técnica que usaba sala3d-prototipo.html, reescrita para los
// materiales reales del motor: MaterialMuro/MaterialPiso, no la lista
// inventada del prototipo).
// ---------------------------------------------------------------------

const TAMANO_CANVAS_TEXTURA = 256;

function lienzo(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = TAMANO_CANVAS_TEXTURA;
  const ctx = canvas.getContext('2d')!;
  return { canvas, ctx };
}

function moteado(ctx: CanvasRenderingContext2D, n: number, alfa: number): void {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = i % 2 === 0 ? `rgba(255,255,255,${alfa})` : `rgba(0,0,0,${alfa})`;
    const z = 1 + Math.random() * 3;
    ctx.fillRect(Math.random() * TAMANO_CANVAS_TEXTURA, Math.random() * TAMANO_CANVAS_TEXTURA, z, z);
  }
}

function texturaDesde(pintar: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const { canvas, ctx } = lienzo();
  pintar(ctx);
  const textura = new THREE.CanvasTexture(canvas);
  textura.wrapS = textura.wrapT = THREE.RepeatWrapping;
  textura.colorSpace = THREE.SRGBColorSpace;
  textura.anisotropy = 4;
  return textura;
}

const PINTORES_MURO: Record<Exclude<MaterialMuro, 'vacio'>, (ctx: CanvasRenderingContext2D) => void> = {
  hormigon: (ctx) => {
    ctx.fillStyle = '#76777a';
    ctx.fillRect(0, 0, TAMANO_CANVAS_TEXTURA, TAMANO_CANVAS_TEXTURA);
    moteado(ctx, 900, 0.05);
  },
  vidrio: (ctx) => {
    ctx.fillStyle = '#6f8ea0';
    ctx.fillRect(0, 0, TAMANO_CANVAS_TEXTURA, TAMANO_CANVAS_TEXTURA);
  },
  madera: (ctx) => {
    for (let i = 0; i < 8; i++) {
      const franja = TAMANO_CANVAS_TEXTURA / 8;
      ctx.fillStyle = `hsl(27 32% ${30 + ((i * 7) % 5) * 2}%)`;
      ctx.fillRect(i * franja, 0, franja - 2, TAMANO_CANVAS_TEXTURA);
    }
  },
  yesoCarton: (ctx) => {
    ctx.fillStyle = '#8b857b';
    ctx.fillRect(0, 0, TAMANO_CANVAS_TEXTURA, TAMANO_CANVAS_TEXTURA);
    moteado(ctx, 200, 0.02);
  },
  panelAcustico: (ctx) => {
    ctx.fillStyle = '#4a5255';
    ctx.fillRect(0, 0, TAMANO_CANVAS_TEXTURA, TAMANO_CANVAS_TEXTURA);
    for (let y = 8; y < TAMANO_CANVAS_TEXTURA; y += 16) for (let x = 8; x < TAMANO_CANVAS_TEXTURA; x += 16) {
      ctx.fillStyle = 'rgba(0,0,0,.18)';
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  },
};

const PINTORES_PISO: Record<MaterialPiso, (ctx: CanvasRenderingContext2D) => void> = {
  hormigon: PINTORES_MURO.hormigon,
  maderaLaminado: PINTORES_MURO.madera,
  porcelanato: (ctx) => {
    ctx.fillStyle = '#8a867c';
    ctx.fillRect(0, 0, TAMANO_CANVAS_TEXTURA, TAMANO_CANVAS_TEXTURA);
    ctx.strokeStyle = 'rgba(0,0,0,.15)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo((i * TAMANO_CANVAS_TEXTURA) / 2, 0);
      ctx.lineTo((i * TAMANO_CANVAS_TEXTURA) / 2, TAMANO_CANVAS_TEXTURA);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, (i * TAMANO_CANVAS_TEXTURA) / 2);
      ctx.lineTo(TAMANO_CANVAS_TEXTURA, (i * TAMANO_CANVAS_TEXTURA) / 2);
      ctx.stroke();
    }
  },
  alfombra: (ctx) => {
    ctx.fillStyle = '#716a60';
    ctx.fillRect(0, 0, TAMANO_CANVAS_TEXTURA, TAMANO_CANVAS_TEXTURA);
    moteado(ctx, 2200, 0.08);
  },
};

/** Caché de texturas dentro de UNA construcción de escena — varios muros
 * suelen compartir el mismo material (el default es yesoCarton en los 4):
 * evita generar el mismo canvas varias veces. Se libera entero junto con el
 * resto de la escena (cada textura la referencia un único material, de esta
 * única escena). */
function crearCacheTexturas(): { muro(m: Exclude<MaterialMuro, 'vacio'>): THREE.CanvasTexture; piso(m: MaterialPiso): THREE.CanvasTexture } {
  const cache = new Map<string, THREE.CanvasTexture>();
  return {
    muro(m) {
      const clave = `muro:${m}`;
      let t = cache.get(clave);
      if (!t) {
        t = texturaDesde(PINTORES_MURO[m]);
        cache.set(clave, t);
      }
      return t;
    },
    piso(m) {
      const clave = `piso:${m}`;
      let t = cache.get(clave);
      if (!t) {
        t = texturaDesde(PINTORES_PISO[m]);
        cache.set(clave, t);
      }
      return t;
    },
  };
}

// ---------------------------------------------------------------------
// Equipos — geometría procedural por `forma`, nunca por modelo real.
// ---------------------------------------------------------------------

function construirParlante(forma: FormaParlante, estaFantasma: boolean): THREE.Object3D {
  const [anchoM, altoM, profundidadM] = forma === 'columna' ? [PARLANTE_COLUMNA_ANCHO_M, PARLANTE_COLUMNA_ALTO_M, PARLANTE_COLUMNA_PROFUNDIDAD_M] : [PARLANTE_ATRIL_ANCHO_M, PARLANTE_ATRIL_ALTO_M, PARLANTE_ATRIL_PROFUNDIDAD_M];
  if (estaFantasma) return fantasma(anchoM, altoM, profundidadM);
  const material = new THREE.MeshStandardMaterial({ color: srgb(0x201a16), roughness: 0.6 });
  const cabinete = caja(anchoM, altoM, profundidadM, material);
  const grupo = new THREE.Group();
  grupo.add(cabinete);
  const bafle = new THREE.MeshStandardMaterial({ color: srgb(0x0d0d0e), roughness: 0.5, metalness: 0.3 });
  const woofer = new THREE.Mesh(new THREE.CylinderGeometry(anchoM * 0.32, anchoM * 0.32, 0.01, 24), bafle);
  woofer.rotation.x = Math.PI / 2;
  woofer.position.set(0, -altoM * 0.12, profundidadM / 2 + 0.006);
  grupo.add(woofer);
  const tweeter = new THREE.Mesh(new THREE.CylinderGeometry(anchoM * 0.14, anchoM * 0.14, 0.01, 20), bafle);
  tweeter.rotation.x = Math.PI / 2;
  tweeter.position.set(0, altoM * 0.3, profundidadM / 2 + 0.006);
  grupo.add(tweeter);
  return grupo;
}

function construirAmplificador(forma: FormaAmplificador, estaFantasma: boolean): THREE.Object3D {
  const altoM = forma === 'tubos' ? AMPLI_ALTO_TUBOS_M : AMPLI_ALTO_SOLIDO_M;
  if (estaFantasma) return fantasma(AMPLI_ANCHO_M, altoM, AMPLI_PROFUNDIDAD_M);
  const grupo = new THREE.Group();
  const cuerpo = new THREE.MeshStandardMaterial({ color: srgb(forma === 'tubos' ? 0x201f21 : 0x3a3b3c), roughness: 0.45, metalness: 0.55 });
  grupo.add(caja(AMPLI_ANCHO_M, altoM, AMPLI_PROFUNDIDAD_M, cuerpo));
  if (forma === 'tubos') {
    const vidrioTubo = new THREE.MeshStandardMaterial({ color: srgb(0xffc98a), emissive: srgb(0xff8a2b), emissiveIntensity: 0.5, transparent: true, opacity: 0.75, roughness: 0.2 });
    for (const x of [-0.14, -0.05, 0.05, 0.14]) {
      const tubo = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, altoM * 0.8, 12), vidrioTubo);
      tubo.position.set(x, altoM * 0.5 + altoM * 0.4, -AMPLI_PROFUNDIDAD_M * 0.22);
      grupo.add(tubo);
    }
  }
  return grupo;
}

function construirFuente(forma: FormaFuente, estaFantasma: boolean): THREE.Object3D {
  const anchoM = forma === 'ancho' ? FUENTE_ANCHO_M : FUENTE_ANCHO_COMPACTO_M;
  if (estaFantasma) return fantasma(anchoM, FUENTE_ALTO_M, FUENTE_PROFUNDIDAD_M);
  const material = new THREE.MeshStandardMaterial({ color: srgb(0x9a9b98), roughness: 0.4, metalness: 0.5 });
  const grupo = new THREE.Group();
  grupo.add(caja(anchoM, FUENTE_ALTO_M, FUENTE_PROFUNDIDAD_M, material));
  const pantalla = new THREE.Mesh(new THREE.PlaneGeometry(anchoM * 0.22, FUENTE_ALTO_M * 0.35), new THREE.MeshBasicMaterial({ color: srgb(0x7fb8ff) }));
  pantalla.position.set(-anchoM * 0.3, FUENTE_ALTO_M / 2 + 0.001, FUENTE_PROFUNDIDAD_M / 2 - 0.01);
  grupo.add(pantalla);
  return grupo;
}

function construirAsiento(tipo: AsientoTipo): THREE.Object3D {
  const tela = new THREE.MeshStandardMaterial({ color: srgb(0x3a3a40), roughness: 0.95 });
  const grupo = new THREE.Group();
  if (tipo === 'sofa') {
    grupo.add(caja(1.9, 0.28, 0.85, tela));
    const respaldo = caja(1.9, 0.5, 0.18, tela);
    respaldo.position.set(0, 0.52, -0.33);
    grupo.add(respaldo);
  } else {
    grupo.add(caja(0.72, 0.3, 0.7, tela));
    const respaldo = caja(0.72, 0.55, 0.16, tela);
    respaldo.position.set(0, 0.55, -0.27);
    grupo.add(respaldo);
  }
  return grupo;
}

function construirMueble(anchoM: number): THREE.Object3D {
  const material = new THREE.MeshStandardMaterial({ color: srgb(0x241a12), roughness: 0.55 });
  return caja(anchoM, ALTO_MUEBLE_M, 0.42, material);
}

function construirMesa(): THREE.Object3D {
  const madera = new THREE.MeshStandardMaterial({ color: srgb(0x3a2a1c), roughness: 0.5 });
  const grupo = new THREE.Group();
  const tapa = caja(MESA_ANCHO_M, MESA_TAPA_GROSOR_M, MESA_PROFUNDIDAD_M, madera);
  tapa.position.y = MESA_ALTO_M - MESA_TAPA_GROSOR_M / 2;
  grupo.add(tapa);
  const altoPataM = MESA_ALTO_M - MESA_TAPA_GROSOR_M;
  for (const signoX of [-1, 1]) {
    for (const signoZ of [-1, 1]) {
      const pata = caja(MESA_PATA_LADO_M, altoPataM, MESA_PATA_LADO_M, madera);
      pata.position.set(signoX * (MESA_ANCHO_M / 2 - MESA_PATA_LADO_M), altoPataM / 2, signoZ * (MESA_PROFUNDIDAD_M / 2 - MESA_PATA_LADO_M));
      grupo.add(pata);
    }
  }
  return grupo;
}

/** Referencias a los objetos que `posicionarMovibles` reposiciona —
 * agrupadas en una interfaz porque el arrastre de esta sesión sumó el rack
 * (3 piezas) y la mesa a lo que ya eran parlante izq/der, asiento y mueble:
 * un objeto evita una función con demasiados parámetros posicionales. */
interface RefsMovibles {
  parlanteIzq: THREE.Object3D;
  parlanteDer: THREE.Object3D;
  asiento: THREE.Object3D;
  mueble: THREE.Object3D | null;
  amplificador: THREE.Object3D;
  streamer: THREE.Object3D;
  dac: THREE.Object3D;
  mesa: THREE.Object3D;
}

/**
 * Posiciona parlante izq/der, asiento, mueble, rack (amplificador/streamer/
 * DAC) y mesa — la ÚNICA función que fija estas posiciones/rotaciones,
 * usada tanto en la construcción inicial como en `moverEquipos` (arrastre):
 * un solo lugar para la fórmula de "mirar hacia" evita que una futura
 * corrección del signo (ver trampas en sala3d.md) quede aplicada en un
 * sitio y no en el otro. No reconstruye geometría/ancho del mueble (eso
 * sólo se decide en la construcción completa) — ver cabecera del archivo
 * sobre por qué una reconstrucción completa en cada frame de un gesto de
 * arrastre sería cara.
 */
function posicionarMovibles(refs: RefsMovibles, v: Pick<DisposicionVisualSala3d, 'parlanteIzq' | 'parlanteDer' | 'asiento' | 'apoyoParlantes' | 'amplificador' | 'streamer' | 'dac' | 'mesa'>): void {
  const alturaParlanteM = v.apoyoParlantes === 'mueble' ? ALTO_MUEBLE_M : 0;
  refs.parlanteIzq.position.set(v.parlanteIzq.posicion.x, alturaParlanteM, v.parlanteIzq.posicion.y);
  refs.parlanteDer.position.set(v.parlanteDer.posicion.x, alturaParlanteM, v.parlanteDer.posicion.y);
  if (refs.mueble) {
    refs.mueble.position.set((v.parlanteIzq.posicion.x + v.parlanteDer.posicion.x) / 2, ALTO_MUEBLE_M / 2, (v.parlanteIzq.posicion.y + v.parlanteDer.posicion.y) / 2);
  }
  refs.asiento.position.set(v.asiento.posicion.x, 0, v.asiento.posicion.y);
  const mirarA = { x: (v.parlanteIzq.posicion.x + v.parlanteDer.posicion.x) / 2, y: (v.parlanteIzq.posicion.y + v.parlanteDer.posicion.y) / 2 };
  refs.asiento.rotation.y = Math.atan2(mirarA.x - v.asiento.posicion.x, mirarA.y - v.asiento.posicion.y);
  refs.amplificador.position.set(v.amplificador.posicion.x, 0, v.amplificador.posicion.y);
  refs.streamer.position.set(v.streamer.posicion.x, 0, v.streamer.posicion.y);
  refs.dac.position.set(v.dac.posicion.x, 0, v.dac.posicion.y);
  refs.mesa.position.set(v.mesa.posicion.x, 0, v.mesa.posicion.y);
}

// ---------------------------------------------------------------------
// Sala — muros, piso, techo.
// ---------------------------------------------------------------------

function construirMuroMesh(m: MuroDescriptor, altoM: number, cache: ReturnType<typeof crearCacheTexturas>): THREE.Mesh | null {
  if (!m.visible || m.material === 'vacio') return null;
  const largoM = Math.hypot(m.b.x - m.a.x, m.b.y - m.a.y);
  const textura = cache.muro(m.material);
  const material = new THREE.MeshStandardMaterial({ map: textura, roughness: 0.85 });
  const malla = caja(largoM, altoM, 0.05, material);
  malla.position.set((m.a.x + m.b.x) / 2, altoM / 2, (m.a.y + m.b.y) / 2);
  // El eje local largo de la caja (el primer argumento de BoxGeometry, acá
  // `largoM`) nace alineado con +X mundo cuando rotation.y=0 — y
  // rotation.y positivo gira +X hacia -Z (convención de three.js), nunca
  // hacia +Z. Verificado con three.js real (Vector3.applyAxisAngle) antes
  // de este fix: la fórmula sin el signo dejaba los muros frontal/
  // posterior de canto (casi invisibles) y los laterales cruzando media
  // sala en vez de correr a lo largo de ella.
  malla.rotation.y = Math.atan2(-(m.b.y - m.a.y), m.b.x - m.a.x);
  textura.repeat.set(largoM / 1.2, altoM / 1.2);
  return malla;
}

function construirPisoMesh(limites: LimitesSala, material: MaterialPiso, cache: ReturnType<typeof crearCacheTexturas>): THREE.Mesh {
  const anchoM = limites.x1 - limites.x0;
  const largoM = limites.y1 - limites.y0;
  const textura = cache.piso(material);
  const malla = caja(anchoM, 0.04, largoM, new THREE.MeshStandardMaterial({ map: textura, roughness: 0.7 }));
  malla.position.set((limites.x0 + limites.x1) / 2, -0.02, (limites.y0 + limites.y1) / 2);
  textura.repeat.set(anchoM / 1.3, largoM / 1.3);
  return malla;
}

export interface EscenaSala3d {
  grupo: THREE.Group;
  /** Reposiciona parlante izq/der, asiento (más el mueble, si existe), rack
   * (amplificador/streamer/DAC) y mesa SIN reconstruir geometría/
   * materiales/texturas — para cada pointermove de un arrastre, donde una
   * reconstrucción completa sería demasiado cara (ver cabecera del
   * archivo). No cambia el ancho del mueble ni nada que dependa de qué
   * equipo está elegido: sólo posición/rotación. */
  moverEquipos(v: Pick<DisposicionVisualSala3d, 'parlanteIzq' | 'parlanteDer' | 'asiento' | 'apoyoParlantes' | 'amplificador' | 'streamer' | 'dac' | 'mesa'>): void;
  /** Libera toda geometría/material/textura de esta escena — llamar antes
   * de construir la siguiente (ver cabecera: reconstrucción completa). */
  dispose(): void;
}

function equipoDeSlot<F>(slot: { presente: boolean; forma: F; posicion: { x: number; y: number } }, construir: (forma: F, fantasma: boolean) => THREE.Object3D, zM: number): THREE.Object3D {
  const objeto = construir(slot.forma, !slot.presente);
  objeto.position.set(slot.posicion.x, zM, slot.posicion.y);
  return objeto;
}

export function construirEscenaSala3d(v: DisposicionVisualSala3d): EscenaSala3d {
  const grupo = new THREE.Group();
  const cache = crearCacheTexturas();

  const luzAmbiente = new THREE.HemisphereLight(srgb(0xfff1de), srgb(0x2a2622), 0.9);
  grupo.add(luzAmbiente);

  const centroXLuz = (v.limites.x0 + v.limites.x1) / 2;
  const centroYLuz = (v.limites.y0 + v.limites.y1) / 2;
  const radioSala = Math.max(v.limites.x1 - v.limites.x0, v.limites.y1 - v.limites.y0);
  const luzPrincipal = new THREE.DirectionalLight(srgb(0xffe2bd), 1.1);
  // Centrada sobre la sala (antes dependía de la posición del asiento,
  // arbitraria para una luz) y con inclinación suave — una inclinación
  // marcada se veía bien en "Ver 3D" pero en "Planta" (cenital estricta)
  // se leía como una sombra dura partiendo el piso al medio.
  luzPrincipal.position.set(centroXLuz + radioSala * 0.18, v.limites.altoM * 2.4, centroYLuz - radioSala * 0.18);
  luzPrincipal.target.position.set(centroXLuz, 0, centroYLuz);
  grupo.add(luzPrincipal.target);
  luzPrincipal.castShadow = true;
  luzPrincipal.shadow.mapSize.set(1024, 1024);
  const medioSombra = radioSala * 0.75;
  luzPrincipal.shadow.camera.left = -medioSombra;
  luzPrincipal.shadow.camera.right = medioSombra;
  luzPrincipal.shadow.camera.top = medioSombra;
  luzPrincipal.shadow.camera.bottom = -medioSombra;
  luzPrincipal.shadow.camera.near = 0.5;
  luzPrincipal.shadow.camera.far = v.limites.altoM * 2.4 + radioSala * 2;
  grupo.add(luzPrincipal);

  grupo.add(construirPisoMesh(v.limites, v.piso, cache));
  for (const m of v.muros) {
    const malla = construirMuroMesh(m, v.limites.altoM, cache);
    if (malla) grupo.add(malla);
  }
  // Sin malla de techo a propósito: la cámara "Planta" mira derecho hacia
  // abajo desde arriba de la sala (ver `encuadrarCamara`) — un techo sólido
  // taparía esa vista entera. `v.techo` queda sin usar en esta escena por
  // ahora; AR sí puede dibujarlo porque sus líneas de alambre no ocluyen.

  // zM=0 provisorio: posicionarMovibles() fija la posición/altura real de
  // todos ahora mismo, antes del primer render — es la única función que
  // decide dónde quedan (ver su comentario).
  const parlanteIzqObj = equipoDeSlot(v.parlanteIzq, construirParlante, 0);
  const parlanteDerObj = equipoDeSlot(v.parlanteDer, construirParlante, 0);
  // Tags para el raycaster de arrastre (iniciarSala3d.ts). Amplificador/
  // streamer/DAC comparten el tag 'rack': arrastrar cualquiera de los tres
  // mueve al grupo entero (ver RefsMovibles/posicionarMovibles) — "el rack"
  // es un solo objeto para el gesto, aunque sean tres mallas.
  parlanteIzqObj.userData.arrastrable = 'parlanteIzq';
  parlanteDerObj.userData.arrastrable = 'parlanteDer';
  grupo.add(parlanteIzqObj, parlanteDerObj);
  const muebleObj = v.apoyoParlantes === 'mueble' ? construirMueble(Math.abs(v.parlanteDer.posicion.x - v.parlanteIzq.posicion.x) + 0.4) : null;
  if (muebleObj) grupo.add(muebleObj);

  const amplificadorObj = equipoDeSlot(v.amplificador, construirAmplificador, 0);
  const streamerObj = equipoDeSlot(v.streamer, construirFuente, 0);
  const dacObj = equipoDeSlot(v.dac, construirFuente, 0);
  amplificadorObj.userData.arrastrable = 'rack';
  streamerObj.userData.arrastrable = 'rack';
  dacObj.userData.arrastrable = 'rack';
  grupo.add(amplificadorObj, streamerObj, dacObj);

  const asientoObj = construirAsiento(v.asiento.tipo);
  asientoObj.userData.arrastrable = 'asiento';
  grupo.add(asientoObj);

  const mesaObj = construirMesa();
  mesaObj.userData.arrastrable = 'mesa';
  grupo.add(mesaObj);

  const refs: RefsMovibles = { parlanteIzq: parlanteIzqObj, parlanteDer: parlanteDerObj, asiento: asientoObj, mueble: muebleObj, amplificador: amplificadorObj, streamer: streamerObj, dac: dacObj, mesa: mesaObj };
  posicionarMovibles(refs, v);

  function moverEquipos(vNuevo: Pick<DisposicionVisualSala3d, 'parlanteIzq' | 'parlanteDer' | 'asiento' | 'apoyoParlantes' | 'amplificador' | 'streamer' | 'dac' | 'mesa'>): void {
    posicionarMovibles(refs, vNuevo);
  }

  function dispose(): void {
    grupo.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
        obj.geometry.dispose();
        const materiales = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of materiales) {
          const conMapa = mat as THREE.Material & { map?: THREE.Texture | null };
          conMapa.map?.dispose();
          mat.dispose();
        }
      }
    });
  }

  return { grupo, moverEquipos, dispose };
}

// ---------------------------------------------------------------------
// Cámaras — perspectiva orbital ("Ver 3D") y ortográfica cenital ("Planta").
// ---------------------------------------------------------------------

export interface CamarasSala3d {
  perspectiva: THREE.PerspectiveCamera;
  ortografica: THREE.OrthographicCamera;
}

export function crearCamaras(): CamarasSala3d {
  const perspectiva = new THREE.PerspectiveCamera(36, 1, 0.1, 60);
  const ortografica = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
  return { perspectiva, ortografica };
}

/**
 * Encuadra la cámara ortográfica ("Planta") para que la sala completa
 * (según `limites`) entre en el viewport — sin estado de órbita que
 * preservar (vista cenital fija), segura de llamar en cada resize.
 */
export function encuadrarOrtografica(camara: THREE.OrthographicCamera, limites: LimitesSala, anchoPx: number, altoPx: number): void {
  const anchoM = limites.x1 - limites.x0;
  const largoM = limites.y1 - limites.y0;
  const centroX = (limites.x0 + limites.x1) / 2;
  const centroY = (limites.y0 + limites.y1) / 2;
  const aspecto = Math.max(1e-3, anchoPx / Math.max(1, altoPx));
  const medioAlto = Math.max(anchoM / aspecto, largoM) / 2 + 0.4;

  camara.left = -medioAlto * aspecto;
  camara.right = medioAlto * aspecto;
  camara.top = medioAlto;
  camara.bottom = -medioAlto;
  camara.updateProjectionMatrix();
  camara.position.set(centroX, 20, centroY);
  camara.up.set(0, 0, -1);
  camara.lookAt(centroX, 0, centroY);
}

/** Sólo el aspecto — la posición de la cámara orbital la gobierna
 * `iniciarSala3d.ts` (ángulos de órbita), para que redimensionar la
 * ventana no pise el punto de vista que el usuario ya eligió. */
export function ajustarAspectoPerspectiva(camara: THREE.PerspectiveCamera, anchoPx: number, altoPx: number): void {
  camara.aspect = Math.max(1e-3, anchoPx / Math.max(1, altoPx));
  camara.updateProjectionMatrix();
}
