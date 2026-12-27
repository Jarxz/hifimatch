/**
 * Estado del configurador en 3D (sala3d-especificacion.md, Etapa 1): qué
 * equipos hay, cómo es la sala, cómo se escucha y dónde está cada objeto.
 * Puro: sin DOM, sin `three` y sin `localStorage` (quien llama lee y escribe
 * el texto). Corre con `node --test`.
 *
 * Mismos nombres de campo que `Estado` (estado.ts) y `ConfiguracionGuardada`
 * (datos/sistemasGuardados.ts): la vista simple, Mis sistemas y la sala 3D
 * hablan del mismo sistema con las mismas palabras.
 *
 * La sala 3D lo guarda en el navegador (`CLAVE_CONFIGURADOR`) para que
 * recargar conserve todo. Al leerlo se revalida campo por campo: un valor
 * desconocido vuelve a su valor por defecto y un equipo que ya no está se
 * descarta. Nunca se inventa uno.
 */
import type { Sala, DisposicionSala, Punto } from '../../../../packages/engine/src/sala.ts';
import { calcularDisposicion, calcularDisposicionManual, calcularDisposicionAsientoManual, clampPosicionParlante } from '../../../../packages/engine/src/sala.ts';
import type { MaterialMuro, MaterialPiso, MaterialTecho, Materiales } from '../../../../packages/engine/src/reverberacion.ts';
import type { Genero } from '../../../../packages/engine/src/genero.ts';
import type { NivelUI, AbiertaHacia, ElementoMuro, ApoyoParlantes, AsientoTipo } from '../estado.ts';
import { estado as ESTADO_SITIO, SALA3D_POR_DEFECTO } from '../estado.ts';
import { MARGEN_RACK_M, MARGEN_MESA_M, limitesDeSala, clampEnLimites } from './geometriaSala3d.ts';

export const CLAVE_CONFIGURADOR = 'cadena.configurador';
const VERSION = 1;

export type CategoriaEquipo = 'spk' | 'amp' | 'dac' | 'streamer';
/** Orden del panel (sala3d-especificacion.md, «Pantalla»). Parlantes y
 * amplificador son obligatorios: sin ellos el motor no tiene veredicto. */
export const ORDEN_EQUIPOS: readonly CategoriaEquipo[] = ['spk', 'amp', 'dac', 'streamer'];
const OBLIGATORIOS: readonly CategoriaEquipo[] = ['spk', 'amp'];

export type ObjetoMovible = 'parlanteIzq' | 'parlanteDer' | 'asiento' | 'rack' | 'mesa';

/** Hacia dónde miran los parlantes: al asiento, o con un ángulo fijo hacia
 * adentro medido desde el eje de la sala (0° = derechos hacia el fondo). Es
 * de dibujo: el motor supone parlantes sin directividad (colocacion.ts). */
export type GiroParlantes = 'asiento' | 'fijo';

/** Las superficies de la sala, cada una con su material (y los muros, con su
 * elemento). Mismos nombres que `NombreMuro` de geometriaSala3d.ts. */
export type MuroSala = 'izquierdo' | 'derecho' | 'frontal' | 'posterior';
export type SuperficieSala = MuroSala | 'piso' | 'techo';
export const MUROS: readonly MuroSala[] = ['izquierdo', 'derecho', 'frontal', 'posterior'];
export const SUPERFICIES: readonly SuperficieSala[] = [...MUROS, 'piso', 'techo'];

export interface EstadoConfigurador {
  spk: string | null;
  amp: string | null;
  dac: string | null;
  streamer: string | null;
  W: number;
  L: number;
  H: number;
  lvl: NivelUI;
  genero: Genero;
  muroFrontal: MaterialMuro;
  muroPosterior: MaterialMuro;
  muroIzquierdo: MaterialMuro;
  muroDerecho: MaterialMuro;
  piso: MaterialPiso;
  techo: MaterialTecho;
  abiertaHacia: AbiertaHacia;
  tamanoAperturaM: number;
  elementoMuroFrontal: ElementoMuro;
  elementoMuroPosterior: ElementoMuro;
  elementoMuroIzquierdo: ElementoMuro;
  elementoMuroDerecho: ElementoMuro;
  apoyoParlantes: ApoyoParlantes;
  asiento: AsientoTipo;
  /** Alfombra sobre el piso, entre los parlantes y el asiento. De dibujo: el
   * cálculo usa sólo el material del piso (ficha `sala3d`). */
  alfombra: boolean;
  giroParlantes: GiroParlantes;
  /** Sólo con `giroParlantes = 'fijo'`: grados hacia adentro. */
  giroParlantesGrados: number;
  /** Posición movida a mano. Sin clave: la que calcula el motor (parlantes y
   * asiento) o el ancla de `geometriaSala3d.ts` (rack y mesa). */
  posiciones: Partial<Record<ObjetoMovible, Punto>>;
}

/** Mismos límites que los deslizadores de la vista simple (`index.html`,
 * `#in-W`, `#in-L`, `#in-H`): las dos vistas aceptan las mismas salas. La
 * zona abierta es puramente visual (no entra al motor, ver estado.ts); su
 * rango sólo acota el dibujo. */
export const LIMITES = {
  W: { min: 2.5, max: 7, paso: 0.1 },
  L: { min: 3, max: 9, paso: 0.1 },
  H: { min: 2.2, max: 3.5, paso: 0.05 },
  tamanoAperturaM: { min: 1, max: 6, paso: 0.1 },
  giroParlantesGrados: { min: 0, max: 45, paso: 1 },
} as const;

/** En modo normal (simetría) cada parlante se queda en su mitad de la sala:
 * sin esto, cruzar el centro los intercambiaría. 0,25 m = el ancho dibujado
 * de un gabinete (0,2 m) más un poco de aire, para que no se toquen. */
const SEPARACION_MIN_PARLANTES_M = 0.25;

export const OPCIONES = {
  lvl: ['mod', 'alto', 'ref'] as readonly NivelUI[],
  genero: ['rockpop', 'jazzvocal', 'clasica'] as readonly Genero[],
  abiertaHacia: ['cerrada', 'atras', 'izquierda', 'derecha'] as readonly AbiertaHacia[],
  apoyoParlantes: ['atril', 'mueble'] as readonly ApoyoParlantes[],
  asiento: ['sillon', 'sofa'] as readonly AsientoTipo[],
  giroParlantes: ['asiento', 'fijo'] as readonly GiroParlantes[],
  muro: ['hormigon', 'vidrio', 'madera', 'yesoCarton', 'panelAcustico', 'vacio'] as readonly MaterialMuro[],
  piso: ['hormigon', 'maderaLaminado', 'porcelanato', 'alfombra'] as readonly MaterialPiso[],
  techo: ['hormigon', 'madera', 'yesoCarton', 'panelAcustico'] as readonly MaterialTecho[],
  elemento: ['liso', 'ventana', 'ventanalCompleto', 'ventanalConCortina', 'cortina', 'librero', 'panelAcustico', 'puerta', 'televisorOCuadro'] as readonly ElementoMuro[],
};

// Copia tomada al cargar el módulo: `estado` (estado.ts) es mutable en la
// vista simple; los valores por defecto no pueden cambiar con él.
const SITIO = {
  W: ESTADO_SITIO.W,
  L: ESTADO_SITIO.L,
  H: ESTADO_SITIO.H,
  lvl: ESTADO_SITIO.lvl,
  genero: ESTADO_SITIO.genero,
  muroFrontal: ESTADO_SITIO.muroFrontal,
  muroPosterior: ESTADO_SITIO.muroPosterior,
  muroIzquierdo: ESTADO_SITIO.muroIzquierdo,
  muroDerecho: ESTADO_SITIO.muroDerecho,
  piso: ESTADO_SITIO.piso,
  techo: ESTADO_SITIO.techo,
};

/** Lo que sólo tiene la sala 3D (la vista simple no lo conoce): la alfombra
 * sobre el piso, como la que ya dibujaba la etapa 1, y los parlantes mirando
 * al asiento. Mis sistemas los guardará con el corte de la etapa 4. */
const SOLO_CONFIGURADOR = { alfombra: true, giroParlantes: 'asiento' as GiroParlantes, giroParlantesGrados: 0 };

export function estadoPorDefecto(): EstadoConfigurador {
  return { spk: null, amp: null, dac: null, streamer: null, ...SITIO, ...SALA3D_POR_DEFECTO, ...SOLO_CONFIGURADOR, posiciones: {} };
}

export function salaDe(e: Pick<EstadoConfigurador, 'W' | 'L' | 'H'>): Sala {
  return { anchoM: e.W, largoM: e.L, altoM: e.H };
}

export function materialesDe(e: EstadoConfigurador): Materiales {
  return { muroFrontal: e.muroFrontal, muroPosterior: e.muroPosterior, muroIzquierdo: e.muroIzquierdo, muroDerecho: e.muroDerecho, piso: e.piso, techo: e.techo };
}

/** Misma regla que la vista simple: sin nada movido, la disposición del
 * motor; con parlantes movidos, el asiento se deriva de ellos; con el asiento
 * movido, queda donde se dejó. */
export function disposicionDe(e: EstadoConfigurador): DisposicionSala {
  const sala = salaDe(e);
  const { parlanteIzq, parlanteDer, asiento } = e.posiciones;
  const auto = calcularDisposicion(sala);
  if (!parlanteIzq && !parlanteDer && !asiento) return auto;
  const izq = parlanteIzq ?? auto.parlanteIzq;
  const der = parlanteDer ?? auto.parlanteDer;
  return asiento ? calcularDisposicionAsientoManual(sala, izq, der, asiento) : calcularDisposicionManual(sala, izq, der);
}

/** Recorte de cada objeto con su propio margen (ver `MARGEN_RACK_M` y
 * `MARGEN_MESA_M`: un margen de 0,15 m deja asomar lo que es más ancho). La
 * mesa puede estar en la zona abierta, así que se recorta contra los límites
 * extendidos y no contra la sala del motor. */
export function recortarPosicion(e: EstadoConfigurador, objeto: ObjetoMovible, p: Punto): Punto {
  if (objeto === 'mesa') return clampEnLimites(p, limitesDeSala(salaDe(e), e.abiertaHacia, e.tamanoAperturaM), MARGEN_MESA_M);
  return clampPosicionParlante(p, salaDe(e), objeto === 'rack' ? MARGEN_RACK_M : undefined);
}

function recortarTodas(e: EstadoConfigurador): EstadoConfigurador {
  const posiciones: EstadoConfigurador['posiciones'] = {};
  for (const [objeto, p] of Object.entries(e.posiciones) as [ObjetoMovible, Punto][]) {
    posiciones[objeto] = recortarPosicion(e, objeto, p);
  }
  return { ...e, posiciones };
}

/** Cambia campos de sala, escucha o equipo y vuelve a recortar las
 * posiciones: achicar la sala no puede dejar un objeto afuera. */
export function conCambios(e: EstadoConfigurador, cambios: Partial<Omit<EstadoConfigurador, 'posiciones'>>): EstadoConfigurador {
  return recortarTodas({ ...e, ...cambios });
}

/**
 * Mueve un objeto (sala3d-especificacion.md, «Mover y mirar»). Modo normal:
 * los parlantes van en simetría (el otro se refleja respecto del centro de la
 * sala) y cada uno se queda en su mitad; el asiento sólo se mueve en
 * profundidad, sobre el eje; el rack y la mesa no se mueven (devuelve el mismo
 * estado). Con `libre`, cada objeto por separado. Siempre recortado antes de
 * guardar (ficha `sala3d`: recortar en el origen, no sólo al dibujar).
 */
export function moverObjeto(e: EstadoConfigurador, objeto: ObjetoMovible, p: Punto, libre: boolean): EstadoConfigurador {
  if (!libre && (objeto === 'rack' || objeto === 'mesa')) return e;
  const posiciones = { ...e.posiciones };
  if (!libre && objeto === 'asiento') {
    posiciones.asiento = recortarPosicion(e, 'asiento', { x: e.W / 2, y: p.y });
  } else if (!libre && (objeto === 'parlanteIzq' || objeto === 'parlanteDer')) {
    const mitad = e.W / 2;
    const tope = SEPARACION_MIN_PARLANTES_M / 2;
    const x = objeto === 'parlanteIzq' ? Math.min(p.x, mitad - tope) : Math.max(p.x, mitad + tope);
    const propio = recortarPosicion(e, objeto, { x, y: p.y });
    const espejo = recortarPosicion(e, objeto === 'parlanteIzq' ? 'parlanteDer' : 'parlanteIzq', { x: e.W - propio.x, y: propio.y });
    posiciones[objeto] = propio;
    posiciones[objeto === 'parlanteIzq' ? 'parlanteDer' : 'parlanteIzq'] = espejo;
  } else {
    posiciones[objeto] = recortarPosicion(e, objeto, p);
  }
  return { ...e, posiciones };
}

/** Al volver de «Mover libre» al modo normal: los parlantes en espejo
 * respecto del centro (conservan su separación y quedan a la profundidad
 * media) y el asiento sobre el eje. Lo que nunca se movió sigue sin posición:
 * es la disposición del motor, ya simétrica. */
export function simetrizar(e: EstadoConfigurador): EstadoConfigurador {
  const { parlanteIzq, parlanteDer, asiento } = e.posiciones;
  if (!parlanteIzq && !parlanteDer && !asiento) return e;
  const posiciones = { ...e.posiciones };
  const auto = calcularDisposicion(salaDe(e));
  if (parlanteIzq || parlanteDer) {
    const izq = parlanteIzq ?? auto.parlanteIzq;
    const der = parlanteDer ?? auto.parlanteDer;
    const media = Math.abs(der.x - izq.x) / 2;
    const y = (izq.y + der.y) / 2;
    posiciones.parlanteIzq = recortarPosicion(e, 'parlanteIzq', { x: e.W / 2 - media, y });
    posiciones.parlanteDer = recortarPosicion(e, 'parlanteDer', { x: e.W / 2 + media, y });
  }
  if (asiento) posiciones.asiento = recortarPosicion(e, 'asiento', { x: e.W / 2, y: asiento.y });
  return { ...e, posiciones };
}

/** Tolerancia para comparar posiciones ya recortadas (metros). */
const TOLERANCIA_M = 1e-6;

/** Lo guardado sólo se pudo armar con «Mover libre»: un parlante sin su
 * espejo, el asiento fuera del eje, o el rack o la mesa movidos. Así, al
 * recargar, la página vuelve en el mismo modo y el primer arrastre no
 * reacomoda nada por sorpresa. */
export function requiereMoverLibre(e: EstadoConfigurador): boolean {
  const { parlanteIzq, parlanteDer, asiento, rack, mesa } = e.posiciones;
  if (rack || mesa) return true;
  if (asiento && Math.abs(asiento.x - e.W / 2) > TOLERANCIA_M) return true;
  if (parlanteIzq || parlanteDer) {
    const auto = calcularDisposicion(salaDe(e));
    const izq = parlanteIzq ?? auto.parlanteIzq;
    const der = parlanteDer ?? auto.parlanteDer;
    if (Math.abs(izq.x + der.x - e.W) > TOLERANCIA_M || Math.abs(izq.y - der.y) > TOLERANCIA_M) return true;
  }
  return false;
}

// ---- muros, piso y cielo ----

const CAMPO_MATERIAL = {
  izquierdo: 'muroIzquierdo',
  derecho: 'muroDerecho',
  frontal: 'muroFrontal',
  posterior: 'muroPosterior',
  piso: 'piso',
  techo: 'techo',
} as const satisfies Record<SuperficieSala, keyof EstadoConfigurador>;

const CAMPO_ELEMENTO = {
  izquierdo: 'elementoMuroIzquierdo',
  derecho: 'elementoMuroDerecho',
  frontal: 'elementoMuroFrontal',
  posterior: 'elementoMuroPosterior',
} as const satisfies Record<MuroSala, keyof EstadoConfigurador>;

/** Los materiales que acepta cada superficie: los del motor, con su
 * coeficiente de absorción (reverberacion.ts). */
export function opcionesMaterial(s: SuperficieSala): readonly string[] {
  return s === 'piso' ? OPCIONES.piso : s === 'techo' ? OPCIONES.techo : OPCIONES.muro;
}

export function materialDe(e: EstadoConfigurador, s: SuperficieSala): MaterialMuro | MaterialPiso | MaterialTecho {
  return e[CAMPO_MATERIAL[s]];
}

export function elementoDe(e: EstadoConfigurador, m: MuroSala): ElementoMuro {
  return e[CAMPO_ELEMENTO[m]];
}

/** Cambia el material de una superficie. Un valor que esa superficie no
 * acepta (el ladrillo, sin coeficiente con fuente; el vidrio en el piso)
 * devuelve el mismo estado. */
export function conMaterial(e: EstadoConfigurador, s: SuperficieSala, valor: string): EstadoConfigurador {
  if (!opcionesMaterial(s).includes(valor)) return e;
  return conCambios(e, { [CAMPO_MATERIAL[s]]: valor } as Partial<EstadoConfigurador>);
}

export function conElemento(e: EstadoConfigurador, m: MuroSala, valor: string): EstadoConfigurador {
  if (!(OPCIONES.elemento as readonly string[]).includes(valor)) return e;
  return conCambios(e, { [CAMPO_ELEMENTO[m]]: valor } as Partial<EstadoConfigurador>);
}

/** «Usar este material en todos» (los cuatro muros, como en la maqueta). */
export function materialEnTodosLosMuros(e: EstadoConfigurador, valor: string): EstadoConfigurador {
  if (!(OPCIONES.muro as readonly string[]).includes(valor)) return e;
  const m = valor as MaterialMuro;
  return conCambios(e, { muroFrontal: m, muroPosterior: m, muroIzquierdo: m, muroDerecho: m });
}

/**
 * «Tratar» un rebote (Ver el sonido): un muro pasa a panel acústico, en el
 * material (lo que usa el motor) y en el elemento (lo que se dibuja); el
 * cielo, a panel acústico; el piso, a alfombra. El motor sólo conoce el
 * material de cada superficie entera: el cálculo no distingue un panel
 * puesto sólo en el punto de rebote (se dice en pantalla).
 */
export function tratarSuperficie(e: EstadoConfigurador, s: SuperficieSala): EstadoConfigurador {
  if (s === 'piso') return conMaterial(e, 'piso', 'alfombra');
  if (s === 'techo') return conMaterial(e, 'techo', 'panelAcustico');
  return conElemento(conMaterial(e, s, 'panelAcustico'), s, 'panelAcustico');
}

/** El muro que falta por la zona abierta (`abiertaHacia`): el frontal nunca
 * se abre. */
export function ladoAbierto(e: Pick<EstadoConfigurador, 'abiertaHacia'>): MuroSala | null {
  return e.abiertaHacia === 'atras' ? 'posterior' : e.abiertaHacia === 'izquierda' ? 'izquierdo' : e.abiertaHacia === 'derecha' ? 'derecho' : null;
}

/** Se dibujó un ventanal de muro a muro, pero el cálculo usa otro material:
 * el panel ofrece usar el vidrio también en el cálculo. */
export function pideVidrio(e: EstadoConfigurador, m: MuroSala): boolean {
  const el = elementoDe(e, m);
  return (el === 'ventanalCompleto' || el === 'ventanalConCortina') && materialDe(e, m) !== 'vidrio';
}

/** El lado está abierto en el dibujo, pero el cálculo todavía usa un muro
 * ahí (`abiertaHacia` no entra al motor, ver estado.ts): el panel ofrece
 * usar la abertura (`vacio`) en el cálculo. */
export function pideAbertura(e: EstadoConfigurador, m: MuroSala): boolean {
  return ladoAbierto(e) === m && materialDe(e, m) !== 'vacio';
}

/** Vuelve a la disposición que calcula el motor («Ubicar todo por mí»). */
export function sinPosiciones(e: EstadoConfigurador): EstadoConfigurador {
  return { ...e, posiciones: {} };
}

/**
 * El equipo que se abre solo después de elegir uno (sala3d-especificacion.md,
 * «Buscador único»): primero un obligatorio que falte (sin parlantes y
 * amplificador no hay veredicto); si no falta ninguno, el siguiente opcional
 * vacío DESPUÉS del recién elegido. `null` cuando no queda nada por delante.
 */
export function siguienteTras(e: EstadoConfigurador, elegido: CategoriaEquipo): CategoriaEquipo | null {
  const obligatorio = OBLIGATORIOS.find((k) => e[k] === null);
  if (obligatorio) return obligatorio;
  const desde = ORDEN_EQUIPOS.indexOf(elegido) + 1;
  return ORDEN_EQUIPOS.slice(desde).find((k) => e[k] === null) ?? null;
}

// ---- guardar y leer ----

export function serializarConfigurador(e: EstadoConfigurador): string {
  return JSON.stringify({ v: VERSION, ...e });
}

function deLista<T extends string>(v: unknown, lista: readonly T[], porDefecto: T): T {
  return typeof v === 'string' && (lista as readonly string[]).includes(v) ? (v as T) : porDefecto;
}

function enRango(v: unknown, lim: { min: number; max: number }, porDefecto: number): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= lim.min && v <= lim.max ? v : porDefecto;
}

function punto(v: unknown): Punto | undefined {
  if (typeof v !== 'object' || v === null) return undefined;
  const { x, y } = v as { x?: unknown; y?: unknown };
  return typeof x === 'number' && typeof y === 'number' && Number.isFinite(x) && Number.isFinite(y) ? { x, y } : undefined;
}

/**
 * Lee lo guardado. `existe` dice si un id de equipo sigue disponible
 * (catálogo o registro de esta página): uno que no está queda en `null`.
 */
export function leerConfigurador(texto: string | null, existe: (categoria: CategoriaEquipo, id: string) => boolean): EstadoConfigurador {
  const d = estadoPorDefecto();
  if (!texto) return d;
  let crudo: Record<string, unknown>;
  try {
    const x: unknown = JSON.parse(texto);
    if (typeof x !== 'object' || x === null) return d;
    crudo = x as Record<string, unknown>;
  } catch {
    return d;
  }
  if (crudo.v !== VERSION) return d;

  const equipo = (k: CategoriaEquipo): string | null => {
    const id = crudo[k];
    return typeof id === 'string' && id !== '' && existe(k, id) ? id : null;
  };
  const posicionesCrudas = typeof crudo.posiciones === 'object' && crudo.posiciones !== null ? (crudo.posiciones as Record<string, unknown>) : {};
  const posiciones: EstadoConfigurador['posiciones'] = {};
  for (const objeto of ['parlanteIzq', 'parlanteDer', 'asiento', 'rack', 'mesa'] as const) {
    const p = punto(posicionesCrudas[objeto]);
    if (p) posiciones[objeto] = p;
  }

  return recortarTodas({
    spk: equipo('spk'),
    amp: equipo('amp'),
    dac: equipo('dac'),
    streamer: equipo('streamer'),
    W: enRango(crudo.W, LIMITES.W, d.W),
    L: enRango(crudo.L, LIMITES.L, d.L),
    H: enRango(crudo.H, LIMITES.H, d.H),
    lvl: deLista(crudo.lvl, OPCIONES.lvl, d.lvl),
    genero: deLista(crudo.genero, OPCIONES.genero, d.genero),
    muroFrontal: deLista(crudo.muroFrontal, OPCIONES.muro, d.muroFrontal),
    muroPosterior: deLista(crudo.muroPosterior, OPCIONES.muro, d.muroPosterior),
    muroIzquierdo: deLista(crudo.muroIzquierdo, OPCIONES.muro, d.muroIzquierdo),
    muroDerecho: deLista(crudo.muroDerecho, OPCIONES.muro, d.muroDerecho),
    piso: deLista(crudo.piso, OPCIONES.piso, d.piso),
    techo: deLista(crudo.techo, OPCIONES.techo, d.techo),
    abiertaHacia: deLista(crudo.abiertaHacia, OPCIONES.abiertaHacia, d.abiertaHacia),
    tamanoAperturaM: enRango(crudo.tamanoAperturaM, LIMITES.tamanoAperturaM, d.tamanoAperturaM),
    elementoMuroFrontal: deLista(crudo.elementoMuroFrontal, OPCIONES.elemento, d.elementoMuroFrontal),
    elementoMuroPosterior: deLista(crudo.elementoMuroPosterior, OPCIONES.elemento, d.elementoMuroPosterior),
    elementoMuroIzquierdo: deLista(crudo.elementoMuroIzquierdo, OPCIONES.elemento, d.elementoMuroIzquierdo),
    elementoMuroDerecho: deLista(crudo.elementoMuroDerecho, OPCIONES.elemento, d.elementoMuroDerecho),
    apoyoParlantes: deLista(crudo.apoyoParlantes, OPCIONES.apoyoParlantes, d.apoyoParlantes),
    asiento: deLista(crudo.asiento, OPCIONES.asiento, d.asiento),
    alfombra: typeof crudo.alfombra === 'boolean' ? crudo.alfombra : d.alfombra,
    giroParlantes: deLista(crudo.giroParlantes, OPCIONES.giroParlantes, d.giroParlantes),
    giroParlantesGrados: enRango(crudo.giroParlantesGrados, LIMITES.giroParlantesGrados, d.giroParlantesGrados),
    posiciones,
  });
}
