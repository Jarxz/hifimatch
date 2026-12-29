/**
 * Lo movido que vuelve a la vista simple (`main.ts`): desde la sala 3D por su
 * enlace «Vista simple» (ADR-020, ADR-021) o desde «Vista simple» de Mis
 * sistemas. Las posiciones llegan validadas como números finitos, pero no
 * necesariamente dentro de la sala que `main.ts` tiene ahora: cada punto se
 * recorta al margen de pared de su objeto.
 *
 * PURO a propósito (sin `three`, sin DOM, sin almacenamiento): `main.ts` lo
 * importa, y `three` NUNCA puede ser alcanzable desde `main.ts` (ADR-011,
 * lección 012 — `vite-plugin-singlefile` inlinea todo lo que el grafo toca).
 */
import type { Sala, Punto } from '../../../../packages/engine/src/sala.ts';
import { clampPosicionParlante } from '../../../../packages/engine/src/sala.ts';
import { MARGEN_RACK_M, MARGEN_MESA_M } from './geometriaSala3d.ts';

/** Lo movido que llega a la vista simple. Cada campo ausente significa «no se
 * movió»: `main.ts` conserva lo que ya tenía. */
export interface RetornoSala3d {
  parlanteIzq?: Punto;
  parlanteDer?: Punto;
  asiento?: Punto;
  rack?: Punto;
  mesa?: Punto;
}

const CLAVES = ['parlanteIzq', 'parlanteDer', 'asiento', 'rack', 'mesa'] as const;
type ClaveRetorno = (typeof CLAVES)[number];

/** Margen de recorte por objeto. `undefined` = el margen normal de pared:
 * sólo es seguro para un objeto-punto (parlante, asiento); el rack y la mesa
 * son más anchos y llevan el suyo — los mismos de la sala 3D, importados de
 * `geometriaSala3d.ts` para que no haya dos copias que se separen. */
const MARGEN_POR_CLAVE: Record<ClaveRetorno, number | undefined> = {
  parlanteIzq: undefined,
  parlanteDer: undefined,
  asiento: undefined,
  rack: MARGEN_RACK_M,
  mesa: MARGEN_MESA_M,
};

/** Recorta cada punto presente al margen de pared de su objeto contra `sala`
 * (la sala cerrada: la vista simple no conoce la zona abierta); `null` si no
 * hay ninguno. */
export function recortarRetornoSala3d(r: RetornoSala3d, sala: Sala): RetornoSala3d | null {
  const salida: RetornoSala3d = {};
  for (const k of CLAVES) {
    const p = r[k];
    if (p) salida[k] = clampPosicionParlante(p, sala, MARGEN_POR_CLAVE[k]);
  }
  return Object.keys(salida).length === 0 ? null : salida;
}
