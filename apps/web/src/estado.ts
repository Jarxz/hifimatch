/** El `st` del prototipo, tipado. Estado mutable de la pantalla de configuración. */
import type { MaterialMuro, MaterialPiso, MaterialTecho } from '../../../packages/engine/src/reverberacion.ts';
import type { Genero } from '../../../packages/engine/src/genero.ts';
import type { Vista } from './vista/plano.ts';

export type NivelUI = 'mod' | 'alto' | 'ref';

/** Hacia dónde se abre la sala — y con qué tamaño, en `tamanoAperturaM` — para
 * la sala en 3D (sala3d-especificacion.md, Etapa 1). Puramente espacial: no
 * cambia ninguna regla del motor (la reverberación sigue viendo sólo los 4
 * muros + piso + techo declarados, como hoy). */
export type AbiertaHacia = 'cerrada' | 'atras' | 'izquierda' | 'derecha';

/** Qué hay dibujado sobre un muro, para la sala en 3D — PURAMENTE VISUAL:
 * a diferencia de `MaterialMuro` (motor, reverberacion.ts), `elemento` no
 * mueve ningún cálculo. Una ventana no baja la reverberación a menos que el
 * material acústico del muro (el selector que ya existe) también se declare
 * `vidrio` — son dos elecciones independientes a propósito, porque vincular
 * "ventanal" a un coeficiente de absorción real necesitaría una fuente para
 * ESE elemento (cortina, librero) que hoy no existe (ver CLAUDE.md, "Datos,
 * nunca suposiciones"). */
export type ElementoMuro = 'liso' | 'ventana' | 'ventanalCompleto' | 'ventanalConCortina' | 'cortina' | 'librero' | 'panelAcustico' | 'puerta' | 'televisorOCuadro';

/** Dónde se apoyan los parlantes — puramente visual (altura de dibujo). El
 * motor sigue asumiendo la misma altura de oído/parlante para todos
 * (ALTURA_ESCUCHA_M, sala.ts): este campo no la cambia. */
export type ApoyoParlantes = 'atril' | 'mueble';

export type AsientoTipo = 'sillon' | 'sofa';

export interface Estado {
  spk: string | null; // id del ParlanteCat elegido
  amp: string | null; // id del AmplificadorCat elegido
  streamer: string | null; // id del FuenteCat (streamer) elegido, opcional
  dac: string | null; // id del FuenteCat (dac) elegido, opcional — independiente del streamer, pueden coexistir
  W: number; // ancho de sala, m
  L: number; // largo de sala, m
  H: number; // alto de sala, m
  lvl: NivelUI;
  muroFrontal: MaterialMuro; // material del muro frontal (parlantes), para reverberacion.ts y el plano isométrico
  muroPosterior: MaterialMuro; // material del muro trasero (detrás de la escucha)
  muroIzquierdo: MaterialMuro; // material del muro lateral izquierdo
  muroDerecho: MaterialMuro; // material del muro lateral derecho
  piso: MaterialPiso; // material del piso, para reverberacion.ts
  techo: MaterialTecho; // material del cielo, para reverberacion.ts
  genero: Genero; // género musical, para el crest factor informativo de genero.ts
  vistaPlano: Vista; // ángulo de cámara del plano isométrico — sólo re-dibuja, no recalcula nada
  /** Candado del punto de escucha (plano, vista Superior): cerrado (default)
   * = el asiento se deriva de la posición de los parlantes, como siempre;
   * abierto = el asiento se arrastra de forma independiente
   * (calcularDisposicionAsientoManual, ver sala.ts). Parte de la
   * configuración del análisis — viaja en cada SnapshotAnalisis (main.ts)
   * para que el comparador pueda avisar si original/modificado difieren. */
  candadoAbierto: boolean;

  // --- Sala en 3D (sala3d-especificacion.md, Etapa 1) — todo lo de acá para
  // abajo es nuevo y puramente de disposición/aspecto: ninguno de estos
  // campos entra al motor. ---
  abiertaHacia: AbiertaHacia;
  /** Tamaño (m) de la zona abierta (ej. el comedor) — sin efecto si
   * abiertaHacia es 'cerrada'. */
  tamanoAperturaM: number;
  elementoMuroFrontal: ElementoMuro;
  elementoMuroPosterior: ElementoMuro;
  elementoMuroIzquierdo: ElementoMuro;
  elementoMuroDerecho: ElementoMuro;
  apoyoParlantes: ApoyoParlantes;
  asiento: AsientoTipo;
}

/** Valores por defecto de los campos de la sala en 3D — aparte, para que
 * `datos/sistemasGuardados.ts` pueda rellenarlos al migrar un sistema
 * guardado antes de que existieran (ver VERSION_ALMACEN ahí), sin duplicar
 * los literales ni importar el `estado` mutable de abajo. */
export const SALA3D_POR_DEFECTO: Pick<Estado, 'abiertaHacia' | 'tamanoAperturaM' | 'elementoMuroFrontal' | 'elementoMuroPosterior' | 'elementoMuroIzquierdo' | 'elementoMuroDerecho' | 'apoyoParlantes' | 'asiento'> = {
  abiertaHacia: 'cerrada',
  tamanoAperturaM: 3.5,
  elementoMuroFrontal: 'liso',
  elementoMuroPosterior: 'liso',
  elementoMuroIzquierdo: 'liso',
  elementoMuroDerecho: 'liso',
  apoyoParlantes: 'atril',
  asiento: 'sillon',
};

export const estado: Estado = {
  spk: null,
  amp: null,
  streamer: null,
  dac: null,
  W: 3.2,
  L: 3.2,
  H: 2.4,
  lvl: 'mod',
  muroFrontal: 'yesoCarton',
  muroPosterior: 'yesoCarton',
  muroIzquierdo: 'yesoCarton',
  muroDerecho: 'yesoCarton',
  piso: 'alfombra',
  techo: 'yesoCarton',
  genero: 'jazzvocal',
  vistaPlano: 'isometrica',
  candadoAbierto: false,

  ...SALA3D_POR_DEFECTO,
};
