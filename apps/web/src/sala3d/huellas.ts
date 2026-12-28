/**
 * Huellas en el piso de lo que hay en la sala 3D, para que los objetos no se
 * atraviesen (sala3d-especificacion.md, «Mover y mirar»; ADR-018). Cada huella
 * es el rectángulo, girado, que el objeto ocupa en el piso según su dibujo
 * (`tamanos.ts`). Puro: sin DOM y sin `three`; corre con `node --test`.
 *
 * Marco de la sala: x = ancho, y = fondo desde el muro de los parlantes. El
 * giro es el `rotation.y` de la escena: el eje X local del objeto va a
 * (cos g, −sin g) y el Z local (su frente) a (sin g, cos g).
 *
 * No importa nada de `geometriaSala3d.ts` en tiempo de ejecución (sólo
 * tipos): `geometriaSala3d.ts` usa este módulo para ubicar el mobiliario.
 */
import type { Punto } from '../../../../packages/engine/src/sala.ts';
import type { FormaParlante } from '../../../../packages/data/src/forma.ts';
import type { AsientoTipo } from '../estado.ts';
import type { DisposicionVisualSala3d, LimitesSala, TamanoSubwoofer } from './geometriaSala3d.ts';
import { BASE_ATRIL, ZOCALO_COLUMNA, RACK, SOFA, SILLON, LADO_COMEDOR_M, LADO_SUBWOOFER_M, FONDO_LIBRERO_M } from './tamanos.ts';

export interface Huella {
  /** Quién es: un objeto movible, `mueble` o `librero:<id>`. */
  id: string;
  centro: Punto;
  /** Mitad del ancho (eje X local) y del fondo (eje Z local), en metros. */
  medioAncho: number;
  medioFondo: number;
  giroRad: number;
}

/** Rectángulo de la sala donde tiene que quedar una huella. */
export interface Region {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** Cuánto se pueden montar dos huellas (o salir una de su región) sin que
 * cuente como choque: 1 mm. Tocarse está permitido. */
export const TOLERANCIA_CHOQUE_M = 0.001;
/** Largo de cada paso al barrer un arrastre: más corto que el objeto más
 * delgado (la base de un atril, 0,3 m), así nada salta a través de otro. */
export const PASO_BARRIDO_M = 0.05;
const ITERACIONES_BISECCION = 14;
/** Búsqueda del lugar libre: anillos cada `PASO_BARRIDO_M` hasta este radio. */
const RADIO_BUSQUEDA_M = 3;
const EPS = 1e-9;

// ---- geometría ----

function ejes(h: Huella): [Punto, Punto] {
  const c = Math.cos(h.giroRad);
  const s = Math.sin(h.giroRad);
  return [
    { x: c, y: -s },
    { x: s, y: c },
  ];
}

function radioSobre(h: Huella, n: Punto): number {
  const [ex, ez] = ejes(h);
  return h.medioAncho * Math.abs(ex.x * n.x + ex.y * n.y) + h.medioFondo * Math.abs(ez.x * n.x + ez.y * n.y);
}

/**
 * Cuánto se montan dos huellas (teorema del eje separador): positivo = se
 * montan, en metros, a lo largo del eje en que menos se cruzan; cero = se
 * tocan; negativo = separadas.
 */
export function penetracion(a: Huella, b: Huella): number {
  const dx = b.centro.x - a.centro.x;
  const dy = b.centro.y - a.centro.y;
  let minimo = Infinity;
  for (const n of [...ejes(a), ...ejes(b)]) {
    const p = radioSobre(a, n) + radioSobre(b, n) - Math.abs(dx * n.x + dy * n.y);
    if (p < minimo) minimo = p;
  }
  return minimo;
}

/** Medio ancho y medio fondo de la caja alineada con la sala que encierra la huella. */
export function medioEnvolvente(h: Huella): { x: number; y: number } {
  const c = Math.abs(Math.cos(h.giroRad));
  const s = Math.abs(Math.sin(h.giroRad));
  return { x: h.medioAncho * c + h.medioFondo * s, y: h.medioAncho * s + h.medioFondo * c };
}

/** Cuánto sale la huella de su región (metros; cero o menos = adentro). */
export function salidaDeRegion(h: Huella, r: Region): number {
  const m = medioEnvolvente(h);
  return Math.max(r.x0 - (h.centro.x - m.x), h.centro.x + m.x - r.x1, r.y0 - (h.centro.y - m.y), h.centro.y + m.y - r.y1);
}

/** Se montan más de lo que se tolera (la misma vara que usan los arrastres). */
export function seMontan(a: Huella, b: Huella): boolean {
  return penetracion(a, b) > TOLERANCIA_CHOQUE_M + EPS;
}

/** Sale de su región más de lo que se tolera. */
export function seSale(h: Huella, r: Region): boolean {
  return salidaDeRegion(h, r) > TOLERANCIA_CHOQUE_M + EPS;
}

// ---- huellas de cada objeto ----

export function huellaParlante(id: string, p: Punto, forma: FormaParlante, giroRad: number): Huella {
  const t = forma === 'columna' ? ZOCALO_COLUMNA : BASE_ATRIL;
  return { id, centro: p, medioAncho: t.ancho / 2, medioFondo: t.fondo / 2, giroRad };
}

/** El mueble de los parlantes: de un parlante al otro (más lo que sobra),
 * con el fondo del rack. `anguloRad` = dirección parlante izquierdo → derecho. */
export function huellaMueble(centro: Punto, anchoM: number, anguloRad: number): Huella {
  return { id: 'mueble', centro, medioAncho: anchoM / 2, medioFondo: RACK.fondo / 2, giroRad: -anguloRad };
}

/** El asiento mira al punto medio de los parlantes (el mismo giro que la escena). */
export function giroAsiento(asiento: Punto, izq: Punto, der: Punto): number {
  return Math.atan2((izq.x + der.x) / 2 - asiento.x, (izq.y + der.y) / 2 - asiento.y);
}

export function huellaAsiento(p: Punto, tipo: AsientoTipo, giroRad: number): Huella {
  const t = tipo === 'sofa' ? SOFA : SILLON;
  return { id: 'asiento', centro: p, medioAncho: t.ancho / 2, medioFondo: t.fondo / 2, giroRad };
}

export function huellaRack(p: Punto): Huella {
  return { id: 'rack', centro: p, medioAncho: RACK.ancho / 2, medioFondo: RACK.fondo / 2, giroRad: 0 };
}

export function huellaMesa(p: Punto): Huella {
  return { id: 'mesa', centro: p, medioAncho: LADO_COMEDOR_M / 2, medioFondo: LADO_COMEDOR_M / 2, giroRad: 0 };
}

export function huellaSubwoofer(id: 'sub1' | 'sub2', p: Punto, tamano: TamanoSubwoofer, giroRad = 0): Huella {
  const lado = LADO_SUBWOOFER_M[tamano];
  return { id, centro: p, medioAncho: lado / 2, medioFondo: lado / 2, giroRad };
}

/** La sala cerrada (la del motor), sacada de los muros: el de la derecha
 * está en x = ancho y el del fondo en y = largo. */
export function salaCerradaDe(v: Pick<DisposicionVisualSala3d, 'muros'>): Region {
  const derecho = v.muros.find((m) => m.nombre === 'derecho');
  const posterior = v.muros.find((m) => m.nombre === 'posterior');
  return { x0: 0, x1: derecho?.a.x ?? 0, y0: 0, y1: posterior?.a.y ?? 0 };
}

/** Dónde tiene que quedar cada objeto: el comedor puede ir a la zona abierta;
 * lo demás, dentro de la sala cerrada (como ya los recorta el motor). */
export function regionDe(id: string, v: Pick<DisposicionVisualSala3d, 'muros' | 'limites'>): Region {
  if (id === 'mesa') return regionDeLimites(v.limites);
  return salaCerradaDe(v);
}

function regionDeLimites(l: LimitesSala): Region {
  return { x0: l.x0, x1: l.x1, y0: l.y0, y1: l.y1 };
}

/** Los libreros de los muros que se dibujan: van en el piso y entran
 * `FONDO_LIBRERO_M` en la sala. Los demás elementos son planos o cuelgan. */
function huellasLibreros(v: Pick<DisposicionVisualSala3d, 'muros'>): Huella[] {
  const sala = salaCerradaDe(v);
  const f = FONDO_LIBRERO_M;
  const salida: Huella[] = [];
  for (const m of v.muros) {
    if (!m.visible) continue;
    m.piezas.forEach((p, i) => {
      if (p.tipo !== 'librero') return;
      const id = `librero:${p.id ?? `${m.nombre}-${i}`}`;
      const medio = (p.u1 - p.u0) / 2;
      const u = (p.u0 + p.u1) / 2;
      switch (m.nombre) {
        case 'frontal':
          salida.push({ id, centro: { x: m.a.x + u, y: f / 2 }, medioAncho: medio, medioFondo: f / 2, giroRad: 0 });
          break;
        case 'posterior':
          salida.push({ id, centro: { x: m.a.x + u, y: sala.y1 - f / 2 }, medioAncho: medio, medioFondo: f / 2, giroRad: 0 });
          break;
        case 'izquierdo':
          salida.push({ id, centro: { x: f / 2, y: m.a.y + u }, medioAncho: f / 2, medioFondo: medio, giroRad: 0 });
          break;
        case 'derecho':
          salida.push({ id, centro: { x: sala.x1 - f / 2, y: m.a.y + u }, medioAncho: f / 2, medioFondo: medio, giroRad: 0 });
          break;
      }
    });
  }
  return salida;
}

/** Ids de lo que no es mobiliario movible: parlantes (o su mueble), asiento y libreros. */
export function esFija(id: string): boolean {
  return id === 'parlanteIzq' || id === 'parlanteDer' || id === 'mueble' || id === 'asiento' || id.startsWith('librero:');
}

/**
 * Todo lo que ocupa piso en la disposición dibujada: los parlantes (o, sobre
 * el mueble, el mueble con ellos encima), el asiento, el rack (salvo con el
 * mueble), el comedor si se ve, los subwoofers puestos y los libreros. Las
 * siluetas de lo que falta no ocupan lugar (la del subwoofer), salvo las de
 * los parlantes: su lugar es el del triángulo, aunque todavía no haya modelo.
 */
export function huellasDe(v: DisposicionVisualSala3d): Huella[] {
  const salida: Huella[] = [];
  const izq = v.parlanteIzq.posicion;
  const der = v.parlanteDer.posicion;
  if (v.mueble.visible) {
    salida.push(huellaMueble(v.mueble.centro, v.mueble.anchoM, v.mueble.anguloRad));
  } else {
    salida.push(huellaParlante('parlanteIzq', izq, v.parlanteIzq.forma, v.giro.izqRad));
    salida.push(huellaParlante('parlanteDer', der, v.parlanteDer.forma, v.giro.derRad));
    salida.push(huellaRack(v.amplificador.posicion));
  }
  salida.push(huellaAsiento(v.asiento.posicion, v.asiento.tipo, giroAsiento(v.asiento.posicion, izq, der)));
  if (v.mesa.visible) salida.push(huellaMesa(v.mesa.posicion));
  for (const k of ['sub1', 'sub2'] as const) {
    const s = v.subwoofers[k];
    if (s.presente && s.visible) salida.push(huellaSubwoofer(k, s.posicion, v.subwoofers.tamano, s.anguloRad));
  }
  salida.push(...huellasLibreros(v));
  return salida;
}

// ---- choques ----

/** Cuánto se monta cada par en que está algo de `movidos` (clave `a|b`, en
 * orden alfabético) y cuánto sale cada uno de su región (clave `id|muros`). */
export type Choques = Map<string, number>;

function clave(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function choquesDe(huellas: readonly Huella[], movidos: ReadonlySet<string>, regionDeId: (id: string) => Region): Choques {
  const m: Choques = new Map();
  for (const a of huellas) {
    if (!movidos.has(a.id)) continue;
    m.set(`${a.id}|muros`, salidaDeRegion(a, regionDeId(a.id)));
    for (const b of huellas) {
      if (b === a) continue;
      if (movidos.has(b.id) && b.id < a.id) continue;
      m.set(clave(a.id, b.id), penetracion(a, b));
    }
  }
  return m;
}

/** Un cambio vale si ningún par se monta más que antes: un choque nuevo no
 * vale, pero uno que ya estaba se puede deshacer (o mantener, deslizando). */
export function empeora(antes: Choques, despues: Choques): boolean {
  for (const [k, p] of despues) {
    const previo = antes.get(k) ?? -Infinity;
    if (p > Math.max(previo, TOLERANCIA_CHOQUE_M) + EPS) return true;
  }
  return false;
}

// ---- recorridos ----

const distancia = (a: Punto, b: Punto): number => Math.hypot(b.x - a.x, b.y - a.y);
const entre = (a: Punto, b: Punto, t: number): Punto => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

interface Tramo {
  p: Punto;
  c: Choques;
  choco: boolean;
}

/** De `desde` hacia `hasta` en pasos cortos; al primer paso que empeora,
 * bisección hasta el contacto. Cada paso se compara con el anterior. */
function tramo(desde: Punto, hasta: Punto, inicial: Choques, choquesEn: (p: Punto) => Choques): Tramo {
  const largo = distancia(desde, hasta);
  if (largo < EPS) return { p: desde, c: inicial, choco: false };
  const n = Math.max(1, Math.ceil(largo / PASO_BARRIDO_M));
  let p0 = desde;
  let c0 = inicial;
  for (let k = 1; k <= n; k++) {
    const p1 = k === n ? hasta : entre(desde, hasta, k / n);
    const c1 = choquesEn(p1);
    if (!empeora(c0, c1)) {
      p0 = p1;
      c0 = c1;
      continue;
    }
    let hi = p1;
    for (let i = 0; i < ITERACIONES_BISECCION; i++) {
      const medio = entre(p0, hi, 0.5);
      const cm = choquesEn(medio);
      if (!empeora(c0, cm)) {
        p0 = medio;
        c0 = cm;
      } else hi = medio;
    }
    return { p: p0, c: c0, choco: true };
  }
  return { p: hasta, c: c0, choco: false };
}

/**
 * El arrastre: avanza hacia `hasta` hasta tocar a otro y, si choca, se
 * desliza por el obstáculo (sólo en x o sólo en y), quedándose con lo que
 * termine más cerca de `hasta`. `inicial` = los choques donde está ahora.
 */
export function avanzarSinAtravesar(desde: Punto, hasta: Punto, inicial: Choques, choquesEn: (p: Punto) => Choques): Punto {
  const t = tramo(desde, hasta, inicial, choquesEn);
  if (!t.choco) return t.p;
  const opciones = [t.p, tramo(t.p, { x: hasta.x, y: t.p.y }, t.c, choquesEn).p, tramo(t.p, { x: t.p.x, y: hasta.y }, t.c, choquesEn).p];
  let mejor = opciones[0]!;
  for (const o of opciones) if (distancia(o, hasta) < distancia(mejor, hasta) - EPS) mejor = o;
  return mejor;
}

/**
 * Una medida escrita: si `hasta` está libre, va ahí (aunque haya algo en el
 * camino: no se arrastra, se ubica); si no, al punto libre del segmento más
 * cercano a `hasta`, buscando desde `hasta` hacia `desde`.
 */
export function colocarSinAtravesar(desde: Punto, hasta: Punto, inicial: Choques, choquesEn: (p: Punto) => Choques): Punto {
  if (!empeora(inicial, choquesEn(hasta))) return hasta;
  const largo = distancia(desde, hasta);
  const n = Math.max(1, Math.ceil(largo / PASO_BARRIDO_M));
  let ocupado = hasta;
  for (let k = 1; k <= n; k++) {
    const p = k === n ? desde : entre(hasta, desde, k / n);
    if (empeora(inicial, choquesEn(p))) {
      ocupado = p;
      continue;
    }
    // Entre `p` (libre) y `ocupado`: lo más cerca de lo escrito.
    let libre = p;
    for (let i = 0; i < ITERACIONES_BISECCION; i++) {
      const medio = entre(libre, ocupado, 0.5);
      if (empeora(inicial, choquesEn(medio))) ocupado = medio;
      else libre = medio;
    }
    return libre;
  }
  return desde;
}

/** De un punto libre hacia `hacia`: `hacia` si está libre; si no, el último
 * punto libre antes de lo ocupado, por bisección. */
function acercar(desde: Punto, hacia: Punto, libre: (p: Punto) => boolean): Punto {
  if (libre(hacia)) return hacia;
  let a = desde;
  let b = hacia;
  for (let i = 0; i < ITERACIONES_BISECCION; i++) {
    const medio = entre(a, b, 0.5);
    if (libre(medio)) a = medio;
    else b = medio;
  }
  return a;
}

/**
 * El lugar libre más cercano a `nominal`: primero `nominal` tal cual; si no,
 * anillos alrededor (cada `PASO_BARRIDO_M`), cada candidato pasado por
 * `recortar` (los márgenes de pared de ese objeto). Al final se acerca a
 * `nominal`: en línea recta y después eje por eje, para pegarse a lo que
 * estorba (un librero corre el rack hacia adelante, no en diagonal).
 * Determinista. Sin lugar, `nominal`.
 */
export function lugarLibreCercano(nominal: Punto, recortar: (p: Punto) => Punto, libre: (p: Punto) => boolean): Punto {
  if (libre(nominal)) return nominal;
  const objetivo = recortar(nominal);
  if (libre(objetivo)) return objetivo;
  const anillos = Math.ceil(RADIO_BUSQUEDA_M / PASO_BARRIDO_M);
  let mejor: Punto | null = null;
  let dMejor = Infinity;
  for (let k = 1; k <= anillos; k++) {
    const r = k * PASO_BARRIDO_M;
    // Un recortado puede quedar más cerca que su anillo: se sigue hasta que
    // ningún anillo pueda mejorar lo hallado.
    if (mejor && r - PASO_BARRIDO_M > dMejor) break;
    const n = Math.max(8, Math.ceil((2 * Math.PI * r) / PASO_BARRIDO_M));
    for (let i = 0; i < n; i++) {
      const a = (2 * Math.PI * i) / n;
      const c = recortar({ x: nominal.x + r * Math.cos(a), y: nominal.y + r * Math.sin(a) });
      const d = distancia(c, nominal);
      if (d >= dMejor - EPS || !libre(c)) continue;
      mejor = c;
      dMejor = d;
    }
  }
  if (!mejor) return nominal;
  let p = acercar(mejor, objetivo, libre);
  for (let vuelta = 0; vuelta < 2; vuelta++) {
    p = acercar(p, { x: objetivo.x, y: p.y }, libre);
    p = acercar(p, { x: p.x, y: objetivo.y }, libre);
  }
  return p;
}
