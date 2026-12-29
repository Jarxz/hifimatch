// PURO — sin DOM. "Mis sistemas": configuraciones guardadas en el navegador
// (localStorage), sin cuenta ni sincronización. Sólo se guarda lo que se puede
// volver a resolver mañana: ids del catálogo curado y las medidas/elecciones de
// la sala. Un equipo hallado por búsqueda web o ingresado a mano (ids `web:` /
// `manual:`) NO se guarda — vive en memoria y no habría cómo reconstruirlo — y
// el código lo declara en vez de guardar un id huérfano.
//
// Lo leído del almacenamiento se trata como no confiable (pudo editarlo una
// extensión o venir de otra versión): cada campo se revalida y lo inválido se
// descarta, nunca se "repara" con un valor por defecto en silencio.
import { CATALOGO } from '../../../../packages/data/src/catalogo.ts';
import { ABSORCION_MURO_BANDAS, ABSORCION_PISO_BANDAS, ABSORCION_TECHO_BANDAS } from '../../../../packages/engine/src/reverberacion.ts';
import { CREST_FACTOR_DB } from '../../../../packages/engine/src/genero.ts';
import { validarDimension } from '../vista/dimensiones.ts';
import { SALA3D_POR_DEFECTO } from '../estado.ts';
import type { NivelUI, AbiertaHacia, ElementoMuro, ApoyoParlantes, AsientoTipo } from '../estado.ts';
import type { FormaParlante } from '../../../../packages/data/src/forma.ts';
import { OPCIONES, LIMITES, MUROS } from '../sala3d/estadoConfigurador.ts';
import type { GiroParlantes } from '../sala3d/estadoConfigurador.ts';
import type { CantidadSubwoofers, TamanoSubwoofer, UbicacionSubwoofers } from '../sala3d/geometriaSala3d.ts';
import { TIPOS_ELEMENTO, CUBIERTAS, MAX_ELEMENTOS, esIdElemento } from '../sala3d/elementosMuro.ts';
import type { ElementoEnMuro } from '../sala3d/elementosMuro.ts';

export const CLAVE_ALMACEN = 'cadena.sistemas';
/** v1→v2 (sala3d-especificacion.md, Etapa 1): se agregan los campos de la
 * sala en 3D y las posiciones manuales. Un sistema guardado en v1 nunca
 * tuvo estos campos — `leerSistemas` los migra con SALA3D_POR_DEFECTO (el
 * mismo default que ve cualquier sala nueva) en vez de descartar el
 * sistema completo. No es "reparar un dato inválido" (la regla de
 * `revalidar, nunca reparar` de la cabecera sigue intacta para cada campo
 * que v1 sí tenía): es aplicar, a un registro de antes de la función, el
 * mismo default declarado que ya usa cualquier sala sin tocar.
 *
 * Lo que sólo conoce la sala 3D (etapa 4: forma de los parlantes, alfombra,
 * giro, subwoofers, elementos del muro) entra SIN cambiar de versión, como
 * campos opcionales (ADR-019): con otra versión, una pestaña abierta con el
 * sitio anterior vería la lista vacía y, al guardar ahí, la reemplazaría. */
export const VERSION_ALMACEN = 2;
export const MAX_SISTEMAS = 30;
export const LARGO_MAX_NOMBRE = 80;

export interface PosicionGuardada {
  x: number;
  y: number;
}

export interface ConfiguracionGuardada {
  spk: string;
  amp: string;
  streamer: string | null;
  dac: string | null;
  W: number;
  L: number;
  H: number;
  lvl: NivelUI;
  genero: string;
  muroFrontal: string;
  muroPosterior: string;
  muroIzquierdo: string;
  muroDerecho: string;
  piso: string;
  techo: string;

  // --- Sala en 3D (Etapa 1) — agregados en VERSION_ALMACEN 2 ---
  abiertaHacia: AbiertaHacia;
  tamanoAperturaM: number;
  elementoMuroFrontal: ElementoMuro;
  elementoMuroPosterior: ElementoMuro;
  elementoMuroIzquierdo: ElementoMuro;
  elementoMuroDerecho: ElementoMuro;
  apoyoParlantes: ApoyoParlantes;
  asiento: AsientoTipo;
  /** Candado del punto de escucha con el que se guardó este sistema — ver
   * Estado.candadoAbierto. No existía en v1 (la posición manual tampoco se
   * guardaba todavía); migrado a `false` (candado cerrado, el default de
   * siempre) junto con las posiciones ausentes. */
  candadoAbierto: boolean;
  /** Posiciones manuales (vista Superior) — AUSENTE significa disposición
   * automática, igual que hoy; presente sólo si la persona arrastró ese
   * objeto. Coordenadas sin validar contra el tamaño de la sala: sala.ts ya
   * las recorta con clampPosicionParlante al reconstruir la disposición
   * ("el motor no confía ciegamente en coordenadas externas"), así que acá
   * sólo hace falta comprobar que son números finitos. */
  posicionParlanteIzq?: PosicionGuardada;
  posicionParlanteDer?: PosicionGuardada;
  posicionAsiento?: PosicionGuardada;
  posicionRack?: PosicionGuardada;
  posicionMesa?: PosicionGuardada;

  // --- Lo que sólo conoce la sala 3D (etapa 4, ADR-019) — opcionales: ausente
  // = lo de una sala nueva, que pone la sala 3D al abrir (`estadoDesdeCrudo`).
  // La vista simple no los usa ni los guarda. Sólo dibujo, salvo los
  // subwoofers, que dan el grave del mapa de graves (ADR-016).
  formaParlante?: FormaParlante;
  alfombra?: boolean;
  giroParlantes?: GiroParlantes;
  giroParlantesGrados?: number;
  subwoofers?: CantidadSubwoofers;
  tamanoSubwoofer?: TamanoSubwoofer;
  ubicacionSubwoofers?: UbicacionSubwoofers;
  /** Los elementos sueltos de los muros (ADR-017). Presentes, los
   * `elementoMuro*` son sólo lo que cubre el muro entero (`CUBIERTAS`);
   * ausentes, pueden traer un valor de antes que la sala 3D convierte. */
  elementos?: ElementoEnMuro[];
  posicionSub1?: PosicionGuardada;
  posicionSub2?: PosicionGuardada;
}

export interface SistemaGuardado {
  id: string;
  nombre: string;
  guardadoEn: number; // ms desde epoch
  config: ConfiguracionGuardada;
}

/** Lo mínimo de `Storage` que se usa — permite probar sin navegador. */
export interface AlmacenLike {
  getItem(clave: string): string | null;
  setItem(clave: string, valor: string): void;
}

export type CodigoGuardado = 'nombre-vacio' | 'sin-equipos' | 'equipo-fuera-de-catalogo' | 'almacen-bloqueado' | 'limite-alcanzado';

export type ResultadoGuardado = { ok: true; sistemas: SistemaGuardado[] } | { ok: false; codigo: CodigoGuardado };

const NIVELES: readonly NivelUI[] = ['mod', 'alto', 'ref'];
const ABIERTA_HACIA: readonly AbiertaHacia[] = ['cerrada', 'atras', 'izquierda', 'derecha'];
const ELEMENTOS_MURO: readonly ElementoMuro[] = ['liso', 'ventana', 'ventanalCompleto', 'ventanalConCortina', 'cortina', 'librero', 'panelAcustico', 'puerta', 'televisorOCuadro'];
const APOYOS_PARLANTES: readonly ApoyoParlantes[] = ['atril', 'mueble'];
const ASIENTOS: readonly AsientoTipo[] = ['sillon', 'sofa'];

const ids = (lista: readonly { id: string }[]): Set<string> => new Set(lista.map((x) => x.id));
const IDS = {
  spk: ids(CATALOGO.parlantes),
  amp: ids(CATALOGO.amplificadores),
  streamer: ids(CATALOGO.streamers),
  dac: ids(CATALOGO.dacs),
};

/** Nombre listo para guardar: sin espacios de más y acotado; `null` si queda vacío. */
export function sanearNombre(entrada: string): string | null {
  const limpio = entrada.replace(/\s+/g, ' ').trim().slice(0, LARGO_MAX_NOMBRE).trim();
  return limpio === '' ? null : limpio;
}

function esNumero(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function esPosicion(v: unknown): v is PosicionGuardada {
  if (typeof v !== 'object' || v === null) return false;
  const p = v as Record<string, unknown>;
  return esNumero(p.x) && esNumero(p.y);
}

/** `undefined` (ausente, válido) o la posición; `'invalida'` si está
 * presente pero mal formada — el llamador debe rechazar toda la
 * configuración en ese caso, no sólo descartar el campo. */
const INVALIDA = Symbol('posición presente pero mal formada');
function posicionOpcional(v: unknown): PosicionGuardada | undefined | typeof INVALIDA {
  if (v === undefined) return undefined;
  return esPosicion(v) ? { x: v.x, y: v.y } : INVALIDA;
}

type CamposLegado = Pick<ConfiguracionGuardada, 'spk' | 'amp' | 'streamer' | 'dac' | 'W' | 'L' | 'H' | 'lvl' | 'genero' | 'muroFrontal' | 'muroPosterior' | 'muroIzquierdo' | 'muroDerecho' | 'piso' | 'techo'>;

/** Los 14 campos que ya existían en VERSION_ALMACEN 1 — factorizado para que
 * `validarConfiguracion` (v2, estricta) y la migración desde v1 revaliden
 * exactamente las mismas reglas, sin duplicarlas. */
function validarCamposLegado(c: Record<string, unknown>): CamposLegado | null {
  const opcional = (v: unknown, conjunto: Set<string>): string | null | undefined =>
    v === null ? null : typeof v === 'string' && conjunto.has(v) ? v : undefined;

  if (typeof c.spk !== 'string' || !IDS.spk.has(c.spk)) return null;
  if (typeof c.amp !== 'string' || !IDS.amp.has(c.amp)) return null;
  const streamer = opcional(c.streamer, IDS.streamer);
  const dac = opcional(c.dac, IDS.dac);
  if (streamer === undefined || dac === undefined) return null;

  if (!esNumero(c.W) || !esNumero(c.L) || !esNumero(c.H)) return null;
  if (validarDimension('W', c.W) !== 'ok' || validarDimension('L', c.L) !== 'ok' || validarDimension('H', c.H) !== 'ok') return null;

  if (typeof c.lvl !== 'string' || !NIVELES.includes(c.lvl as NivelUI)) return null;
  if (typeof c.genero !== 'string' || !(c.genero in CREST_FACTOR_DB)) return null;

  const muro = (v: unknown): v is string => typeof v === 'string' && v in ABSORCION_MURO_BANDAS;
  if (!muro(c.muroFrontal) || !muro(c.muroPosterior) || !muro(c.muroIzquierdo) || !muro(c.muroDerecho)) return null;
  if (typeof c.piso !== 'string' || !(c.piso in ABSORCION_PISO_BANDAS)) return null;
  if (typeof c.techo !== 'string' || !(c.techo in ABSORCION_TECHO_BANDAS)) return null;

  return {
    spk: c.spk,
    amp: c.amp,
    streamer,
    dac,
    W: c.W,
    L: c.L,
    H: c.H,
    lvl: c.lvl as NivelUI,
    genero: c.genero,
    muroFrontal: c.muroFrontal,
    muroPosterior: c.muroPosterior,
    muroIzquierdo: c.muroIzquierdo,
    muroDerecho: c.muroDerecho,
    piso: c.piso,
    techo: c.techo,
  };
}

type Extras3d = Pick<
  ConfiguracionGuardada,
  'formaParlante' | 'alfombra' | 'giroParlantes' | 'giroParlantesGrados' | 'subwoofers' | 'tamanoSubwoofer' | 'ubicacionSubwoofers' | 'elementos' | 'posicionSub1' | 'posicionSub2'
>;

/** Los elementos sueltos de los muros: `null` si la lista o uno de ellos no
 * vale (id de `siguienteId` sin repetir, muro, tipo y números finitos). Las
 * medidas no se acotan aquí: la sala 3D las recorta al abrir
 * (`normalizarElementos`), igual que las posiciones (`clampPosicionParlante`). */
function validarElementos(v: unknown): ElementoEnMuro[] | null {
  if (!Array.isArray(v) || v.length > MAX_ELEMENTOS) return null;
  const salida: ElementoEnMuro[] = [];
  const vistos = new Set<string>();
  for (const x of v as unknown[]) {
    if (typeof x !== 'object' || x === null) return null;
    const { id, muro, tipo, posM, alturaM } = x as Record<string, unknown>;
    if (!esIdElemento(id) || vistos.has(id)) return null;
    if (typeof muro !== 'string' || !(MUROS as readonly string[]).includes(muro)) return null;
    if (typeof tipo !== 'string' || !(TIPOS_ELEMENTO as readonly string[]).includes(tipo)) return null;
    if (!esNumero(posM) || !esNumero(alturaM)) return null;
    vistos.add(id);
    salida.push({ id, muro: muro as ElementoEnMuro['muro'], tipo: tipo as ElementoEnMuro['tipo'], posM, alturaM });
  }
  return salida;
}

/** Lo que sólo conoce la sala 3D: cada campo es opcional, pero uno presente
 * y mal formado invalida el sistema entero (`null`), como una posición. El
 * resultado lleva sólo las claves presentes: un sistema de la vista simple
 * no gana ninguna. Las listas son las de la sala 3D (`OPCIONES`, `LIMITES`):
 * lo que ella ofrece, aquí vale. */
function validarExtras3d(c: Record<string, unknown>): Extras3d | null {
  const salida: Record<string, unknown> = {};
  const listas: ReadonlyArray<[keyof Extras3d, readonly string[]]> = [
    ['formaParlante', OPCIONES.formaParlante],
    ['giroParlantes', OPCIONES.giroParlantes],
    ['subwoofers', OPCIONES.subwoofers],
    ['tamanoSubwoofer', OPCIONES.tamanoSubwoofer],
    ['ubicacionSubwoofers', OPCIONES.ubicacionSubwoofers],
  ];
  for (const [k, lista] of listas) {
    const v = c[k];
    if (v === undefined) continue;
    if (typeof v !== 'string' || !lista.includes(v)) return null;
    salida[k] = v;
  }
  if (c.alfombra !== undefined) {
    if (typeof c.alfombra !== 'boolean') return null;
    salida.alfombra = c.alfombra;
  }
  if (c.giroParlantesGrados !== undefined) {
    const g = c.giroParlantesGrados;
    const { min, max } = LIMITES.giroParlantesGrados;
    if (!esNumero(g) || g < min || g > max) return null;
    salida.giroParlantesGrados = g;
  }
  if (c.elementos !== undefined) {
    const elementos = validarElementos(c.elementos);
    if (!elementos) return null;
    salida.elementos = elementos;
  }
  for (const k of ['posicionSub1', 'posicionSub2'] as const) {
    const p = posicionOpcional(c[k]);
    if (p === INVALIDA) return null;
    if (p) salida[k] = p;
  }
  return salida as Extras3d;
}

/** Revalida una configuración leída del almacenamiento (VERSION_ALMACEN 2):
 * `null` si cualquier campo no es válido. Los ids deben existir HOY en el
 * catálogo curado. Para un registro de VERSION_ALMACEN 1, ver `migrarV1`. */
export function validarConfiguracion(x: unknown): ConfiguracionGuardada | null {
  if (typeof x !== 'object' || x === null) return null;
  const c = x as Record<string, unknown>;
  const legado = validarCamposLegado(c);
  if (!legado) return null;

  if (typeof c.abiertaHacia !== 'string' || !ABIERTA_HACIA.includes(c.abiertaHacia as AbiertaHacia)) return null;
  if (!esNumero(c.tamanoAperturaM)) return null;
  const elemento = (v: unknown): v is ElementoMuro => typeof v === 'string' && ELEMENTOS_MURO.includes(v as ElementoMuro);
  if (!elemento(c.elementoMuroFrontal) || !elemento(c.elementoMuroPosterior) || !elemento(c.elementoMuroIzquierdo) || !elemento(c.elementoMuroDerecho)) return null;
  if (typeof c.apoyoParlantes !== 'string' || !APOYOS_PARLANTES.includes(c.apoyoParlantes as ApoyoParlantes)) return null;
  if (typeof c.asiento !== 'string' || !ASIENTOS.includes(c.asiento as AsientoTipo)) return null;
  if (typeof c.candadoAbierto !== 'boolean') return null;

  const posIzq = posicionOpcional(c.posicionParlanteIzq);
  const posDer = posicionOpcional(c.posicionParlanteDer);
  const posAsiento = posicionOpcional(c.posicionAsiento);
  const posRack = posicionOpcional(c.posicionRack);
  const posMesa = posicionOpcional(c.posicionMesa);
  if (posIzq === INVALIDA || posDer === INVALIDA || posAsiento === INVALIDA || posRack === INVALIDA || posMesa === INVALIDA) return null;

  const extras = validarExtras3d(c);
  if (!extras) return null;
  // Con elementos sueltos, lo que cubre el muro entero es una cobertura: un
  // valor de antes (un librero como «elemento del muro») ya no cabe ahí.
  const cubiertas = [c.elementoMuroFrontal, c.elementoMuroPosterior, c.elementoMuroIzquierdo, c.elementoMuroDerecho];
  if (extras.elementos && !cubiertas.every((v) => (CUBIERTAS as readonly unknown[]).includes(v))) return null;

  return {
    ...legado,
    abiertaHacia: c.abiertaHacia as AbiertaHacia,
    tamanoAperturaM: c.tamanoAperturaM,
    elementoMuroFrontal: c.elementoMuroFrontal as ElementoMuro,
    elementoMuroPosterior: c.elementoMuroPosterior as ElementoMuro,
    elementoMuroIzquierdo: c.elementoMuroIzquierdo as ElementoMuro,
    elementoMuroDerecho: c.elementoMuroDerecho as ElementoMuro,
    apoyoParlantes: c.apoyoParlantes as ApoyoParlantes,
    asiento: c.asiento as AsientoTipo,
    candadoAbierto: c.candadoAbierto,
    posicionParlanteIzq: posIzq,
    posicionParlanteDer: posDer,
    posicionAsiento: posAsiento,
    posicionRack: posRack,
    posicionMesa: posMesa,
    ...extras,
  };
}

/** Migra un registro de VERSION_ALMACEN 1: mismas reglas de validación de
 * siempre para los 14 campos que ya existían (nada se afloja), más
 * SALA3D_POR_DEFECTO para los campos que v1 no tenía — el mismo default que
 * ve cualquier sala nueva, no un valor inventado para este caso. Sin
 * posiciones manuales (v1 no las guardaba) ni candado abierto: ambos
 * ausentes/false, que es exactamente la disposición automática que ese
 * sistema ya tenía. */
function migrarV1(x: unknown): ConfiguracionGuardada | null {
  if (typeof x !== 'object' || x === null) return null;
  const legado = validarCamposLegado(x as Record<string, unknown>);
  return legado ? { ...legado, ...SALA3D_POR_DEFECTO, candadoAbierto: false } : null;
}

/** Lo que `main.ts` tiene en `estado` + lo que sólo vive en memoria mientras
 * se arrastra (posiciones manuales, candado) — estructural: no importa el
 * módulo. Las posiciones son opcionales: ausentes = disposición automática.
 * La sala 3D (`sala3d/sistemasSala3d.ts`) pasa además lo que sólo ella conoce. */
export type EstadoGuardable = Extras3d & {
  spk: string | null;
  amp: string | null;
  streamer: string | null;
  dac: string | null;
  W: number;
  L: number;
  H: number;
  lvl: NivelUI;
  genero: string;
  muroFrontal: string;
  muroPosterior: string;
  muroIzquierdo: string;
  muroDerecho: string;
  piso: string;
  techo: string;
  abiertaHacia: AbiertaHacia;
  tamanoAperturaM: number;
  elementoMuroFrontal: ElementoMuro;
  elementoMuroPosterior: ElementoMuro;
  elementoMuroIzquierdo: ElementoMuro;
  elementoMuroDerecho: ElementoMuro;
  apoyoParlantes: ApoyoParlantes;
  asiento: AsientoTipo;
  candadoAbierto: boolean;
  posicionParlanteIzq?: PosicionGuardada;
  posicionParlanteDer?: PosicionGuardada;
  posicionAsiento?: PosicionGuardada;
  posicionRack?: PosicionGuardada;
  posicionMesa?: PosicionGuardada;
};

/** Toma la configuración actual o dice por qué no se puede guardar. Un equipo
 * fuera del catálogo curado no se guarda (ver cabecera). */
export function configDesdeEstado(e: EstadoGuardable): { ok: true; config: ConfiguracionGuardada } | { ok: false; codigo: 'sin-equipos' | 'equipo-fuera-de-catalogo' } {
  if (!e.spk || !e.amp) return { ok: false, codigo: 'sin-equipos' };
  const config = validarConfiguracion({ ...e });
  return config ? { ok: true, config } : { ok: false, codigo: 'equipo-fuera-de-catalogo' };
}

/** Lista guardada, revalidada y acotada; cualquier fallo de lectura → lista vacía. */
export function leerSistemas(almacen: AlmacenLike | null): SistemaGuardado[] {
  if (!almacen) return [];
  let crudo: unknown;
  try {
    const texto = almacen.getItem(CLAVE_ALMACEN);
    if (texto === null) return [];
    crudo = JSON.parse(texto);
  } catch {
    return [];
  }
  if (typeof crudo !== 'object' || crudo === null) return [];
  const raiz = crudo as { version?: unknown; sistemas?: unknown };
  // v1 (sin los campos de la sala en 3D) se migra con migrarV1; cualquier
  // otra versión que no sea la actual no se reconoce — no hay regla de
  // migración para ella, así que descartarla es más seguro que adivinar.
  if ((raiz.version !== VERSION_ALMACEN && raiz.version !== 1) || !Array.isArray(raiz.sistemas)) return [];
  const migrando = raiz.version === 1;
  const validos: SistemaGuardado[] = [];
  for (const item of raiz.sistemas) {
    if (typeof item !== 'object' || item === null) continue;
    const s = item as Record<string, unknown>;
    const nombre = typeof s.nombre === 'string' ? sanearNombre(s.nombre) : null;
    const config = migrando ? migrarV1(s.config) : validarConfiguracion(s.config);
    if (typeof s.id !== 'string' || s.id === '' || !nombre || !esNumero(s.guardadoEn) || !config) continue;
    if (validos.some((v) => v.id === s.id)) continue;
    validos.push({ id: s.id, nombre, guardadoEn: s.guardadoEn, config });
    if (validos.length === MAX_SISTEMAS) break;
  }
  return validos;
}

/** `false` si el navegador no dejó escribir (almacenamiento bloqueado o lleno). */
export function escribirSistemas(almacen: AlmacenLike | null, sistemas: readonly SistemaGuardado[]): boolean {
  if (!almacen) return false;
  try {
    almacen.setItem(CLAVE_ALMACEN, JSON.stringify({ version: VERSION_ALMACEN, sistemas }));
    return true;
  } catch {
    return false;
  }
}

export function crearId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  return c?.randomUUID ? c.randomUUID() : `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Agrega un sistema al principio (más reciente primero) y lo persiste.
 * No descarta nada en silencio: pasado el tope, pide eliminar uno. */
export function guardarSistema(
  almacen: AlmacenLike | null,
  actuales: readonly SistemaGuardado[],
  nombre: string,
  config: ConfiguracionGuardada,
  ahoraMs: number,
  id: string = crearId()
): ResultadoGuardado {
  const limpio = sanearNombre(nombre);
  if (!limpio) return { ok: false, codigo: 'nombre-vacio' };
  if (actuales.length >= MAX_SISTEMAS) return { ok: false, codigo: 'limite-alcanzado' };
  const sistemas = [{ id, nombre: limpio, guardadoEn: ahoraMs, config }, ...actuales];
  return escribirSistemas(almacen, sistemas) ? { ok: true, sistemas } : { ok: false, codigo: 'almacen-bloqueado' };
}

export function eliminarSistema(almacen: AlmacenLike | null, actuales: readonly SistemaGuardado[], id: string): ResultadoGuardado {
  const sistemas = actuales.filter((s) => s.id !== id);
  return escribirSistemas(almacen, sistemas) ? { ok: true, sistemas } : { ok: false, codigo: 'almacen-bloqueado' };
}
