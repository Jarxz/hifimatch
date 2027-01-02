/**
 * Pegamento de DOM de la sala 3D: renderer, cámara de maqueta, gestos, muros
 * que se ocultan, etiqueta del ángulo y la entrada animada de cada equipo
 * (sala3d-especificacion.md: «Cámara», «Mover y mirar» y «Cómo entran los
 * equipos»). Impuro: necesita WebGL real y se verifica en Chrome (ficha
 * `sala3d`, «verificar»). Junto con `escenaSala3d.ts`, el único archivo que
 * importa `three` (ADR-011).
 *
 * Cámara: la de `sala3d-prototipo.html` (órbita a 0,62 rad de giro y de
 * altura, lente de 36°, mirando desde el lado del asiento hacia los
 * parlantes), con suavizado exponencial hacia un objetivo. Planta: cámara
 * ortográfica cenital, girada 90° cuando la sala cabe mejor así.
 *
 * Animaciones: cada una es función del tiempo transcurrido y se vuelve a
 * aplicar sobre la escena vigente en cada cuadro, así una reconstrucción
 * (mover un deslizador mientras cae un equipo) no la corta. Nunca bloquean:
 * `terminarAnimaciones` deja todo en su posición final. Con «reducir
 * movimiento», ni caída ni viaje de cámara.
 *
 * Fluidez (ADR-023): mientras algo se anima, cada intervalo entre dos cuadros
 * seguidos va a `onIntervaloCuadro`; quien llama decide (`fluidez.ts`) y apaga
 * las sombras con `ponerSombras`.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { construirEscenaSala3d, crearCamaras, crearIluminacion, liberarObjeto, liberarTexturasSala3d, ALTURA_CAIDA_M } from './escenaSala3d.ts';
import type { EscenaSala3d, ExtrasEscena, MuroTocado, ObjetivoArrastre, SlotEquipo } from './escenaSala3d.ts';
import { encuadrarSala } from './encuadre.ts';
import type { DisposicionVisualSala3d, LimitesSala } from './geometriaSala3d.ts';
import type { Punto } from '../../../../packages/engine/src/sala.ts';

export type { ObjetivoArrastre, SlotEquipo, ExtrasEscena, TonoResultado, MuroTocado, CotaEscena } from './escenaSala3d.ts';
export type ModoCamara = 'vista3d' | 'planta';

export interface ElementosSala3d {
  /** El recuadro de la sala: de él sale el tamaño en píxeles. */
  vista: HTMLElement;
  canvas: HTMLCanvasElement;
  /** Etiqueta HTML del ángulo de escucha, proyectada sobre el triángulo. */
  etiquetaAngulo: HTMLElement;
  /** Donde van las etiquetas de las cotas de «Medidas» (una por cota). */
  etiquetasCotas?: HTMLElement;
  /** La fila de botones de arriba: la planta deja libre la sala hasta su borde
   * de abajo (en teléfono va bajo la marca; en escritorio, a su lado). */
  barraSuperior?: HTMLElement;
  /** La marca y su subtítulo: los muros no suben hasta ahí. */
  marca?: HTMLElement;
  /** El título de la frase de abajo: en teléfono, el encuadre 3D termina sobre él. */
  frase?: HTMLElement;
}

export interface CallbacksSala3d {
  /** `puntoM` en el marco de sala.ts (x = ancho, y = profundidad desde el
   * muro de los parlantes), con el desfase del agarre ya aplicado y SIN
   * recortar: recorta quien llama (ficha `sala3d`, «recortar en el origen»). */
  onArrastrar(objetivo: ObjetivoArrastre, puntoM: Punto): void;
  onSoltar(objetivo: ObjetivoArrastre): void;
  /** Un toque sin arrastre sobre un objeto. */
  onTocar(objetivo: ObjetivoArrastre): void;
  /** Un toque sin arrastre sobre un muro (o algo que cuelga de él). */
  onTocarSuperficie?(muro: MuroTocado): void;
  /** Un elemento suelto del muro (ventana, cuadro…) arrastrado: `posM` es su
   * centro a lo largo del muro en el marco de sala.ts (x en el muro de los
   * parlantes y el del fondo, y en los laterales) y `alturaM` la del centro,
   * con el desfase del agarre y SIN recortar. Sin este callback, los
   * elementos no se agarran (sólo se tocan como parte del muro). */
  onArrastrarElemento?(id: string, posM: number, alturaM: number): void;
  onSoltarElemento?(id: string): void;
  /** Un toque sin arrastre sobre un elemento suelto del muro. */
  onTocarElemento?(id: string, muro: MuroTocado): void;
  /** Cualquier toque o rueda sobre la sala, antes de interpretarlo. */
  onInteraccion(): void;
  /** El tiempo entre dos cuadros seguidos de una animación (órbita, entrada o
   * salida de un equipo), en ms; nunca el de un cuadro suelto. No llegan los
   * dos siguientes a una reconstrucción, a un cambio de tamaño o de sombras, ni
   * a la pestaña oculta: llevan una compilación o una pausa, no el costo de
   * animar (ADR-023). */
  onIntervaloCuadro?(ms: number): void;
}

export interface CambioEquipos {
  /** Equipos recién elegidos: caen a su lugar. */
  entran: readonly SlotEquipo[];
  /** Equipos reemplazados o quitados: suben y se desvanecen. */
  salen: readonly SlotEquipo[];
  /** La cámara se acerca a este equipo; `null`, se queda donde está. */
  enfocar: SlotEquipo | null;
}

export interface ControladorSala3d {
  /** Reconstruye la escena (cambio de sala, equipo o material). */
  actualizar(v: DisposicionVisualSala3d, extras: ExtrasEscena, cambio?: CambioEquipos): void;
  /** Sólo posiciones, para cada movimiento de un arrastre (barato). */
  moverEnVivo(v: DisposicionVisualSala3d, extras: ExtrasEscena): void;
  modo(): ModoCamara;
  alternarPlanta(): ModoCamara;
  centrar(): void;
  /** Gira la cámara al otro lado si el muro elegido está oculto (sólo en 3D). */
  mostrarMuro(muro: MuroTocado): void;
  volverAVistaGeneral(): void;
  terminarAnimaciones(): void;
  ponerEtiquetaAngulo(texto: string | null): void;
  /** Las sombras suaves de la luz principal (ADR-023); las de contacto bajo
   * cada objeto no cambian. */
  ponerSombras(encendidas: boolean): void;
  dispose(): void;
}

export function soportaWebgl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/** Mitad del campo visual vertical (36°): pasa del radio de la órbita al alto
 * visible, también en planta. */
const TN = Math.tan(Math.PI / 10);
const ORBITA_GIRO = 0.62;
const ORBITA_ALTURA = 0.62;
const RADIO_MIN = 2;
const RADIO_MAX = 40;
/** Menos de esto entre bajar y subir el dedo es un toque, no un arrastre. */
const UMBRAL_TOQUE_PX = 5;
/** Lo mismo que el arrastre, con el teclado (sala3d-especificacion.md,
 * «Accesibilidad»): un paso por tecla. La altura, entre los límites del
 * arrastre. */
const FLECHAS: Readonly<Record<string, { x: number; y: number }>> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};
const PASO_GIRO_RAD = Math.PI / 18;
const PASO_ALTURA_RAD = 0.08;
const PASO_DESPLAZAR_PX = 48;
const PASO_ACERCAR = 0.85;
const ALTURA_MIN_RAD = 0.12;
const ALTURA_MAX_RAD = 1.45;
// «Cómo entran los equipos» (sala3d-especificacion.md).
const DUR_CAIDA_S = 0.6;
const DUR_REBOTE_S = 0.25;
const REBOTE_M = 0.015;
const DUR_ENCENDIDO_TUBOS_S = 1;
const DUR_ENCENDIDO_S = 0.35;
const DUR_CABLE_S = 0.5;
const DUR_SALIDA_S = 0.3;
const SUBIDA_SALIDA_M = 0.25;
const DESFASE_PARLANTES_S = 0.1;

interface Orbita {
  a: number;
  e: number;
  r: number;
  tx: number;
  ty: number;
  tz: number;
}
const CLAVES_ORBITA = ['a', 'e', 'r', 'tx', 'ty', 'tz'] as const;

/** El reloj de una entrada o una salida: `inicio` (ms) es `null` hasta que
 * se dibuja su primer cuadro, y entonces empieza a contar (más `desfaseMs`).
 * El primer cuadro después de reconstruir la escena compila materiales y
 * sube la geometría nueva: en un equipo lento tarda cientos de milisegundos,
 * y con el reloj ya corriendo la caída se veía desde la mitad (lección 021). */
interface Entrada {
  inicio: number | null;
  desfaseMs: number;
}
interface Salida {
  objeto: THREE.Object3D;
  inicio: number | null;
  y0: number;
  materiales: THREE.Material[];
}
/** Segundos desde el inicio de una entrada o salida; 0 mientras espera su primer cuadro. */
function segundosDesde(x: { inicio: number | null }, ahora: number): number {
  return x.inicio === null ? 0 : (ahora - x.inicio) / 1000;
}

interface Gesto {
  tipo: 'objeto' | 'elemento' | 'orbita' | 'desplazar';
  objetivo: ObjetivoArrastre | null;
  /** El elemento del muro agarrado; `sobreMuro` falso = el muro se veía de
   * canto (en planta o rasante) y el elemento sigue al puntero sobre el piso
   * sin cambiar de altura. */
  elemento: { id: string; muro: MuroTocado; sobreMuro: boolean } | null;
  /** Del punto agarrado al centro del objeto; en un elemento del muro, x a lo
   * largo del muro e y en altura. */
  desfase: Punto;
  x0: number;
  y0: number;
  movido: number;
}

/** Lo que un `pointerdown` puede agarrar. */
type Agarrable = { tipo: 'objeto'; objetivo: ObjetivoArrastre } | { tipo: 'elemento'; id: string; muro: MuroTocado };

/** Bajo este coseno entre el rayo y la normal del muro (unos 12° del plano),
 * el corte con la cara del muro salta mucho con poco movimiento: el elemento
 * sigue al puntero sobre el piso. */
const COS_MIN_MURO_DE_FRENTE = 0.2;

function limitesIguales(a: LimitesSala, b: LimitesSala): boolean {
  return a.x0 === b.x0 && a.x1 === b.x1 && a.y0 === b.y0 && a.y1 === b.y1 && a.altoM === b.altoM;
}

function acotar(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/** Arranca la sala en `el.canvas`. `null` si el navegador no pudo crear el
 * contexto WebGL: quien llama muestra el respaldo (la vista simple). */
export function iniciarSala3d(el: ElementosSala3d, inicial: DisposicionVisualSala3d, extrasIniciales: ExtrasEscena, cb: CallbacksSala3d): ControladorSala3d | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: el.canvas, antialias: true });
  } catch {
    return null;
  }
  // Tope de 2: presupuesto de rendimiento de sala3d-especificacion.md.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // Mapeo de tonos cinematográfico (spec, «Luz»).
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const mundo = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const cuarto = new RoomEnvironment();
  const entorno = pmrem.fromScene(cuarto, 0.04).texture;
  cuarto.dispose();
  pmrem.dispose();
  const luces = crearIluminacion(mundo, renderer, entorno);

  const camaras = crearCamaras();
  const movimiento = window.matchMedia('(prefers-reduced-motion: reduce)');
  const reducido = (): boolean => movimiento.matches;

  let modo: ModoCamara = 'vista3d';
  let vActual = inicial;
  let escena: EscenaSala3d = construirEscenaSala3d(inicial, extrasIniciales);
  mundo.add(escena.grupo);
  let limites = inicial.limites;
  luces.ajustar(limites);
  let disposed = false;

  const orb: Orbita = { a: ORBITA_GIRO, e: ORBITA_ALTURA, r: 8, tx: 0, ty: 0.5, tz: 2 };
  const goal: Orbita = { ...orb };
  /** Giro de la planta: 0 con el muro de los parlantes arriba; π/2 cuando la
   * sala cabe mejor acostada (pantallas anchas). */
  let giroPlanta = 0;
  let enFoco = false;

  /** slot → cuándo empieza su caída (ver `Entrada`). */
  const entradas = new Map<SlotEquipo, Entrada>();
  const salidas: Salida[] = [];
  let textoAngulo: string | null = null;

  // ---- encuadre ----

  function telefono(): boolean {
    return window.innerWidth < 820;
  }

  /** Encuadra la sala entera (el `frame` del prototipo). No toca el giro ni
   * la altura de la órbita en 3D. */
  function encuadre(): void {
    const ancho = Math.max(1, el.vista.clientWidth);
    const alto = Math.max(1, el.vista.clientHeight);
    const B = limites;
    if (modo === 'planta') {
      // Deja libre lo que tapan la barra de arriba (medida: su alto cambia
      // con el ancho) y la frase de abajo, con un margen a los costados.
      const tel = telefono();
      const barra = el.barraSuperior?.getBoundingClientRect();
      const arriba = barra && barra.height > 0 ? Math.max(0, barra.bottom - el.vista.getBoundingClientRect().top) + 10 : tel ? 96 : 70;
      const abajo = tel ? 74 : 100;
      const lado = tel ? 40 : 80;
      const U = B.x1 - B.x0;
      const D = B.y1 - B.y0;
      const radio = (v: number, u: number): number => Math.max(((v / 2 + 0.1) * alto) / Math.max(120, alto - arriba - abajo), ((u / 2 + 0.1) * alto) / Math.max(120, ancho - lado)) / TN;
      giroPlanta = !tel && radio(U, D) < radio(D, U) ? Math.PI / 2 : 0;
      goal.r = giroPlanta ? radio(U, D) : radio(D, U);
      const k = (((arriba - abajo) / 2) * 2 * goal.r * TN) / alto;
      goal.tx = (B.x0 + B.x1) / 2 - Math.sin(giroPlanta) * k;
      goal.tz = (B.y0 + B.y1) / 2 - Math.cos(giroPlanta) * k;
      return;
    }
    if (telefono()) {
      // La sala va en el área libre entre los botones y la frase (encuadre.ts).
      const marco = el.vista.getBoundingClientRect();
      const barra = el.barraSuperior?.getBoundingClientRect();
      const frase = el.frase?.getBoundingClientRect();
      const arribaPx = barra && barra.height > 0 ? Math.max(0, barra.bottom - marco.top) + 6 : 96;
      const marca = el.marca?.getBoundingClientRect();
      const marcaPx = marca ? Math.max(0, marca.bottom - marco.top) + 2 : 0;
      // Mínimo de 70: al abrir, la frase todavía no tiene su segunda línea.
      const abajoPx = Math.max(70, frase && frase.height > 0 ? marco.bottom - frase.top + 6 : 0);
      Object.assign(goal, encuadrarSala(B, goal.a, goal.e, TN, { anchoPx: ancho, altoPx: alto, arribaPx, abajoPx, ladoPx: 10, marcaPx }, RADIO_MIN, RADIO_MAX));
      return;
    }
    const aspecto = ancho / alto;
    const m = Math.max((B.x1 - B.x0) * 1.12, B.y1 * 0.84, 3);
    goal.r = m * (aspecto < 1 ? 2.5 / Math.max(0.62, aspecto) : 2.45);
    goal.tx = (B.x0 + B.x1) / 2;
    goal.ty = B.altoM * 0.1;
    goal.tz = B.y1 * 0.47;
  }

  /** Evita que la cámara dé una vuelta entera al volver a 0,62. */
  function normalizarGiro(): void {
    orb.a = Math.atan2(Math.sin(orb.a), Math.cos(orb.a));
  }

  function vistaGeneral(): void {
    normalizarGiro();
    if (modo === 'vista3d') {
      goal.a = ORBITA_GIRO;
      goal.e = ORBITA_ALTURA;
    }
    encuadre();
    enFoco = false;
  }

  function enfocar(slot: SlotEquipo): void {
    if (modo !== 'vista3d') return;
    normalizarGiro();
    if (slot === 'parlanteIzq' || slot === 'parlanteDer') {
      const a = escena.focoDe('parlanteIzq');
      const b = escena.focoDe('parlanteDer');
      const separacion = Math.hypot(b.x - a.x, b.z - a.z);
      goal.tx = (a.x + b.x) / 2;
      goal.ty = (a.y + b.y) / 2;
      goal.tz = (a.z + b.z) / 2 + 0.2;
      goal.r = Math.max(3, separacion * 1.9);
      goal.e = 0.42;
    } else {
      // Igual que el prototipo para los equipos del rack.
      const p = escena.focoDe(slot);
      goal.tx = p.x;
      goal.ty = p.y;
      goal.tz = p.z + 0.2;
      goal.r = 3.1;
      goal.e = 0.34;
    }
    goal.a = 0.3;
    enFoco = true;
  }

  // ---- dibujo bajo demanda ----

  let programado = false;
  let sucio = true;
  /** La marca del cuadro anterior, sólo si ese cuadro pidió el siguiente (algo
   * se anima); 0 si no. */
  let ultimo = 0;
  const proyeccion = new THREE.Vector3();

  /** Fluidez (ADR-023): cuántos cuadros más no se informan. El intervalo que
   * contiene una reconstrucción y el que contiene el primer dibujo después
   * (compila los sombreadores) no miden lo que cuesta animar. */
  const CUADROS_SIN_CONTAR = 2;
  let sinContar = CUADROS_SIN_CONTAR;
  function noContarProximos(): void {
    sinContar = CUADROS_SIN_CONTAR;
  }

  function camaraActiva(): THREE.Camera {
    return modo === 'planta' ? camaras.ortografica : camaras.perspectiva;
  }

  function dibujar(): void {
    const ancho = Math.max(1, el.vista.clientWidth);
    const alto = Math.max(1, el.vista.clientHeight);
    let cam: THREE.Camera;
    if (modo === 'planta') {
      const o = camaras.ortografica;
      const H = orb.r * TN;
      const A = ancho / alto;
      o.left = -H * A;
      o.right = H * A;
      o.top = H;
      o.bottom = -H;
      o.updateProjectionMatrix();
      o.up.set(-Math.sin(giroPlanta), 0, -Math.cos(giroPlanta));
      o.position.set(orb.tx, 20, orb.tz);
      o.lookAt(orb.tx, 0, orb.tz);
      cam = o;
    } else {
      const p = camaras.perspectiva;
      const c = Math.cos(orb.e);
      p.position.set(orb.tx + Math.sin(orb.a) * c * orb.r, orb.ty + Math.sin(orb.e) * orb.r, orb.tz + Math.cos(orb.a) * c * orb.r);
      p.lookAt(orb.tx, orb.ty, orb.tz);
      cam = p;
    }
    escena.ocultarMurosCercanos(cam.position, modo === 'planta');
    cam.updateMatrixWorld();
    renderer.render(mundo, cam);

    const etiqueta = el.etiquetaAngulo;
    if (textoAngulo) {
      const q = enPantalla(escena.etiquetas.angulo, cam, ancho, alto);
      etiqueta.textContent = textoAngulo;
      etiqueta.hidden = !q.dentro;
      etiqueta.style.transform = `translate(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px) translate(-50%, -50%)`;
    } else {
      etiqueta.hidden = true;
    }
    pintarCotas(cam, ancho, alto);
  }

  /** Un punto de la escena en píxeles del recuadro; `dentro` = se ve y no
   * queda pegado al borde. */
  function enPantalla(p: THREE.Vector3, cam: THREE.Camera, ancho: number, alto: number): { x: number; y: number; dentro: boolean } {
    proyeccion.copy(p).project(cam);
    const x = ((proyeccion.x + 1) / 2) * ancho;
    const y = ((1 - proyeccion.y) / 2) * alto;
    return { x, y, dentro: proyeccion.z <= 1 && x >= 24 && x <= ancho - 24 && y >= 24 && y <= alto - 24 };
  }

  /** Separación vertical entre dos etiquetas de cota que caerían encima. */
  const PASO_ETIQUETAS_PX = 23.5;
  const etiquetasCota: HTMLElement[] = [];

  function pintarCotas(cam: THREE.Camera, ancho: number, alto: number): void {
    const caja = el.etiquetasCotas;
    if (!caja) return;
    const cotas = escena.etiquetas.cotas;
    while (etiquetasCota.length < cotas.length) {
      const s = document.createElement('span');
      s.className = 'etiqueta cota';
      s.hidden = true;
      caja.appendChild(s);
      etiquetasCota.push(s);
    }
    const ocupadas: { x: number; y: number }[] = [];
    etiquetasCota.forEach((s, i) => {
      const c = cotas[i];
      if (!c) {
        s.hidden = true;
        return;
      }
      const q = enPantalla(c.punto, cam, ancho, alto);
      let y = q.y;
      // Dos cotas que caen en el mismo lugar se apilan en vez de taparse.
      while (ocupadas.some((o) => Math.abs(o.x - q.x) < 60 && Math.abs(o.y - y) < PASO_ETIQUETAS_PX - 1)) y += PASO_ETIQUETAS_PX;
      ocupadas.push({ x: q.x, y });
      s.textContent = c.texto;
      s.hidden = !q.dentro;
      s.style.transform = `translate(${q.x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
    });
  }

  function marcarSucio(): void {
    sucio = true;
    programar();
  }

  function programar(): void {
    if (programado || disposed) return;
    programado = true;
    requestAnimationFrame(cuadro);
  }

  function cuadro(ahora: number): void {
    programado = false;
    if (disposed) return;
    if (sinContar > 0) sinContar--;
    else if (ultimo && cb.onIntervaloCuadro) cb.onIntervaloCuadro(ahora - ultimo);
    const dt = ultimo ? Math.min(0.05, (ahora - ultimo) / 1000) : 1 / 60;
    ultimo = ahora;
    let sigue = false;
    const calma = reducido();
    for (const k of CLAVES_ORBITA) {
      const q = goal[k] - orb[k];
      if (Math.abs(q) > 0.0008) {
        orb[k] += calma ? q : q * (1 - Math.exp(-dt * 6));
        sucio = true;
        if (!calma) sigue = true;
      }
    }
    for (const [slot, en] of entradas) {
      sucio = true;
      if (aplicarEntrada(slot, segundosDesde(en, ahora))) entradas.delete(slot);
      else sigue = true;
    }
    for (let i = salidas.length - 1; i >= 0; i--) {
      const s = salidas[i]!;
      sucio = true;
      if (aplicarSalida(s, segundosDesde(s, ahora))) {
        mundo.remove(s.objeto);
        liberarObjeto(s.objeto);
        salidas.splice(i, 1);
      } else sigue = true;
    }
    if (sucio) {
      sucio = false;
      dibujar();
    }
    // Lo que recién entra o sale empieza a contar ahora, con su primer cuadro
    // ya dibujado (ver `Entrada`).
    const dibujado = performance.now();
    for (const en of entradas.values()) if (en.inicio === null) en.inicio = dibujado + en.desfaseMs;
    for (const s of salidas) if (s.inicio === null) s.inicio = dibujado;
    if (sigue) programar();
    else ultimo = 0;
  }

  // ---- entrada y salida de equipos ----

  /** Aplica la entrada de `slot` a `t` segundos de su inicio (negativo:
   * todavía no empieza). `true` cuando terminó; con `t = Infinity` deja el
   * estado final. */
  function aplicarEntrada(slot: SlotEquipo, t: number): boolean {
    const s = escena.slots[slot];
    if (!s.presente) return true;
    const tc = Math.max(0, t);
    // Caída: rápida al inicio y frenando al llegar.
    const u = Math.min(1, tc / DUR_CAIDA_S);
    const e = 1 - Math.pow(1 - u, 3);
    let y = (1 - e) * ALTURA_CAIDA_M;
    if (u >= 1) {
      // Apoyo: un rebote mínimo, de 1 a 2 cm.
      const v = Math.min(1, (tc - DUR_CAIDA_S) / DUR_REBOTE_S);
      y = v < 1 ? REBOTE_M * Math.sin(Math.PI * v) : 0;
    }
    s.contenido.position.y = y;
    // La silueta se desvanece y la sombra se define a medida que se acerca.
    s.fantasma.visible = u < 1;
    s.fantasma.traverse((n) => {
      const m = (n as THREE.Mesh).material as THREE.Material | undefined;
      if (m && typeof m.userData.opacidadBase === 'number') m.opacity = m.userData.opacidadBase * (1 - u);
    });
    (s.sombra.material as THREE.Material).opacity = e;
    s.sombra.scale.setScalar(0.6 + 0.4 * e);
    // Encendido: el ámbar de los tubos sube de a poco, en cerca de 1 s.
    const durEncendido = s.luz ? DUR_ENCENDIDO_TUBOS_S : DUR_ENCENDIDO_S;
    const p = acotar((tc - DUR_CAIDA_S) / durEncendido, 0, 1);
    const suave = p * p * (3 - 2 * p);
    for (const m of s.emisivos) m.emissiveIntensity = (m.userData.intensidadObjetivo as number) * suave;
    if (s.luz) s.luz.intensity = (s.luz.userData.intensidadObjetivo as number) * suave;
    // Conexión: el cable se dibuja de un equipo al otro.
    const c = acotar((tc - DUR_CAIDA_S) / DUR_CABLE_S, 0, 1);
    for (const cable of escena.cables) {
      if (slot !== 'amplificador' && cable.userData.slot !== slot) continue;
      const g = cable.geometry;
      const total = g.index ? g.index.count : g.attributes.position!.count;
      g.setDrawRange(0, c >= 1 ? Infinity : Math.floor((total * c) / 3) * 3);
    }
    return tc >= DUR_CAIDA_S + Math.max(DUR_REBOTE_S, durEncendido, DUR_CABLE_S);
  }

  function prepararSalida(o: THREE.Object3D): THREE.Material[] {
    const materiales: THREE.Material[] = [];
    o.traverse((n) => {
      const luz = n as THREE.Light;
      if (luz.isLight) luz.intensity = 0;
      const m = (n as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      for (const x of Array.isArray(m) ? m : m ? [m] : []) {
        x.userData.opacidadSalida = x.opacity;
        x.transparent = true;
        x.needsUpdate = true;
        materiales.push(x);
      }
    });
    return materiales;
  }

  function aplicarSalida(s: Salida, t: number): boolean {
    // La marca del cuadro (`requestAnimationFrame`) puede quedar unos ms antes
    // del `inicio` tomado al terminar de dibujar el anterior: nunca negativo.
    const u = acotar(t / DUR_SALIDA_S, 0, 1);
    s.objeto.position.y = s.y0 + SUBIDA_SALIDA_M * u;
    for (const m of s.materiales) m.opacity = (m.userData.opacidadSalida as number) * (1 - u);
    return u >= 1;
  }

  // ---- gestos ----

  const raycaster = new THREE.Raycaster();
  // El umbral de línea por defecto es 1 m: la silueta (sólo líneas) de un
  // equipo ausente tendría una zona de arrastre de metros (ficha `sala3d`).
  raycaster.params.Line.threshold = 0.03;
  const planoSuelo = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const puntoSuelo = new THREE.Vector3();
  const planoMuro = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const puntoMuro = new THREE.Vector3();
  const punteros = new Map<number, { x: number; y: number }>();
  let gesto: Gesto | null = null;
  let pellizco = 0;
  let centroDedos: { x: number; y: number } | null = null;

  function ndc(ev: PointerEvent): THREE.Vector2 {
    const rect = el.canvas.getBoundingClientRect();
    return new THREE.Vector2(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
  }

  /** El Raycaster no mira la visibilidad: un muro oculto, una silueta
   * apagada o la mesa escondida no pueden atajar el toque. */
  function visibleEnCadena(o: THREE.Object3D | null): boolean {
    for (let n = o; n; n = n.parent) if (!n.visible) return false;
    return true;
  }

  /** Lo que se puede agarrar bajo el puntero, lo primero visible a lo largo
   * del rayo: un equipo o mueble (`userData.arrastrable`) o, si quien llama
   * los mueve, un elemento suelto del muro (`userData.elementoMuro`, con el
   * muro en `userData.superficie`). */
  function agarrableBajo(ev: PointerEvent): Agarrable | null {
    raycaster.setFromCamera(ndc(ev), camaraActiva());
    for (const impacto of raycaster.intersectObjects(escena.grupo.children, true)) {
      if (!visibleEnCadena(impacto.object)) continue;
      const marca = impacto.object.userData as { arrastrable?: ObjetivoArrastre; elementoMuro?: string; superficie?: MuroTocado };
      if (marca.arrastrable) return { tipo: 'objeto', objetivo: marca.arrastrable };
      if (marca.elementoMuro && marca.superficie && cb.onArrastrarElemento) return { tipo: 'elemento', id: marca.elementoMuro, muro: marca.superficie };
    }
    return null;
  }

  /** El centro de un elemento suelto en el marco de sala.ts, tal como se
   * dibuja ahora (`vActual`): a lo largo de su muro y en altura. */
  function centroElemento(id: string): { posM: number; alturaM: number } | null {
    for (const m of vActual.muros) {
      const p = m.piezas.find((x) => x.id === id);
      if (!p) continue;
      const lateral = m.nombre === 'izquierdo' || m.nombre === 'derecho';
      return { posM: (lateral ? m.a.y : m.a.x) + (p.u0 + p.u1) / 2, alturaM: (p.v0 + p.v1) / 2 };
    }
    return null;
  }

  /** ¿El muro se ve lo bastante de frente, desde este rayo, para seguir el
   * puntero sobre su cara? En planta (o rasante) se ve de canto. */
  function muroDeFrente(muro: MuroTocado): boolean {
    if (modo === 'planta') return false;
    const d = raycaster.ray.direction;
    return Math.abs(muro === 'izquierdo' || muro === 'derecho' ? d.x : d.z) >= COS_MIN_MURO_DE_FRENTE;
  }

  /** Dónde cae el puntero para un elemento de `muro`: sobre la cara interior
   * del muro (con altura) o, de canto, sobre el piso (`alturaM` null). */
  function puntoParaElemento(ev: PointerEvent, muro: MuroTocado, sobreMuro: boolean): { posM: number; alturaM: number | null } | null {
    const lateral = muro === 'izquierdo' || muro === 'derecho';
    if (!sobreMuro) {
      const p = puntoEnSuelo(ev);
      return p ? { posM: lateral ? p.y : p.x, alturaM: null } : null;
    }
    const m = vActual.muros.find((x) => x.nombre === muro);
    if (!m) return null;
    raycaster.setFromCamera(ndc(ev), camaraActiva());
    // La cara interior del muro pasa por su línea a–b (escenaSala3d.ts).
    planoMuro.normal.set(lateral ? 1 : 0, 0, lateral ? 0 : 1);
    planoMuro.constant = -(lateral ? m.a.x : m.a.y);
    if (!raycaster.ray.intersectPlane(planoMuro, puntoMuro)) return null;
    return { posM: lateral ? puntoMuro.z : puntoMuro.x, alturaM: puntoMuro.y };
  }

  /** El muro bajo el puntero: la primera malla visible tocada que no sea una
   * línea o una marca (`userData.sinToque`). El piso no cuenta. */
  function superficieBajo(ev: PointerEvent): MuroTocado | null {
    raycaster.setFromCamera(ndc(ev), camaraActiva());
    for (const impacto of raycaster.intersectObjects(escena.grupo.children, true)) {
      if (impacto.object.userData.sinToque || !visibleEnCadena(impacto.object)) continue;
      return (impacto.object.userData as { superficie?: MuroTocado }).superficie ?? null;
    }
    return null;
  }

  function puntoEnSuelo(ev: PointerEvent): Punto | null {
    raycaster.setFromCamera(ndc(ev), camaraActiva());
    return raycaster.ray.intersectPlane(planoSuelo, puntoSuelo) ? { x: puntoSuelo.x, y: puntoSuelo.z } : null;
  }

  function posicionDe(o: ObjetivoArrastre): Punto {
    switch (o) {
      case 'parlanteIzq':
        return vActual.parlanteIzq.posicion;
      case 'parlanteDer':
        return vActual.parlanteDer.posicion;
      case 'asiento':
        return vActual.asiento.posicion;
      case 'rack':
        return vActual.amplificador.posicion;
      case 'mesa':
        return vActual.mesa.posicion;
      case 'sub1':
        return vActual.subwoofers.sub1.posicion;
      case 'sub2':
        return vActual.subwoofers.sub2.posicion;
    }
  }

  function desplazar(dx: number, dy: number): void {
    const a = modo === 'planta' ? giroPlanta : orb.a;
    const k = (2 * orb.r * TN) / Math.max(1, el.vista.clientHeight);
    const f = k / (modo === 'planta' ? 1 : Math.max(0.35, Math.sin(orb.e)));
    goal.tx = orb.tx = acotar(goal.tx - Math.cos(a) * dx * k - Math.sin(a) * dy * f, limites.x0 - 2, limites.x1 + 2);
    goal.tz = orb.tz = acotar(goal.tz + Math.sin(a) * dx * k - Math.cos(a) * dy * f, limites.y0 - 2, limites.y1 + 2);
    marcarSucio();
  }

  function onDown(ev: PointerEvent): void {
    cb.onInteraccion();
    el.canvas.setPointerCapture(ev.pointerId);
    punteros.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (punteros.size >= 2) {
      // Dos dedos: desplazar y acercar. Un arrastre en curso termina aquí.
      if (gesto?.tipo === 'objeto' && gesto.objetivo && gesto.movido >= UMBRAL_TOQUE_PX) cb.onSoltar(gesto.objetivo);
      if (gesto?.tipo === 'elemento' && gesto.elemento && gesto.movido >= UMBRAL_TOQUE_PX) cb.onSoltarElemento?.(gesto.elemento.id);
      gesto = null;
      const [a, b] = [...punteros.values()] as [{ x: number; y: number }, { x: number; y: number }];
      pellizco = Math.hypot(a.x - b.x, a.y - b.y);
      centroDedos = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      return;
    }
    const agarre = ev.button === 0 && !ev.shiftKey ? agarrableBajo(ev) : null;
    if (agarre?.tipo === 'objeto') {
      const objetivo = agarre.objetivo;
      const p = puntoEnSuelo(ev);
      const pos = posicionDe(objetivo);
      gesto = { tipo: 'objeto', objetivo, elemento: null, desfase: p ? { x: pos.x - p.x, y: pos.y - p.y } : { x: 0, y: 0 }, x0: ev.clientX, y0: ev.clientY, movido: 0 };
      el.canvas.style.cursor = 'grabbing';
      ev.preventDefault();
      return;
    }
    const centro = agarre?.tipo === 'elemento' ? centroElemento(agarre.id) : null;
    if (agarre?.tipo === 'elemento' && centro) {
      // El rayo quedó puesto por `agarrableBajo`: se decide una vez, al agarrar,
      // si el elemento sigue al puntero sobre el muro o sobre el piso.
      const sobreMuro = muroDeFrente(agarre.muro);
      const p = puntoParaElemento(ev, agarre.muro, sobreMuro);
      const desfase = p ? { x: centro.posM - p.posM, y: p.alturaM === null ? 0 : centro.alturaM - p.alturaM } : { x: 0, y: 0 };
      gesto = { tipo: 'elemento', objetivo: null, elemento: { id: agarre.id, muro: agarre.muro, sobreMuro }, desfase, x0: ev.clientX, y0: ev.clientY, movido: 0 };
      el.canvas.style.cursor = 'grabbing';
      ev.preventDefault();
      return;
    }
    // Fondo: gira en 3D y desplaza en planta; botón derecho o Mayús, desplaza.
    const desplaza = ev.button === 2 || ev.shiftKey || modo === 'planta';
    gesto = { tipo: desplaza ? 'desplazar' : 'orbita', objetivo: null, elemento: null, desfase: { x: 0, y: 0 }, x0: ev.clientX, y0: ev.clientY, movido: 0 };
  }

  function onMove(ev: PointerEvent): void {
    const previo = punteros.get(ev.pointerId);
    if (!previo) {
      // Sin botón apretado: sólo la señal de qué se puede agarrar.
      el.canvas.style.cursor = agarrableBajo(ev) ? 'grab' : '';
      return;
    }
    const dx = ev.clientX - previo.x;
    const dy = ev.clientY - previo.y;
    punteros.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (punteros.size >= 2) {
      const [a, b] = [...punteros.values()] as [{ x: number; y: number }, { x: number; y: number }];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (centroDedos) desplazar(c.x - centroDedos.x, c.y - centroDedos.y);
      if (pellizco > 0 && d > 0) goal.r = orb.r = acotar((goal.r * pellizco) / d, RADIO_MIN, RADIO_MAX);
      pellizco = d;
      centroDedos = c;
      marcarSucio();
      return;
    }
    if (!gesto) return;
    gesto.movido = Math.max(gesto.movido, Math.hypot(ev.clientX - gesto.x0, ev.clientY - gesto.y0));
    if (gesto.tipo === 'objeto') {
      if (gesto.movido < UMBRAL_TOQUE_PX || !gesto.objetivo) return;
      const p = puntoEnSuelo(ev);
      if (p) cb.onArrastrar(gesto.objetivo, { x: p.x + gesto.desfase.x, y: p.y + gesto.desfase.y });
      return;
    }
    if (gesto.tipo === 'elemento') {
      const g = gesto.elemento;
      if (gesto.movido < UMBRAL_TOQUE_PX || !g || !cb.onArrastrarElemento) return;
      const p = puntoParaElemento(ev, g.muro, g.sobreMuro);
      const c = centroElemento(g.id);
      if (!p || !c) return;
      // De canto, la altura no cambia.
      cb.onArrastrarElemento(g.id, p.posM + gesto.desfase.x, p.alturaM === null ? c.alturaM : p.alturaM + gesto.desfase.y);
      return;
    }
    if (gesto.tipo === 'desplazar') {
      desplazar(dx, dy);
      return;
    }
    goal.a = orb.a = orb.a - dx * 0.007;
    goal.e = orb.e = acotar(orb.e + dy * 0.006, ALTURA_MIN_RAD, ALTURA_MAX_RAD);
    marcarSucio();
  }

  function onUp(ev: PointerEvent, cancelado: boolean): void {
    if (el.canvas.hasPointerCapture(ev.pointerId)) el.canvas.releasePointerCapture(ev.pointerId);
    punteros.delete(ev.pointerId);
    if (punteros.size < 2) {
      pellizco = 0;
      centroDedos = null;
    }
    if (!gesto) return;
    const g = gesto;
    gesto = null;
    if (g.tipo === 'elemento' && g.elemento) {
      el.canvas.style.cursor = '';
      if (g.movido >= UMBRAL_TOQUE_PX) cb.onSoltarElemento?.(g.elemento.id);
      else if (!cancelado) cb.onTocarElemento?.(g.elemento.id, g.elemento.muro);
      return;
    }
    if (g.tipo !== 'objeto' || !g.objetivo) {
      // Un toque en el fondo, sin girar ni desplazar: ¿cayó en un muro?
      if (!cancelado && g.movido < UMBRAL_TOQUE_PX && cb.onTocarSuperficie) {
        const muro = superficieBajo(ev);
        if (muro) cb.onTocarSuperficie(muro);
      }
      return;
    }
    el.canvas.style.cursor = '';
    if (g.movido >= UMBRAL_TOQUE_PX) cb.onSoltar(g.objetivo);
    else if (!cancelado) cb.onTocar(g.objetivo);
  }

  const onPointerUp = (ev: PointerEvent): void => onUp(ev, false);
  const onPointerCancel = (ev: PointerEvent): void => onUp(ev, true);
  function onWheel(ev: WheelEvent): void {
    ev.preventDefault();
    cb.onInteraccion();
    goal.r = acotar(goal.r * Math.exp(ev.deltaY * 0.001), RADIO_MIN, RADIO_MAX);
    marcarSucio();
  }
  function onContextMenu(ev: Event): void {
    ev.preventDefault();
  }
  /** Con el foco en la vista (`tabindex="0"` en sala3d.html): en 3D las
   * flechas giran la vista como arrastrar el fondo, y con Mayús la desplazan;
   * en planta la desplazan; + y − acercan y alejan. Ctrl, Alt y Cmd quedan
   * para el navegador. La cámara llega deslizándose; con «reducir
   * movimiento», de un paso (`cuadro`). */
  function onKeyDown(ev: KeyboardEvent): void {
    if (ev.ctrlKey || ev.altKey || ev.metaKey) return;
    const acercar = ev.key === '+' || ev.key === '=' ? 1 : ev.key === '-' || ev.key === '_' ? -1 : 0;
    const flecha = FLECHAS[ev.key];
    if (!acercar && !flecha) return;
    ev.preventDefault();
    cb.onInteraccion();
    if (acercar) goal.r = acotar(acercar > 0 ? goal.r * PASO_ACERCAR : goal.r / PASO_ACERCAR, RADIO_MIN, RADIO_MAX);
    else if (flecha && (modo === 'planta' || ev.shiftKey)) desplazar(-flecha.x * PASO_DESPLAZAR_PX, -flecha.y * PASO_DESPLAZAR_PX);
    else if (flecha) {
      goal.a -= flecha.x * PASO_GIRO_RAD;
      goal.e = acotar(goal.e - flecha.y * PASO_ALTURA_RAD, ALTURA_MIN_RAD, ALTURA_MAX_RAD);
    }
    marcarSucio();
  }
  el.canvas.addEventListener('keydown', onKeyDown);
  el.canvas.addEventListener('pointerdown', onDown);
  el.canvas.addEventListener('pointermove', onMove);
  el.canvas.addEventListener('pointerup', onPointerUp);
  el.canvas.addEventListener('pointercancel', onPointerCancel);
  el.canvas.addEventListener('wheel', onWheel, { passive: false });
  el.canvas.addEventListener('contextmenu', onContextMenu);

  // ---- tamaño ----

  let primerTamano = true;
  function redimensionar(): void {
    const ancho = Math.max(1, el.vista.clientWidth);
    const alto = Math.max(1, el.vista.clientHeight);
    renderer.setSize(ancho, alto, false);
    noContarProximos();
    camaras.perspectiva.aspect = ancho / alto;
    camaras.perspectiva.updateProjectionMatrix();
    if (!enFoco) {
      encuadre();
      if (primerTamano) {
        Object.assign(orb, goal);
        primerTamano = false;
      }
    }
    marcarSucio();
  }
  const observador = new ResizeObserver(redimensionar);
  observador.observe(el.vista);
  redimensionar();
  // Con la pestaña oculta no hay cuadros: el primero al volver no mide nada.
  document.addEventListener('visibilitychange', noContarProximos);

  // ---- interfaz pública ----

  function terminarAnimaciones(): void {
    for (const slot of entradas.keys()) aplicarEntrada(slot, Infinity);
    entradas.clear();
    for (const s of salidas) {
      mundo.remove(s.objeto);
      liberarObjeto(s.objeto);
    }
    salidas.length = 0;
    if (enFoco) vistaGeneral();
    Object.assign(orb, goal);
    marcarSucio();
  }

  function actualizar(v: DisposicionVisualSala3d, extras: ExtrasEscena, cambio?: CambioEquipos): void {
    const animar = !!cambio && !reducido();
    if (cambio && animar) {
      for (const slot of cambio.salen) {
        entradas.delete(slot);
        const o = escena.extraerContenido(slot);
        if (o) {
          mundo.add(o);
          salidas.push({ objeto: o, inicio: null, y0: o.position.y, materiales: prepararSalida(o) });
        }
      }
    }
    mundo.remove(escena.grupo);
    escena.dispose();
    escena = construirEscenaSala3d(v, extras);
    mundo.add(escena.grupo);
    noContarProximos();
    vActual = v;
    if (!limitesIguales(limites, v.limites)) {
      limites = v.limites;
      luces.ajustar(limites);
      if (!enFoco) encuadre();
    }
    if (cambio && animar) {
      for (const slot of cambio.entran) {
        // El segundo de un par (parlantes o subwoofers) cae un poco después.
        const segundo = (slot === 'parlanteDer' && cambio.entran.includes('parlanteIzq')) || (slot === 'sub2' && cambio.entran.includes('sub1'));
        // Empieza a contar cuando se dibuje su primer cuadro (`cuadro`).
        entradas.set(slot, { inicio: null, desfaseMs: segundo ? DESFASE_PARLANTES_S * 1000 : 0 });
      }
      if (cambio.enfocar) enfocar(cambio.enfocar);
    }
    // La escena nueva sale en reposo: lo que sigue cayendo vuelve a su punto
    // antes del próximo cuadro.
    const ahora = performance.now();
    for (const [slot, en] of entradas) aplicarEntrada(slot, segundosDesde(en, ahora));
    marcarSucio();
  }

  function moverEnVivo(v: DisposicionVisualSala3d, extras: ExtrasEscena): void {
    vActual = v;
    escena.moverEquipos(v, extras);
    const ahora = performance.now();
    for (const [slot, en] of entradas) aplicarEntrada(slot, segundosDesde(en, ahora));
    marcarSucio();
  }

  function alternarPlanta(): ModoCamara {
    terminarAnimaciones();
    modo = modo === 'vista3d' ? 'planta' : 'vista3d';
    vistaGeneral();
    Object.assign(orb, goal);
    marcarSucio();
    return modo;
  }

  function centrar(): void {
    vistaGeneral();
    if (reducido()) Object.assign(orb, goal);
    marcarSucio();
  }

  /** Donde queda la cámara en 3D con esta órbita (misma cuenta que `dibujar`). */
  function posicionOrbita(o: Orbita): THREE.Vector3 {
    const c = Math.cos(o.e);
    return new THREE.Vector3(o.tx + Math.sin(o.a) * c * o.r, o.ty + Math.sin(o.e) * o.r, o.tz + Math.cos(o.a) * c * o.r);
  }

  /** Si el muro elegido en el panel queda oculto desde donde va la cámara,
   * la cámara pasa al otro lado: espeja el giro de izquierda a derecha (muros
   * laterales) o de adelante hacia atrás (parlantes y fondo). En planta se ven
   * todos: no hace nada. */
  function mostrarMuro(muro: MuroTocado): void {
    if (modo !== 'vista3d' || !escena.muroOcultoDesde(muro, posicionOrbita(goal))) return;
    normalizarGiro();
    goal.a = muro === 'izquierdo' || muro === 'derecho' ? -goal.a : Math.PI - goal.a;
    // El camino corto: que la cámara no dé la vuelta larga alrededor de la sala.
    while (goal.a - orb.a > Math.PI) goal.a -= 2 * Math.PI;
    while (goal.a - orb.a < -Math.PI) goal.a += 2 * Math.PI;
    enFoco = false;
    if (reducido()) Object.assign(orb, goal);
    marcarSucio();
  }

  function volverAVistaGeneral(): void {
    vistaGeneral();
    if (reducido()) Object.assign(orb, goal);
    marcarSucio();
  }

  function dispose(): void {
    disposed = true;
    observador.disconnect();
    document.removeEventListener('visibilitychange', noContarProximos);
    el.canvas.removeEventListener('keydown', onKeyDown);
    el.canvas.removeEventListener('pointerdown', onDown);
    el.canvas.removeEventListener('pointermove', onMove);
    el.canvas.removeEventListener('pointerup', onPointerUp);
    el.canvas.removeEventListener('pointercancel', onPointerCancel);
    el.canvas.removeEventListener('wheel', onWheel);
    el.canvas.removeEventListener('contextmenu', onContextMenu);
    for (const s of salidas) liberarObjeto(s.objeto);
    salidas.length = 0;
    entradas.clear();
    etiquetasCota.forEach((s) => s.remove());
    etiquetasCota.length = 0;
    escena.dispose();
    luces.dispose();
    entorno.dispose();
    liberarTexturasSala3d();
    renderer.dispose();
  }

  return {
    actualizar,
    moverEnVivo,
    modo: () => modo,
    alternarPlanta,
    centrar,
    mostrarMuro,
    volverAVistaGeneral,
    terminarAnimaciones,
    ponerEtiquetaAngulo(texto: string | null): void {
      textoAngulo = texto;
      marcarSucio();
    },
    ponerSombras(encendidas: boolean): void {
      if (!luces.ponerSombras(encendidas)) return;
      // El próximo dibujo vuelve a compilar los materiales.
      noContarProximos();
      marcarSucio();
    },
    dispose,
  };
}
