/**
 * Los equipos hallados en internet (o cargados a mano) que acompañan a un
 * sistema cuando pasa de una vista a la otra (ADR-021): «Mover en 3D» de la
 * vista simple y «Vista simple» de la sala 3D. Cada página tiene su propio
 * registro en memoria (`registroEquipos.ts`), vacío al llegar: sin esto, el
 * equipo se perdería en el viaje.
 *
 * Viajan por `sessionStorage` (la pestaña, no el navegador) y son de un solo
 * uso: la página que llega los registra y borra la clave. Recargar sigue sin
 * conservarlos, como hasta ahora (`yo/pendientes.md` #17).
 *
 * PURO: el almacenamiento llega como parámetro (cada página pasa su
 * `sessionStorage`, o `null` si el navegador no lo deja usar). Sólo entran ids
 * con el prefijo de internet: el registro se consulta antes que el catálogo, y
 * un id del catálogo registrado taparía al equipo curado.
 */
import { EQUIPO_WEB_PREFIJO } from '../../../../packages/buscador/src/buscador.ts';
import type { EquipoRegistrado } from './registroEquipos.ts';

/** Clave de `sessionStorage`, con el prefijo `cadena.` de siempre. */
export const CLAVE_EQUIPOS_EN_VIAJE = 'cadena.equiposEnViaje';
const VERSION = 1;
/** Uno por cada equipo del sistema: parlantes, amplificador, DAC y streamer. */
export const MAX_EQUIPOS_EN_VIAJE = 4;
/** Un id de internet lleva su categoría adentro (`web:dac:...`). */
const CATEGORIAS_WEB: readonly string[] = ['parlante', 'amplificador', 'dac', 'streamer'];

function esDeInternet(x: unknown): x is EquipoRegistrado {
  if (typeof x !== 'object' || x === null) return false;
  const { id, nombre } = x as { id?: unknown; nombre?: unknown };
  if (typeof id !== 'string' || typeof nombre !== 'string' || !id.startsWith(EQUIPO_WEB_PREFIJO)) return false;
  return CATEGORIAS_WEB.includes(id.slice(EQUIPO_WEB_PREFIJO.length).split(':')[0] ?? '');
}

/** Los equipos de internet de un sistema (sus ids de parlantes, amplificador,
 * DAC y streamer) que esta página tiene registrados. */
export function equiposEnViajeDe(ids: readonly (string | null)[], buscar: (id: string) => EquipoRegistrado | null): EquipoRegistrado[] {
  const r: EquipoRegistrado[] = [];
  for (const id of ids) {
    if (id === null || !id.startsWith(EQUIPO_WEB_PREFIJO)) continue;
    const equipo = buscar(id);
    if (equipo && !r.includes(equipo)) r.push(equipo);
  }
  return r;
}

/** El texto a guardar, o `null` si no hay ninguno (entonces se borra la clave). */
export function serializarEquiposEnViaje(equipos: readonly EquipoRegistrado[]): string | null {
  return equipos.length === 0 ? null : JSON.stringify({ v: VERSION, equipos });
}

/** Lo que dejó la otra página, revisado uno por uno: un equipo a medio armar,
 * repetido o sin el prefijo de internet se descarta. Nada que leer → lista vacía. */
export function leerEquiposEnViaje(texto: string | null): EquipoRegistrado[] {
  if (!texto) return [];
  let x: unknown;
  try {
    x = JSON.parse(texto);
  } catch {
    return [];
  }
  if (typeof x !== 'object' || x === null) return [];
  const { v, equipos } = x as { v?: unknown; equipos?: unknown };
  if (v !== VERSION || !Array.isArray(equipos)) return [];
  const r: EquipoRegistrado[] = [];
  const vistos = new Set<string>();
  for (const e of equipos as unknown[]) {
    if (r.length >= MAX_EQUIPOS_EN_VIAJE) break;
    if (!esDeInternet(e) || vistos.has(e.id)) continue;
    vistos.add(e.id);
    r.push(e);
  }
  return r;
}

/** Lo que cada página pasa como almacenamiento: su `sessionStorage`. */
export interface AlmacenSesion {
  getItem(clave: string): string | null;
  setItem(clave: string, valor: string): void;
  removeItem(clave: string): void;
}

/** Antes de ir a la otra vista: deja los equipos de internet del sistema (sus
 * ids de parlantes, amplificador, DAC y streamer); sin ninguno, borra lo que
 * quedara de un viaje anterior. Si el almacenamiento falta o falla, no pasa
 * nada: la otra vista abre sin ellos. */
export function mandarEquiposEnViaje(almacen: AlmacenSesion | null, ids: readonly (string | null)[], buscar: (id: string) => EquipoRegistrado | null): void {
  if (!almacen) return;
  const texto = serializarEquiposEnViaje(equiposEnViajeDe(ids, buscar));
  try {
    if (texto === null) almacen.removeItem(CLAVE_EQUIPOS_EN_VIAJE);
    else almacen.setItem(CLAVE_EQUIPOS_EN_VIAJE, texto);
  } catch {
    // Sin lugar o bloqueado: la otra vista abre sin el equipo de internet.
  }
}

/** Al llegar, antes de leer el sistema: lo que dejó la otra vista, una sola
 * vez (la clave se borra al leerla; recargar no lo trae de vuelta). */
export function recibirEquiposEnViaje(almacen: AlmacenSesion | null): EquipoRegistrado[] {
  if (!almacen) return [];
  try {
    const texto = almacen.getItem(CLAVE_EQUIPOS_EN_VIAJE);
    almacen.removeItem(CLAVE_EQUIPOS_EN_VIAJE);
    return leerEquiposEnViaje(texto);
  } catch {
    return [];
  }
}
