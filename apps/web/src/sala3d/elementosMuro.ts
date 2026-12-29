/**
 * Lo que se cuelga o se apoya en los muros de la sala 3D: ventanas, puertas,
 * paneles, televisor, cuadros y libreros — varios por muro, movibles a lo
 * largo de su muro y que se borran (pedido del dueño, 2026-12-27). Puro, sin
 * `three` ni DOM.
 *
 * Sólo dibujo (ADR-014): ni el elemento ni su lugar entran al cálculo; el
 * motor usa el material de cada muro. Medidas ilustrativas, como todo el
 * mobiliario (ficha `sala3d`).
 *
 * Lo que cubre el muro entero (ventanal de muro a muro, ventanal con cortina,
 * cortina) no es un elemento: sigue en `elementoMuro*` como «cubierta».
 *
 * Marco: `posM` es el centro del elemento a lo largo de su muro, en el marco
 * de la sala (x en el muro de los parlantes y en el del fondo; y en los
 * laterales), contra los límites ya alargados por la zona abierta; `alturaM`,
 * la altura de su centro sobre el piso. Dos elementos del mismo muro nunca se
 * montan uno sobre otro, salvo que el muro se achique y ya no quepan.
 */
import type { Sala } from '../../../../packages/engine/src/sala.ts';
import type { ElementoMuro } from '../estado.ts';
import type { LimitesSala, MuroDescriptor, NombreMuro, PiezaMuro } from './geometriaSala3d.ts';

export type TipoElemento = 'ventana' | 'puerta' | 'panel' | 'televisor' | 'cuadro' | 'librero';
export const TIPOS_ELEMENTO: readonly TipoElemento[] = ['ventana', 'puerta', 'panel', 'televisor', 'cuadro', 'librero'];

/** Lo que cubre el muro de punta a punta: uno por muro, en `elementoMuro*`. */
export type Cubierta = Extract<ElementoMuro, 'liso' | 'ventanalCompleto' | 'ventanalConCortina' | 'cortina'>;
export const CUBIERTAS: readonly Cubierta[] = ['liso', 'ventanalCompleto', 'ventanalConCortina', 'cortina'];

export function esCubierta(valor: string): valor is Cubierta {
  return (CUBIERTAS as readonly string[]).includes(valor);
}

export interface ElementoEnMuro {
  /** `e1`, `e2`…: no se reusa mientras quede uno mayor. */
  id: string;
  muro: NombreMuro;
  tipo: TipoElemento;
  posM: number;
  alturaM: number;
}

/** Tope de elementos en toda la sala: lo guardado no crece sin fin. */
export const MAX_ELEMENTOS = 40;

/** Holgura a las esquinas, al cielo y (los que cuelgan) al piso. */
const MARGEN_M = 0.05;
/** Lo más alto que llega un elemento: deja esto libre bajo el cielo. */
const HOLGURA_CIELO_M = 0.15;
/** Un roce menor que esto no cuenta como montarse (se guarda al milímetro). */
const EPS_M = 0.001;
/** Paso al buscar otra altura libre. */
const PASO_ALTURA_M = 0.05;

/** Medidas ilustrativas; `centroM` null = apoyado en el piso. */
const NOMINAL: Record<TipoElemento, { anchoM: number; altoM: number; centroM: number | null }> = {
  ventana: { anchoM: 1.2, altoM: 1.2, centroM: 1.5 },
  puerta: { anchoM: 0.9, altoM: 2.05, centroM: null },
  panel: { anchoM: 0.6, altoM: 1.2, centroM: 1.2 },
  televisor: { anchoM: 1.25, altoM: 0.7, centroM: 1.15 },
  cuadro: { anchoM: 0.9, altoM: 0.7, centroM: 1.5 },
  librero: { anchoM: 1.8, altoM: 2.0, centroM: null },
};

const mm = (x: number): number => Math.round(x * 1000) / 1000;
const entre = (x: number, a: number, b: number): number => Math.min(Math.max(x, a), b);
const deFrente = (muro: NombreMuro): boolean => muro === 'frontal' || muro === 'posterior';

export function enPiso(tipo: TipoElemento): boolean {
  return NOMINAL[tipo].centroM === null;
}

export function tamanoElemento(tipo: TipoElemento, altoSalaM: number): { anchoM: number; altoM: number } {
  const n = NOMINAL[tipo];
  return { anchoM: n.anchoM, altoM: Math.min(n.altoM, altoSalaM - HOLGURA_CIELO_M) };
}

/** Dónde puede ir el centro de un elemento sin salirse de su muro. */
export function rangoCentro(tipo: TipoElemento, muro: NombreMuro, limites: LimitesSala, altoSalaM: number): { posMin: number; posMax: number; altMin: number; altMax: number } {
  const t = tamanoElemento(tipo, altoSalaM);
  const lo = deFrente(muro) ? limites.x0 : limites.y0;
  const hi = deFrente(muro) ? limites.x1 : limites.y1;
  let posMin = lo + MARGEN_M + t.anchoM / 2;
  let posMax = hi - MARGEN_M - t.anchoM / 2;
  if (posMin > posMax) posMin = posMax = (lo + hi) / 2;
  let altMin: number;
  let altMax: number;
  if (enPiso(tipo)) {
    altMin = altMax = t.altoM / 2;
  } else {
    altMin = MARGEN_M + t.altoM / 2;
    altMax = altoSalaM - MARGEN_M - t.altoM / 2;
    if (altMin > altMax) altMin = altMax = altoSalaM / 2;
  }
  return { posMin: mm(posMin), posMax: mm(posMax), altMin: mm(altMin), altMax: mm(altMax) };
}

function alturaNominal(tipo: TipoElemento, altoSalaM: number): number {
  return NOMINAL[tipo].centroM ?? tamanoElemento(tipo, altoSalaM).altoM / 2;
}

export function seSolapan(a: ElementoEnMuro, b: ElementoEnMuro, altoSalaM: number): boolean {
  if (a.muro !== b.muro) return false;
  const ta = tamanoElemento(a.tipo, altoSalaM);
  const tb = tamanoElemento(b.tipo, altoSalaM);
  return (ta.anchoM + tb.anchoM) / 2 - Math.abs(a.posM - b.posM) > EPS_M && (ta.altoM + tb.altoM) / 2 - Math.abs(a.alturaM - b.alturaM) > EPS_M;
}

/**
 * El lugar libre a lo largo del muro más cercano a `objetivo`, a la altura
 * `alt`, para un elemento de `tipo` (sin contar `excluirId`). Empate: hacia el
 * extremo `b` del muro. Null si a esa altura no hay lugar.
 */
function libreMasCercano(lista: readonly ElementoEnMuro[], excluirId: string, muro: NombreMuro, tipo: TipoElemento, objetivo: number, alt: number, sala: Sala, limites: LimitesSala): number | null {
  const r = rangoCentro(tipo, muro, limites, sala.altoM);
  const t = tamanoElemento(tipo, sala.altoM);
  const bloqueos: Array<[number, number]> = [];
  for (const o of lista) {
    if (o.id === excluirId || o.muro !== muro) continue;
    const to = tamanoElemento(o.tipo, sala.altoM);
    if ((t.altoM + to.altoM) / 2 - Math.abs(alt - o.alturaM) <= EPS_M) continue;
    const medio = (t.anchoM + to.anchoM) / 2;
    bloqueos.push([o.posM - medio, o.posM + medio]);
  }
  const libre = (p: number): boolean => bloqueos.every(([a, b]) => p <= a + EPS_M || p >= b - EPS_M);
  const candidatos = [entre(objetivo, r.posMin, r.posMax)];
  for (const [a, b] of bloqueos) candidatos.push(a, b);
  let mejor: number | null = null;
  for (const c of candidatos) {
    if (c < r.posMin - EPS_M || c > r.posMax + EPS_M) continue;
    const p = entre(c, r.posMin, r.posMax);
    if (!libre(p)) continue;
    if (mejor === null) {
      mejor = p;
      continue;
    }
    const d = Math.abs(p - objetivo);
    const dm = Math.abs(mejor - objetivo);
    if (d < dm - EPS_M || (Math.abs(d - dm) <= EPS_M && p > mejor)) mejor = p;
  }
  return mejor === null ? null : mm(mejor);
}

/** Alturas a probar, de `desde` hacia arriba y abajo. Los del piso, una sola. */
function alturasCandidatas(tipo: TipoElemento, muro: NombreMuro, desde: number, sala: Sala, limites: LimitesSala): number[] {
  const r = rangoCentro(tipo, muro, limites, sala.altoM);
  const inicio = mm(entre(desde, r.altMin, r.altMax));
  if (enPiso(tipo) || r.altMax - r.altMin <= EPS_M) return [inicio];
  const salida = [inicio];
  for (let k = 1; ; k++) {
    const arriba = inicio + k * PASO_ALTURA_M;
    const abajo = inicio - k * PASO_ALTURA_M;
    const hayArriba = arriba < r.altMax - EPS_M;
    const hayAbajo = abajo > r.altMin + EPS_M;
    if (hayArriba) salida.push(mm(arriba));
    if (hayAbajo) salida.push(mm(abajo));
    if (!hayArriba && !hayAbajo) break;
  }
  salida.push(r.altMax, r.altMin);
  return salida;
}

function lugarLibre(lista: readonly ElementoEnMuro[], excluirId: string, muro: NombreMuro, tipo: TipoElemento, pos: number, alt: number, sala: Sala, limites: LimitesSala): { posM: number; alturaM: number } | null {
  for (const a of alturasCandidatas(tipo, muro, alt, sala, limites)) {
    const p = libreMasCercano(lista, excluirId, muro, tipo, pos, a, sala, limites);
    if (p !== null) return { posM: p, alturaM: a };
  }
  return null;
}

/** Los ids que pone `siguienteId` (`e1`, `e2`…): lo leído del navegador con
 * otro id se descarta (configurador) o invalida el sistema (Mis sistemas). */
export function esIdElemento(id: unknown): id is string {
  return typeof id === 'string' && /^e\d+$/.test(id);
}

export function siguienteId(lista: readonly ElementoEnMuro[]): string {
  let max = 0;
  for (const el of lista) {
    const m = /^e(\d+)$/.exec(el.id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `e${max + 1}`;
}

/**
 * Agrega uno nuevo al final de la lista: al centro del tramo de la sala (no
 * de la zona abierta que alarga el muro), a su altura de siempre, o al lugar
 * libre más cercano. Null si no cabe o si la sala ya tiene `MAX_ELEMENTOS`.
 */
export function agregarElemento(lista: readonly ElementoEnMuro[], muro: NombreMuro, tipo: TipoElemento, sala: Sala, limites: LimitesSala): ElementoEnMuro[] | null {
  if (lista.length >= MAX_ELEMENTOS) return null;
  const id = siguienteId(lista);
  const r = rangoCentro(tipo, muro, limites, sala.altoM);
  const centro = deFrente(muro) ? sala.anchoM / 2 : sala.largoM / 2;
  const alt = mm(entre(alturaNominal(tipo, sala.altoM), r.altMin, r.altMax));
  // 1) Un hueco a su altura de siempre.
  const pos = libreMasCercano(lista, id, muro, tipo, centro, alt, sala, limites);
  if (pos !== null) return [...lista, { id, muro, tipo, posM: pos, alturaM: alt }];
  // 2) Correr lo justo a los que están a esa altura (con una ventana al centro
  // de un muro de 3,6 m no queda hueco para otra, pero caben dos).
  const corrida = hacerLugar(lista, { id, muro, tipo, posM: mm(entre(centro, r.posMin, r.posMax)), alturaM: alt }, sala, limites);
  if (corrida) return corrida;
  // 3) Otra altura.
  const lugar = lugarLibre(lista, id, muro, tipo, centro, alt, sala, limites);
  return lugar ? [...lista, { id, muro, tipo, ...lugar }] : null;
}

/**
 * Hace lugar para `nuevo` corriendo a lo largo del muro, sin cambiar su
 * orden, a los que se cruzan con él en altura: de izquierda a derecha cada
 * uno se aparta lo justo del anterior y, si el último no cabe, de derecha a
 * izquierda. Los demás no se mueven. Null si así no cabe o si algo se monta.
 */
function hacerLugar(lista: readonly ElementoEnMuro[], nuevo: ElementoEnMuro, sala: Sala, limites: LimitesSala): ElementoEnMuro[] | null {
  const alto = sala.altoM;
  const tn = tamanoElemento(nuevo.tipo, alto);
  const enBanda = lista.filter((o) => o.muro === nuevo.muro && (tn.altoM + tamanoElemento(o.tipo, alto).altoM) / 2 - Math.abs(nuevo.alturaM - o.alturaM) > EPS_M);
  if (enBanda.length === 0) return null;
  const piezas = [...enBanda, nuevo]
    .map((el) => {
      const r = rangoCentro(el.tipo, el.muro, limites, alto);
      return { el, ancho: tamanoElemento(el.tipo, alto).anchoM, min: r.posMin, max: r.posMax };
    })
    .sort((a, b) => a.el.posM - b.el.posM || (a.el === nuevo ? 1 : b.el === nuevo ? -1 : 0));
  const pos = piezas.map((p) => entre(p.el.posM, p.min, p.max));
  for (let i = 1; i < piezas.length; i++) pos[i] = Math.max(pos[i]!, pos[i - 1]! + (piezas[i - 1]!.ancho + piezas[i]!.ancho) / 2);
  for (let i = piezas.length - 1; i >= 0; i--) {
    pos[i] = Math.min(pos[i]!, piezas[i]!.max);
    if (i < piezas.length - 1) pos[i] = Math.min(pos[i]!, pos[i + 1]! - (piezas[i]!.ancho + piezas[i + 1]!.ancho) / 2);
  }
  if (piezas.some((p, i) => pos[i]! < p.min - EPS_M || pos[i]! > p.max + EPS_M)) return null;
  const nuevaPos = new Map(piezas.map((p, i) => [p.el.id, mm(entre(pos[i]!, p.min, p.max))]));
  const resultado = [...lista, nuevo].map((o) => (nuevaPos.has(o.id) ? { ...o, posM: nuevaPos.get(o.id)! } : o));
  const enMuro = resultado.filter((o) => o.muro === nuevo.muro);
  for (let i = 0; i < enMuro.length; i++) for (let j = i + 1; j < enMuro.length; j++) if (seSolapan(enMuro[i]!, enMuro[j]!, alto)) return null;
  return resultado;
}

/**
 * Un eje por vez, de `desde` hacia `hasta`, frenando al tocar a otro del
 * mismo muro que se cruce en el otro eje. Uno que ya está encima al empezar
 * no frena: así dos montados se pueden separar.
 */
function barrer(lista: readonly ElementoEnMuro[], el: ElementoEnMuro, eje: 'pos' | 'alt', desde: number, hasta: number, otra: number, altoSalaM: number): number {
  if (Math.abs(hasta - desde) <= 1e-9) return desde;
  const t = tamanoElemento(el.tipo, altoSalaM);
  const sentido = Math.sign(hasta - desde);
  let limite = hasta;
  for (const o of lista) {
    if (o.id === el.id || o.muro !== el.muro) continue;
    const to = tamanoElemento(o.tipo, altoSalaM);
    const medioU = (t.anchoM + to.anchoM) / 2;
    const medioV = (t.altoM + to.altoM) / 2;
    const medio = eje === 'pos' ? medioU : medioV;
    const medioOtra = eje === 'pos' ? medioV : medioU;
    const centroO = eje === 'pos' ? o.posM : o.alturaM;
    const otraO = eje === 'pos' ? o.alturaM : o.posM;
    if (medioOtra - Math.abs(otra - otraO) <= EPS_M) continue;
    if (medio - Math.abs(desde - centroO) > EPS_M) continue;
    const contacto = centroO - sentido * medio;
    if (sentido > 0 ? centroO > desde && hasta > contacto + EPS_M : centroO < desde && hasta < contacto - EPS_M) {
      limite = sentido > 0 ? Math.min(limite, contacto) : Math.max(limite, contacto);
    }
  }
  if (sentido > 0 ? limite < desde : limite > desde) limite = desde;
  return mm(limite);
}

/** El arrastre: dentro de su muro, sin montarse; si choca de un lado, se desliza por el otro. */
export function moverElemento(lista: ElementoEnMuro[], id: string, posM: number, alturaM: number, sala: Sala, limites: LimitesSala): ElementoEnMuro[] {
  const el = lista.find((x) => x.id === id);
  if (!el || !Number.isFinite(posM) || !Number.isFinite(alturaM)) return lista;
  const r = rangoCentro(el.tipo, el.muro, limites, sala.altoM);
  const destinoPos = entre(posM, r.posMin, r.posMax);
  const destinoAlt = enPiso(el.tipo) ? r.altMin : entre(alturaM, r.altMin, r.altMax);
  const pos = barrer(lista, el, 'pos', el.posM, destinoPos, el.alturaM, sala.altoM);
  const alt = barrer(lista, el, 'alt', el.alturaM, destinoAlt, pos, sala.altoM);
  if (pos === el.posM && alt === el.alturaM) return lista;
  return lista.map((x) => (x.id === id ? { ...x, posM: pos, alturaM: alt } : x));
}

/** Una medida escrita: se respeta lo escrito y, si ahí hay otro, va al lugar libre más cercano a lo largo del muro. */
export function escribirPosicion(lista: ElementoEnMuro[], id: string, eje: 'pos' | 'alt', valorM: number, sala: Sala, limites: LimitesSala): ElementoEnMuro[] {
  const el = lista.find((x) => x.id === id);
  if (!el || !Number.isFinite(valorM)) return lista;
  if (eje === 'alt' && enPiso(el.tipo)) return lista;
  const r = rangoCentro(el.tipo, el.muro, limites, sala.altoM);
  const objetivo = eje === 'pos' ? mm(entre(valorM, r.posMin, r.posMax)) : el.posM;
  const alt = eje === 'alt' ? mm(entre(valorM, r.altMin, r.altMax)) : el.alturaM;
  const pos = libreMasCercano(lista, el.id, el.muro, el.tipo, objetivo, alt, sala, limites);
  if (pos === null || (pos === el.posM && alt === el.alturaM)) return lista;
  return lista.map((x) => (x.id === id ? { ...x, posM: pos, alturaM: alt } : x));
}

export function quitarElemento(lista: ElementoEnMuro[], id: string): ElementoEnMuro[] {
  return lista.some((x) => x.id === id) ? lista.filter((x) => x.id !== id) : lista;
}

/**
 * Tras cambiar la sala (o al leer lo guardado): cada uno vuelve dentro de su
 * muro y, si queda encima de uno anterior en la lista, va al lugar libre más
 * cercano; si no hay, queda donde está (se ve, y se puede mover o quitar: no
 * se borra nada que el usuario puso). Sin cambios, la misma lista.
 */
export function normalizarElementos(lista: ElementoEnMuro[], sala: Sala, limites: LimitesSala): ElementoEnMuro[] {
  let cambio = false;
  const colocados: ElementoEnMuro[] = [];
  for (const el of lista) {
    const r = rangoCentro(el.tipo, el.muro, limites, sala.altoM);
    let pos = mm(entre(el.posM, r.posMin, r.posMax));
    let alt = enPiso(el.tipo) ? r.altMin : mm(entre(el.alturaM, r.altMin, r.altMax));
    const tentativo: ElementoEnMuro = { ...el, posM: pos, alturaM: alt };
    if (colocados.some((o) => seSolapan(o, tentativo, sala.altoM))) {
      const lugar = lugarLibre(colocados, el.id, el.muro, el.tipo, pos, alt, sala, limites);
      if (lugar) {
        pos = lugar.posM;
        alt = lugar.alturaM;
      }
    }
    if (pos === el.posM && alt === el.alturaM) {
      colocados.push(el);
    } else {
      cambio = true;
      colocados.push({ ...el, posM: pos, alturaM: alt });
    }
  }
  return cambio ? colocados : lista;
}

/** Del marco de la sala al del muro (`PiezaMuro`: u desde el extremo `a`, v desde el piso). */
export function piezasDeElementos(lista: readonly ElementoEnMuro[], muro: Pick<MuroDescriptor, 'nombre' | 'a' | 'b'>, altoSalaM: number): PiezaMuro[] {
  const origen = deFrente(muro.nombre) ? muro.a.x : muro.a.y;
  return lista
    .filter((el) => el.muro === muro.nombre)
    .map((el) => {
      const t = tamanoElemento(el.tipo, altoSalaM);
      const u = el.posM - origen;
      return { id: el.id, tipo: el.tipo, u0: mm(u - t.anchoM / 2), u1: mm(u + t.anchoM / 2), v0: mm(el.alturaM - t.altoM / 2), v1: mm(el.alturaM + t.altoM / 2) };
    });
}

/**
 * Lo guardado antes de los elementos movibles (un solo valor por muro): lo
 * que cubre el muro queda como cubierta; lo demás pasa a elementos en el lugar
 * donde se dibujaba (`piezasDeMuro`), sin id ni muro (los pone quien llama).
 */
export function desdeElementoAntiguo(valor: ElementoMuro, muro: NombreMuro, sala: Sala): { cubierta: Cubierta; elementos: Array<Omit<ElementoEnMuro, 'id' | 'muro'>> } {
  if (esCubierta(valor)) return { cubierta: valor, elementos: [] };
  const tramo = deFrente(muro) ? sala.anchoM : sala.largoM;
  const uno = (tipo: TipoElemento, posM: number): Array<Omit<ElementoEnMuro, 'id' | 'muro'>> => [{ tipo, posM: mm(posM), alturaM: mm(alturaNominal(tipo, sala.altoM)) }];
  switch (valor) {
    case 'ventana':
      return { cubierta: 'liso', elementos: uno('ventana', tramo / 2) };
    case 'librero':
      return { cubierta: 'liso', elementos: uno('librero', tramo / 2) };
    case 'puerta':
      return { cubierta: 'liso', elementos: uno('puerta', tramo - 0.75) };
    case 'televisorOCuadro':
      return { cubierta: 'liso', elementos: uno(muro === 'frontal' ? 'televisor' : 'cuadro', tramo / 2) };
    case 'panelAcustico': {
      const n = Math.max(1, Math.min(4, Math.round(tramo / 1.4)));
      return { cubierta: 'liso', elementos: Array.from({ length: n }, (_, i) => uno('panel', ((i + 0.5) * tramo) / n)[0]!) };
    }
  }
  return { cubierta: 'liso', elementos: [] };
}
