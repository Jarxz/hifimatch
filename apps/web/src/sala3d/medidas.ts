/**
 * «Medidas» (sala3d-especificacion.md, «Mover y mirar»): la distancia de cada
 * objeto a los muros, medida al centro, y escribir un valor para moverlo.
 * Puro: sin DOM ni `three`; corre con `node --test`.
 *
 * Se mide contra lo que se dibuja (`DisposicionVisualSala3d.limites`): con la
 * sala abierta hacia un lado, hasta el final de la zona abierta, como en la
 * maqueta (se dice en pantalla). Escribir un valor pasa por `moverObjeto`, así
 * que vale lo mismo que arrastrar: simetría en modo normal y recorte al margen
 * de pared.
 */
import type { DisposicionSala, Punto } from '../../../../packages/engine/src/sala.ts';
import type { DisposicionVisualSala3d } from './geometriaSala3d.ts';
import type { EstadoConfigurador, ObjetoMovible } from './estadoConfigurador.ts';
import { moverObjeto } from './estadoConfigurador.ts';

/** `izq` y `der`: a los bordes izquierdo y derecho; `frente`: al muro de los
 * parlantes. */
export type EjeMedida = 'izq' | 'der' | 'frente';
export const EJES: readonly EjeMedida[] = ['izq', 'der', 'frente'];

export interface FilaMedida {
  objeto: ObjetoMovible;
  izqM: number;
  derM: number;
  frenteM: number;
  /** Lo que se puede escribir en el modo actual (lo mismo que se puede
   * arrastrar). */
  editable: Record<EjeMedida, boolean>;
}

const ORDEN: readonly ObjetoMovible[] = ['parlanteIzq', 'parlanteDer', 'asiento', 'rack', 'mesa', 'sub1', 'sub2'];

/** Dónde está el objeto en la escena; `null` si no se dibuja (el rack con
 * los parlantes sobre el mueble, el comedor con la sala cerrada) o si es sólo
 * la silueta de un subwoofer que no se eligió. */
export function posicionDeObjeto(v: DisposicionVisualSala3d, objeto: ObjetoMovible): Punto | null {
  switch (objeto) {
    case 'parlanteIzq':
      return v.parlanteIzq.posicion;
    case 'parlanteDer':
      return v.parlanteDer.posicion;
    case 'asiento':
      return v.asiento.posicion;
    case 'rack':
      return v.mueble.visible ? null : v.amplificador.posicion;
    case 'mesa':
      return v.mesa.visible ? v.mesa.posicion : null;
    case 'sub1':
    case 'sub2': {
      const s = v.subwoofers[objeto];
      return s.presente && s.visible ? s.posicion : null;
    }
  }
}

function editableDe(objeto: ObjetoMovible, libre: boolean): Record<EjeMedida, boolean> {
  if (libre) return { izq: true, der: true, frente: true };
  if (objeto === 'parlanteIzq' || objeto === 'parlanteDer') return { izq: true, der: true, frente: true };
  // Modo normal: el asiento sólo se mueve sobre el eje; rack, comedor y subwoofers, quietos.
  if (objeto === 'asiento') return { izq: false, der: false, frente: true };
  return { izq: false, der: false, frente: false };
}

export function filasMedidas(v: DisposicionVisualSala3d, libre: boolean): FilaMedida[] {
  const { x0, x1, y0 } = v.limites;
  const filas: FilaMedida[] = [];
  for (const objeto of ORDEN) {
    const p = posicionDeObjeto(v, objeto);
    if (!p) continue;
    filas.push({ objeto, izqM: p.x - x0, derM: x1 - p.x, frenteM: p.y - y0, editable: editableDe(objeto, libre) });
  }
  return filas;
}

/** Adónde iría el centro del objeto con esa distancia al muro elegido;
 * `null` si en este modo esa medida no se puede escribir. */
export function destinoDeMedida(v: DisposicionVisualSala3d, objeto: ObjetoMovible, eje: EjeMedida, valorM: number, libre: boolean): Punto | null {
  const p = posicionDeObjeto(v, objeto);
  if (!p || !editableDe(objeto, libre)[eje] || !Number.isFinite(valorM)) return null;
  const { x0, x1, y0 } = v.limites;
  return eje === 'izq' ? { x: x0 + valorM, y: p.y } : eje === 'der' ? { x: x1 - valorM, y: p.y } : { x: p.x, y: y0 + valorM };
}

/** Escribir una medida: el objeto va a esa distancia del muro elegido. Una
 * medida que en este modo no se puede escribir devuelve el mismo estado.
 * Sin mirar lo que hay en el camino: el configurador usa
 * `aMedidaSinAtravesar` (`colisiones.ts`). */
export function moverAMedida(e: EstadoConfigurador, v: DisposicionVisualSala3d, objeto: ObjetoMovible, eje: EjeMedida, valorM: number, libre: boolean): EstadoConfigurador {
  const destino = destinoDeMedida(v, objeto, eje, valorM, libre);
  return destino ? moverObjeto(e, objeto, destino, libre) : e;
}

/** Debajo de la tabla, como en la maqueta: lo que más se mira al ubicar
 * parlantes. Las distancias al asiento son las del motor. */
export function resumenMedidas(d: DisposicionSala): { entreParlantesM: number; asientoIzqM: number; asientoDerM: number } {
  return {
    entreParlantesM: Math.hypot(d.parlanteDer.x - d.parlanteIzq.x, d.parlanteDer.y - d.parlanteIzq.y),
    asientoIzqM: d.distanciaEscuchaIzqM,
    asientoDerM: d.distanciaEscuchaDerM,
  };
}

/** Una cota en el piso: del centro del objeto (`a`) a un borde (`b`). */
export interface Cota {
  a: Punto;
  b: Punto;
  valorM: number;
}

/** Las cotas de los objetos pedidos que se dibujan, como en la maqueta: dos
 * por objeto, al muro lateral más cercano (con empate, el izquierdo) y al
 * muro de los parlantes. La tabla trae las tres distancias. */
export function cotasDe(v: DisposicionVisualSala3d, objetos: readonly ObjetoMovible[]): Cota[] {
  const { x0, x1, y0 } = v.limites;
  const cotas: Cota[] = [];
  for (const objeto of objetos) {
    const p = posicionDeObjeto(v, objeto);
    if (!p) continue;
    const lado = p.x - x0 <= x1 - p.x ? x0 : x1;
    cotas.push({ a: p, b: { x: lado, y: p.y }, valorM: Math.abs(p.x - lado) }, { a: p, b: { x: p.x, y: y0 }, valorM: p.y - y0 });
  }
  return cotas;
}

/** Lo que se escribe en una celda: «1,25», «1.25» o «1,25 m». `null` si no
 * es una medida positiva. */
export function leerMetros(texto: string): number | null {
  const m = /^\s*(\d+(?:[.,]\d*)?|[.,]\d+)\s*m?\s*$/i.exec(texto);
  if (!m) return null;
  const valor = Number(m[1]!.replace(',', '.'));
  return Number.isFinite(valor) && valor >= 0 ? valor : null;
}
