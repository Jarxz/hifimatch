/**
 * Medidas dibujadas de lo que hay en la sala 3D (metros), en un solo lugar:
 * las usan el dibujo (`escenaSala3d.ts`) y las huellas que impiden que los
 * objetos se atraviesen (`huellas.ts`, ADR-018). Son ilustrativas, como todo
 * el mobiliario: nunca dato de producto (ficha `sala3d`). Puro, sin `three`.
 *
 * «Ancho» va en el eje X local del objeto y «fondo» en el Z local (el frente
 * de cada objeto mira hacia +Z, como en la escena).
 */
import type { TamanoSubwoofer } from './geometriaSala3d.ts';

/** Gabinete del parlante de estante. */
export const PARLANTE_ATRIL = { ancho: 0.2, alto: 0.35, fondo: 0.28 } as const;
/** Gabinete del parlante de columna. */
export const PARLANTE_COLUMNA = { ancho: 0.24, alto: 1.0, fondo: 0.32 } as const;
/** Base del atril: lo más ancho del parlante de estante en el piso. */
export const BASE_ATRIL = { ancho: 0.3, fondo: 0.34 } as const;
/** Zócalo del parlante de columna: 4 cm más que el gabinete por lado. */
export const ZOCALO_COLUMNA = { ancho: PARLANTE_COLUMNA.ancho + 0.08, fondo: PARLANTE_COLUMNA.fondo + 0.08 } as const;
/** Altura de la tabla del atril (donde se apoya el parlante). */
export const ALTO_ATRIL_M = 0.645;

/** Rack de los equipos; el mueble de los parlantes tiene el mismo fondo y
 * las mismas repisas. */
export const RACK = { ancho: 1.05, fondo: 0.4, repisas: [0.05, 0.22, 0.42], grosor: 0.025 } as const;

/** Asientos: el sofá con sus brazos y el respaldo; el sillón, redondeado a
 * un cuadrado (dibujado mide 0,76 × 0,74). */
export const SOFA = { ancho: 2.0, fondo: 0.88 } as const;
export const SILLON = { ancho: 0.76, fondo: 0.76 } as const;

/** Mesa del comedor y sus cuatro sillas, con el centro de cada silla en el
 * borde de la tabla (metidas hasta la mitad): el conjunto mide
 * `LADO_COMEDOR_M` = `MESA_LADO_M` + `FONDO_SILLA_M` por lado, y
 * `MARGEN_MESA_M` (`geometriaSala3d.ts`) es su mitad. Escrito como número:
 * 0,8 + 0,4 da 1,2000000000000002 en coma flotante. */
export const MESA_LADO_M = 0.8;
export const FONDO_SILLA_M = 0.4;
export const LADO_COMEDOR_M = 1.2;

/** Lado del cubo de cada subwoofer, el de la maqueta. */
export const LADO_SUBWOOFER_M: Readonly<Record<TamanoSubwoofer, number>> = { chico: 0.32, grande: 0.42 };

/** Cuánto entra el librero en la sala desde la cara del muro. */
export const FONDO_LIBRERO_M = 0.28;
