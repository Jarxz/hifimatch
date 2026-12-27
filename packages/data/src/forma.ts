/**
 * Forma visual por categoría, para la sala en 3D (sala3d-especificacion.md,
 * Etapa 1). Nunca una réplica del modelo real, un logo ni un dato físico —
 * sólo qué silueta genérica dibujar. La especificación permite explícitamente
 * caer a la forma por defecto de la categoría cuando la ficha no trae una:
 * así se puede mostrar algo razonable sin tener que curar antes las 172
 * fichas del catálogo. Curar `forma` ficha por ficha (es un hecho verificable
 * del producto real, no una suposición) queda pendiente, aparte.
 */
import type { ParlanteCat, AmplificadorCat, FuenteCat } from './tipos-catalogo.ts';

export type FormaParlante = 'atril' | 'columna';
export type FormaAmplificador = 'tubos' | 'estadoSolido';
export type FormaFuente = 'ancho' | 'compacto';

/** Atril (estantería/monitor): la disposición más común en el catálogo hoy. */
export const FORMA_PARLANTE_POR_DEFECTO: FormaParlante = 'atril';
/** Estado sólido: mayoría amplia frente a válvulas en cualquier catálogo real. */
export const FORMA_AMPLIFICADOR_POR_DEFECTO: FormaAmplificador = 'estadoSolido';
/** Compacto: la mayoría de streamers/DACs son equipos de sobremesa chicos. */
export const FORMA_FUENTE_POR_DEFECTO: FormaFuente = 'compacto';

export function formaDeParlante(p: Pick<ParlanteCat, 'forma'>): FormaParlante {
  return p.forma ?? FORMA_PARLANTE_POR_DEFECTO;
}

export function formaDeAmplificador(a: Pick<AmplificadorCat, 'forma'>): FormaAmplificador {
  return a.forma ?? FORMA_AMPLIFICADOR_POR_DEFECTO;
}

export function formaDeFuente(f: Pick<FuenteCat, 'forma'>): FormaFuente {
  return f.forma ?? FORMA_FUENTE_POR_DEFECTO;
}
