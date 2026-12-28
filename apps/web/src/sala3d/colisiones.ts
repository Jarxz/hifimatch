/**
 * Que los objetos de la sala 3D no se atraviesen (sala3d-especificacion.md,
 * «Mover y mirar»: «evitar que se atraviesen», mejora sobre la maqueta;
 * ADR-018). Sobre las huellas de `huellas.ts`:
 *
 * - arrastrar (`moverSinAtravesar`): el objeto avanza hasta tocar a otro y se
 *   desliza por él; nunca salta al otro lado.
 * - escribir una medida (`aMedidaSinAtravesar`): va a lo escrito si ahí está
 *   libre; si no, al punto libre más cercano camino de vuelta.
 * - lo guardado que quedó montado por otro cambio (la sala más chica, un
 *   parlante de columna, el sofá) se corre solo: `mobiliarioSinChoques`.
 *
 * Nada empuja a nada: lo que estorba se queda donde está. Los parlantes y el
 * asiento (lo que mide el motor) nunca se mueven solos; el mobiliario sí.
 * Puro: sin DOM y sin `three`. El dibujo de un estado lo da quien llama
 * (`visualDe`), el mismo que usa la escena.
 */
import type { Punto } from '../../../../packages/engine/src/sala.ts';
import type { EstadoConfigurador, ObjetoMovible } from './estadoConfigurador.ts';
import { moverObjeto, recortarPosicion } from './estadoConfigurador.ts';
import type { DisposicionVisualSala3d } from './geometriaSala3d.ts';
import type { EjeMedida } from './medidas.ts';
import { destinoDeMedida, posicionDeObjeto } from './medidas.ts';
import type { Choques, Huella } from './huellas.ts';
import {
  huellasDe,
  esFija,
  regionDe,
  choquesDe,
  seMontan,
  seSale,
  avanzarSinAtravesar,
  colocarSinAtravesar,
  lugarLibreCercano,
  huellaRack,
  huellaMesa,
  huellaSubwoofer,
} from './huellas.ts';

/** El dibujo de un estado (`construirDisposicionVisual` con sus equipos). */
export type VisualDe = (e: EstadoConfigurador) => DisposicionVisualSala3d;

type Mueble = 'rack' | 'mesa' | 'sub1' | 'sub2';
const MOBILIARIO: readonly Mueble[] = ['rack', 'sub1', 'sub2', 'mesa'];

/**
 * Lo que se mueve con un arrastre y cuyos choques se miran: el objeto (en
 * modo normal, los dos parlantes) y el mueble de los parlantes, que va de uno
 * al otro. Lo que cambia de rebote (el asiento que recalcula el motor, el
 * giro de los parlantes hacia el asiento) no frena el arrastre: si deja un
 * mueble montado, `mobiliarioSinChoques` lo corre.
 */
function idsMovidos(objeto: ObjetoMovible, libre: boolean): Set<string> {
  if (objeto === 'parlanteIzq' || objeto === 'parlanteDer') return new Set(libre ? [objeto, 'mueble'] : ['parlanteIzq', 'parlanteDer', 'mueble']);
  return new Set([objeto]);
}

/** Deja el mobiliario donde se dibuja (salvo el que se mueve): sin esto, el
 * que nadie movió buscaría otro lugar al acercarse algo, y se vería empujado. */
function conMobiliarioFijo(e: EstadoConfigurador, v: DisposicionVisualSala3d, objeto: ObjetoMovible): EstadoConfigurador {
  const posiciones = { ...e.posiciones };
  if (objeto !== 'rack' && !v.mueble.visible) posiciones.rack = v.amplificador.posicion;
  if (objeto !== 'mesa' && v.mesa.visible) posiciones.mesa = v.mesa.posicion;
  for (const k of ['sub1', 'sub2'] as const) if (objeto !== k && v.subwoofers[k].visible) posiciones[k] = v.subwoofers[k].posicion;
  return { ...e, posiciones };
}

/** Para recorrer: los choques de `objeto` llevado a cada punto. */
function choquesAlMover(e: EstadoConfigurador, v: DisposicionVisualSala3d, objeto: ObjetoMovible, libre: boolean, visualDe: VisualDe): (p: Punto) => Choques {
  const fijo = conMobiliarioFijo(e, v, objeto);
  const movidos = idsMovidos(objeto, libre);
  return (p) => {
    const vc = visualDe(moverObjeto(fijo, objeto, p, libre));
    return choquesDe(huellasDe(vc), movidos, (id) => regionDe(id, vc));
  };
}

/**
 * Arrastrar `objeto` hacia `hasta`: llega hasta tocar lo que se cruce (otro
 * objeto, un librero o un muro) y se desliza por él. Lo que ya estaba montado
 * puede salir, nunca meterse más. En modo normal el mobiliario no se mueve
 * (el mismo estado, como `moverObjeto`).
 */
export function moverSinAtravesar(e: EstadoConfigurador, objeto: ObjetoMovible, hasta: Punto, libre: boolean, visualDe: VisualDe): EstadoConfigurador {
  if (moverObjeto(e, objeto, hasta, libre) === e) return e;
  const v = visualDe(e);
  const desde = posicionDeObjeto(v, objeto);
  if (!desde) return moverObjeto(e, objeto, hasta, libre);
  const choquesEn = choquesAlMover(e, v, objeto, libre, visualDe);
  const p = avanzarSinAtravesar(desde, recortarPosicion(e, objeto, hasta), choquesEn(desde), choquesEn);
  return moverObjeto(e, objeto, p, libre);
}

/**
 * Escribir una medida en la tabla: el objeto va a lo escrito si ahí está
 * libre (aunque haya algo en el camino: no se arrastra); si no, al punto
 * libre más cercano entre lo escrito y donde estaba. Una medida que en este
 * modo no se escribe devuelve el mismo estado.
 */
export function aMedidaSinAtravesar(e: EstadoConfigurador, objeto: ObjetoMovible, eje: EjeMedida, valorM: number, libre: boolean, visualDe: VisualDe): EstadoConfigurador {
  const v = visualDe(e);
  const hasta = destinoDeMedida(v, objeto, eje, valorM, libre);
  const desde = posicionDeObjeto(v, objeto);
  if (!hasta || !desde) return e;
  const choquesEn = choquesAlMover(e, v, objeto, libre, visualDe);
  const p = colocarSinAtravesar(desde, recortarPosicion(e, objeto, hasta), choquesEn(desde), choquesEn);
  return moverObjeto(e, objeto, p, libre);
}

function huellaDe(k: Mueble, p: Punto, v: DisposicionVisualSala3d): Huella {
  if (k === 'rack') return huellaRack(p);
  if (k === 'mesa') return huellaMesa(p);
  return huellaSubwoofer(k, p, v.subwoofers.tamano);
}

/**
 * El mobiliario movido a mano (rack, subwoofers, comedor) que otro cambio dejó
 * montado sobre los parlantes, el asiento, un librero u otro mueble movido, o
 * asomando por un muro, va al lugar libre más cercano y queda guardado ahí. Lo
 * que nadie movió ya lo ubica el dibujo (`construirDisposicionVisual`); los
 * parlantes y el asiento nunca se mueven solos. Sin nada montado, devuelve el
 * mismo estado.
 */
export function mobiliarioSinChoques(e: EstadoConfigurador, visualDe: VisualDe): EstadoConfigurador {
  const v = visualDe(e);
  const huellas = huellasDe(v);
  const fijas = huellas.filter((h) => esFija(h.id));
  const posiciones = { ...e.posiciones };
  let cambio = false;
  for (const k of MOBILIARIO) {
    const h = huellas.find((x) => x.id === k);
    if (!h || e.posiciones[k] === undefined) continue;
    const libre = (c: Huella): boolean => !seSale(c, regionDe(k, v)) && !fijas.some((o) => seMontan(c, o));
    if (libre(h)) {
      fijas.push(h);
      continue;
    }
    const p = lugarLibreCercano(h.centro, (q) => recortarPosicion(e, k, q), (q) => libre(huellaDe(k, q, v)));
    posiciones[k] = p;
    cambio = true;
    fijas.push(huellaDe(k, p, v));
  }
  return cambio ? { ...e, posiciones } : e;
}
