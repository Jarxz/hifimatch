/**
 * La fluidez de la sala 3D (sala3d-especificacion.md, «Rendimiento»: «Si el
 * teléfono no mantiene fluidez, bajar sombras y luego ofrecer la vista
 * simple»; ADR-023). Puro, con pruebas: `iniciarSala3d.ts` mide los cuadros y
 * `configurador.ts` decide con esto qué hacer y lo guarda en la pestaña.
 *
 * Un cuadro es largo si tarda MÁS de 50 ms (menos de 20 cuadros por segundo):
 * el límite con que el W3C define un «cuadro largo» (Long Animation Frames
 * API, borrador de trabajo del 28-04-2026: «any of the following occurrences
 * whose duration exceeds 50ms»). Decisión del dueño, 2026-12-28.
 *
 * Criterio del sitio, no del W3C: se mira una ventana con los últimos 20
 * cuadros seguidos de una animación, y se baja un paso cuando la mayoría
 * (11 o más) fue larga, para no reaccionar a un tirón aislado. Después de cada
 * paso la ventana empieza vacía. Vale para cualquier equipo, no sólo teléfonos.
 */

/** En la pestaña (`sessionStorage`): lo decidido dura la visita. */
export const CLAVE_FLUIDEZ = 'cadena.sala3dFluidez';
export const CUADRO_LARGO_MS = 50;
export const VENTANA_CUADROS = 20;
export const MAYORIA_CUADROS = Math.floor(VENTANA_CUADROS / 2) + 1;
export const GUARDADO_SIN_SOMBRAS = 'sin-sombras';
export const GUARDADO_SEGUIR_EN_3D = 'seguir-en-3d';

/** normal → sin sombras (sigue lenta) → ofrecer la vista simple. */
export type PasoFluidez = 'normal' | 'sinSombras' | 'ofrecerVistaSimple';

export interface EstadoFluidez {
  readonly paso: PasoFluidez;
  /** `false`: ya no mide (ofreció la vista simple, la persona eligió seguir
   * en 3D, o la fluidez está fija). */
  readonly mide: boolean;
  /** Los últimos intervalos, del más viejo al más nuevo (hasta `VENTANA_CUADROS`). */
  readonly muestras: readonly number[];
}

/** Para las pruebas en Chrome sin tarjeta gráfica, que dibujan a unos 100 ms
 * por cuadro: con sombras y sin medir, así lo que prueban no cambia. */
export const FLUIDEZ_FIJA: EstadoFluidez = { paso: 'normal', mide: false, muestras: [] };

export function esCuadroLargo(ms: number): boolean {
  return ms > CUADRO_LARGO_MS;
}

/** Con qué empieza la visita según lo guardado en la pestaña. */
export function fluidezInicial(guardado: string | null | undefined): EstadoFluidez {
  if (guardado === GUARDADO_SEGUIR_EN_3D) return seguirEn3d();
  if (guardado === GUARDADO_SIN_SOMBRAS) return { paso: 'sinSombras', mide: true, muestras: [] };
  return { paso: 'normal', mide: true, muestras: [] };
}

/** Un intervalo entre dos cuadros seguidos de una animación, en ms. Lo que no
 * es un intervalo (no finito, cero o negativo) no cuenta. */
export function registrarIntervalo(e: EstadoFluidez, ms: number): EstadoFluidez {
  if (!e.mide || !Number.isFinite(ms) || ms <= 0) return e;
  const muestras = [...e.muestras, ms].slice(-VENTANA_CUADROS);
  const largos = muestras.filter(esCuadroLargo).length;
  if (muestras.length < VENTANA_CUADROS || largos < MAYORIA_CUADROS) return { ...e, muestras };
  const paso: PasoFluidez = e.paso === 'normal' ? 'sinSombras' : 'ofrecerVistaSimple';
  return { paso, mide: paso !== 'ofrecerVistaSimple', muestras: [] };
}

/** La persona eligió «Seguir en 3D»: sin sombras y sin volver a preguntar en
 * la visita. */
export function seguirEn3d(): EstadoFluidez {
  return { paso: 'sinSombras', mide: false, muestras: [] };
}

/** Lo que se guarda en la pestaña; `null`, nada (con sombras). Lo ofrecido sin
 * respuesta se guarda como «sin sombras»: al recargar se vuelve a medir. */
export function guardadoDeFluidez(e: EstadoFluidez): string | null {
  if (e.paso === 'normal') return null;
  if (e.paso === 'sinSombras' && !e.mide) return GUARDADO_SEGUIR_EN_3D;
  return GUARDADO_SIN_SOMBRAS;
}

export function conSombras(e: EstadoFluidez): boolean {
  return e.paso === 'normal';
}

export function ofreceVistaSimple(e: EstadoFluidez): boolean {
  return e.paso === 'ofrecerVistaSimple';
}
