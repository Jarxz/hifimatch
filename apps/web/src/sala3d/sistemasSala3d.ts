/**
 * Mis sistemas desde la sala 3D (ADR-019): el estado del configurador ↔ la
 * configuración guardada de siempre (`datos/sistemasGuardados.ts`), en la
 * misma lista que usa la vista simple (`cadena.sistemas`). Puro: sin DOM, sin
 * `three` y sin `localStorage`. Corre con `node --test`.
 *
 * Guardar pasa por `configDesdeEstado` (mismas reglas que la vista simple: sin
 * parlantes o amplificador no se guarda, y un equipo hallado en internet
 * tampoco). Abrir pasa por `estadoDesdeCrudo` (los mismos recortes que al
 * recargar la sala 3D): lo que el sistema no trae queda como en una sala nueva.
 *
 * «Mover en 3D» de la vista simple (ADR-021) pasa por aquí también:
 * `configuradorDesdeVistaSimple` arma el estado de la sala 3D y
 * `posicionesDeConfigurador` lleva lo movido de vuelta a la vista simple.
 */
import type { ConfiguracionGuardada, EstadoGuardable, PosicionGuardada } from '../datos/sistemasGuardados.ts';
import { configDesdeEstado } from '../datos/sistemasGuardados.ts';
import { estadoDesdeCrudo } from './estadoConfigurador.ts';
import type { CategoriaEquipo, EstadoConfigurador, ObjetoMovible } from './estadoConfigurador.ts';

type CampoPosicion = 'posicionParlanteIzq' | 'posicionParlanteDer' | 'posicionAsiento' | 'posicionRack' | 'posicionMesa' | 'posicionSub1' | 'posicionSub2';

/** Dónde guarda cada objeto movido. Sin clave: no se movió (la posición del
 * motor o el lugar inicial del dibujo). */
const CAMPO_POSICION: Record<ObjetoMovible, CampoPosicion> = {
  parlanteIzq: 'posicionParlanteIzq',
  parlanteDer: 'posicionParlanteDer',
  asiento: 'posicionAsiento',
  rack: 'posicionRack',
  mesa: 'posicionMesa',
  sub1: 'posicionSub1',
  sub2: 'posicionSub2',
};
const OBJETOS = Object.keys(CAMPO_POSICION) as ObjetoMovible[];

/**
 * Lo movido en la sala 3D con los nombres de Mis sistemas. El asiento movido
 * equivale al candado abierto de la vista simple: así, al abrir ahí, el
 * asiento queda donde se dejó. No mira los equipos: sirve también para un
 * sistema con un equipo hallado en internet, que no se guarda pero sí pasa a
 * la vista simple (ADR-021).
 */
export function posicionesDeConfigurador(e: Pick<EstadoConfigurador, 'posiciones'>): { candadoAbierto: boolean } & Partial<Record<CampoPosicion, PosicionGuardada>> {
  const r: { candadoAbierto: boolean } & Partial<Record<CampoPosicion, PosicionGuardada>> = { candadoAbierto: e.posiciones.asiento !== undefined };
  for (const objeto of OBJETOS) {
    const p = e.posiciones[objeto];
    if (p) r[CAMPO_POSICION[objeto]] = { x: p.x, y: p.y };
  }
  return r;
}

/** Lo que se guarda en Mis sistemas desde la sala 3D, o por qué no se puede. */
export function configDesdeConfigurador(e: EstadoConfigurador): ReturnType<typeof configDesdeEstado> {
  const { posiciones, ...resto } = e;
  return configDesdeEstado({ ...resto, ...posicionesDeConfigurador({ posiciones }) });
}

/**
 * El estado del configurador para un sistema guardado (desde la sala 3D o
 * desde la vista simple). Como en la vista simple, el asiento guardado vale
 * si está: sólo se guarda con el candado abierto. `existe` dice si un equipo
 * sigue disponible (catálogo o registro de esta página).
 */
export function configuradorDesdeConfig(c: ConfiguracionGuardada, existe: (categoria: CategoriaEquipo, id: string) => boolean): EstadoConfigurador {
  const posiciones: Partial<Record<ObjetoMovible, PosicionGuardada>> = {};
  for (const objeto of OBJETOS) {
    const p = c[CAMPO_POSICION[objeto]];
    if (p) posiciones[objeto] = p;
  }
  return estadoDesdeCrudo({ ...c, posiciones }, existe);
}

/** Lo que la vista simple dice de su sistema al pasar a la sala 3D (ADR-021):
 * lo analizado —sin validar contra el catálogo: puede traer un equipo hallado
 * en internet— y los parlantes y el asiento que muestra su plano (sin clave:
 * la disposición del motor; el asiento, sólo con el candado abierto). */
export type SistemaVistaSimple = Pick<
  EstadoGuardable,
  | 'spk'
  | 'amp'
  | 'dac'
  | 'streamer'
  | 'W'
  | 'L'
  | 'H'
  | 'lvl'
  | 'genero'
  | 'muroFrontal'
  | 'muroPosterior'
  | 'muroIzquierdo'
  | 'muroDerecho'
  | 'piso'
  | 'techo'
  | 'posicionParlanteIzq'
  | 'posicionParlanteDer'
  | 'posicionAsiento'
>;

/**
 * «Mover en 3D» de la vista simple (ADR-021): el estado de la sala 3D para su
 * sistema. Lo que la vista simple muestra (equipos, sala, materiales, nivel,
 * género y dónde están los parlantes y el asiento) viene de ella, y los
 * parlantes y el asiento movidos antes en la sala 3D no se cuelan. Lo que sólo
 * conoce la sala 3D (apertura, lo que cubre cada muro y sus elementos, apoyo,
 * forma, asiento, alfombra, giro, subwoofers, y dónde están el rack, el
 * comedor y los subwoofers) viene de `base`: lo último de la sala 3D o el
 * sistema guardado que se abrió en la vista simple. La vista simple no dibuja
 * el rack ni el comedor y los olvida al volver a analizar: si mandaran ellos,
 * volverían a su lugar inicial sin que la persona lo pidiera. Pasa por los
 * mismos recortes que al recargar: en una sala más chica, nada queda afuera.
 */
export function configuradorDesdeVistaSimple(
  s: SistemaVistaSimple,
  base: EstadoConfigurador,
  existe: (categoria: CategoriaEquipo, id: string) => boolean
): EstadoConfigurador {
  return estadoDesdeCrudo(
    {
      ...base,
      spk: s.spk,
      amp: s.amp,
      dac: s.dac,
      streamer: s.streamer,
      W: s.W,
      L: s.L,
      H: s.H,
      lvl: s.lvl,
      genero: s.genero,
      muroFrontal: s.muroFrontal,
      muroPosterior: s.muroPosterior,
      muroIzquierdo: s.muroIzquierdo,
      muroDerecho: s.muroDerecho,
      piso: s.piso,
      techo: s.techo,
      posiciones: {
        rack: base.posiciones.rack,
        mesa: base.posiciones.mesa,
        sub1: base.posiciones.sub1,
        sub2: base.posiciones.sub2,
        parlanteIzq: s.posicionParlanteIzq,
        parlanteDer: s.posicionParlanteDer,
        asiento: s.posicionAsiento,
      },
    },
    existe
  );
}
