/**
 * Traduce `Sala` + `DisposicionSala` + los campos de sala 3D de `Estado`
 * (sala3d-especificacion.md, Etapa 1) a una descripción plana de qué dibujar
 * — puro, sin `three`, sin DOM. Mismo rol que `ar/geometriaAr.ts` para AR:
 * este archivo decide QUÉ hay (posiciones, formas, materiales, visibilidad);
 * `escenaSala3d.ts` decide CÓMO dibujarlo con Three.js.
 *
 * Las posiciones de parlantes y punto dulce son las que ya calcula
 * `sala.ts` — esto no es un cálculo nuevo, es una tercera vista de los
 * mismos datos que ya usan `vista/plano.ts` (plano 2D) y `ar/geometriaAr.ts`
 * (AR). El amplificador/streamer/DAC, en cambio, no tienen una posición que
 * calcule el motor (no es una regla física, es dónde se apoya el mueble):
 * se agrupan en un punto fijo declarado (`ANCLA_RACK_*`), provisorio hasta
 * que el incremento de arrastre les dé una posición real movible.
 */
import type { Sala, DisposicionSala, Punto } from '../../../../packages/engine/src/sala.ts';
import { MARGEN_MURO_MIN_M } from '../../../../packages/engine/src/sala.ts';
import type { MaterialMuro, MaterialPiso, MaterialTecho } from '../../../../packages/engine/src/reverberacion.ts';
import type { AbiertaHacia, ElementoMuro, ApoyoParlantes, AsientoTipo } from '../estado.ts';
import type { FormaParlante, FormaAmplificador, FormaFuente } from '../../../../packages/data/src/forma.ts';
import { FORMA_PARLANTE_POR_DEFECTO, FORMA_AMPLIFICADOR_POR_DEFECTO, FORMA_FUENTE_POR_DEFECTO } from '../../../../packages/data/src/forma.ts';

export type NombreMuro = 'frontal' | 'posterior' | 'izquierdo' | 'derecho';

/** Límites de la sala en el plano XY, en metros — ya extendidos por
 * `abiertaHacia`/`tamanoAperturaM` cuando corresponde. Mismo marco que
 * `sala.ts`: x=ancho, y=profundidad desde el muro frontal (y=0). */
export interface LimitesSala {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  altoM: number;
}

export interface MuroDescriptor {
  nombre: NombreMuro;
  /** `false` cuando este muro coincide con el lado de `abiertaHacia` — no
   * se dibuja superficie sólida ahí, mismo criterio que `vacio` en
   * `plano.ts`/`geometriaAr.ts`. El muro frontal nunca es abrible (no hay
   * valor de `AbiertaHacia` que lo afecte). */
  visible: boolean;
  material: MaterialMuro;
  elemento: ElementoMuro;
  /** Extremos del muro en el plano XY (altura la da `limites.altoM`). */
  a: Punto;
  b: Punto;
}

export interface EquipoVisual<F> {
  /** `false` = ausente → silueta en líneas color arena (misma forma de
   * referencia, para que el tamaño del hueco no cambie al elegir equipo). */
  presente: boolean;
  forma: F;
  posicion: Punto;
}

export interface DisposicionVisualSala3d {
  limites: LimitesSala;
  /** Siempre los 4, en este orden fijo. */
  muros: MuroDescriptor[];
  piso: MaterialPiso;
  techo: MaterialTecho;
  parlanteIzq: EquipoVisual<FormaParlante>;
  parlanteDer: EquipoVisual<FormaParlante>;
  amplificador: EquipoVisual<FormaAmplificador>;
  streamer: EquipoVisual<FormaFuente>;
  dac: EquipoVisual<FormaFuente>;
  apoyoParlantes: ApoyoParlantes;
  asiento: { tipo: AsientoTipo; posicion: Punto };
  /** Mueble genérico de la sala (el "comedor" de sala3d-especificacion.md,
   * "Mover y mirar") — sin `forma`/`presente`: no es equipo de catálogo, es
   * mobiliario siempre presente, igual que el rack. */
  mesa: { posicion: Punto };
  /** Altura de oído/parlante asumida (`disp.alturaM`) — para plantar los
   * parlantes y el punto dulce a esa altura en Z. */
  alturaEscuchaM: number;
}

/**
 * Punto de referencia para agrupar amplificador/streamer/DAC ("el rack") y
 * para la mesa — ninguno de los dos es una posición que calcule el motor
 * (es mobiliario, no acústica: no hay `Sala`/`DisposicionSala` que la
 * calcule, a diferencia de parlantes/asiento). `construirDisposicionVisual`
 * usa estas anclas sólo cuando quien llama no pasa una posición propia
 * (`rackPosicion`/`mesaPosicion`) — ese override es cómo `entrada.ts`
 * aplica un arrastre, mismo criterio que ya usan ahí `calcularDisposicionManual`/
 * `calcularDisposicionAsientoManual` para parlantes/asiento, pero resuelto
 * ACÁ (no en `sala.ts`) porque no es una regla física. `posicionRack`/
 * `posicionMesa` ya están validados en `sistemasGuardados.ts` para cuando
 * esto se cablee al sitio real.
 */
const ANCLA_RACK_OFFSET_FRENTE_M = 0.3;
/** Separación en X entre el centro del rack (amplificador) y streamer/DAC.
 * Exportada: `entrada.ts` la necesita para ampliar el margen de
 * recorte del rack (ver su comentario — clampear sólo el centro no alcanza
 * cuando hay sub-ítems desplazados). */
export const ANCLA_RACK_SEPARACION_M = 0.3;
/**
 * Mitad del lado más largo de la mesa (duplicado de MESA_ANCHO_M/2 en
 * escenaSala3d.ts — 1,2 m de ancho — mismo criterio que ya usa el tamaño
 * del parlante, ver cabecera del archivo). A diferencia de un parlante
 * (0,2 m de ancho, más chico que cualquier margen razonable), la mesa es
 * más ancha que el margen de pared normal (0,15 m): clampear sólo su
 * centro con ese margen chico deja a la mesa (y a una pata) asomando por
 * fuera de la sala — confirmado visualmente al arrastrarla a una esquina
 * en la verificación de este incremento. Un solo margen (el mayor de medio
 * ancho y medio fondo) alcanza para los dos ejes, con algo de aire de
 * sobra en el eje corto. Exportada: `entrada.ts` la usa igual para
 * ampliar el margen de arrastre.
 */
export const MARGEN_MESA_M = 0.6;
/**
 * Margen de recorte del CENTRO del rack: el rack no es un punto, streamer y
 * DAC se dibujan a ±`ANCLA_RACK_SEPARACION_M` de ese centro, así que con el
 * margen normal de pared (`MARGEN_MURO_MIN_M`) un sub-ítem asomaría fuera de
 * la sala (confirmado arrastrando el rack a una esquina). Exportado porque lo
 * usan los dos extremos del arrastre: `entrada.ts` (al arrastrar) y
 * `retorno.ts` (al validar lo que vuelve a `main.ts`) — un solo valor, nunca
 * dos copias que puedan separarse.
 */
export const MARGEN_RACK_M = MARGEN_MURO_MIN_M + ANCLA_RACK_SEPARACION_M;

export interface EquiposElegidos {
  amplificador: { presente: boolean; forma: FormaAmplificador };
  streamer: { presente: boolean; forma: FormaFuente };
  dac: { presente: boolean; forma: FormaFuente };
}

function limitesDesdeApertura(sala: Sala, abiertaHacia: AbiertaHacia, tamanoAperturaM: number): LimitesSala {
  const base: LimitesSala = { x0: 0, x1: sala.anchoM, y0: 0, y1: sala.largoM, altoM: sala.altoM };
  switch (abiertaHacia) {
    case 'atras':
      return { ...base, y1: base.y1 + tamanoAperturaM };
    case 'izquierda':
      return { ...base, x0: base.x0 - tamanoAperturaM };
    case 'derecha':
      return { ...base, x1: base.x1 + tamanoAperturaM };
    case 'cerrada':
    default:
      return base;
  }
}

function construirMuros(
  sala: Sala,
  limites: LimitesSala,
  abiertaHacia: AbiertaHacia,
  materiales: { frontal: MaterialMuro; posterior: MaterialMuro; izquierdo: MaterialMuro; derecho: MaterialMuro },
  elementos: { frontal: ElementoMuro; posterior: ElementoMuro; izquierdo: ElementoMuro; derecho: ElementoMuro }
): MuroDescriptor[] {
  return [
    { nombre: 'frontal', visible: true, material: materiales.frontal, elemento: elementos.frontal, a: { x: limites.x0, y: 0 }, b: { x: limites.x1, y: 0 } },
    {
      nombre: 'posterior',
      visible: abiertaHacia !== 'atras',
      material: materiales.posterior,
      elemento: elementos.posterior,
      a: { x: limites.x0, y: sala.largoM },
      b: { x: limites.x1, y: sala.largoM },
    },
    {
      nombre: 'izquierdo',
      visible: abiertaHacia !== 'izquierda',
      material: materiales.izquierdo,
      elemento: elementos.izquierdo,
      a: { x: 0, y: limites.y0 },
      b: { x: 0, y: limites.y1 },
    },
    {
      nombre: 'derecho',
      visible: abiertaHacia !== 'derecha',
      material: materiales.derecho,
      elemento: elementos.derecho,
      a: { x: sala.anchoM, y: limites.y0 },
      b: { x: sala.anchoM, y: limites.y1 },
    },
  ];
}

export function construirDisposicionVisual(
  sala: Sala,
  disposicion: DisposicionSala,
  estadoSala: {
    abiertaHacia: AbiertaHacia;
    tamanoAperturaM: number;
    muroFrontal: MaterialMuro;
    muroPosterior: MaterialMuro;
    muroIzquierdo: MaterialMuro;
    muroDerecho: MaterialMuro;
    elementoMuroFrontal: ElementoMuro;
    elementoMuroPosterior: ElementoMuro;
    elementoMuroIzquierdo: ElementoMuro;
    elementoMuroDerecho: ElementoMuro;
    piso: MaterialPiso;
    techo: MaterialTecho;
    apoyoParlantes: ApoyoParlantes;
    asiento: AsientoTipo;
  },
  parlanteIzqElegido: { presente: boolean; forma: FormaParlante },
  parlanteDerElegido: { presente: boolean; forma: FormaParlante },
  equipos: EquiposElegidos,
  /** Centro del rack (amplificador/streamer/DAC); sin ella, el ancla fija
   * de siempre. Único punto que el arrastre del rack necesita mover —
   * streamer/DAC siguen el mismo offset en X relativo a este punto. */
  rackPosicion?: Punto,
  /** Posición de la mesa; sin ella, el ancla fija de siempre. */
  mesaPosicion?: Punto
): DisposicionVisualSala3d {
  const limites = limitesDesdeApertura(sala, estadoSala.abiertaHacia, estadoSala.tamanoAperturaM);
  const muros = construirMuros(
    sala,
    limites,
    estadoSala.abiertaHacia,
    { frontal: estadoSala.muroFrontal, posterior: estadoSala.muroPosterior, izquierdo: estadoSala.muroIzquierdo, derecho: estadoSala.muroDerecho },
    { frontal: estadoSala.elementoMuroFrontal, posterior: estadoSala.elementoMuroPosterior, izquierdo: estadoSala.elementoMuroIzquierdo, derecho: estadoSala.elementoMuroDerecho }
  );

  const rack = rackPosicion ?? { x: sala.anchoM / 2, y: ANCLA_RACK_OFFSET_FRENTE_M };
  const mesa = mesaPosicion ?? { x: sala.anchoM - MARGEN_MESA_M, y: sala.largoM - MARGEN_MESA_M };

  return {
    limites,
    muros,
    piso: estadoSala.piso,
    techo: estadoSala.techo,
    parlanteIzq: { presente: parlanteIzqElegido.presente, forma: parlanteIzqElegido.forma, posicion: disposicion.parlanteIzq },
    parlanteDer: { presente: parlanteDerElegido.presente, forma: parlanteDerElegido.forma, posicion: disposicion.parlanteDer },
    amplificador: { presente: equipos.amplificador.presente, forma: equipos.amplificador.forma, posicion: rack },
    streamer: { presente: equipos.streamer.presente, forma: equipos.streamer.forma, posicion: { x: rack.x - ANCLA_RACK_SEPARACION_M, y: rack.y } },
    dac: { presente: equipos.dac.presente, forma: equipos.dac.forma, posicion: { x: rack.x + ANCLA_RACK_SEPARACION_M, y: rack.y } },
    apoyoParlantes: estadoSala.apoyoParlantes,
    asiento: { tipo: estadoSala.asiento, posicion: disposicion.puntoDulce },
    mesa: { posicion: mesa },
    alturaEscuchaM: disposicion.alturaM,
  };
}

export { FORMA_PARLANTE_POR_DEFECTO, FORMA_AMPLIFICADOR_POR_DEFECTO, FORMA_FUENTE_POR_DEFECTO };
