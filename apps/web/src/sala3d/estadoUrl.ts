/**
 * Handoff por query string para `sala3d.html` — mismo criterio que
 * `ar/estadoUrl.ts` (robusto ante pestaña nueva, inspeccionable, testeable
 * con `node --test` sin DOM), pero decodificación SIEMPRE completa: ante un
 * valor ausente o inválido, cae al valor por defecto de ESE campo en vez de
 * invalidar la página entera — esta página está pensada para abrirse sin
 * parámetros y ver algo razonable (abrirla a mano, compartir un link), a
 * diferencia del traspaso real index.html→ar.html, donde una sala corrupta
 * sí debe avisar en vez de inventar.
 */
import type { Sala, Punto } from '../../../../packages/engine/src/sala.ts';
import type { MaterialMuro, MaterialPiso, MaterialTecho } from '../../../../packages/engine/src/reverberacion.ts';
import type { AbiertaHacia, ElementoMuro, ApoyoParlantes, AsientoTipo } from '../estado.ts';
import { SALA3D_POR_DEFECTO } from '../estado.ts';
import type { FormaParlante, FormaAmplificador, FormaFuente } from '../../../../packages/data/src/forma.ts';
import { FORMA_PARLANTE_POR_DEFECTO, FORMA_AMPLIFICADOR_POR_DEFECTO, FORMA_FUENTE_POR_DEFECTO } from '../../../../packages/data/src/forma.ts';

/** Mismos valores que `estado.ts` (`estado.W/L/H`) — sala nueva, sin tocar nada. */
const SALA_POR_DEFECTO: Sala = { anchoM: 3.2, largoM: 3.2, altoM: 2.4 };
const DIMENSION_MAX_M = 50;

export interface EquipoSala3d<F> {
  presente: boolean;
  forma: F;
}

export interface EstadoSala3d {
  sala: Sala;
  abiertaHacia: AbiertaHacia;
  tamanoAperturaM: number;
  muroFrontal: MaterialMuro;
  muroPosterior: MaterialMuro;
  muroIzquierdo: MaterialMuro;
  muroDerecho: MaterialMuro;
  elementoMuroFrontal: ElementoMuro;
  elementoMuroPosterior: ElementoMuro;
  elementoMuroIzquierdo: ElementoMuro;
  elementoMuroDerecho: ElementoMuro;
  piso: MaterialPiso;
  techo: MaterialTecho;
  apoyoParlantes: ApoyoParlantes;
  asiento: AsientoTipo;
  parlanteIzq: EquipoSala3d<FormaParlante>;
  parlanteDer: EquipoSala3d<FormaParlante>;
  amplificador: EquipoSala3d<FormaAmplificador>;
  streamer: EquipoSala3d<FormaFuente>;
  dac: EquipoSala3d<FormaFuente>;
  /** Posición arrastrada a mano — `undefined` = disposición automática,
   * igual criterio que `ConfiguracionGuardada` en `datos/sistemasGuardados.ts`
   * (mismo concepto, dos lugares porque esta página no comparte memoria con
   * `main.ts`, ver ADR-011; `main.ts` traduce entre los dos al ir y volver —
   * ver `irAMoverEn3d`/el listener de retorno). Para `posicionRack`/
   * `posicionMesa`, `undefined` cae al ancla por defecto de
   * `geometriaSala3d.ts` (no hay "automático" acústico para mobiliario). */
  posicionParlanteIzq?: Punto;
  posicionParlanteDer?: Punto;
  posicionAsiento?: Punto;
  posicionRack?: Punto;
  posicionMesa?: Punto;
}

const MATERIALES_MURO: MaterialMuro[] = ['hormigon', 'vidrio', 'madera', 'yesoCarton', 'panelAcustico', 'vacio'];
const MATERIALES_PISO: MaterialPiso[] = ['hormigon', 'maderaLaminado', 'porcelanato', 'alfombra'];
const MATERIALES_TECHO: MaterialTecho[] = ['hormigon', 'yesoCarton', 'madera'];
const ABIERTA_HACIA: AbiertaHacia[] = ['cerrada', 'atras', 'izquierda', 'derecha'];
const ELEMENTOS_MURO: ElementoMuro[] = ['liso', 'ventana', 'ventanalCompleto', 'ventanalConCortina', 'cortina', 'librero', 'panelAcustico', 'puerta', 'televisorOCuadro'];
const APOYOS_PARLANTES: ApoyoParlantes[] = ['atril', 'mueble'];
const ASIENTOS: AsientoTipo[] = ['sillon', 'sofa'];
const FORMAS_PARLANTE: FormaParlante[] = ['atril', 'columna'];
const FORMAS_AMPLIFICADOR: FormaAmplificador[] = ['tubos', 'estadoSolido'];
const FORMAS_FUENTE: FormaFuente[] = ['ancho', 'compacto'];

function union<T extends string>(p: URLSearchParams, clave: string, valores: readonly T[], porDefecto: T): T {
  const v = p.get(clave);
  return (valores as readonly string[]).includes(v ?? '') ? (v as T) : porDefecto;
}

function numero(p: URLSearchParams, clave: string, porDefecto: number, max: number): number {
  const v = p.get(clave);
  if (v === null) return porDefecto;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 && n <= max ? n : porDefecto;
}

/** Ausente → `presente`; sólo `'0'` cuenta como "no elegido" — así la URL
 * vacía muestra parlante izq/der sin tener que declararlos a mano. */
function presente(p: URLSearchParams, clave: string, porDefecto: boolean): boolean {
  const v = p.get(clave);
  return v === null ? porDefecto : v !== '0';
}

/** `undefined` (disposición automática) si falta CUALQUIERA de las dos
 * claves o no es un número finito — nunca un punto a medias. */
function puntoOpcional(p: URLSearchParams, claveX: string, claveY: string): Punto | undefined {
  const x = p.get(claveX);
  const y = p.get(claveY);
  if (x === null || y === null) return undefined;
  const nx = Number(x);
  const ny = Number(y);
  return Number.isFinite(nx) && Number.isFinite(ny) ? { x: nx, y: ny } : undefined;
}

export function decodificarEstadoSala3d(qs: string): EstadoSala3d {
  const p = new URLSearchParams(qs);
  return {
    sala: {
      anchoM: numero(p, 'W', SALA_POR_DEFECTO.anchoM, DIMENSION_MAX_M),
      largoM: numero(p, 'L', SALA_POR_DEFECTO.largoM, DIMENSION_MAX_M),
      altoM: numero(p, 'H', SALA_POR_DEFECTO.altoM, DIMENSION_MAX_M),
    },
    abiertaHacia: union(p, 'ab', ABIERTA_HACIA, SALA3D_POR_DEFECTO.abiertaHacia),
    tamanoAperturaM: numero(p, 'ap', SALA3D_POR_DEFECTO.tamanoAperturaM, DIMENSION_MAX_M),
    muroFrontal: union(p, 'mf', MATERIALES_MURO, 'yesoCarton'),
    muroPosterior: union(p, 'mp', MATERIALES_MURO, 'yesoCarton'),
    muroIzquierdo: union(p, 'mi', MATERIALES_MURO, 'yesoCarton'),
    muroDerecho: union(p, 'md', MATERIALES_MURO, 'yesoCarton'),
    elementoMuroFrontal: union(p, 'ef', ELEMENTOS_MURO, SALA3D_POR_DEFECTO.elementoMuroFrontal),
    elementoMuroPosterior: union(p, 'ep', ELEMENTOS_MURO, SALA3D_POR_DEFECTO.elementoMuroPosterior),
    elementoMuroIzquierdo: union(p, 'ei', ELEMENTOS_MURO, SALA3D_POR_DEFECTO.elementoMuroIzquierdo),
    elementoMuroDerecho: union(p, 'ed', ELEMENTOS_MURO, SALA3D_POR_DEFECTO.elementoMuroDerecho),
    piso: union(p, 'piso', MATERIALES_PISO, 'alfombra'),
    techo: union(p, 'techo', MATERIALES_TECHO, 'yesoCarton'),
    apoyoParlantes: union(p, 'apoyo', APOYOS_PARLANTES, SALA3D_POR_DEFECTO.apoyoParlantes),
    asiento: union(p, 'asiento', ASIENTOS, SALA3D_POR_DEFECTO.asiento),
    parlanteIzq: { presente: presente(p, 'spk', true), forma: union(p, 'spkForma', FORMAS_PARLANTE, FORMA_PARLANTE_POR_DEFECTO) },
    parlanteDer: { presente: presente(p, 'spk', true), forma: union(p, 'spkForma', FORMAS_PARLANTE, FORMA_PARLANTE_POR_DEFECTO) },
    amplificador: { presente: presente(p, 'amp', true), forma: union(p, 'ampForma', FORMAS_AMPLIFICADOR, FORMA_AMPLIFICADOR_POR_DEFECTO) },
    streamer: { presente: presente(p, 'streamer', false), forma: union(p, 'streamerForma', FORMAS_FUENTE, FORMA_FUENTE_POR_DEFECTO) },
    dac: { presente: presente(p, 'dac', false), forma: union(p, 'dacForma', FORMAS_FUENTE, FORMA_FUENTE_POR_DEFECTO) },
    posicionParlanteIzq: puntoOpcional(p, 'pix', 'piy'),
    posicionParlanteDer: puntoOpcional(p, 'pdx', 'pdy'),
    posicionAsiento: puntoOpcional(p, 'pax', 'pay'),
    posicionRack: puntoOpcional(p, 'rkx', 'rky'),
    posicionMesa: puntoOpcional(p, 'msx', 'msy'),
  };
}

const DECIMALES = 3;

function codificarPresencia(p: URLSearchParams, clave: string, estaPresente: boolean): void {
  p.set(clave, estaPresente ? '1' : '0');
}

/**
 * El inverso de `decodificarEstadoSala3d` — round-trip completo (no sólo
 * las posiciones) para que la URL siga siendo un estado completo y
 * compartible después de arrastrar algo (ver entrada.ts, onSoltar).
 * parlanteIzq/parlanteDer comparten una sola clave de presencia ('spk'),
 * igual que al decodificar: se escribe desde parlanteIzq, que por
 * construcción siempre coincide con parlanteDer.
 */
export function codificarEstadoSala3d(e: EstadoSala3d): string {
  const p = new URLSearchParams();
  p.set('W', e.sala.anchoM.toFixed(DECIMALES));
  p.set('L', e.sala.largoM.toFixed(DECIMALES));
  p.set('H', e.sala.altoM.toFixed(DECIMALES));
  p.set('ab', e.abiertaHacia);
  p.set('ap', e.tamanoAperturaM.toFixed(DECIMALES));
  p.set('mf', e.muroFrontal);
  p.set('mp', e.muroPosterior);
  p.set('mi', e.muroIzquierdo);
  p.set('md', e.muroDerecho);
  p.set('ef', e.elementoMuroFrontal);
  p.set('ep', e.elementoMuroPosterior);
  p.set('ei', e.elementoMuroIzquierdo);
  p.set('ed', e.elementoMuroDerecho);
  p.set('piso', e.piso);
  p.set('techo', e.techo);
  p.set('apoyo', e.apoyoParlantes);
  p.set('asiento', e.asiento);
  codificarPresencia(p, 'spk', e.parlanteIzq.presente);
  p.set('spkForma', e.parlanteIzq.forma);
  codificarPresencia(p, 'amp', e.amplificador.presente);
  p.set('ampForma', e.amplificador.forma);
  codificarPresencia(p, 'streamer', e.streamer.presente);
  p.set('streamerForma', e.streamer.forma);
  codificarPresencia(p, 'dac', e.dac.presente);
  p.set('dacForma', e.dac.forma);
  if (e.posicionParlanteIzq) {
    p.set('pix', e.posicionParlanteIzq.x.toFixed(DECIMALES));
    p.set('piy', e.posicionParlanteIzq.y.toFixed(DECIMALES));
  }
  if (e.posicionParlanteDer) {
    p.set('pdx', e.posicionParlanteDer.x.toFixed(DECIMALES));
    p.set('pdy', e.posicionParlanteDer.y.toFixed(DECIMALES));
  }
  if (e.posicionAsiento) {
    p.set('pax', e.posicionAsiento.x.toFixed(DECIMALES));
    p.set('pay', e.posicionAsiento.y.toFixed(DECIMALES));
  }
  if (e.posicionRack) {
    p.set('rkx', e.posicionRack.x.toFixed(DECIMALES));
    p.set('rky', e.posicionRack.y.toFixed(DECIMALES));
  }
  if (e.posicionMesa) {
    p.set('msx', e.posicionMesa.x.toFixed(DECIMALES));
    p.set('msy', e.posicionMesa.y.toFixed(DECIMALES));
  }
  return p.toString();
}
