/**
 * Vuelta de datos de `sala3d.html` hacia `main.ts` — el contrato de lo que el
 * botón «Listo» deja en `localStorage` y lo que `main.ts` lee al volver.
 *
 * PURO a propósito (sin `three`, sin DOM, sin tocar `localStorage`: quien
 * llama pasa el texto ya leído y escribe el ya serializado): `main.ts` lo
 * importa, y `three` NUNCA puede ser alcanzable desde `main.ts` (ADR-011,
 * lección 012 — `vite-plugin-singlefile` inlinea todo lo que el grafo toca).
 * `entrada.ts` (que sí arrastra `three`) importa de aquí, nunca al revés: por
 * eso la clave y el tipo viven en este archivo y no en `entrada.ts`.
 *
 * Qué viaja: sólo las posiciones que el usuario movió (hasta cinco puntos),
 * nunca la sala ni los equipos — eso ya lo tiene `main.ts` en memoria.
 * Todo lo que llega se trata como entrada no confiable (otra pestaña, una
 * versión anterior de la página, un valor tocado a mano): se valida entero y,
 * si algo no calza, se descarta TODO el retorno — nunca se repara a medias.
 * Lo único que se ajusta es la geometría: cada punto se recorta al margen de
 * pared de su objetivo contra la sala que `main.ts` tiene ahora.
 */
import type { Sala, Punto } from '../../../../packages/engine/src/sala.ts';
import { clampPosicionParlante } from '../../../../packages/engine/src/sala.ts';
import { MARGEN_RACK_M, MARGEN_MESA_M } from './geometriaSala3d.ts';

/** Clave de `localStorage` (de un solo uso: `main.ts` la lee y la borra en el
 * mismo gesto). Mismo prefijo `cadena.` que `cadena.sistemas`,
 * `cadena.idioma` y `cadena.novedadesCerrado`. */
export const CLAVE_RETORNO_SALA3D = 'cadena.sala3dRetorno';

/** Lo que vuelve a `main.ts` al tocar «Listo». Cada campo ausente significa
 * «no se movió»: `main.ts` conserva lo que ya tenía. */
export interface RetornoSala3d {
  parlanteIzq?: Punto;
  parlanteDer?: Punto;
  asiento?: Punto;
  rack?: Punto;
  mesa?: Punto;
}

const CLAVES = ['parlanteIzq', 'parlanteDer', 'asiento', 'rack', 'mesa'] as const;
type ClaveRetorno = (typeof CLAVES)[number];

/** Margen de recorte por objetivo. `undefined` = el margen normal de pared:
 * sólo es seguro para un objeto-punto (parlante, asiento); el rack y la mesa
 * son más anchos y llevan el suyo — los mismos valores que usa el arrastre
 * (`entrada.ts`), importados de `geometriaSala3d.ts` para que no haya dos
 * copias que se separen. */
const MARGEN_POR_CLAVE: Record<ClaveRetorno, number | undefined> = {
  parlanteIzq: undefined,
  parlanteDer: undefined,
  asiento: undefined,
  rack: MARGEN_RACK_M,
  mesa: MARGEN_MESA_M,
};

function esPunto(v: unknown): v is Punto {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const { x, y } = v as Record<string, unknown>;
  return typeof x === 'number' && Number.isFinite(x) && typeof y === 'number' && Number.isFinite(y);
}

/** El texto a guardar, o `null` si no se movió nada (no se escribe ninguna
 * clave: «Mover en 3D» y volver sin arrastrar no debe abrir una pestaña
 * «Modificado» vacía). */
export function serializarRetornoSala3d(r: RetornoSala3d): string | null {
  const salida: RetornoSala3d = {};
  for (const k of CLAVES) {
    const p = r[k];
    if (p) salida[k] = { x: p.x, y: p.y };
  }
  return Object.keys(salida).length === 0 ? null : JSON.stringify(salida);
}

/** Recorta cada punto presente al margen de pared de su objetivo contra
 * `sala`; `null` si no hay ninguno. Es la parte de geometría de
 * `leerRetornoSala3d`, expuesta aparte porque «Mis sistemas» también necesita
 * este mismo recorte para las posiciones que restaura (ya validadas allá como
 * números finitos, pero no necesariamente dentro de la sala). */
export function recortarRetornoSala3d(r: RetornoSala3d, sala: Sala): RetornoSala3d | null {
  const salida: RetornoSala3d = {};
  for (const k of CLAVES) {
    const p = r[k];
    if (p) salida[k] = clampPosicionParlante(p, sala, MARGEN_POR_CLAVE[k]);
  }
  return Object.keys(salida).length === 0 ? null : salida;
}

/** Lee y valida lo que dejó «Listo». `null` = nada que aplicar (clave
 * ausente, no es JSON, no es un objeto, vacío, o algún punto mal formado).
 * Los puntos que pasan vuelven recortados contra `sala`. Las claves
 * desconocidas se ignoran, sin invalidar el resto. */
export function leerRetornoSala3d(texto: string | null, sala: Sala): RetornoSala3d | null {
  if (texto === null) return null;
  let crudo: unknown;
  try {
    crudo = JSON.parse(texto);
  } catch {
    return null;
  }
  if (typeof crudo !== 'object' || crudo === null || Array.isArray(crudo)) return null;
  const objeto = crudo as Record<string, unknown>;
  const validos: RetornoSala3d = {};
  for (const k of CLAVES) {
    if (!(k in objeto)) continue;
    const v = objeto[k];
    if (!esPunto(v)) return null;
    validos[k] = v;
  }
  return recortarRetornoSala3d(validos, sala);
}
