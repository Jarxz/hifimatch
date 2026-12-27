/**
 * Esquema del catálogo curado — la única fuente de datos de equipos del
 * sitio. Reusa `Confianza` de packages/engine/src/tipos.ts (una sola unión,
 * no dos copias que puedan divergir); todo lo demás es propio de esta capa
 * de presentación bilingüe, que el motor nunca ve.
 */
import type { Confianza } from '../../engine/src/tipos.ts';
import type { Localizado } from './idioma.ts';
import type { FormaParlante, FormaAmplificador, FormaFuente } from './forma.ts';

/**
 * Un dato físico con su cita y confianza, igual disciplina que
 * packages/engine/src/tipos.ts `DatoConFuente<T>` pero con la fuente y la
 * nota localizadas (son prosa, se traducen; el valor y la confianza no).
 */
export interface DatoCitado<T> {
  valor: T;
  fuente: Localizado; // cita corta: "KEF (ficha oficial)" / "KEF (official spec sheet)"
  confianza: Confianza;
  nota?: Localizado; // prosa larga sobre el dato (ej. medición independiente que lo confirma/corrige)
  calificador?: Localizado; // sufijo del chip derivado, ej. "anecoica" / "anechoic"
}

export interface ParlanteCat {
  id: string;
  marca: string; // marca del fabricante — NO se traduce; separada de nombre para el selector marca→modelo
  nombre: string; // nombre de producto — NO se traduce
  tipo: Localizado;
  descripcion: Localizado; // admite <b>…</b>
  sensibilidadDb: DatoCitado<number>; // dB/2.83V·m
  /** Convención de medición declarada por la fuente citada de
   * sensibilidadDb — ver packages/engine/src/tipos.ts para el detalle.
   * Poblar únicamente cuando la fuente lo diga explícito; null si no. */
  sensibilidadConvencion: '2.83V' | '1W' | null;
  impedanciaNominalOhm: number;
  impedanciaMinOhm: number | null;
  impedanciaMaxOhm: number | null; // pico de resonancia de graves — ver packages/engine/src/amortiguamiento.ts
  anguloFaseGrados: number | null; // punto más exigente de graves — ver packages/engine/src/carga.ts (EPDR)
  potenciaRecMinW: number | null;
  potenciaRecMaxW: number | null;
  maxSplDb: number | null;
  /** Silueta genérica para la sala en 3D — nunca una réplica del modelo
   * real ni un dato físico (ver forma.ts). Sin curar en la mayoría de las
   * fichas hoy: `formaDeParlante()` cae a la forma por defecto de la
   * categoría cuando falta. */
  forma?: FormaParlante;
  chipsExtra: readonly Localizado[]; // chips que no se pueden derivar de campos numéricos
  fuentes: readonly string[]; // referencias bibliográficas — NO se traducen
  pendiente?: Localizado; // qué dato falta y por qué, si aplica
}

export interface AmplificadorCat {
  id: string;
  marca: string;
  nombre: string;
  tipo: Localizado;
  descripcion: Localizado;
  potencia8OhmW: DatoCitado<number>;
  potencia4OhmW: DatoCitado<number> | null;
  cargaMinOhm: number | null;
  sensEntradaMv: number | null;
  impedanciaEntradaOhm: number | null;
  factorAmortiguamiento: number | null; // referido a 8 Ω — ver packages/engine/src/amortiguamiento.ts
  /** Ver el comentario equivalente en ParlanteCat.forma. */
  forma?: FormaAmplificador;
  chipsExtra: readonly Localizado[];
  fuentes: readonly string[];
  pendiente?: Localizado;
}

/**
 * Esquema compartido por streamers y DACs — el motor no distingue entre
 * ambos (packages/engine/src/tipos.ts `Fuente`), sólo usa salidaV/
 * impedanciaSalidaOhm. La separación en dos categorías (`Catalogo.streamers`
 * / `Catalogo.dacs`) es de presentación: el usuario elige uno u otro, nunca
 * los dos a la vez.
 */
export interface FuenteCat {
  id: string;
  marca: string;
  nombre: string;
  tipo: Localizado;
  descripcion: Localizado;
  salidaV: number | null; // tensión de salida analógica, RMS
  impedanciaSalidaOhm: number | null;
  fuente: Localizado; // Fuente lleva un solo par fuente/confianza, no por campo (igual que tipos.ts)
  confianza: Confianza;
  /** Ver el comentario equivalente en ParlanteCat.forma. */
  forma?: FormaFuente;
  chipsExtra: readonly Localizado[];
  fuentes: readonly string[];
  pendiente?: Localizado;
}

/**
 * Curados con la misma disciplina (fuente + confianza, null en vez de
 * estimar) aunque todavía no exista una regla que los use — ver
 * docs/motor-mvp.md sección 5.
 */
export interface CableCat {
  id: string;
  nombre: string;
  tipo: Localizado;
  descripcion: Localizado;
  calibreAwg: number | null;
  resistenciaOhmM: number;
  capacitanciaPfM: number;
  inductanciaUhM: number;
  fuente: Localizado;
  confianza: Confianza;
  chipsExtra: readonly Localizado[];
  fuentes: readonly string[];
  pendiente?: Localizado;
}

export interface Catalogo {
  parlantes: readonly ParlanteCat[];
  amplificadores: readonly AmplificadorCat[];
  /**
   * Streamers y DACs son dos categorías separadas en el catálogo y en el
   * sitio (dos selectores) porque el usuario elige uno u otro, no ambos a
   * la vez. Comparten el mismo esquema (`FuenteCat`) porque el motor sigue
   * sin distinguirlos: ambos son sólo salidaV/impedanciaSalidaOhm hacia el
   * amplificador (packages/engine/src/tipos.ts `Fuente`).
   */
  streamers: readonly FuenteCat[];
  dacs: readonly FuenteCat[];
  cables: readonly CableCat[];
}
