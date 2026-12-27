/**
 * Bootstrap de sala3d.html — página separada (ver vite.ar.config.ts) porque
 * `three` no puede entrar al grafo de `main.ts`: `vite-plugin-singlefile`
 * inlinea cualquier import, estático o dinámico, alcanzable desde
 * `index.html` (confirmado: un `import('three')` dinámico igual terminó en
 * `dist/index.html`, 1,7 MB, y disparó el canario de `verificar-build.mjs`).
 * Mismo motivo por el que AR vive en `ar.html`.
 *
 * Lee la sala/equipos/posiciones de la query string (`estadoUrl.ts`) — la
 * arma `main.ts` (`irAMoverEn3d`) con el análisis real antes de navegar aquí;
 * son documentos HTML distintos, no hay memoria de JS que compartir sin
 * pasar por la URL (ida) y `localStorage` (vuelta, ver botón "Listo" abajo).
 *
 * Posiciones manuales de parlante izq/der, asiento, rack y mesa: cinco
 * overrides independientes, en memoria. Sin "candado" aquí — es un concepto
 * de `main.ts` (decide si el comparador original/modificado avisa que
 * difieren, ver estado.ts). La regla del lado de `main.ts`: arrastrar el
 * asiento abre el candado; si no, el candado queda como estaba — `main.ts`
 * sólo manda `posicionAsiento` por la URL cuando el candado ya estaba
 * abierto, así que aquí el asiento sólo es manual si venía así o si se
 * arrastró. Mientras no lo sea, sigue derivándose solo de los parlantes
 * (calcularDisposicionManual → puntoDulceDesdeParlantes), igual que en el
 * sitio real con el candado cerrado. Rack y mesa no tienen ese concepto de
 * "automático acústico": sin override caen al ancla fija que ya resuelve
 * `construirDisposicionVisual` (ver geometriaSala3d.ts).
 */
import { idiomaInicial, aplicarCromoEstatico, textosDe } from '../idioma/idioma.ts';
import '../estilos.css';
import { decodificarEstadoSala3d, codificarEstadoSala3d } from './estadoUrl.ts';
import { construirDisposicionVisual, MARGEN_RACK_M, MARGEN_MESA_M } from './geometriaSala3d.ts';
import { iniciarSala3d } from './iniciarSala3d.ts';
import type { ObjetivoArrastreSala3d } from './iniciarSala3d.ts';
import { CLAVE_RETORNO_SALA3D, serializarRetornoSala3d } from './retorno.ts';
import { calcularDisposicion, calcularDisposicionManual, calcularDisposicionAsientoManual, clampPosicionParlante } from '../../../../packages/engine/src/sala.ts';
import type { Punto } from '../../../../packages/engine/src/sala.ts';

const idioma = idiomaInicial();
aplicarCromoEstatico(idioma);
const t = textosDe(idioma).sala3d;
document.title = t.titulo;

const estado = decodificarEstadoSala3d(location.search.replace(/^\?/, ''));

let parlanteIzqManual: Punto | null = estado.posicionParlanteIzq ?? null;
let parlanteDerManual: Punto | null = estado.posicionParlanteDer ?? null;
let asientoManual: Punto | null = estado.posicionAsiento ?? null;
let rackManual: Punto | null = estado.posicionRack ?? null;
let mesaManual: Punto | null = estado.posicionMesa ?? null;

/** Qué objetivos se movieron de verdad. Las posiciones de arriba pueden venir
 * YA puestas desde la URL (`main.ts` manda las del plano que se está viendo),
 * así que «hay un punto guardado» no significa «el usuario movió algo»: el
 * retorno sólo lleva lo de este conjunto. Sin esto, mover sólo el rack
 * devolvería también los parlantes (sin cambios) y `main.ts` abriría una
 * pestaña «Modificado» idéntica a la original. Un clic sin mover no suma:
 * `onArrastrar` sólo se llama desde `pointermove`. */
const movidos = new Set<ObjetivoArrastreSala3d>();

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

const controlador = iniciarSala3d({ canvas, contenedor, botonModo, botonCentrar, avisoSinWebgl }, { botonPlanta: t.botonPlanta, botonVer3d: t.botonVer3d }, visualActual(), {
  onArrastrar(objetivo: ObjetivoArrastreSala3d, puntoM: Punto) {
    // Recortado al margen de muro AQUÍ, no sólo al renderizar: calcularDisposicionManual/
    // AsientoManual ya recortan para dibujar, pero si no se recorta también
    // lo que se guarda en parlanteXManual/asientoManual/rackManual/mesaManual,
    // la URL terminaría codificando el punto crudo del piso (incluso fuera
    // de la sala) en vez del punto que realmente se ve — y es también el
    // punto que viaja de vuelta a main.ts. clampPosicionParlante es
    // geometría genérica (un punto, una sala, un margen): sirve igual para
    // rack/mesa pese al nombre.
    const margen = objetivo === 'rack' ? MARGEN_RACK_M : objetivo === 'mesa' ? MARGEN_MESA_M : undefined;
    const puntoRecortado = clampPosicionParlante(puntoM, estado.sala, margen);
    movidos.add(objetivo);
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
        codificarEstadoSala3d({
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

/**
 * "Listo": deja en una clave de `localStorage` de un solo uso (`retorno.ts`
 * define el contrato) las posiciones de lo que se arrastró — sólo eso — y
 * vuelve: `main.ts` la lee al recuperar el foco (`pageshow`, que también
 * dispara en la restauración por bfcache) y recalcula si se movió un
 * parlante o el asiento. Si no se arrastró nada, BORRA la clave en vez de
 * dejarla como estaba: una clave vieja de un viaje abandonado no puede
 * aplicarse como si fuera de éste.
 * Mismo criterio de retorno que ya usa `ar/entrada-ar.ts`: `history.back()`
 * sólo si el referrer es de este mismo sitio y hay a dónde volver; si se
 * abrió esta página suelta (link compartido, prueba manual), no hay sesión
 * de `main.ts` esperando el resultado — se va a la portada en vez de
 * quedarse en un historial sin salida.
 */
function guardarYvolver(): void {
  const texto = serializarRetornoSala3d({
    parlanteIzq: movidos.has('parlanteIzq') ? parlanteIzqManual ?? undefined : undefined,
    parlanteDer: movidos.has('parlanteDer') ? parlanteDerManual ?? undefined : undefined,
    asiento: movidos.has('asiento') ? asientoManual ?? undefined : undefined,
    rack: movidos.has('rack') ? rackManual ?? undefined : undefined,
    mesa: movidos.has('mesa') ? mesaManual ?? undefined : undefined,
  });
  try {
    if (texto === null) localStorage.removeItem(CLAVE_RETORNO_SALA3D);
    else localStorage.setItem(CLAVE_RETORNO_SALA3D, texto);
  } catch {
    // localStorage puede tirar (Safari sobre file://, modo privado) — sin
    // esa clave, main.ts simplemente no aplica ningún cambio al volver.
  }
  let mismoOrigen = false;
  try {
    mismoOrigen = document.referrer !== '' && new URL(document.referrer).origin === location.origin;
  } catch {
    mismoOrigen = false;
  }
  if (mismoOrigen && history.length > 1) history.back();
  else location.href = '/';
}

document.getElementById('btn-sala3d-listo')?.addEventListener('click', guardarYvolver);
