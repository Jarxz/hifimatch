/**
 * Encuadre de la vista 3D en teléfono (PURO, sin three): a qué distancia y
 * hacia dónde mira la cámara para que la sala quede en el área que dejan libre
 * la fila de botones de arriba y la frase de abajo.
 *
 * El piso y los equipos (hasta `ALTURA_EQUIPOS_M`) entran siempre en esa área;
 * lo alto de los muros, sólo si sobra lugar: si no, pasa por detrás de los
 * botones, sin llegar a la marca, que es preferible a achicar la sala entera.
 */
import type { LimitesSala } from './geometriaSala3d.ts';

/** Sobre esto queda sólo muro: un monitor en su pedestal llega a ~1,2 m. */
export const ALTURA_EQUIPOS_M = 1.3;

export interface AreaLibre {
  /** El recuadro completo de la sala, en píxeles. */
  anchoPx: number;
  altoPx: number;
  /** Lo tapado arriba y abajo, y el margen a cada costado. */
  arribaPx: number;
  abajoPx: number;
  ladoPx: number;
  /** Hasta dónde pueden subir los muros: el borde de abajo de la marca. */
  marcaPx: number;
}

export interface CamaraEncuadrada {
  r: number;
  tx: number;
  ty: number;
  tz: number;
}

interface Caja {
  izq: number;
  der: number;
  /** Borde de arriba de los equipos, y de los muros enteros. */
  arribaEquipos: number;
  arribaMuros: number;
  abajo: number;
}

/** Dónde cae la sala en la pantalla (píxeles desde la esquina de arriba a la
 * izquierda) con la cámara de órbita de `iniciarSala3d.ts`. */
export function proyectarSala(limites: LimitesSala, c: CamaraEncuadrada, giro: number, altura: number, tanMitadFov: number, area: AreaLibre): Caja {
  const sa = Math.sin(giro);
  const ca = Math.cos(giro);
  const se = Math.sin(altura);
  const ce = Math.cos(altura);
  const escala = area.altoPx / 2 / tanMitadFov;
  const aPantalla = (x: number, y: number, z: number): { x: number; y: number; prof: number } => {
    const dx = x - c.tx;
    const dy = y - c.ty;
    const dz = z - c.tz;
    const haciaCamara = dx * sa * ce + dy * se + dz * ca * ce;
    const prof = Math.max(0.1, c.r - haciaCamara);
    return {
      x: area.anchoPx / 2 + ((dx * ca - dz * sa) * escala) / prof,
      y: area.altoPx / 2 - ((dy * ce - (dx * sa + dz * ca) * se) * escala) / prof,
      prof,
    };
  };
  const esquinas = [limites.x0, limites.x1].flatMap((x) => [limites.y0, limites.y1].map((z) => ({ x, z })));
  // La esquina más cercana no lleva muros: son los que la vista oculta.
  const cercana = esquinas.reduce((m, e) => (e.x * sa + e.z * ca > m.x * sa + m.z * ca ? e : m));
  const caja: Caja = { izq: Infinity, der: -Infinity, arribaEquipos: Infinity, arribaMuros: Infinity, abajo: -Infinity };
  const altoEquipos = Math.min(ALTURA_EQUIPOS_M, limites.altoM);
  for (const e of esquinas) {
    const piso = aPantalla(e.x, 0, e.z);
    const medio = aPantalla(e.x, altoEquipos, e.z);
    const techo = e === cercana ? medio : aPantalla(e.x, limites.altoM, e.z);
    caja.izq = Math.min(caja.izq, piso.x, techo.x);
    caja.der = Math.max(caja.der, piso.x, techo.x);
    caja.abajo = Math.max(caja.abajo, piso.y);
    caja.arribaEquipos = Math.min(caja.arribaEquipos, medio.y, piso.y);
    caja.arribaMuros = Math.min(caja.arribaMuros, techo.y, piso.y);
  }
  return caja;
}

/** La cámara más cercana con la que el piso y los equipos caben en el área
 * libre, y los muros en el ancho y bajo la marca. */
export function encuadrarSala(limites: LimitesSala, giro: number, altura: number, tanMitadFov: number, area: AreaLibre, rMin: number, rMax: number): CamaraEncuadrada {
  const libreAlto = Math.max(60, area.altoPx - area.arribaPx - area.abajoPx);
  const libreAncho = Math.max(60, area.anchoPx - 2 * area.ladoPx);
  const ce = Math.max(0.2, Math.cos(altura));

  const centrar = (r: number): { c: CamaraEncuadrada; caja: Caja } => {
    const c: CamaraEncuadrada = { r, tx: (limites.x0 + limites.x1) / 2, ty: 0, tz: (limites.y0 + limites.y1) / 2 };
    const mPorPx = (2 * tanMitadFov * r) / area.altoPx;
    let caja = proyectarSala(limites, c, giro, altura, tanMitadFov, area);
    // La perspectiva hace que el corrimiento no sea exacto: se corrige en pocas vueltas.
    for (let i = 0; i < 12; i++) {
      const errX = (caja.izq + caja.der) / 2 - area.anchoPx / 2;
      // Con lugar para los muros, todo al centro; si no, el piso se apoya abajo.
      const abajo = area.arribaPx + libreAlto - Math.max(0, libreAlto - (caja.abajo - caja.arribaMuros)) / 2;
      const errY = caja.abajo - abajo;
      c.tx += errX * mPorPx * Math.cos(giro);
      c.tz -= errX * mPorPx * Math.sin(giro);
      c.ty -= (errY * mPorPx) / ce;
      caja = proyectarSala(limites, c, giro, altura, tanMitadFov, area);
    }
    return { c, caja };
  };
  const cabe = ({ caja }: { caja: Caja }): boolean => caja.der - caja.izq <= libreAncho && caja.abajo - caja.arribaEquipos <= libreAlto && caja.arribaMuros >= area.marcaPx;

  let cerca = rMin;
  let lejos = rMax;
  for (let i = 0; i < 24; i++) {
    const medio = (cerca + lejos) / 2;
    if (cabe(centrar(medio))) lejos = medio;
    else cerca = medio;
  }
  return centrar(lejos).c;
}
