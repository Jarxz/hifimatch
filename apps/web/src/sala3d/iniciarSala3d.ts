/**
 * Pegamento de DOM para la escena 3D (canvas real, `ResizeObserver`,
 * detección de WebGL, órbita de cámara con el puntero, arrastre de
 * parlantes/asiento/rack/mesa, botones "Planta ↔ Ver 3D" y "Centrar") —
 * impuro, no testeable con `node --test`; ver la sección de verificación
 * del plan de este incremento (Chrome real).
 *
 * Arrastre: un parlante, el asiento, el rack (amplificador/streamer/DAC,
 * como un solo objeto) o la mesa se detecta con un raycaster contra los
 * objetos marcados `userData.arrastrable` (ver escenaSala3d.ts) y se mueve
 * intersectando el rayo del puntero con el plano y=0 (el piso) — funciona
 * en los dos modos de cámara (perspectiva y ortográfica: Raycaster.
 * setFromCamera soporta ambas, verificado contra el three.js instalado).
 * Si el pointerdown no toca ningún objeto marcado, se cae al comportamiento
 * de siempre (orbitar la cámara, sólo en modo 'orbital').
 *
 * "Medidas" editables quedan afuera a propósito — ver sala3d.md sobre qué
 * sigue pendiente.
 */
import * as THREE from 'three';
import { construirEscenaSala3d, crearCamaras, encuadrarOrtografica, ajustarAspectoPerspectiva } from './escenaSala3d.ts';
import type { EscenaSala3d, CamarasSala3d } from './escenaSala3d.ts';
import type { DisposicionVisualSala3d, LimitesSala } from './geometriaSala3d.ts';
import type { Punto } from '../../../../packages/engine/src/sala.ts';

/** Lo único que se puede arrastrar en esta escena — ver el tag
 * `userData.arrastrable` que pone escenaSala3d.ts en cada objeto. 'rack'
 * cubre amplificador/streamer/DAC: las tres mallas llevan ese mismo tag, así
 * que tocar cualquiera mueve al grupo entero (ver RefsMovibles en
 * escenaSala3d.ts). */
export type ObjetivoArrastreSala3d = 'parlanteIzq' | 'parlanteDer' | 'asiento' | 'rack' | 'mesa';

export interface CallbacksArrastreSala3d {
  /** `puntoM` ya está en el marco de sala.ts (x=ancho, y=profundidad) —
   * quien llama decide qué disposición recalcular (ver entradaPrueba.ts);
   * este módulo no sabe de `calcularDisposicionManual` ni de `Sala`. */
  onArrastrar(objetivo: ObjetivoArrastreSala3d, puntoM: Punto): void;
  onSoltar(): void;
}

export interface ElementosSala3d {
  canvas: HTMLCanvasElement;
  /** Define el tamaño en píxeles del lienzo (CSS, vía `aspect-ratio`) —
   * el propio `<canvas>` no es fiable para esto antes del primer render. */
  contenedor: HTMLElement;
  botonModo: HTMLButtonElement;
  botonCentrar: HTMLButtonElement;
  avisoSinWebgl: HTMLElement;
}

export interface TextosSala3d {
  botonPlanta: string;
  botonVer3d: string;
}

export interface ControladorSala3d {
  /** Reconstruye la escena entera a partir de una disposición nueva — ver
   * `escenaSala3d.ts` sobre el alcance de "reconstrucción completa" en
   * este incremento. Recentra sólo si cambiaron los límites de la sala
   * (abrir/cerrar un lado cambia el encuadre; mover un equipo no). Usar al
   * TERMINAR un arrastre (onSoltar), no en cada pointermove — ver
   * `moverEnVivo` para eso. */
  actualizar(v: DisposicionVisualSala3d): void;
  /** Reposiciona parlante izq/der, asiento, rack y mesa sin reconstruir la
   * escena — ver `EscenaSala3d.moverEquipos`. Para cada pointermove de un
   * arrastre (`onArrastrar`); barato a propósito. */
  moverEnVivo(v: Pick<DisposicionVisualSala3d, 'parlanteIzq' | 'parlanteDer' | 'asiento' | 'apoyoParlantes' | 'amplificador' | 'streamer' | 'dac' | 'mesa'>): void;
  dispose(): void;
}

function soportaWebgl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

function limitesIguales(a: LimitesSala, b: LimitesSala): boolean {
  return a.x0 === b.x0 && a.x1 === b.x1 && a.y0 === b.y0 && a.y1 === b.y1 && a.altoM === b.altoM;
}

/**
 * Arranca la escena en `el.canvas`. Devuelve `null` cuando este navegador
 * no soporta WebGL — quien llama decide el respaldo (mensaje ya visible
 * en el propio marcado, ver `index.html`); este módulo no inventa uno.
 */
export function iniciarSala3d(el: ElementosSala3d, textos: TextosSala3d, inicial: DisposicionVisualSala3d, cb: CallbacksArrastreSala3d): ControladorSala3d | null {
  if (!soportaWebgl()) {
    el.avisoSinWebgl.classList.remove('hidden');
    el.canvas.classList.add('hidden');
    el.botonModo.classList.add('hidden');
    el.botonCentrar.classList.add('hidden');
    return null;
  }

  const renderer = new THREE.WebGLRenderer({ canvas: el.canvas, antialias: true });
  // Tope de 2 pese a devicePixelRatio real: presupuesto de rendimiento de
  // sala3d-especificacion.md — a diferencia de ar/sesion.ts (sin tope),
  // que corre una sesión XR corta, no un visor que puede quedar abierto rato.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  // PCFSoftShadowMap está deprecado en esta versión de three.js — el
  // renderer ya caía solo a PCFShadowMap (con una advertencia en consola
  // en cada cuadro); declararlo directo evita la advertencia sin cambiar
  // el resultado.
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const camaras: CamarasSala3d = crearCamaras();
  let modo: 'planta' | 'orbital' = 'orbital';
  let escena: EscenaSala3d = construirEscenaSala3d(inicial);
  let limites: LimitesSala = inicial.limites;
  let disposed = false;

  // Arrastre de parlantes/asiento — raycaster reutilizado (sin asignar uno
  // nuevo por evento) contra el plano y=0 (el piso: ver escenaSala3d.ts,
  // la malla de piso está centrada en y=-0.02 mirando hacia arriba, así que
  // y=0 es su cara de encima). El punto de intersección NO se recorta al
  // margen de muro acá: calcularDisposicionManual/AsientoManual (llamadas
  // por quien use este módulo) ya recortan, y recortar dos veces con datos
  // distintos (límites visuales extendidos por abiertaHacia vs. la Sala
  // real que ve el motor) sólo podría confundir uno con el otro.
  const raycaster = new THREE.Raycaster();
  // El umbral de línea del Raycaster por defecto es 1 (en unidades de
  // mundo — acá, 1 METRO: ver Raycaster.js). El contorno "fantasma" de un
  // equipo ausente (fantasma() en escenaSala3d.ts) son sólo líneas
  // (EdgesGeometry), así que con el default cada arista tenía un radio de
  // captura de un metro entero — una caja de 0,22×0,28 m terminaba con una
  // zona de arrastre de varios metros cuadrados. Encontrado al verificar el
  // arrastre del rack (streamer/DAC, ausentes por defecto, son fantasma) con
  // un barrido real de cursor en Chrome: un blob "grab" de ~4,7 m² donde
  // debía haber uno de ~0,2 m². Nunca se vio con parlante/asiento porque
  // ambos arrancan presentes (caja sólida, sin este problema) en toda
  // verificación anterior.
  raycaster.params.Line.threshold = 0.03;
  const planoSuelo = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const puntoSuelo = new THREE.Vector3();
  let arrastreObjetivo: ObjetivoArrastreSala3d | null = null;

  function ndcDesdeEvento(ev: PointerEvent): THREE.Vector2 {
    const rect = el.canvas.getBoundingClientRect();
    return new THREE.Vector2(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
  }

  function camaraActiva(): THREE.Camera {
    return modo === 'planta' ? camaras.ortografica : camaras.perspectiva;
  }

  /** Objeto arrastrable bajo el puntero, si hay alguno — sube por
   * `.parent` desde el primer impacto hasta encontrar el tag (un parlante
   * es un THREE.Group con mallas hijas: el raycast recursivo golpea una
   * malla hija, nunca el grupo tageado directamente). */
  function objetivoBajoPuntero(ev: PointerEvent): ObjetivoArrastreSala3d | null {
    raycaster.setFromCamera(ndcDesdeEvento(ev), camaraActiva());
    const impactos = raycaster.intersectObjects(escena.grupo.children, true);
    for (const impacto of impactos) {
      let o: THREE.Object3D | null = impacto.object;
      while (o) {
        const tag = (o.userData as { arrastrable?: ObjetivoArrastreSala3d }).arrastrable;
        if (tag) return tag;
        o = o.parent;
      }
    }
    return null;
  }

  let cuadroProgramado = false;
  function dibujar(): void {
    cuadroProgramado = false;
    if (disposed) return;
    renderer.render(escena.grupo, modo === 'planta' ? camaras.ortografica : camaras.perspectiva);
  }
  function marcarSucio(): void {
    if (cuadroProgramado || disposed) return;
    cuadroProgramado = true;
    requestAnimationFrame(dibujar);
  }

  // Órbita con el puntero (rotar alrededor del centro de la sala) — nunca
  // arrastra objetos, sólo mueve la cámara. Sin efecto en modo 'planta'.
  let azimutRad = 0;
  let elevacionRad = 0.55;

  function aplicarOrbita(): void {
    const centroX = (limites.x0 + limites.x1) / 2;
    const centroY = (limites.y0 + limites.y1) / 2;
    const anchoM = limites.x1 - limites.x0;
    const largoM = limites.y1 - limites.y0;
    const radio = Math.max(anchoM, largoM) * 1.3 + 1.5;
    const elevacionClamp = Math.max(0.08, Math.min(1.45, elevacionRad));
    // Sin techo (ver escenaSala3d.ts), la sala sólo se ve completa desde
    // afuera si la cámara queda por ENCIMA del muro más alto — por eso la
    // altura parte de `limites.altoM`, no sólo de la órbita: con sólo
    // `radio*sin(elevación)` la cámara quedaba a la altura del muro mismo
    // (mirando directo a su cara exterior, de cerca) en vez de por arriba
    // mirando hacia adentro.
    camaras.perspectiva.position.set(
      centroX + radio * Math.sin(azimutRad) * Math.cos(elevacionClamp),
      limites.altoM * 1.15 + radio * Math.sin(elevacionClamp),
      centroY - radio * Math.cos(azimutRad) * Math.cos(elevacionClamp)
    );
    camaras.perspectiva.lookAt(centroX, limites.altoM * 0.4, centroY);
  }

  function tamanoPx(): { anchoPx: number; altoPx: number } {
    const rect = el.contenedor.getBoundingClientRect();
    return { anchoPx: Math.max(1, Math.round(rect.width)), altoPx: Math.max(1, Math.round(rect.height)) };
  }

  function encuadrarTodo(): void {
    const { anchoPx, altoPx } = tamanoPx();
    encuadrarOrtografica(camaras.ortografica, limites, anchoPx, altoPx);
    ajustarAspectoPerspectiva(camaras.perspectiva, anchoPx, altoPx);
    aplicarOrbita();
    marcarSucio();
  }

  function redimensionar(): void {
    const { anchoPx, altoPx } = tamanoPx();
    renderer.setSize(anchoPx, altoPx, false);
    encuadrarOrtografica(camaras.ortografica, limites, anchoPx, altoPx);
    ajustarAspectoPerspectiva(camaras.perspectiva, anchoPx, altoPx);
    marcarSucio();
  }

  const resizeObserver = new ResizeObserver(redimensionar);
  resizeObserver.observe(el.contenedor);
  redimensionar();
  aplicarOrbita();
  marcarSucio();

  let arrastrando = false;
  let ultimoX = 0;
  let ultimoY = 0;
  function onPointerDown(ev: PointerEvent): void {
    const objetivo = objetivoBajoPuntero(ev);
    if (objetivo) {
      arrastreObjetivo = objetivo;
      el.canvas.style.cursor = 'grabbing';
      el.canvas.setPointerCapture(ev.pointerId);
      ev.preventDefault();
      return;
    }
    if (modo !== 'orbital') return;
    arrastrando = true;
    ultimoX = ev.clientX;
    ultimoY = ev.clientY;
    el.canvas.setPointerCapture(ev.pointerId);
  }
  function onPointerMove(ev: PointerEvent): void {
    if (arrastreObjetivo) {
      raycaster.setFromCamera(ndcDesdeEvento(ev), camaraActiva());
      if (raycaster.ray.intersectPlane(planoSuelo, puntoSuelo)) cb.onArrastrar(arrastreObjetivo, { x: puntoSuelo.x, y: puntoSuelo.z });
      return;
    }
    if (arrastrando) {
      azimutRad -= (ev.clientX - ultimoX) * 0.006;
      elevacionRad += (ev.clientY - ultimoY) * 0.006;
      ultimoX = ev.clientX;
      ultimoY = ev.clientY;
      aplicarOrbita();
      marcarSucio();
      return;
    }
    // Ninguno de los dos: sólo afordancia visual (¿qué hay bajo el puntero
    // ahora?) — un raycast por evento de puntero real, no por cuadro.
    el.canvas.style.cursor = objetivoBajoPuntero(ev) ? 'grab' : '';
  }
  function onPointerUp(ev: PointerEvent): void {
    if (arrastreObjetivo) {
      arrastreObjetivo = null;
      el.canvas.style.cursor = '';
      if (el.canvas.hasPointerCapture(ev.pointerId)) el.canvas.releasePointerCapture(ev.pointerId);
      cb.onSoltar();
      return;
    }
    arrastrando = false;
    if (el.canvas.hasPointerCapture(ev.pointerId)) el.canvas.releasePointerCapture(ev.pointerId);
  }
  el.canvas.addEventListener('pointerdown', onPointerDown);
  el.canvas.addEventListener('pointermove', onPointerMove);
  el.canvas.addEventListener('pointerup', onPointerUp);
  el.canvas.addEventListener('pointercancel', onPointerUp);

  function etiquetaModo(): string {
    return modo === 'orbital' ? textos.botonPlanta : textos.botonVer3d;
  }
  el.botonModo.textContent = etiquetaModo();
  function onClickModo(): void {
    modo = modo === 'orbital' ? 'planta' : 'orbital';
    el.botonModo.textContent = etiquetaModo();
    marcarSucio();
  }
  function onClickCentrar(): void {
    azimutRad = 0;
    elevacionRad = 0.35;
    encuadrarTodo();
  }
  el.botonModo.addEventListener('click', onClickModo);
  el.botonCentrar.addEventListener('click', onClickCentrar);

  function actualizar(v: DisposicionVisualSala3d): void {
    escena.dispose();
    escena = construirEscenaSala3d(v);
    const limitesCambiaron = !limitesIguales(limites, v.limites);
    limites = v.limites;
    if (limitesCambiaron) encuadrarTodo();
    else marcarSucio();
  }

  function moverEnVivo(v: Pick<DisposicionVisualSala3d, 'parlanteIzq' | 'parlanteDer' | 'asiento' | 'apoyoParlantes' | 'amplificador' | 'streamer' | 'dac' | 'mesa'>): void {
    escena.moverEquipos(v);
    marcarSucio();
  }

  function dispose(): void {
    disposed = true;
    resizeObserver.disconnect();
    el.canvas.removeEventListener('pointerdown', onPointerDown);
    el.canvas.removeEventListener('pointermove', onPointerMove);
    el.canvas.removeEventListener('pointerup', onPointerUp);
    el.canvas.removeEventListener('pointercancel', onPointerUp);
    el.botonModo.removeEventListener('click', onClickModo);
    el.botonCentrar.removeEventListener('click', onClickCentrar);
    escena.dispose();
    renderer.dispose();
  }

  return { actualizar, moverEnVivo, dispose };
}
