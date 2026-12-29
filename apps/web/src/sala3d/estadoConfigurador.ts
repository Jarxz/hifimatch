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
import type { ElementoEnMuro, TipoElemento, Cubierta } from './elementosMuro.ts';
import {
  CUBIERTAS,
  TIPOS_ELEMENTO,
  MAX_ELEMENTOS,
  esCubierta,
  agregarElemento,
  moverElemento,
  escribirPosicion,
  quitarElemento,
  normalizarElementos,
  desdeElementoAntiguo,
  seSolapan,
  siguienteId,
  esIdElemento,
} from './elementosMuro.ts';
import { MARGEN_RACK_M, MARGEN_MESA_M, MARGEN_SUBWOOFER_M, limitesDeSala, clampEnLimites } from './geometriaSala3d.ts';
import type { CantidadSubwoofers, TamanoSubwoofer, UbicacionSubwoofers, LimitesSala } from './geometriaSala3d.ts';
import type { FormaParlante } from '../../../../packages/data/src/forma.ts';
import { FORMA_PARLANTE_POR_DEFECTO } from '../../../../packages/data/src/forma.ts';

export const CLAVE_CONFIGURADOR = 'cadena.configurador';
const VERSION = 1;

export type CategoriaEquipo = 'spk' | 'amp' | 'dac' | 'streamer';
/** Orden del panel (sala3d-especificacion.md, «Pantalla»). Parlantes y
 * amplificador son obligatorios: sin ellos el motor no tiene veredicto. */
export const ORDEN_EQUIPOS: readonly CategoriaEquipo[] = ['spk', 'amp', 'dac', 'streamer'];
const OBLIGATORIOS: readonly CategoriaEquipo[] = ['spk', 'amp'];

export type ObjetoMovible = 'parlanteIzq' | 'parlanteDer' | 'asiento' | 'rack' | 'mesa' | 'sub1' | 'sub2';
const OBJETOS_MOVIBLES: readonly ObjetoMovible[] = ['parlanteIzq', 'parlanteDer', 'asiento', 'rack', 'mesa', 'sub1', 'sub2'];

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
  /** En la sala 3D, sólo lo que cubre el muro entero (`CUBIERTAS`); lo que
   * se cuelga o se apoya va en `elementos`. La vista simple sigue con un
   * valor por muro (estado.ts). */
  elementoMuroFrontal: ElementoMuro;
  elementoMuroPosterior: ElementoMuro;
  elementoMuroIzquierdo: ElementoMuro;
  elementoMuroDerecho: ElementoMuro;
  /** Ventanas, puertas, paneles, televisor, cuadros y libreros: varios por
   * muro, movibles (`elementosMuro.ts`). Sólo dibujo (ADR-014). */
  elementos: ElementoEnMuro[];
  apoyoParlantes: ApoyoParlantes;
  /** Cómo dibujar los parlantes cuando su ficha no dice si son de estante o
   * de columna (la persona elige). Si la ficha lo dice, manda la ficha
   * (`formaParlanteEfectiva`). Sólo dibujo: el motor no usa la forma. */
  formaParlante: FormaParlante;
  asiento: AsientoTipo;
  /** Alfombra sobre el piso, entre los parlantes y el asiento. De dibujo: el
   * cálculo usa sólo el material del piso (ficha `sala3d`). */
  alfombra: boolean;
  giroParlantes: GiroParlantes;
  /** Sólo con `giroParlantes = 'fijo'`: grados hacia adentro. */
  giroParlantesGrados: number;
  /** Subwoofers: uno o dos, fuera del catálogo y sólo dibujados (el motor
   * todavía no tiene regla de graves). Con dos, dónde van. */
  subwoofers: CantidadSubwoofers;
  tamanoSubwoofer: TamanoSubwoofer;
  ubicacionSubwoofers: UbicacionSubwoofers;
  /** Posición movida a mano. Sin clave: la que calcula el motor (parlantes y
   * asiento) o el lugar inicial de `geometriaSala3d.ts` (rack, mesa y
   * subwoofers). */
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
  formaParlante: ['atril', 'columna'] as readonly FormaParlante[],
  asiento: ['sillon', 'sofa'] as readonly AsientoTipo[],
  giroParlantes: ['asiento', 'fijo'] as readonly GiroParlantes[],
  muro: ['hormigon', 'vidrio', 'madera', 'yesoCarton', 'panelAcustico', 'vacio'] as readonly MaterialMuro[],
  piso: ['hormigon', 'maderaLaminado', 'porcelanato', 'alfombra'] as readonly MaterialPiso[],
  techo: ['hormigon', 'madera', 'yesoCarton', 'panelAcustico'] as readonly MaterialTecho[],
  cubierta: CUBIERTAS,
  tipoElemento: TIPOS_ELEMENTO,
  subwoofers: ['ninguno', 'uno', 'dos'] as readonly CantidadSubwoofers[],
  tamanoSubwoofer: ['chico', 'grande'] as readonly TamanoSubwoofer[],
  ubicacionSubwoofers: ['lados', 'opuestos'] as readonly UbicacionSubwoofers[],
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
 * sobre el piso, como la que ya dibujaba la etapa 1, los parlantes mirando
 * al asiento y sin subwoofer. Mis sistemas los guardará con el corte de la
 * etapa 4. */
const SOLO_CONFIGURADOR = {
  alfombra: true,
  giroParlantes: 'asiento' as GiroParlantes,
  giroParlantesGrados: 0,
  formaParlante: FORMA_PARLANTE_POR_DEFECTO,
  subwoofers: 'ninguno' as CantidadSubwoofers,
  tamanoSubwoofer: 'chico' as TamanoSubwoofer,
  ubicacionSubwoofers: 'lados' as UbicacionSubwoofers,
};

export function estadoPorDefecto(): EstadoConfigurador {
  return { spk: null, amp: null, dac: null, streamer: null, ...SITIO, ...SALA3D_POR_DEFECTO, ...SOLO_CONFIGURADOR, elementos: [], posiciones: {} };
}

/** La forma con que se dibujan los parlantes: la de su ficha si la trae
 * (dato curado, `packages/data/src/forma.ts`); si no, la que eligió la
 * persona en Mi sala; sin parlante elegido, la silueta por defecto. */
export function formaParlanteEfectiva(spk: { forma?: FormaParlante } | null, e: Pick<EstadoConfigurador, 'formaParlante'>): FormaParlante {
  if (!spk) return FORMA_PARLANTE_POR_DEFECTO;
  return spk.forma ?? e.formaParlante;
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
  const margen = objeto === 'rack' ? MARGEN_RACK_M : objeto === 'sub1' || objeto === 'sub2' ? MARGEN_SUBWOOFER_M : undefined;
  return clampPosicionParlante(p, salaDe(e), margen);
}

/** Lo que en modo normal no se mueve: el rack, el comedor y los subwoofers
 * (sala3d-especificacion.md: «Mover libre: cada objeto por separado»). */
function quietoEnModoNormal(objeto: ObjetoMovible): boolean {
  return objeto === 'rack' || objeto === 'mesa' || objeto === 'sub1' || objeto === 'sub2';
}

function recortarTodas(e: EstadoConfigurador): EstadoConfigurador {
  const posiciones: EstadoConfigurador['posiciones'] = {};
  for (const [objeto, p] of Object.entries(e.posiciones) as [ObjetoMovible, Punto][]) {
    posiciones[objeto] = recortarPosicion(e, objeto, p);
  }
  return { ...e, posiciones, elementos: normalizarElementos(e.elementos, salaDe(e), limitesDe(e)) };
}

/** Los límites de la sala ya alargados por la zona abierta (los del dibujo). */
export function limitesDe(e: Pick<EstadoConfigurador, 'W' | 'L' | 'H' | 'abiertaHacia' | 'tamanoAperturaM'>): LimitesSala {
  return limitesDeSala(salaDe(e), e.abiertaHacia, e.tamanoAperturaM);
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
 * profundidad, sobre el eje; el rack, la mesa y los subwoofers no se mueven
 * (devuelve el mismo estado). Con `libre`, cada objeto por separado. Siempre
 * recortado antes de guardar (ficha `sala3d`: recortar en el origen, no sólo
 * al dibujar).
 */
export function moverObjeto(e: EstadoConfigurador, objeto: ObjetoMovible, p: Punto, libre: boolean): EstadoConfigurador {
  if (!libre && quietoEnModoNormal(objeto)) return e;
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
 * espejo, el asiento fuera del eje, o el rack, la mesa o un subwoofer
 * movidos. Así, al recargar, la página vuelve en el mismo modo y el primer
 * arrastre no reacomoda nada por sorpresa. */
export function requiereMoverLibre(e: EstadoConfigurador): boolean {
  const { parlanteIzq, parlanteDer, asiento } = e.posiciones;
  if (OBJETOS_MOVIBLES.some((o) => quietoEnModoNormal(o) && e.posiciones[o] !== undefined)) return true;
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

const CAMPO_CUBIERTA = {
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

/** Lo que cubre ese muro entero. Un valor de un elemento suelto (sólo en un
 * estado armado a mano, sin pasar por `leerConfigurador`) cuenta como liso. */
export function cubiertaDe(e: EstadoConfigurador, m: MuroSala): Cubierta {
  const valor = e[CAMPO_CUBIERTA[m]];
  return esCubierta(valor) ? valor : 'liso';
}

/** Cambia el material de una superficie. Un valor que esa superficie no
 * acepta (el ladrillo, sin coeficiente con fuente; el vidrio en el piso)
 * devuelve el mismo estado. */
export function conMaterial(e: EstadoConfigurador, s: SuperficieSala, valor: string): EstadoConfigurador {
  if (!opcionesMaterial(s).includes(valor)) return e;
  return conCambios(e, { [CAMPO_MATERIAL[s]]: valor } as Partial<EstadoConfigurador>);
}

export function conCubierta(e: EstadoConfigurador, m: MuroSala, valor: string): EstadoConfigurador {
  if (!esCubierta(valor)) return e;
  return conCambios(e, { [CAMPO_CUBIERTA[m]]: valor } as Partial<EstadoConfigurador>);
}

// ---- lo que se cuelga o se apoya en los muros (`elementosMuro.ts`) ----

export function elementosDe(e: Pick<EstadoConfigurador, 'elementos'>, m: MuroSala): ElementoEnMuro[] {
  return e.elementos.filter((x) => x.muro === m);
}

/** Agrega uno a ese muro; el nuevo es `id`. Null si no cabe. */
export function conElementoAgregado(e: EstadoConfigurador, m: MuroSala, tipo: string): { e: EstadoConfigurador; id: string } | null {
  if (!(TIPOS_ELEMENTO as readonly string[]).includes(tipo)) return null;
  const lista = agregarElemento(e.elementos, m, tipo as TipoElemento, salaDe(e), limitesDe(e));
  if (!lista) return null;
  return { e: { ...e, elementos: lista }, id: lista[lista.length - 1]!.id };
}

/** El arrastre de un elemento por su muro (`posM`/`alturaM` en el marco de la sala). */
export function conElementoMovido(e: EstadoConfigurador, id: string, posM: number, alturaM: number): EstadoConfigurador {
  const lista = moverElemento(e.elementos, id, posM, alturaM, salaDe(e), limitesDe(e));
  return lista === e.elementos ? e : { ...e, elementos: lista };
}

function inicioDelMuro(e: EstadoConfigurador, m: MuroSala): number {
  const lim = limitesDe(e);
  return m === 'frontal' || m === 'posterior' ? lim.x0 : lim.y0;
}

/**
 * Lo que muestra el panel: la distancia del centro del elemento al muro
 * izquierdo (en los laterales, al de los parlantes) y la altura de su centro.
 * Mismo marco que Medidas (`medidas.ts`): con la zona abierta, desde su fin.
 */
export function medidaElemento(e: EstadoConfigurador, id: string): { desdeM: number; alturaM: number } | null {
  const el = e.elementos.find((x) => x.id === id);
  if (!el) return null;
  return { desdeM: Math.round((el.posM - inicioDelMuro(e, el.muro)) * 1000) / 1000, alturaM: el.alturaM };
}

/** Escribir una medida (`medidaElemento`): mueve el elemento, sin montarlo sobre otro. */
export function conMedidaElemento(e: EstadoConfigurador, id: string, eje: 'desde' | 'altura', valorM: number): EstadoConfigurador {
  const el = e.elementos.find((x) => x.id === id);
  if (!el) return e;
  const lista =
    eje === 'desde'
      ? escribirPosicion(e.elementos, id, 'pos', valorM + inicioDelMuro(e, el.muro), salaDe(e), limitesDe(e))
      : escribirPosicion(e.elementos, id, 'alt', valorM, salaDe(e), limitesDe(e));
  return lista === e.elementos ? e : { ...e, elementos: lista };
}

export function sinElemento(e: EstadoConfigurador, id: string): EstadoConfigurador {
  const lista = quitarElemento(e.elementos, id);
  return lista === e.elementos ? e : { ...e, elementos: lista };
}

/** Los paneles de «Tratar»: donde se dibujaban antes (`desdeElementoAntiguo`), sólo los que no se montan sobre algo. */
function conPanelesDeTratamiento(e: EstadoConfigurador, m: MuroSala): EstadoConfigurador {
  const sala = salaDe(e);
  let lista = e.elementos;
  for (const p of desdeElementoAntiguo('panelAcustico', m, sala).elementos) {
    if (lista.length >= MAX_ELEMENTOS) break;
    const candidato: ElementoEnMuro = { id: siguienteId(lista), muro: m, ...p };
    if (!lista.some((o) => seSolapan(o, candidato, sala.altoM))) lista = [...lista, candidato];
  }
  return lista === e.elementos ? e : { ...e, elementos: normalizarElementos(lista, sala, limitesDe(e)) };
}

/** «Usar este material en todos» (los cuatro muros, como en la maqueta). */
export function materialEnTodosLosMuros(e: EstadoConfigurador, valor: string): EstadoConfigurador {
  if (!(OPCIONES.muro as readonly string[]).includes(valor)) return e;
  const m = valor as MaterialMuro;
  return conCambios(e, { muroFrontal: m, muroPosterior: m, muroIzquierdo: m, muroDerecho: m });
}

/**
 * «Tratar» un rebote (Ver el sonido): un muro pasa a panel acústico, en el
 * material (lo que usa el motor) y en el dibujo (sale lo que lo cubría y se
 * cuelgan paneles donde hay lugar; lo que ya estaba queda); el
 * cielo, a panel acústico; el piso, a alfombra. El motor sólo conoce el
 * material de cada superficie entera: el cálculo no distingue un panel
 * puesto sólo en el punto de rebote (se dice en pantalla).
 */
export function tratarSuperficie(e: EstadoConfigurador, s: SuperficieSala): EstadoConfigurador {
  if (s === 'piso') return conMaterial(e, 'piso', 'alfombra');
  if (s === 'techo') return conMaterial(e, 'techo', 'panelAcustico');
  return conPanelesDeTratamiento(conCubierta(conMaterial(e, s, 'panelAcustico'), s, 'liso'), s);
}

/** El muro que falta por la zona abierta (`abiertaHacia`): el frontal nunca
 * se abre. */
export function ladoAbierto(e: Pick<EstadoConfigurador, 'abiertaHacia'>): MuroSala | null {
  return e.abiertaHacia === 'atras' ? 'posterior' : e.abiertaHacia === 'izquierda' ? 'izquierdo' : e.abiertaHacia === 'derecha' ? 'derecho' : null;
}

/** Se dibujó un ventanal de muro a muro, pero el cálculo usa otro material:
 * el panel ofrece usar el vidrio también en el cálculo. */
export function pideVidrio(e: EstadoConfigurador, m: MuroSala): boolean {
  const c = cubiertaDe(e, m);
  return (c === 'ventanalCompleto' || c === 'ventanalConCortina') && materialDe(e, m) !== 'vidrio';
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

// ---- subwoofers ----

export type CampoSubwoofer = 'subwoofers' | 'tamanoSubwoofer' | 'ubicacionSubwoofers';

/**
 * Cambia la cantidad, el tamaño o la ubicación de los subwoofers. Con uno o
 * ninguno, el segundo olvida dónde estaba (si vuelve, entra en su lugar
 * inicial, como en la maqueta); elegir una ubicación vuelve a poner los dos
 * en ella. Un valor desconocido devuelve el mismo estado.
 */
export function conSubwoofers(e: EstadoConfigurador, campo: CampoSubwoofer, valor: string): EstadoConfigurador {
  if (!(OPCIONES[campo] as readonly string[]).includes(valor)) return e;
  const posiciones = { ...e.posiciones };
  if (campo === 'subwoofers' && valor !== 'dos') delete posiciones.sub2;
  if (campo === 'ubicacionSubwoofers') {
    delete posiciones.sub1;
    delete posiciones.sub2;
  }
  return conCambios({ ...e, posiciones }, { [campo]: valor } as Partial<EstadoConfigurador>);
}

type SlotSubwoofer = 'sub1' | 'sub2';

function subwoofersPresentes(e: Pick<EstadoConfigurador, 'subwoofers'>): SlotSubwoofer[] {
  return e.subwoofers === 'dos' ? ['sub1', 'sub2'] : e.subwoofers === 'uno' ? ['sub1'] : [];
}

/** Qué subwoofer cae y cuál sale entre dos estados («Cómo entran los
 * equipos»): otra cantidad suma o quita; otro tamaño reemplaza los que hay. */
export function subwoofersQueCambian(antes: EstadoConfigurador, despues: EstadoConfigurador): { entran: SlotSubwoofer[]; salen: SlotSubwoofer[] } {
  const a = subwoofersPresentes(antes);
  const d = subwoofersPresentes(despues);
  if (antes.tamanoSubwoofer !== despues.tamanoSubwoofer) return { entran: d, salen: a };
  return { entran: d.filter((s) => !a.includes(s)), salen: a.filter((s) => !d.includes(s)) };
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

/** Los valores de un muro antes de los elementos movibles (un solo valor por muro). */
const ELEMENTOS_ANTIGUOS: readonly ElementoMuro[] = ['liso', 'ventana', 'ventanalCompleto', 'ventanalConCortina', 'cortina', 'librero', 'panelAcustico', 'puerta', 'televisorOCuadro'];

/**
 * Lo de los muros. Sin `elementos` (guardado antes de que se pudieran poner
 * varios), cada valor viejo pasa a cubierta o a elementos en el lugar donde
 * se dibujaba. Con `elementos`, cada uno se revalida y uno roto se descarta;
 * un id repetido, también.
 */
function leerMuros(crudo: Record<string, unknown>, sala: Sala): { cubiertas: Record<MuroSala, ElementoMuro>; elementos: ElementoEnMuro[] } {
  const cubiertas = {} as Record<MuroSala, ElementoMuro>;
  const elementos: ElementoEnMuro[] = [];
  if (!Array.isArray(crudo.elementos)) {
    for (const m of MUROS) {
      const r = desdeElementoAntiguo(deLista(crudo[CAMPO_CUBIERTA[m]], ELEMENTOS_ANTIGUOS, 'liso'), m, sala);
      cubiertas[m] = r.cubierta;
      for (const p of r.elementos) if (elementos.length < MAX_ELEMENTOS) elementos.push({ id: siguienteId(elementos), muro: m, ...p });
    }
    return { cubiertas, elementos };
  }
  for (const m of MUROS) cubiertas[m] = deLista(crudo[CAMPO_CUBIERTA[m]], CUBIERTAS, 'liso');
  const vistos = new Set<string>();
  for (const x of crudo.elementos as unknown[]) {
    if (elementos.length >= MAX_ELEMENTOS) break;
    if (typeof x !== 'object' || x === null) continue;
    const { id, muro, tipo, posM, alturaM } = x as Record<string, unknown>;
    if (!esIdElemento(id) || vistos.has(id)) continue;
    if (typeof muro !== 'string' || !(MUROS as readonly string[]).includes(muro)) continue;
    if (typeof tipo !== 'string' || !(TIPOS_ELEMENTO as readonly string[]).includes(tipo)) continue;
    if (typeof posM !== 'number' || !Number.isFinite(posM) || typeof alturaM !== 'number' || !Number.isFinite(alturaM)) continue;
    vistos.add(id);
    elementos.push({ id, muro: muro as MuroSala, tipo: tipo as TipoElemento, posM, alturaM });
  }
  return { cubiertas, elementos };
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
  return estadoDesdeCrudo(crudo, existe);
}

/**
 * Revalida campo por campo un objeto con los nombres de `EstadoConfigurador`:
 * lo que falta o no vale vuelve a lo de una sala nueva, sin descartar el
 * resto. Sin `elementos`, los `elementoMuro*` de antes se convierten
 * (`leerMuros`). Lo usan la recarga (`leerConfigurador`) y Mis sistemas al
 * abrir un sistema en 3D (`sistemasSala3d.ts`): las dos pasan por los mismos
 * recortes.
 */
export function estadoDesdeCrudo(crudo: Record<string, unknown>, existe: (categoria: CategoriaEquipo, id: string) => boolean): EstadoConfigurador {
  const d = estadoPorDefecto();
  const equipo = (k: CategoriaEquipo): string | null => {
    const id = crudo[k];
    return typeof id === 'string' && id !== '' && existe(k, id) ? id : null;
  };
  const posicionesCrudas = typeof crudo.posiciones === 'object' && crudo.posiciones !== null ? (crudo.posiciones as Record<string, unknown>) : {};
  const posiciones: EstadoConfigurador['posiciones'] = {};
  for (const objeto of OBJETOS_MOVIBLES) {
    const p = punto(posicionesCrudas[objeto]);
    if (p) posiciones[objeto] = p;
  }

  const W = enRango(crudo.W, LIMITES.W, d.W);
  const L = enRango(crudo.L, LIMITES.L, d.L);
  const H = enRango(crudo.H, LIMITES.H, d.H);
  const muros = leerMuros(crudo, { anchoM: W, largoM: L, altoM: H });

  return recortarTodas({
    spk: equipo('spk'),
    amp: equipo('amp'),
    dac: equipo('dac'),
    streamer: equipo('streamer'),
    W,
    L,
    H,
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
    elementoMuroFrontal: muros.cubiertas.frontal,
    elementoMuroPosterior: muros.cubiertas.posterior,
    elementoMuroIzquierdo: muros.cubiertas.izquierdo,
    elementoMuroDerecho: muros.cubiertas.derecho,
    elementos: muros.elementos,
    apoyoParlantes: deLista(crudo.apoyoParlantes, OPCIONES.apoyoParlantes, d.apoyoParlantes),
    formaParlante: deLista(crudo.formaParlante, OPCIONES.formaParlante, d.formaParlante),
    asiento: deLista(crudo.asiento, OPCIONES.asiento, d.asiento),
    alfombra: typeof crudo.alfombra === 'boolean' ? crudo.alfombra : d.alfombra,
    giroParlantes: deLista(crudo.giroParlantes, OPCIONES.giroParlantes, d.giroParlantes),
    giroParlantesGrados: enRango(crudo.giroParlantesGrados, LIMITES.giroParlantesGrados, d.giroParlantesGrados),
    subwoofers: deLista(crudo.subwoofers, OPCIONES.subwoofers, d.subwoofers),
    tamanoSubwoofer: deLista(crudo.tamanoSubwoofer, OPCIONES.tamanoSubwoofer, d.tamanoSubwoofer),
    ubicacionSubwoofers: deLista(crudo.ubicacionSubwoofers, OPCIONES.ubicacionSubwoofers, d.ubicacionSubwoofers),
    posiciones,
  });
}
