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
import { MARGEN_MURO_MIN_M, clampPosicionParlante } from '../../../../packages/engine/src/sala.ts';
import type { NombreReflexion, ResultadoFiltroPeine } from '../../../../packages/engine/src/colocacion.ts';
import { FILTRO_PEINE_ALPHA_REFLECTANTE_MAX } from '../../../../packages/engine/src/colocacion.ts';
import { gradosARadianes, radianesAGrados } from '../../../../packages/engine/src/unidades.ts';
import type { GiroParlantes } from './estadoConfigurador.ts';
import type { MaterialMuro, MaterialPiso, MaterialTecho } from '../../../../packages/engine/src/reverberacion.ts';
import type { AbiertaHacia, ElementoMuro, ApoyoParlantes, AsientoTipo } from '../estado.ts';
import type { FormaParlante, FormaAmplificador, FormaFuente } from '../../../../packages/data/src/forma.ts';
import { FORMA_PARLANTE_POR_DEFECTO, FORMA_AMPLIFICADOR_POR_DEFECTO, FORMA_FUENTE_POR_DEFECTO } from '../../../../packages/data/src/forma.ts';
import type { ElementoEnMuro } from './elementosMuro.ts';
import { esCubierta, piezasDeElementos } from './elementosMuro.ts';
import type { Huella } from './huellas.ts';
import { huellasDe, esFija, regionDe, seMontan, seSale, lugarLibreCercano, huellaRack, huellaMesa, huellaSubwoofer } from './huellas.ts';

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
  /** En la sala 3D, lo que cubre el muro entero; en «Mover en 3D», el valor
   * de la vista simple. */
  elemento: ElementoMuro;
  /** Extremos del muro en el plano XY (altura la da `limites.altoM`). */
  a: Punto;
  b: Punto;
  /** Lo que se dibuja sobre el muro: lo que lo cubre (`piezasDeMuro`) y, en
   * la sala 3D, sus elementos sueltos (`piezasDeElementos`, con `id`). */
  piezas: PiezaMuro[];
}

/**
 * Una pieza de un elemento de muro, en metros y en el marco del muro: `u`
 * a lo largo, desde `a` hacia `b`; `v`, la altura desde el piso. Sólo
 * dibujo: ni el elemento ni sus medidas entran al cálculo (no hay
 * coeficientes con fuente para ventanas, cortinas o libreros; el motor usa el
 * material del muro). Tamaños ilustrativos, como todo el mobiliario.
 */
export interface PiezaMuro {
  tipo: 'ventana' | 'vidrioCompleto' | 'cortina' | 'librero' | 'panel' | 'puerta' | 'televisor' | 'cuadro';
  /** Sólo un elemento suelto de la sala 3D (`elementosMuro.ts`): se toca, se
   * arrastra por su muro y se borra. */
  id?: string;
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}

/** Un punto en el marco de la sala, con altura: x = ancho, y = profundidad
 * desde el muro de los parlantes, z = altura sobre el piso. */
export interface Punto3 {
  x: number;
  y: number;
  z: number;
}

/** Cómo sale cada rebote en la regla de reflexiones del motor
 * (`evaluarFiltroPeine`): `fuerte` = su aviso (nulo en la zona audible,
 * contra una superficie que casi no absorbe); `absorbida` = la superficie
 * absorbe al menos `FILTRO_PEINE_ALPHA_REFLECTANTE_MAX`; `fueraDeRango` =
 * reflectante, pero el nulo cae fuera de la zona de la regla. */
export type EstadoReflexion = 'fuerte' | 'absorbida' | 'fueraDeRango';

export interface LineaReflexion {
  reflexion: NombreReflexion;
  canal: 'izq' | 'der';
  /** El parlante, a la altura de escucha que supone el motor. */
  desde: Punto3;
  /** Donde rebota: el punto que calcula `sala.ts` (imagen especular). */
  punto: Punto3;
  /** El oído, en el asiento. */
  hasta: Punto3;
  estado: EstadoReflexion;
}

export interface EquipoVisual<F> {
  /** `false` = ausente → silueta en líneas color arena (misma forma de
   * referencia, para que el tamaño del hueco no cambie al elegir equipo). */
  presente: boolean;
  forma: F;
  posicion: Punto;
}

/** Subwoofers de la sala 3D: uno o dos, fuera del catálogo. Sólo se dibujan:
 * el motor todavía no tiene regla de graves (`yo/pendientes.md`). */
export type CantidadSubwoofers = 'ninguno' | 'uno' | 'dos';
export type TamanoSubwoofer = 'chico' | 'grande';
export type UbicacionSubwoofers = 'lados' | 'opuestos';

export interface SubwooferVisual {
  /** `false` con «Ninguno»: el primero queda como silueta arena. */
  presente: boolean;
  /** El segundo sólo se dibuja con dos; sin datos de subwoofer (la vista
   * simple), ninguno. */
  visible: boolean;
  posicion: Punto;
  /** `rotation.y` de la escena (frente en +Z local): hacia el fondo de la
   * sala, o hacia adelante si está en el fondo. */
  anguloRad: number;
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
  /** Con los parlantes «sobre el mueble»: un solo mueble para parlantes y
   * equipos, como en la maqueta — va de un parlante al otro (más
   * `SOBRANTE_MUEBLE_M` a cada lado) y el amplificador, el streamer y el DAC
   * van en él, girando con él. Un parlante de columna no lleva mueble.
   * `anguloRad`: dirección parlante izquierdo → derecho, en el plano. */
  mueble: { visible: boolean; centro: Punto; anguloRad: number; anchoM: number };
  asiento: { tipo: AsientoTipo; posicion: Punto };
  /** Mueble genérico de la sala (el "comedor" de sala3d-especificacion.md,
   * "Mover y mirar") — sin `forma`/`presente`: no es equipo de catálogo, es
   * mobiliario siempre presente, igual que el rack. */
  mesa: { posicion: Punto; visible: boolean };
  /** Altura de oído/parlante asumida (`disp.alturaM`) — para plantar los
   * parlantes y el punto dulce a esa altura en Z. */
  alturaEscuchaM: number;
  /** Giro de cada parlante para la escena (`rotation.y`, con el frente en
   * +Z local): de dibujo, el motor no tiene directividad. */
  giro: { izqRad: number; derRad: number };
  alfombra: Alfombra;
  subwoofers: { tamano: TamanoSubwoofer; sub1: SubwooferVisual; sub2: SubwooferVisual };
}

/** La alfombra sobre el piso: rectángulo girado hacia los parlantes. */
export interface Alfombra {
  visible: boolean;
  centro: Punto;
  /** `rotation.y` de la escena: el fondo de la alfombra (+Z local) apunta al
   * punto medio de los parlantes. */
  anguloRad: number;
  anchoM: number;
  fondoM: number;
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
 * AQUÍ (no en `sala.ts`) porque no es una regla física. `posicionRack`/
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
 * usan la sala 3D (`estadoConfigurador.ts`, al mover) y `retorno.ts` (al
 * validar lo que llega a `main.ts`) — un solo valor, nunca dos copias que
 * puedan separarse.
 */
export const MARGEN_RACK_M = MARGEN_MURO_MIN_M + ANCLA_RACK_SEPARACION_M;

/** Cuánto sobra el mueble de los parlantes más allá del centro de cada uno
 * (ilustrativo, como todo el mobiliario: no es una regla física). */
const SOBRANTE_MUEBLE_M = 0.25;

/**
 * Margen de recorte del centro de un subwoofer: la mitad del grande (0,42 m
 * de lado en `escenaSala3d.ts`) y un centímetro. Ilustrativo, como su
 * tamaño: con el margen normal de pared, asomaría por el muro. Exportado:
 * `estadoConfigurador.ts` recorta con él antes de guardar.
 */
export const MARGEN_SUBWOOFER_M = 0.22;
/** Lugar inicial, el de la maqueta (`sala3d-prototipo.html`): el centro a
 * 0,33 m del muro y hacia el lado, a 0,9 del camino entre el centro de la
 * sala y 0,28 m del muro lateral. Es un dibujo, no una recomendación de
 * ubicación: el sitio no calcula graves todavía. */
const SUB_DESDE_MURO_M = 0.33;
const SUB_DESDE_LADO_M = 0.28;
const SUB_FRACCION_LADO = 0.9;
/** Más allá de esta fracción del fondo, el subwoofer mira hacia adelante. */
const SUB_FRACCION_FONDO = 0.6;

/** Dónde va cada subwoofer si nadie lo movió: el primero junto al muro de los
 * parlantes, del lado derecho; el segundo en espejo, en la misma línea («uno
 * a cada lado») o junto al muro del fondo («esquinas opuestas»). */
export function subwooferPorDefecto(sala: Sala, ubicacion: UbicacionSubwoofers, cual: 'sub1' | 'sub2'): Punto {
  const x = sala.anchoM / 2 + SUB_FRACCION_LADO * (sala.anchoM / 2 - SUB_DESDE_LADO_M);
  if (cual === 'sub1') return { x, y: SUB_DESDE_MURO_M };
  return { x: sala.anchoM - x, y: ubicacion === 'opuestos' ? sala.largoM - SUB_DESDE_MURO_M : SUB_DESDE_MURO_M };
}

function subwooferVisual(sala: Sala, p: Punto, presente: boolean, visible: boolean): SubwooferVisual {
  const posicion = clampPosicionParlante(p, sala, MARGEN_SUBWOOFER_M);
  return { presente, visible, posicion, anguloRad: posicion.y > SUB_FRACCION_FONDO * sala.largoM ? Math.PI : 0 };
}

// ---- giro de los parlantes ----

/**
 * `rotation.y` de cada parlante (frente en +Z local): mirando al asiento, o
 * con `grados` hacia adentro desde el eje de la sala (0° = derechos hacia el
 * fondo; el izquierdo gira hacia +X y el derecho hacia -X).
 */
export function giroParlantesRad(izq: Punto, der: Punto, asiento: Punto, giro: GiroParlantes, grados: number): { izqRad: number; derRad: number } {
  if (giro === 'fijo') return { izqRad: gradosARadianes(grados), derRad: -gradosARadianes(grados) };
  return { izqRad: Math.atan2(asiento.x - izq.x, asiento.y - izq.y), derRad: Math.atan2(asiento.x - der.x, asiento.y - der.y) };
}

/** Dónde va la etiqueta del ángulo de escucha: a esta fracción del camino
 * del asiento al centro de los parlantes, en el piso. La maqueta la ponía a
 * medio camino y a la altura de escucha: en la vista de tres cuartos caía
 * sobre el atril del parlante izquierdo (hasta un 62 % de él tapado en un
 * teléfono de 360 px). En el piso, a 0,65, no tapaba más del 2 % de ningún
 * objeto en las 24 salas y anchos medidos (prueba de aceptación, punto 1). */
export const FRACCION_ETIQUETA_ANGULO = 0.65;
/** Sobre la alfombra (0,006 m) y el mapa de graves (0,016 m). */
export const ALTURA_ETIQUETA_ANGULO_M = 0.02;

/** El punto de la etiqueta del ángulo (ver `FRACCION_ETIQUETA_ANGULO`):
 * siempre dentro del triángulo de escucha en planta. */
export function puntoEtiquetaAngulo(izq: Punto, der: Punto, asiento: Punto): Punto3 {
  const t = FRACCION_ETIQUETA_ANGULO;
  return {
    x: asiento.x + t * ((izq.x + der.x) / 2 - asiento.x),
    y: asiento.y + t * ((izq.y + der.y) / 2 - asiento.y),
    z: ALTURA_ETIQUETA_ANGULO_M,
  };
}

/** El ángulo hacia adentro (grados, promedio de los dos) con que los
 * parlantes miran al asiento: al pasar a «ángulo fijo» no saltan. */
export function anguloHaciaAsientoGrados(izq: Punto, der: Punto, asiento: Punto): number {
  const a = giroParlantesRad(izq, der, asiento, 'asiento', 0);
  return (radianesAGrados(a.izqRad) + radianesAGrados(-a.derRad)) / 2;
}

/** Bajo esto, el cruce se lee «0,00 m» en pantalla: es la precisión de la
 * tabla, no un umbral acústico. */
const TOLERANCIA_CRUCE_M = 0.005;

export interface CruceEjes {
  /** `delante` = entre los parlantes y el asiento; `noSeCruzan` = paralelos o
   * abiertos hacia afuera. */
  tipo: 'enElAsiento' | 'delante' | 'detras' | 'noSeCruzan';
  /** Del cruce al asiento (0 si no se cruzan). */
  distanciaM: number;
}

/** Dónde se cruzan los ejes de los dos parlantes respecto del asiento:
 * geometría, sin juicio sobre qué conviene. */
export function cruceEjes(izq: Punto, der: Punto, asiento: Punto, izqRad: number, derRad: number): CruceEjes {
  const u = { x: Math.sin(izqRad), y: Math.cos(izqRad) };
  const w = { x: Math.sin(derRad), y: Math.cos(derRad) };
  const cruz = (a: Punto, b: Punto): number => a.x * b.y - a.y * b.x;
  const denom = cruz(u, w);
  if (Math.abs(denom) < 1e-9) return { tipo: 'noSeCruzan', distanciaM: 0 };
  const r = { x: der.x - izq.x, y: der.y - izq.y };
  const t = cruz(r, w) / denom;
  const s = cruz(r, u) / denom;
  if (t <= 0 || s <= 0) return { tipo: 'noSeCruzan', distanciaM: 0 };
  const cruce = { x: izq.x + t * u.x, y: izq.y + t * u.y };
  const distanciaM = Math.hypot(cruce.x - asiento.x, cruce.y - asiento.y);
  if (distanciaM < TOLERANCIA_CRUCE_M) return { tipo: 'enElAsiento', distanciaM };
  const medio = { x: (izq.x + der.x) / 2, y: (izq.y + der.y) / 2 };
  const proyeccion = (cruce.x - asiento.x) * (asiento.x - medio.x) + (cruce.y - asiento.y) * (asiento.y - medio.y);
  return { tipo: proyeccion < 0 ? 'delante' : 'detras', distanciaM };
}

// ---- alfombra ----

/** Entre el punto medio de los parlantes y el asiento, como en la maqueta:
 * casi del ancho de los parlantes y con algo de aire a los costados. Se
 * oculta si está apagada o si el piso ya es de alfombra. */
export function alfombraDe(izq: Punto, der: Punto, asiento: Punto, anchoSalaM: number, activa: boolean, piso: MaterialPiso): Alfombra {
  const medio = { x: (izq.x + der.x) / 2, y: (izq.y + der.y) / 2 };
  const distancia = Math.hypot(asiento.x - medio.x, asiento.y - medio.y);
  const separacion = Math.hypot(der.x - izq.x, der.y - izq.y);
  return {
    visible: activa && piso !== 'alfombra',
    centro: { x: (medio.x + asiento.x) / 2, y: (medio.y + asiento.y) / 2 },
    anguloRad: Math.atan2(medio.x - asiento.x, medio.y - asiento.y),
    anchoM: Math.min(Math.max(separacion * 0.95, 1.2), anchoSalaM - 0.4),
    fondoM: Math.min(Math.max(distancia * 0.72, 0.6), 2.6),
  };
}

// ---- elementos de cada muro ----

/**
 * Lo que se dibuja sobre un muro según su elemento. Los que no cubren todo
 * el muro se centran en el tramo de la sala, no en la zona abierta que
 * alarga el muro. El ventanal de muro a muro y la cortina sí cubren el muro
 * entero.
 */
export function piezasDeMuro(m: Pick<MuroDescriptor, 'nombre' | 'elemento' | 'a' | 'b'>, sala: Sala, limites: LimitesSala): PiezaMuro[] {
  const largo = Math.hypot(m.b.x - m.a.x, m.b.y - m.a.y);
  const alto = limites.altoM;
  const deFrente = m.nombre === 'frontal' || m.nombre === 'posterior';
  const inicio = deFrente ? -m.a.x : -m.a.y;
  const fin = inicio + (deFrente ? sala.anchoM : sala.largoM);
  const tramo = fin - inicio;
  const centro = (inicio + fin) / 2;
  const centrada = (tipo: PiezaMuro['tipo'], ancho: number, v0: number, v1: number): PiezaMuro => ({ tipo, u0: centro - ancho / 2, u1: centro + ancho / 2, v0, v1 });
  const vidrio: PiezaMuro = { tipo: 'vidrioCompleto', u0: 0, u1: largo, v0: 0, v1: alto };
  switch (m.elemento) {
    case 'liso':
      return [];
    case 'ventana':
      return [centrada('ventana', Math.min(1.6, 0.45 * tramo), 0.9, Math.min(2.1, alto - 0.3))];
    case 'ventanalCompleto':
      return [vidrio];
    case 'ventanalConCortina': {
      const ancho = Math.max(0.5, 0.18 * largo);
      return [vidrio, { tipo: 'cortina', u0: 0.04, u1: 0.04 + ancho, v0: 0.02, v1: alto - 0.06 }, { tipo: 'cortina', u0: largo - 0.04 - ancho, u1: largo - 0.04, v0: 0.02, v1: alto - 0.06 }];
    }
    case 'cortina':
      return [{ tipo: 'cortina', u0: 0.05, u1: largo - 0.05, v0: 0.02, v1: alto - 0.06 }];
    case 'librero':
      return [centrada('librero', Math.min(2.4, 0.6 * tramo), 0, Math.min(2.1, alto - 0.25))];
    case 'panelAcustico': {
      const n = Math.max(1, Math.min(4, Math.round(tramo / 1.4)));
      return Array.from({ length: n }, (_, i): PiezaMuro => {
        const c = inicio + ((i + 0.5) * tramo) / n;
        return { tipo: 'panel', u0: c - 0.3, u1: c + 0.3, v0: 0.6, v1: Math.min(1.8, alto - 0.2) };
      });
    }
    case 'puerta':
      return [{ tipo: 'puerta', u0: fin - 1.2, u1: fin - 0.3, v0: 0, v1: Math.min(2.05, alto - 0.1) }];
    case 'televisorOCuadro': {
      if (m.nombre === 'frontal') {
        const ancho = Math.min(1.25, 0.4 * tramo);
        const h = (ancho * 9) / 16;
        return [centrada('televisor', ancho, 1.15 - h / 2, 1.15 + h / 2)];
      }
      return [centrada('cuadro', Math.min(1, 0.35 * tramo), 1.15, 1.85)];
    }
  }
}

// ---- líneas de reflexión ----

function puntoDeReflexion(d: DisposicionSala, r: NombreReflexion, canal: 'izq' | 'der', altoM: number): Punto3 {
  const izq = canal === 'izq';
  const z = d.alturaM;
  const con = (p: Punto, alto: number): Punto3 => ({ x: p.x, y: p.y, z: alto });
  switch (r) {
    case 'frontal':
      return con(izq ? d.reflexionFrontalIzq : d.reflexionFrontalDer, z);
    case 'lateral':
      return con(izq ? d.reflexionIzq : d.reflexionDer, z);
    case 'trasera':
      return con(izq ? d.reflexionTraseraIzq : d.reflexionTraseraDer, z);
    case 'piso':
      return con(izq ? d.reflexionPisoIzq : d.reflexionPisoDer, 0);
    case 'techo':
      return con(izq ? d.reflexionTechoIzq : d.reflexionTechoDer, altoM);
  }
}

/** Cómo sale un rebote en la regla del motor (ver `EstadoReflexion`): lo
 * usan las líneas de la sala y el panel «Ver el sonido». */
export function estadoReflexion(r: ResultadoFiltroPeine): EstadoReflexion {
  return r.severidad === 'warn' ? 'fuerte' : r.coeficienteAbsorcion >= FILTRO_PEINE_ALPHA_REFLECTANTE_MAX ? 'absorbida' : 'fueraDeRango';
}

/** Los rebotes de la regla de reflexiones del motor, para dibujarlos: uno
 * por resultado de `evaluarFiltroPeine`, en su mismo orden. Los puntos y los
 * caminos son los de `sala.ts`; no se calcula nada nuevo. */
export function lineasReflexion(d: DisposicionSala, filtro: readonly ResultadoFiltroPeine[], altoM: number): LineaReflexion[] {
  return filtro.map((r) => {
    const parlante = r.canal === 'izq' ? d.parlanteIzq : d.parlanteDer;
    const estado = estadoReflexion(r);
    return {
      reflexion: r.reflexion,
      canal: r.canal,
      desde: { x: parlante.x, y: parlante.y, z: d.alturaM },
      punto: puntoDeReflexion(d, r.reflexion, r.canal, altoM),
      hasta: { x: d.puntoDulce.x, y: d.puntoDulce.y, z: d.alturaM },
      estado,
    };
  });
}

export interface EquiposElegidos {
  amplificador: { presente: boolean; forma: FormaAmplificador };
  streamer: { presente: boolean; forma: FormaFuente };
  dac: { presente: boolean; forma: FormaFuente };
}

/** Recorte de un punto contra los límites ya extendidos por la apertura —
 * para la mesa, que puede quedar en la zona abierta (fuera de la `Sala` del
 * motor, que es la que usa `clampPosicionParlante`). */
export function clampEnLimites(p: Punto, limites: LimitesSala, margen: number): Punto {
  const cx = (limites.x0 + limites.x1) / 2;
  const cy = (limites.y0 + limites.y1) / 2;
  const x = limites.x1 - limites.x0 > 2 * margen ? Math.min(Math.max(p.x, limites.x0 + margen), limites.x1 - margen) : cx;
  const y = limites.y1 - limites.y0 > 2 * margen ? Math.min(Math.max(p.y, limites.y0 + margen), limites.y1 - margen) : cy;
  return { x, y };
}

/** La mesa (el «comedor» de la maqueta) vive en la zona abierta y sólo se
 * dibuja si ahí cabe entera: mesa cuadrada con sus cuatro sillas, de
 * 2 × `MARGEN_MESA_M` de lado. */
export function mesaVisible(abiertaHacia: AbiertaHacia, tamanoAperturaM: number): boolean {
  return abiertaHacia !== 'cerrada' && tamanoAperturaM >= 2 * MARGEN_MESA_M;
}

function mesaPorDefecto(sala: Sala, abiertaHacia: AbiertaHacia, tamanoAperturaM: number): Punto {
  switch (abiertaHacia) {
    case 'atras':
      return { x: sala.anchoM / 2, y: sala.largoM + tamanoAperturaM / 2 };
    case 'izquierda':
      return { x: -tamanoAperturaM / 2, y: sala.largoM / 2 };
    case 'derecha':
      return { x: sala.anchoM + tamanoAperturaM / 2, y: sala.largoM / 2 };
    case 'cerrada':
    default:
      return { x: sala.anchoM - MARGEN_MESA_M, y: sala.largoM - MARGEN_MESA_M };
  }
}

export function limitesDeSala(sala: Sala, abiertaHacia: AbiertaHacia, tamanoAperturaM: number): LimitesSala {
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
  elementos: { frontal: ElementoMuro; posterior: ElementoMuro; izquierdo: ElementoMuro; derecho: ElementoMuro },
  sueltos?: readonly ElementoEnMuro[]
): MuroDescriptor[] {
  const muros: Omit<MuroDescriptor, 'piezas'>[] = [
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
  if (!sueltos) return muros.map((m) => ({ ...m, piezas: piezasDeMuro(m, sala, limites) }));
  // Sala 3D: `elementoMuro*` es sólo lo que cubre el muro; un valor viejo que
  // no lo cubre ya pasó a la lista (`leerConfigurador`) y no se dibuja dos veces.
  return muros.map((m) => {
    const cubierta = esCubierta(m.elemento) ? m.elemento : 'liso';
    return { ...m, elemento: cubierta, piezas: [...piezasDeMuro({ ...m, elemento: cubierta }, sala, limites), ...piezasDeElementos(sueltos, m, limites.altoM)] };
  });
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
    /** Sólo la sala 3D los tiene; sin ellos, con alfombra y mirando al
     * asiento, como en la etapa 1. */
    alfombra?: boolean;
    giroParlantes?: GiroParlantes;
    giroParlantesGrados?: number;
    /** Sólo la sala 3D: lo que se cuelga o se apoya en los muros, varios por
     * muro. Sin la lista, un valor por muro (`elementoMuro*`), como en la
     * vista simple. */
    elementos?: readonly ElementoEnMuro[];
    /** Sólo la sala 3D: sin `subwoofers`, no se dibuja ninguno (ni silueta). */
    subwoofers?: CantidadSubwoofers;
    tamanoSubwoofer?: TamanoSubwoofer;
    ubicacionSubwoofers?: UbicacionSubwoofers;
  },
  parlanteIzqElegido: { presente: boolean; forma: FormaParlante },
  parlanteDerElegido: { presente: boolean; forma: FormaParlante },
  equipos: EquiposElegidos,
  /** Centro del rack (amplificador/streamer/DAC); sin ella, el ancla fija
   * de siempre. Único punto que el arrastre del rack necesita mover —
   * streamer/DAC siguen el mismo offset en X relativo a este punto. */
  rackPosicion?: Punto,
  /** Posición de la mesa; sin ella, el ancla fija de siempre. */
  mesaPosicion?: Punto,
  /** Subwoofers movidos a mano; sin ellos, `subwooferPorDefecto`. */
  subPosiciones?: { sub1?: Punto; sub2?: Punto }
): DisposicionVisualSala3d {
  const limites = limitesDeSala(sala, estadoSala.abiertaHacia, estadoSala.tamanoAperturaM);
  const muros = construirMuros(
    sala,
    limites,
    estadoSala.abiertaHacia,
    { frontal: estadoSala.muroFrontal, posterior: estadoSala.muroPosterior, izquierdo: estadoSala.muroIzquierdo, derecho: estadoSala.muroDerecho },
    { frontal: estadoSala.elementoMuroFrontal, posterior: estadoSala.elementoMuroPosterior, izquierdo: estadoSala.elementoMuroIzquierdo, derecho: estadoSala.elementoMuroDerecho },
    estadoSala.elementos
  );

  // Parlantes sobre el mueble: los equipos van en ese mismo mueble, entre
  // los dos parlantes, y siguen su giro; la posición guardada del rack se
  // conserva para cuando vuelvan a los atriles.
  const izq = disposicion.parlanteIzq;
  const der = disposicion.parlanteDer;
  const largo = Math.hypot(der.x - izq.x, der.y - izq.y);
  const ux = largo > 0 ? (der.x - izq.x) / largo : 1;
  const uy = largo > 0 ? (der.y - izq.y) / largo : 0;
  const mueble = {
    visible: estadoSala.apoyoParlantes === 'mueble' && parlanteIzqElegido.forma !== 'columna',
    centro: { x: (izq.x + der.x) / 2, y: (izq.y + der.y) / 2 },
    anguloRad: Math.atan2(der.y - izq.y, der.x - izq.x),
    anchoM: largo + 2 * SOBRANTE_MUEBLE_M,
  };
  const rack = mueble.visible ? { ...mueble.centro } : (rackPosicion ?? { x: sala.anchoM / 2, y: ANCLA_RACK_OFFSET_FRENTE_M });
  const dirRack = mueble.visible ? { x: ux, y: uy } : { x: 1, y: 0 };
  const mesa = clampEnLimites(mesaPosicion ?? mesaPorDefecto(sala, estadoSala.abiertaHacia, estadoSala.tamanoAperturaM), limites, MARGEN_MESA_M);

  const cantidad = estadoSala.subwoofers;
  const ubicacion = estadoSala.ubicacionSubwoofers ?? 'lados';
  const subwoofers = {
    tamano: estadoSala.tamanoSubwoofer ?? 'chico',
    sub1: subwooferVisual(sala, subPosiciones?.sub1 ?? subwooferPorDefecto(sala, ubicacion, 'sub1'), cantidad === 'uno' || cantidad === 'dos', cantidad !== undefined),
    sub2: subwooferVisual(sala, subPosiciones?.sub2 ?? subwooferPorDefecto(sala, ubicacion, 'sub2'), cantidad === 'dos', cantidad === 'dos'),
  };

  const v: DisposicionVisualSala3d = {
    limites,
    muros,
    piso: estadoSala.piso,
    techo: estadoSala.techo,
    parlanteIzq: { presente: parlanteIzqElegido.presente, forma: parlanteIzqElegido.forma, posicion: disposicion.parlanteIzq },
    parlanteDer: { presente: parlanteDerElegido.presente, forma: parlanteDerElegido.forma, posicion: disposicion.parlanteDer },
    amplificador: { presente: equipos.amplificador.presente, forma: equipos.amplificador.forma, posicion: rack },
    streamer: { presente: equipos.streamer.presente, forma: equipos.streamer.forma, posicion: { x: rack.x - dirRack.x * ANCLA_RACK_SEPARACION_M, y: rack.y - dirRack.y * ANCLA_RACK_SEPARACION_M } },
    dac: { presente: equipos.dac.presente, forma: equipos.dac.forma, posicion: { x: rack.x + dirRack.x * ANCLA_RACK_SEPARACION_M, y: rack.y + dirRack.y * ANCLA_RACK_SEPARACION_M } },
    apoyoParlantes: estadoSala.apoyoParlantes,
    mueble,
    asiento: { tipo: estadoSala.asiento, posicion: disposicion.puntoDulce },
    mesa: { posicion: mesa, visible: mesaVisible(estadoSala.abiertaHacia, estadoSala.tamanoAperturaM) },
    alturaEscuchaM: disposicion.alturaM,
    giro: giroParlantesRad(izq, der, disposicion.puntoDulce, estadoSala.giroParlantes ?? 'asiento', estadoSala.giroParlantesGrados ?? 0),
    alfombra: alfombraDe(izq, der, disposicion.puntoDulce, sala.anchoM, estadoSala.alfombra ?? true, estadoSala.piso),
    subwoofers,
  };
  return conMobiliarioUbicado(v, sala, {
    rack: rackPosicion !== undefined,
    mesa: mesaPosicion !== undefined,
    sub1: subPosiciones?.sub1 !== undefined,
    sub2: subPosiciones?.sub2 !== undefined,
  });
}

type Mueble = 'rack' | 'mesa' | 'sub1' | 'sub2';

/**
 * El mobiliario que nadie movió (rack, subwoofers y comedor, en ese orden)
 * va a su lugar de siempre si está libre; si ahí se monta con los parlantes,
 * el mueble, el asiento, un librero o lo que se movió a mano, va al lugar
 * libre más cercano (ADR-018). Lo movido a mano no se toca aquí: si quedó
 * montado, lo corre `mobiliarioSinChoques` (`colisiones.ts`). La silueta del
 * subwoofer que falta también busca lugar, pero no ocupa.
 */
function conMobiliarioUbicado(v: DisposicionVisualSala3d, sala: Sala, guardado: Readonly<Record<Mueble, boolean>>): DisposicionVisualSala3d {
  const fijas: Huella[] = huellasDe(v).filter((h) => esFija(h.id) || guardado[h.id as Mueble] === true);
  const libre = (h: Huella): boolean => !seSale(h, regionDe(h.id, v)) && !fijas.some((o) => seMontan(h, o));

  let { amplificador, streamer, dac, mesa, subwoofers } = v;
  if (!v.mueble.visible && !guardado.rack) {
    const p = lugarLibreCercano(amplificador.posicion, (q) => clampPosicionParlante(q, sala, MARGEN_RACK_M), (q) => libre(huellaRack(q)));
    if (p !== amplificador.posicion) {
      // Sin el mueble, el streamer y el DAC van a los lados del rack, en x.
      amplificador = { ...amplificador, posicion: p };
      streamer = { ...streamer, posicion: { x: p.x - ANCLA_RACK_SEPARACION_M, y: p.y } };
      dac = { ...dac, posicion: { x: p.x + ANCLA_RACK_SEPARACION_M, y: p.y } };
    }
    fijas.push(huellaRack(p));
  }
  for (const k of ['sub1', 'sub2'] as const) {
    const s = subwoofers[k];
    if (guardado[k] || !s.visible) continue;
    const p = lugarLibreCercano(
      s.posicion,
      (q) => clampPosicionParlante(q, sala, MARGEN_SUBWOOFER_M),
      (q) => libre(huellaSubwoofer(k, q, subwoofers.tamano))
    );
    const nuevo = p === s.posicion ? s : subwooferVisual(sala, p, s.presente, s.visible);
    if (nuevo !== s) subwoofers = { ...subwoofers, [k]: nuevo };
    if (nuevo.presente) fijas.push(huellaSubwoofer(k, nuevo.posicion, subwoofers.tamano, nuevo.anguloRad));
  }
  if (v.mesa.visible && !guardado.mesa) {
    const p = lugarLibreCercano(mesa.posicion, (q) => clampEnLimites(q, v.limites, MARGEN_MESA_M), (q) => libre(huellaMesa(q)));
    if (p !== mesa.posicion) mesa = { ...mesa, posicion: p };
  }
  if (amplificador === v.amplificador && mesa === v.mesa && subwoofers === v.subwoofers) return v;
  return { ...v, amplificador, streamer, dac, mesa, subwoofers };
}

/** Color de un punto del mapa de graves (`graves.ts` del motor), el de la
 * maqueta: naranja si ahí hay más grave que el promedio de la sala, azul si
 * hay menos; la opacidad crece con la diferencia hasta ±5 dB. [r, g, b, a],
 * de 0 a 255. */
export const DB_SATURACION_MAPA_GRAVES = 5;
const NARANJA_GRAVES = [236, 84, 36] as const;
const AZUL_GRAVES = [40, 112, 214] as const;
export function colorMapaGraves(db: number): [number, number, number, number] {
  const u = Math.min(1, Math.abs(db) / DB_SATURACION_MAPA_GRAVES);
  const [r, g, b] = db > 0 ? NARANJA_GRAVES : AZUL_GRAVES;
  return [r, g, b, Math.round(70 + u * 175)];
}

export { FORMA_PARLANTE_POR_DEFECTO, FORMA_AMPLIFICADOR_POR_DEFECTO, FORMA_FUENTE_POR_DEFECTO };
