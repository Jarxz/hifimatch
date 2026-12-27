/**
 * Bootstrap de sala3d-prueba.html — página separada (ver vite.ar.config.ts)
 * porque `three` no puede entrar al grafo de `main.ts`: `vite-plugin-
 * singlefile` inlinea cualquier import, estático o dinámico, alcanzable
 * desde `index.html` (lo confirmado fue que un `import('three')` dinámico
 * igual terminó en `dist/index.html`, 1,7 MB, y disparó el canario de
 * `verificar-build.mjs`). Mismo motivo por el que AR vive en `ar.html`.
 *
 * Lee la sala/equipos de la query string (`estadoUrlPrueba.ts`) en vez de
 * en vivo desde el `estado` de `main.ts` — son documentos HTML distintos,
 * no hay memoria de JS que compartir entre ambos sin pasar por la URL.
 *
 * Posiciones manuales de parlante izq/der, asiento, rack y mesa (incremento
 * de arrastre): cinco overrides independientes, en memoria. Sin "candado" —
 * main.ts lo necesita para que el comparador original/modificado avise si
 * difieren (ver estado.ts), algo que esta página de prueba no tiene; acá
 * mover el asiento simplemente lo fija, como si el candado ya estuviera
 * abierto. Mientras el asiento siga sin moverse, sigue derivándose solo de
 * los parlantes (calcularDisposicionManual → puntoDulceDesdeParlantes),
 * igual que en el sitio real con el candado cerrado. Rack y mesa no tienen
 * ese concepto de "automático acústico": sin override caen al ancla fija
 * que ya resuelve `construirDisposicionVisual` (ver geometriaSala3d.ts).
 */
import { decodificarEstadoPrueba, codificarEstadoPrueba } from './estadoUrlPrueba.ts';
import { construirDisposicionVisual, ANCLA_RACK_SEPARACION_M, MARGEN_MESA_M } from './geometriaSala3d.ts';
import { iniciarSala3d } from './iniciarSala3d.ts';
import type { ObjetivoArrastreSala3d } from './iniciarSala3d.ts';
import { calcularDisposicion, calcularDisposicionManual, calcularDisposicionAsientoManual, clampPosicionParlante, MARGEN_MURO_MIN_M } from '../../../../packages/engine/src/sala.ts';
import type { Punto } from '../../../../packages/engine/src/sala.ts';

/** El rack no es un punto: streamer/DAC se dibujan a ±ANCLA_RACK_SEPARACION_M
 * del centro que se arrastra acá (ver geometriaSala3d.ts). Si sólo se
 * recorta el centro al margen normal, streamer/DAC pueden terminar fuera de
 * la sala cuando el centro queda cerca de una pared — confirmado
 * arrastrando el rack a una esquina en la verificación de este incremento
 * (el contorno fantasma de streamer asomaba por fuera del muro izquierdo).
 * Un margen más ancho en el centro evita que el borde del grupo salga. */
const MARGEN_RACK_M = MARGEN_MURO_MIN_M + ANCLA_RACK_SEPARACION_M;
/** La mesa tampoco es un punto: es más ancha (1,2 m) que el margen normal
 * de pared — mismo problema que el rack, mismo arreglo (margen de
 * arrastre = mitad de su propio tamaño, ver MARGEN_MESA_M). */

const estado = decodificarEstadoPrueba(location.search.replace(/^\?/, ''));

let parlanteIzqManual: Punto | null = estado.posicionParlanteIzq ?? null;
let parlanteDerManual: Punto | null = estado.posicionParlanteDer ?? null;
let asientoManual: Punto | null = estado.posicionAsiento ?? null;
let rackManual: Punto | null = estado.posicionRack ?? null;
let mesaManual: Punto | null = estado.posicionMesa ?? null;

function disposicionActual() {
  const auto = calcularDisposicion(estado.sala);
  if (!parlanteIzqManual && !parlanteDerManual && !asientoManual) return auto;
  const izq = parlanteIzqManual ?? auto.parlanteIzq;
  const der = parlanteDerManual ?? auto.parlanteDer;
  return asientoManual ? calcularDisposicionAsientoManual(estado.sala, izq, der, asientoManual) : calcularDisposicionManual(estado.sala, izq, der);
}

function visualActual() {
  return construirDisposicionVisual(
    estado.sala,
    disposicionActual(),
    estado,
    estado.parlanteIzq,
    estado.parlanteDer,
    { amplificador: estado.amplificador, streamer: estado.streamer, dac: estado.dac },
    rackManual ?? undefined,
    mesaManual ?? undefined
  );
}

const canvas = document.getElementById('sala3d-canvas') as HTMLCanvasElement;
const contenedor = document.getElementById('sala3d-contenedor') as HTMLElement;
const botonModo = document.getElementById('btn-sala3d-modo') as HTMLButtonElement;
const botonCentrar = document.getElementById('btn-sala3d-centrar') as HTMLButtonElement;
const avisoSinWebgl = document.getElementById('sala3d-sin-webgl') as HTMLElement;

const controlador = iniciarSala3d({ canvas, contenedor, botonModo, botonCentrar, avisoSinWebgl }, { botonPlanta: 'Planta', botonVer3d: 'Ver 3D' }, visualActual(), {
  onArrastrar(objetivo: ObjetivoArrastreSala3d, puntoM: Punto) {
    // Recortado al margen de muro ACÁ, no sólo al renderizar: calcularDisposicionManual/
    // AsientoManual ya recortan para dibujar, pero si no se recorta también
    // lo que se guarda en parlanteXManual/asientoManual/rackManual/mesaManual,
    // la URL terminaría codificando el punto crudo del piso (incluso fuera
    // de la sala) en vez del punto que realmente se ve — mismo criterio que
    // ya usa arrastre.ts en el plano 2D real. clampPosicionParlante es
    // geometría genérica (un punto, una sala, un margen): sirve igual para
    // rack/mesa pese al nombre.
    const margen = objetivo === 'rack' ? MARGEN_RACK_M : objetivo === 'mesa' ? MARGEN_MESA_M : undefined;
    const puntoRecortado = clampPosicionParlante(puntoM, estado.sala, margen);
    if (objetivo === 'parlanteIzq') parlanteIzqManual = puntoRecortado;
    else if (objetivo === 'parlanteDer') parlanteDerManual = puntoRecortado;
    else if (objetivo === 'asiento') asientoManual = puntoRecortado;
    else if (objetivo === 'rack') rackManual = puntoRecortado;
    else mesaManual = puntoRecortado;
    controlador?.moverEnVivo(visualActual());
  },
  onSoltar() {
    // Reconstrucción completa recién al soltar (el ancho del mueble bajo
    // los parlantes, entre otras cosas, no se actualiza en moverEnVivo —
    // ver escenaSala3d.ts) y la URL pasa a reflejar la posición nueva, para
    // que recargar o compartir el link mantenga lo que se arrastró.
    controlador?.actualizar(visualActual());
    history.replaceState(
      null,
      '',
      '?' +
        codificarEstadoPrueba({
          ...estado,
          posicionParlanteIzq: parlanteIzqManual ?? undefined,
          posicionParlanteDer: parlanteDerManual ?? undefined,
          posicionAsiento: asientoManual ?? undefined,
          posicionRack: rackManual ?? undefined,
          posicionMesa: mesaManual ?? undefined,
        })
    );
  },
});
