/**
 * Mapa de graves de «Ver el sonido» (sala3d-especificacion.md): cómo se
 * reparte el grave en el piso de la sala, en dB respecto del promedio de la
 * sala, y cuánto cambia alrededor del asiento.
 *
 * Modelo: la solución modal de estado estacionario de la ecuación de onda en
 * un recinto rectangular de muros rígidos (T. Welti y A. Devantier,
 * «Low-Frequency Optimization Using Multiple Subwoofers», J. Audio Eng. Soc.
 * 54(5), 2006, ec. (1)) [verificado 2026-12-27: texto del artículo]:
 *   p(r, ω) ∝ Σₙ εₙ ψₙ(r) ψₙ(r₀) / (ω² − ωₙ² − 2jδωₙ)
 * con ψₙ = cos(iπx/W)·cos(jπy/L) y εₙ = 2^N (N = índices distintos de cero:
 * los «scaling factors» del artículo, 1 para orden cero y 2 para los demás).
 * Fuente de respuesta plana: aceleración de volumen constante (el factor ω de
 * la velocidad de volumen del artículo queda adentro). Varias fuentes van en
 * fase y con el mismo nivel: ψₙ(r₀) es el promedio de sus acoples.
 * Amortiguación: una sola para todos los modos, δ = 3·ln10/T60 (de la
 * definición de T60: e^(−2δ·T60) = 10^−6), con el RT60 a 125 Hz del motor
 * (`evaluarReverberacion`, escenario amoblado, el extremo realista; 125 Hz es
 * la banda más grave que calcula el sitio). El artículo usa una absorción fija
 * de 0,05.
 *
 * Supuestos, que la pantalla dice: sala rectangular de muros rígidos (un muro
 * `vacio` rompe el modelo: sin datos); el oído a media altura, donde los modos
 * verticales impares tienen un nodo y los pares empiezan en c/H (143 Hz con
 * 2,4 m), sobre la banda: de ahí el plano horizontal, sin índice vertical;
 * fuentes planas de 20 a 95 Hz (el catálogo no trae hasta dónde baja cada
 * parlante ni el corte del subwoofer); no es una medición.
 *
 * Banda: 20 a 95 Hz (95 Hz: la especificación del dueño, «Mapa de graves»;
 * 20 Hz: el borde inferior de la audición), cada 0,5 Hz. Los modos se suman
 * hasta 400 Hz para no cortar la cola de los que quedan sobre la banda.
 *
 * Tres cifras:
 * - el mapa: en cada punto, la energía promediada en la banda, en dB respecto
 *   del promedio de energía de toda la sala;
 * - la variación alrededor del asiento: la raíz de la varianza media entre
 *   puntos, frecuencia por frecuencia (la MSV de Welti y Devantier, ec. (4)),
 *   en la zona de escucha de 0,7 m de radio de ITU-R BS.1116-3, §8.5.3.3;
 * - con dos subwoofers, esa variación con uno y con los dos.
 *
 * Criterio del sitio (capa criterio-editorial; valores de la maqueta del
 * dueño, sin fuente): ±1,5 dB para decir si el asiento refuerza o pierde
 * grave; 0,4 y 1,5 dB de diferencia para decir si el segundo subwoofer deja el
 * grave más parejo.
 *
 * Sin veredicto, como el RT60 (ADR-001): `severidad` siempre `'sin-datos'`,
 * porque lo que falta es medir. No entra en `calcularVeredicto` (ADR-016).
 */
import type { Sala, Punto } from './sala.ts';
import type { Materiales } from './reverberacion.ts';
import { evaluarReverberacion } from './reverberacion.ts';
import { VELOCIDAD_SONIDO_MS } from './unidades.ts';

export const BANDA_GRAVES_MIN_HZ = 20;
export const BANDA_GRAVES_MAX_HZ = 95;
export const PASO_GRAVES_HZ = 0.5;
export const TECHO_MODOS_GRAVES_HZ = 400;
/** ITU-R BS.1116-3, §8.5.3.3: «The recommended listening area should not
 * exceed the radius of 0.7 m around the reference listening point». */
export const RADIO_ZONA_ESCUCHA_M = 0.7;
/** La mitad del radio: 13 puntos dentro del círculo. */
export const PASO_ZONA_ESCUCHA_M = 0.35;
/** Criterio del sitio (la maqueta del dueño), sin fuente. */
export const UMBRAL_ASIENTO_GRAVES_DB = 1.5;
/** Criterio del sitio (la maqueta del dueño), sin fuente. */
export const UMBRAL_SEGUNDO_SUB_CLARO_DB = 1.5;
/** Criterio del sitio (la maqueta del dueño), sin fuente. */
export const UMBRAL_SEGUNDO_SUB_LEVE_DB = 0.4;

/** El borde de la zona cuenta: la norma dice «no debe exceder». */
const TOLERANCIA_M = 1e-9;

export type CodigoMapaGraves = 'graves-calculado' | 'graves-muro-abierto' | 'graves-sin-fuentes' | 'graves-sin-rt60';
export type CodigoAsientoGraves = 'asiento-refuerza-graves' | 'asiento-pierde-graves' | 'asiento-graves-parejo';
export type CodigoSegundoSubwoofer = 'segundo-mucho-mas-parejo' | 'segundo-algo-mas-parejo' | 'segundo-menos-parejo' | 'segundo-diferencia-pequena';

export interface EntradaMapaGraves {
  sala: Sala;
  materiales: Materiales;
  /** Lo que da el grave, en el plano (x desde el muro izquierdo, y desde el
   * frontal): los subwoofers si hay; si no, los parlantes. */
  fuentes: readonly Punto[];
  asiento: Punto;
  /** Resolución del mapa: puntos a lo ancho y a lo largo. */
  puntosX: number;
  puntosY: number;
}

export interface AsientoGraves {
  /** Respecto del promedio de energía de la sala. */
  nivelDb: number;
  codigo: CodigoAsientoGraves;
  capa: 'criterio-editorial';
  umbralDb: number;
}

export interface ResultadoMapaGraves {
  codigo: CodigoMapaGraves;
  /** Sin veredicto, como el RT60: se confirma midiendo. */
  severidad: 'sin-datos';
  capa: 'fisica';
  /** El RT60 a 125 Hz que fija la amortiguación. */
  rt60S: number | null;
  puntosX: number;
  puntosY: number;
  /** dB respecto del promedio de energía de la sala, fila a fila desde el
   * muro frontal: el punto (c, f) va en el índice f·puntosX + c y está en
   * x = (c + 0,5)·W/puntosX, y = (f + 0,5)·L/puntosY. */
  nivelesDb: number[] | null;
  asiento: AsientoGraves | null;
  /** ±dB: raíz de la varianza media en la zona de escucha. */
  variacionDb: number | null;
}

export interface EntradaSegundoSubwoofer {
  sala: Sala;
  materiales: Materiales;
  sub1: Punto;
  sub2: Punto;
  asiento: Punto;
}

export interface ResultadoSegundoSubwoofer {
  codigo: CodigoSegundoSubwoofer | 'segundo-sin-datos';
  capa: 'criterio-editorial';
  variacionUnoDb: number | null;
  variacionDosDb: number | null;
  umbralClaroDb: number;
  umbralLeveDb: number;
}

interface ModoGraves {
  i: number;
  j: number;
  omegaN: number;
  /** εₙ por el promedio de ψₙ en las fuentes. */
  acople: number;
}

function modosDeLaSala(sala: Sala, fuentes: readonly Punto[]): ModoGraves[] {
  const { anchoM: W, largoM: L } = sala;
  const c = VELOCIDAD_SONIDO_MS;
  const iMax = Math.floor((2 * W * TECHO_MODOS_GRAVES_HZ) / c);
  const jMax = Math.floor((2 * L * TECHO_MODOS_GRAVES_HZ) / c);
  const modos: ModoGraves[] = [];
  for (let i = 0; i <= iMax; i++) {
    for (let j = 0; j <= jMax; j++) {
      const fHz = (c / 2) * Math.hypot(i / W, j / L);
      if (fHz > TECHO_MODOS_GRAVES_HZ) continue;
      const eps = (i > 0 ? 2 : 1) * (j > 0 ? 2 : 1);
      let suma = 0;
      for (const p of fuentes) suma += Math.cos((i * Math.PI * p.x) / W) * Math.cos((j * Math.PI * p.y) / L);
      modos.push({ i, j, omegaN: 2 * Math.PI * fHz, acople: (eps * suma) / fuentes.length });
    }
  }
  return modos;
}

function frecuenciasRad(): number[] {
  const n = Math.round((BANDA_GRAVES_MAX_HZ - BANDA_GRAVES_MIN_HZ) / PASO_GRAVES_HZ);
  return Array.from({ length: n + 1 }, (_, k) => 2 * Math.PI * (BANDA_GRAVES_MIN_HZ + k * PASO_GRAVES_HZ));
}

interface Transferencias {
  /** 1/(ω² − ωₙ² − 2jδωₙ), índice k·nModos + n. */
  re: Float64Array;
  im: Float64Array;
  nF: number;
  nModos: number;
}

function transferencias(modos: readonly ModoGraves[], rt60S: number): Transferencias {
  const omegas = frecuenciasRad();
  const delta = (3 * Math.LN10) / rt60S;
  const nF = omegas.length;
  const nModos = modos.length;
  const re = new Float64Array(nF * nModos);
  const im = new Float64Array(nF * nModos);
  for (let k = 0; k < nF; k++) {
    const w2 = omegas[k]! * omegas[k]!;
    for (let n = 0; n < nModos; n++) {
      const wn = modos[n]!.omegaN;
      const a = w2 - wn * wn;
      const b = 2 * delta * wn;
      const q = a * a + b * b;
      re[k * nModos + n] = a / q;
      im[k * nModos + n] = b / q;
    }
  }
  return { re, im, nF, nModos };
}

/** |p|² a cada frecuencia de la banda, en cada punto. */
function espectros(sala: Sala, modos: readonly ModoGraves[], t: Transferencias, puntos: readonly Punto[]): Float64Array[] {
  const { anchoM: W, largoM: L } = sala;
  return puntos.map((p) => {
    const peso = modos.map((m) => m.acople * Math.cos((m.i * Math.PI * p.x) / W) * Math.cos((m.j * Math.PI * p.y) / L));
    const e = new Float64Array(t.nF);
    for (let k = 0; k < t.nF; k++) {
      let re = 0;
      let im = 0;
      const base = k * t.nModos;
      for (let n = 0; n < t.nModos; n++) {
        re += peso[n]! * t.re[base + n]!;
        im += peso[n]! * t.im[base + n]!;
      }
      e[k] = re * re + im * im;
    }
    return e;
  });
}

const promedio = (v: ArrayLike<number>): number => {
  let s = 0;
  for (let k = 0; k < v.length; k++) s += v[k]!;
  return s / v.length;
};

/** Energía promediada en la banda en cada punto (unidades relativas). */
export function energiaGraves(sala: Sala, fuentes: readonly Punto[], rt60S: number, puntos: readonly Punto[]): number[] {
  const modos = modosDeLaSala(sala, fuentes);
  return espectros(sala, modos, transferencias(modos, rt60S), puntos).map(promedio);
}

/** `energiaGraves` en los centros de una rejilla de puntosX × puntosY, fila a
 * fila desde el muro frontal. Separa los cosenos de x y de y para no sumar
 * todos los modos en cada punto. */
export function rejillaGraves(sala: Sala, fuentes: readonly Punto[], rt60S: number, puntosX: number, puntosY: number): number[] {
  const { anchoM: W, largoM: L } = sala;
  const nx = Math.max(1, Math.floor(puntosX));
  const ny = Math.max(1, Math.floor(puntosY));
  const modos = modosDeLaSala(sala, fuentes);
  const t = transferencias(modos, rt60S);
  const filasI = modos.reduce((m, x) => Math.max(m, x.i), 0) + 1;
  const cosX = new Float64Array(filasI * nx);
  for (let i = 0; i < filasI; i++) for (let c = 0; c < nx; c++) cosX[i * nx + c] = Math.cos((i * Math.PI * ((c + 0.5) * W)) / nx / W);
  const pesoY = new Float64Array(t.nModos * ny);
  modos.forEach((m, n) => {
    for (let f = 0; f < ny; f++) pesoY[n * ny + f] = m.acople * Math.cos((m.j * Math.PI * ((f + 0.5) * L)) / ny / L);
  });
  const energia = new Float64Array(nx * ny);
  const bRe = new Float64Array(filasI * ny);
  const bIm = new Float64Array(filasI * ny);
  for (let k = 0; k < t.nF; k++) {
    bRe.fill(0);
    bIm.fill(0);
    for (let n = 0; n < t.nModos; n++) {
      const hr = t.re[k * t.nModos + n]!;
      const hi = t.im[k * t.nModos + n]!;
      const fila = modos[n]!.i * ny;
      for (let f = 0; f < ny; f++) {
        const w = pesoY[n * ny + f]!;
        bRe[fila + f] = bRe[fila + f]! + w * hr;
        bIm[fila + f] = bIm[fila + f]! + w * hi;
      }
    }
    for (let f = 0; f < ny; f++) {
      for (let c = 0; c < nx; c++) {
        let re = 0;
        let im = 0;
        for (let i = 0; i < filasI; i++) {
          const x = cosX[i * nx + c]!;
          re += x * bRe[i * ny + f]!;
          im += x * bIm[i * ny + f]!;
        }
        energia[f * nx + c] = energia[f * nx + c]! + re * re + im * im;
      }
    }
  }
  return Array.from(energia, (e) => e / t.nF);
}

/** Los puntos de la zona de escucha que caen dentro de la sala: una rejilla de
 * 0,35 m recortada al círculo de 0,7 m, con el asiento al centro. */
export function puntosZonaEscucha(sala: Sala, asiento: Punto): Punto[] {
  const n = Math.round(RADIO_ZONA_ESCUCHA_M / PASO_ZONA_ESCUCHA_M);
  const puntos: Punto[] = [];
  for (let a = -n; a <= n; a++) {
    for (let b = -n; b <= n; b++) {
      const dx = a * PASO_ZONA_ESCUCHA_M;
      const dy = b * PASO_ZONA_ESCUCHA_M;
      if (Math.hypot(dx, dy) > RADIO_ZONA_ESCUCHA_M + TOLERANCIA_M) continue;
      const x = asiento.x + dx;
      const y = asiento.y + dy;
      if (x < 0 || x > sala.anchoM || y < 0 || y > sala.largoM) continue;
      puntos.push({ x, y });
    }
  }
  return puntos;
}

/** ±dB: raíz de la varianza entre los puntos de la zona, promediada en la
 * banda (MSV de Welti y Devantier, ec. (4), con la zona de BS.1116-3). */
export function variacionZonaDb(sala: Sala, fuentes: readonly Punto[], rt60S: number, asiento: Punto): number {
  const zona = puntosZonaEscucha(sala, asiento);
  const modos = modosDeLaSala(sala, fuentes);
  const t = transferencias(modos, rt60S);
  const niveles = espectros(sala, modos, t, zona).map((e) => Array.from(e, (v) => 10 * Math.log10(v)));
  let suma = 0;
  for (let k = 0; k < t.nF; k++) {
    const media = promedio(niveles.map((fila) => fila[k]!));
    suma += promedio(niveles.map((fila) => (fila[k]! - media) ** 2));
  }
  return Math.sqrt(suma / t.nF);
}

export function clasificarAsientoGraves(nivelDb: number): CodigoAsientoGraves {
  if (nivelDb > UMBRAL_ASIENTO_GRAVES_DB) return 'asiento-refuerza-graves';
  if (nivelDb < -UMBRAL_ASIENTO_GRAVES_DB) return 'asiento-pierde-graves';
  return 'asiento-graves-parejo';
}

/** `diferenciaDb` = variación con uno − variación con dos. */
export function clasificarSegundoSubwoofer(diferenciaDb: number): CodigoSegundoSubwoofer {
  if (diferenciaDb > UMBRAL_SEGUNDO_SUB_CLARO_DB) return 'segundo-mucho-mas-parejo';
  if (diferenciaDb > UMBRAL_SEGUNDO_SUB_LEVE_DB) return 'segundo-algo-mas-parejo';
  if (diferenciaDb < -UMBRAL_SEGUNDO_SUB_LEVE_DB) return 'segundo-menos-parejo';
  return 'segundo-diferencia-pequena';
}

const MUROS = ['muroFrontal', 'muroPosterior', 'muroIzquierdo', 'muroDerecho'] as const;
const hayMuroAbierto = (m: Materiales): boolean => MUROS.some((k) => m[k] === 'vacio');

/** El RT60 a 125 Hz del escenario amoblado; `null` fuera de dominio. */
function rt60Graves(sala: Sala, materiales: Materiales): number | null {
  return evaluarReverberacion(sala, materiales).bandas.find((b) => b.hz === 125)?.rt60S ?? null;
}

export function mapaGravesConRt60(e: EntradaMapaGraves, rt60S: number | null): ResultadoMapaGraves {
  const puntosX = Math.max(1, Math.floor(e.puntosX));
  const puntosY = Math.max(1, Math.floor(e.puntosY));
  const sinMapa = (codigo: CodigoMapaGraves): ResultadoMapaGraves => ({ codigo, severidad: 'sin-datos', capa: 'fisica', rt60S, puntosX, puntosY, nivelesDb: null, asiento: null, variacionDb: null });
  if (hayMuroAbierto(e.materiales)) return sinMapa('graves-muro-abierto');
  if (e.fuentes.length === 0) return sinMapa('graves-sin-fuentes');
  if (rt60S === null || !(rt60S > 0)) return sinMapa('graves-sin-rt60');
  const energia = rejillaGraves(e.sala, e.fuentes, rt60S, puntosX, puntosY);
  const referencia = promedio(energia);
  const nivelDb = 10 * Math.log10(energiaGraves(e.sala, e.fuentes, rt60S, [e.asiento])[0]! / referencia);
  return {
    codigo: 'graves-calculado',
    severidad: 'sin-datos',
    capa: 'fisica',
    rt60S,
    puntosX,
    puntosY,
    nivelesDb: energia.map((v) => 10 * Math.log10(v / referencia)),
    asiento: { nivelDb, codigo: clasificarAsientoGraves(nivelDb), capa: 'criterio-editorial', umbralDb: UMBRAL_ASIENTO_GRAVES_DB },
    variacionDb: variacionZonaDb(e.sala, e.fuentes, rt60S, e.asiento),
  };
}

export function calcularMapaGraves(e: EntradaMapaGraves): ResultadoMapaGraves {
  return mapaGravesConRt60(e, rt60Graves(e.sala, e.materiales));
}

export function compararSegundoSubwoofer(e: EntradaSegundoSubwoofer): ResultadoSegundoSubwoofer {
  const base = { capa: 'criterio-editorial' as const, umbralClaroDb: UMBRAL_SEGUNDO_SUB_CLARO_DB, umbralLeveDb: UMBRAL_SEGUNDO_SUB_LEVE_DB };
  const sinDatos: ResultadoSegundoSubwoofer = { ...base, codigo: 'segundo-sin-datos', variacionUnoDb: null, variacionDosDb: null };
  if (hayMuroAbierto(e.materiales)) return sinDatos;
  const rt60S = rt60Graves(e.sala, e.materiales);
  if (rt60S === null || !(rt60S > 0)) return sinDatos;
  const uno = variacionZonaDb(e.sala, [e.sub1], rt60S, e.asiento);
  const dos = variacionZonaDb(e.sala, [e.sub1, e.sub2], rt60S, e.asiento);
  return { ...base, codigo: clasificarSegundoSubwoofer(uno - dos), variacionUnoDb: uno, variacionDosDb: dos };
}
