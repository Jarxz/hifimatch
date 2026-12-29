/**
 * Adónde lleva cada botón de configurar (ADR-020): la sala 3D es el
 * configurador y la vista simple, el respaldo. Puro: sin DOM, sin `three` y
 * sin `localStorage` (lo importa `main.ts`, ADR-011). Corre con `node --test`.
 *
 * - Sin la sala 3D (la página abierta como archivo, o sin WebGL), todo lleva
 *   a la vista simple, como antes.
 * - Los botones de la portada («Configurar mi sistema», «Probar un ejemplo»)
 *   llevan siempre a la sala 3D: junto a ellos está el enlace «Vista simple».
 * - «Configurar» del menú y de Mis sistemas sigue en el configurador que la
 *   persona está usando: quien entró a la vista simple sigue en ella.
 */

/** La página del configurador en 3D (`vite.ar.config.ts`). */
export const PAGINA_SALA3D = 'sala3d.html';

/** Con este parámetro, la sala 3D arma el ejemplo al abrir. */
export const PARAM_EJEMPLO = 'ejemplo';

/** El enlace «Vista simple» de la sala 3D lleva a `./#vista-simple`: la
 * vista simple abre con el sistema de la sala 3D. Es un fragmento, que no
 * viaja al servidor. */
export const HASH_VISTA_SIMPLE = '#vista-simple';

export interface SituacionConfigurar {
  /** La sala 3D puede abrir: la página se sirve por la red y hay WebGL. */
  puedeSala3d: boolean;
  /** La persona entró a la vista simple mientras esta página está abierta. */
  enVistaSimple: boolean;
  /** Un botón de la portada (y no el menú ni Mis sistemas). */
  desdePortada: boolean;
  /** Se pidió el ejemplo del mes. */
  ejemplo: boolean;
}

export type DestinoConfigurar = { vista: 'sala3d'; url: string } | { vista: 'simple' };

export function destinoConfigurar(s: SituacionConfigurar): DestinoConfigurar {
  if (!s.puedeSala3d) return { vista: 'simple' };
  if (s.enVistaSimple && !s.desdePortada) return { vista: 'simple' };
  return { vista: 'sala3d', url: s.ejemplo ? `${PAGINA_SALA3D}?${PARAM_EJEMPLO}=1` : PAGINA_SALA3D };
}

/** ¿La sala 3D tiene que armar el ejemplo al abrir? (`location.search`) */
export function pideEjemplo(consulta: string): boolean {
  return new URLSearchParams(consulta).has(PARAM_EJEMPLO);
}
