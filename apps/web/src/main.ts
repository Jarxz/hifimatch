import './estilos.css';
import { inject as inicializarVercelAnalytics } from '@vercel/analytics';
import { CATALOGO } from '../../../packages/data/src/catalogo.ts';
import { calcularDisposicion, calcularDisposicionManual, calcularDisposicionAsientoManual } from '../../../packages/engine/src/sala.ts';
import type { Sala, DisposicionSala, Punto } from '../../../packages/engine/src/sala.ts';
import { evaluarPotencia, PICO_OBJETIVO_DB } from '../../../packages/engine/src/potencia.ts';
import { evaluarCarga } from '../../../packages/engine/src/carga.ts';
import { evaluarAmortiguamiento } from '../../../packages/engine/src/amortiguamiento.ts';
import { evaluarPuenteImpedancias, evaluarRecorridoVolumen } from '../../../packages/engine/src/ganancia.ts';
import type { ResultadoPuenteImpedancias, ResultadoRecorridoVolumen } from '../../../packages/engine/src/ganancia.ts';
import { evaluarModos, evaluarModos3D, evaluarNuloEscucha, evaluarAcoplamientoModal, techoModosDesdeSchroeder } from '../../../packages/engine/src/modos.ts';
import { evaluarReverberacion, ABSORCION_MURO_BANDAS, ABSORCION_PISO_BANDAS, ABSORCION_TECHO_BANDAS } from '../../../packages/engine/src/reverberacion.ts';
import type { MaterialMuro, MaterialPiso, MaterialTecho, Materiales } from '../../../packages/engine/src/reverberacion.ts';
import { frecuenciaModoAxialHz } from '../../../packages/engine/src/unidades.ts';
import { evaluarFiltroPeine, evaluarAsimetria, evaluarAnguloEscucha } from '../../../packages/engine/src/colocacion.ts';
import type { Genero } from '../../../packages/engine/src/genero.ts';
import { CREST_FACTOR_DB } from '../../../packages/engine/src/genero.ts';
import { calcularVeredicto } from '../../../packages/engine/src/veredicto.ts';
import { peorConfianza } from '../../../packages/engine/src/tipos.ts';
import type { NivelEscucha } from '../../../packages/engine/src/potencia.ts';
import type { Idioma } from '../../../packages/data/src/idioma.ts';
import { validarContacto } from '../../../packages/contact/src/contacto.ts';
import type { EntradaContacto } from '../../../packages/contact/src/contacto.ts';
import { validarMensaje } from '../../../packages/mensajes/src/mensajes.ts';
import type { EntradaMensaje, MensajePublico } from '../../../packages/mensajes/src/mensajes.ts';
import { construirFuenteWeb } from '../../../packages/buscador/src/buscador.ts';
import type { CategoriaBusqueda } from '../../../packages/buscador/src/buscador.ts';
import type { ParlanteCat, AmplificadorCat, FuenteCat } from '../../../packages/data/src/tipos-catalogo.ts';

import { estado } from './estado.ts';
import type { NivelUI } from './estado.ts';
import { ir } from './vista/pantallas.ts';
import type { Pantalla } from './vista/pantallas.ts';
import { iniciarPasos } from './vista/pasos.ts';
import type { ControlPasos } from './vista/pasos.ts';
import { iniciarPestanas } from './vista/pestanas.ts';
import type { ControlPestanas } from './vista/pestanas.ts';
import { modeloBandaResultado, primerModoAxialHz } from './vista/resumenResultado.ts';
import { modeloDatosYFuentes } from './vista/datosYFuentes.ts';
import {
  configDesdeEstado,
  leerSistemas,
  guardarSistema,
  eliminarSistema,
  CLAVE_ALMACEN,
} from './datos/sistemasGuardados.ts';
import type { AlmacenLike, ConfiguracionGuardada, SistemaGuardado } from './datos/sistemasGuardados.ts';
import { modeloTarjetaSistema, nombreSugerido, cuerpoGuardarHtml, cuerpoGuardadoHtml, cuerpoEliminarHtml, cuerpoErrorHtml } from './vista/sistemas.ts';
import { filasResumenConfig, requeridosCompletos } from './vista/resumenConfig.ts';
import { LIMITES_DIMENSION_M, validarDimension } from './vista/dimensiones.ts';
import type { DimensionSala } from './vista/dimensiones.ts';
import type { DatosResumenConfig } from './vista/resumenConfig.ts';
import { infoHtmlParlante, infoHtmlAmplificador, infoHtmlFuente } from './vista/selectores.ts';
import { buscarLocal, separarMarcaModelo } from './datos/buscadorLocal.ts';
import type { CategoriaLocal } from './datos/buscadorLocal.ts';
import { registrarEquipo, buscarEnRegistro } from './datos/registroEquipos.ts';
import { modeloListaResultados, modeloEstadoBusqueda, modeloPanelManual, modeloSinCoincidenciasLocales } from './vista/resultadosBusqueda.ts';
import { listaMensajesHtml, estadoCargandoMensajesHtml, estadoErrorMensajesHtml, estadoFileProtocolMensajesHtml } from './vista/mensajes.ts';
import { construirEscala } from './vista/medidor.ts';
import { construirPlanoSvg } from './vista/plano.ts';
import type { MurosVista, Vista } from './vista/plano.ts';
import { codificarEstadoSala3d } from './sala3d/estadoUrl.ts';
import type { EstadoSala3d } from './sala3d/estadoUrl.ts';
import { CLAVE_RETORNO_SALA3D, leerRetornoSala3d, recortarRetornoSala3d } from './sala3d/retorno.ts';
import type { RetornoSala3d } from './sala3d/retorno.ts';
import { formaDeParlante, formaDeAmplificador, formaDeFuente, FORMA_FUENTE_POR_DEFECTO } from '../../../packages/data/src/forma.ts';
import { construirCurvasModalesSvg } from './vista/curvamodal.ts';
import { construirGraficoModosSvg } from './vista/graficoModos.ts';
import {
  modeloPotencia,
  modeloCarga,
  modeloAmortiguamiento,
  modeloPuente,
  modeloRecorrido,
  modeloModos,
  modeloModos3D,
  modeloFiltroPeine,
  modeloTrianguloEscucha,
  modeloReverberacion,
  modeloUbicacionParlantes,
  modeloResumenFinal,
  modeloNotaSinDatos,
  modeloVeredicto,
  modeloRecomendacionesTop,
  modeloDocumento,
} from './vista/resultado.ts';
import type { ComponenteResumen } from './vista/resultado.ts';
import {
  pintarCadena,
  pintarSala,
  pintarPotencia,
  pintarCarga,
  pintarAmortiguamiento,
  pintarGanancia,
  pintarPlano,
  pintarModos,
  pintarModos3D,
  pintarFiltroPeine,
  pintarTrianguloEscucha,
  pintarCurvasModales,
  pintarReverberacion,
  pintarVeredicto,
  pintarRecomendacionesTop,
  pintarNotaSinDatos,
  pintarBandaResultado,
  pintarDatosYFuentes,
  pintarGraficoModos,
  pintarSistemas,
  pintarDocumento,
  pintarMatchDelMes,
} from './vista/pintar.ts';
import { elegirMatchDelMes } from './datos/matchDelMes.ts';
import { modeloMatchDelMes } from './vista/matchDelMes.ts';
import { parlanteDelCatalogo, amplificadorDelCatalogo, fuenteDelCatalogo } from './datos/adaptadores.ts';
import { especParlante, especAmplificador, especFuente } from './datos/etiquetas.ts';
import { num, numConSigno } from './formato/numeros.ts';
import { idiomaInicial, guardarIdioma, aplicarCromoEstatico, textosDe } from './idioma/idioma.ts';
import { codificarEstadoAr } from './ar/estadoUrl.ts';
import type { EstadoAr } from './ar/estadoUrl.ts';

const NIVEL_MOTOR: Record<NivelUI, NivelEscucha> = { mod: 'moderado', alto: 'alto', ref: 'referencia' };

let idiomaActual: Idioma = idiomaInicial();

/**
 * Parte del análisis que NO depende de la posición de los parlantes —
 * carga, puente/recorrido de ganancia, modos y reverberación sólo miran la
 * sala y el equipo elegido, nunca la disposición (confirmado leyendo
 * potencia.ts/modos.ts/reverberacion.ts: sólo evaluarPotencia recibe una
 * distancia). Se calcula una sola vez por "Analizar" y viven acá, en vez
 * de duplicarse entre la pestaña "Análisis original" y "Modificado".
 */
interface UltimoAnalisis {
  sala: Sala;
  spk: ReturnType<typeof buscarParlante>;
  amp: ReturnType<typeof buscarAmplificador>;
  parlanteM: ReturnType<typeof parlanteDelCatalogo>;
  ampM: ReturnType<typeof amplificadorDelCatalogo>;
  streamer: ReturnType<typeof buscarFuente> | null;
  dac: ReturnType<typeof buscarFuente> | null;
  resCarga: ReturnType<typeof evaluarCarga>;
  mCarga: ReturnType<typeof modeloCarga>;
  resAmortiguamiento: ReturnType<typeof evaluarAmortiguamiento>;
  mAmortiguamiento: ReturnType<typeof modeloAmortiguamiento>;
  resPuenteStreamer: ResultadoPuenteImpedancias | null;
  mPuenteStreamer: ReturnType<typeof modeloPuente> | null;
  resRecorridoStreamer: ResultadoRecorridoVolumen | null;
  mRecorridoStreamer: ReturnType<typeof modeloRecorrido> | null;
  resPuenteDac: ResultadoPuenteImpedancias | null;
  mPuenteDac: ReturnType<typeof modeloPuente> | null;
  resRecorridoDac: ResultadoRecorridoVolumen | null;
  mRecorridoDac: ReturnType<typeof modeloRecorrido> | null;
  resModos: ReturnType<typeof evaluarModos>;
  resReverb: ReturnType<typeof evaluarReverberacion>;
  mReverb: ReturnType<typeof modeloReverberacion>;
  materiales: Materiales;
  murosVista: MurosVista;
  nivelTexto: string;
  picoObjetivo: number;
}

/** Parte del análisis que sí depende de la posición de los parlantes —
 * una por pestaña ("Análisis original" / "Modificado"). */
interface SnapshotAnalisis {
  disposicion: DisposicionSala;
  resPot: ReturnType<typeof evaluarPotencia>;
  mPot: ReturnType<typeof modeloPotencia>;
  /** Depende de `disposicion.puntoDulce.y` (cruce geometría↔modo, ver
   * modos.ts) — a diferencia de `resModos`, que sólo mira dimensiones. */
  resNuloEscucha: ReturnType<typeof evaluarNuloEscucha>;
  /** Acoplamiento modal del PARLANTE (peor de los dos canales, ver
   * `construirSnapshot`) — misma dependencia de disposición que resNuloEscucha. */
  resAcoplamiento: ReturnType<typeof evaluarAcoplamientoModal>;
  mModos: ReturnType<typeof modeloModos>;
  mFiltroPeine: ReturnType<typeof modeloFiltroPeine>;
  mTriangulo: ReturnType<typeof modeloTrianguloEscucha>;
  veredicto: ReturnType<typeof calcularVeredicto>;
  mVeredicto: ReturnType<typeof modeloVeredicto>;
  componentesResumen: ComponenteResumen[];
  /** Candado del punto de escucha con el que se calculó ESTE snapshot — ver
   * estado.ts. "Análisis original" siempre es `false` (nunca pasa por el
   * candado); "Modificado" refleja el estado real al momento de
   * "Recalcular". El comparador avisa cuando difieren entre pestañas. */
  candadoAbierto: boolean;
}

/** "The Match Recomendado" se calcula UNA sola vez al cargar (no depende
 * de nada que el usuario elija) y se cachea acá — cambiar de idioma sólo
 * re-redacta el mismo resultado, nunca vuelve a correr el motor sobre
 * todo el catálogo. */
let matchDelMesCache: ReturnType<typeof elegirMatchDelMes> = null;

let ultimoAnalisis: UltimoAnalisis | null = null;
let analisisOriginal: SnapshotAnalisis | null = null; // se fija una vez por "Analizar", nunca se pisa
let analisisModificado: SnapshotAnalisis | null = null; // null hasta el primer "Recalcular"; se reemplaza en cada uno siguiente
let pestanaActiva: 'original' | 'modificado' = 'original';
/** Posición "en curso" del arrastre — independiente de qué pestaña está
 * activa; "Recalcular" congela esto en un snapshot nuevo. */
let disposicionManual: { parlanteIzq: Punto; parlanteDer: Punto } | null = null;

/** Posición manual del asiento (punto de escucha) — sobrevive a que el
 * candado se cierre y se vuelva a abrir ("Volver a cerrar el candado no
 * debe destruir el trabajo de arrastre"): cerrar el candado NO borra esto,
 * sólo deja de usarse para el cálculo hasta que se vuelve a abrir. `null`
 * hasta el primer arrastre del asiento (o hasta la primera vez que se abre
 * el candado, momento en el que se fija a la posición actual para que
 * destrabar nunca mueva el asiento). Se resetea en cada "Analizar" nuevo. */
let asientoManualGuardado: Punto | null = null;

/** Posición del rack (amplificador + streamer + DAC como un solo grupo) y de
 * la mesa, tal como quedaron en la vista 3D. Sin efecto acústico — ninguna
 * regla del motor las lee (mobiliario, no física; ver ficha `sala3d`): viajan
 * sólo para que el 3D vuelva a abrir con la sala como se dejó y para «Mis
 * sistemas». `null` = ancla por defecto. Se resetean en cada "Analizar" nuevo,
 * igual que `disposicionManual`. */
let rackManual: Punto | null = null;
let mesaManual: Punto | null = null;

/** Geometría del último análisis pintado — sólo para poder re-dibujar el
 * plano isométrico cuando el usuario cambia de vista (isométrica/frontal/
 * lateral/superior) o arrastra un parlante, sin recalcular potencia ni
 * veredicto. `null` antes del primer "Analizar". `referenciaSimetricaM`
 * viaja junto a la disposición: no-null cuando el candado está abierto (ver
 * plano.ts, construirPlanoSvg) — la posición que tendría el asiento si
 * estuviera cerrado, dibujada como referencia punteada. */
let ultimoPlano: { sala: Sala; disposicion: DisposicionSala; murosVista: MurosVista; referenciaSimetricaM: Punto | null } | null = null;

function repintarPlano(): void {
  if (!ultimoPlano) return;
  // `editable = false` siempre: el arrastre de parlantes y asiento ya no vive
  // en el plano sino en la vista 3D (`irAMoverEn3d`); el plano es sólo lectura.
  pintarPlano(
    construirPlanoSvg(
      ultimoPlano.sala,
      ultimoPlano.disposicion,
      ultimoPlano.murosVista,
      estado.vistaPlano,
      idiomaActual,
      false,
      ultimoPlano.referenciaSimetricaM
    )
  );
}

function nivelTextoDe(lvl: NivelUI, idioma: Idioma): string {
  const t = textosDe(idioma).config;
  return { mod: t.nivelModerado, alto: t.nivelAlto, ref: t.nivelReferencia }[lvl];
}

/**
 * "Dato" compacto (número + unidad, monoespaciado) que se lee sin abrir
 * la fila de cada regla — la "Jerarquía de la página de resultado" pide
 * nombre a la izquierda, dato a la derecha, nada más, en el resumen
 * colapsado. Ninguna de estas funciones redacta ni evalúa: sólo
 * re-muestra un número que la regla correspondiente ya calculó, mismo
 * principio que `ComponenteResumen.detalle` (que ya hacía esto para
 * potencia/puente/recorrido antes de esta ronda).
 */
function datoPotencia(r: ReturnType<typeof evaluarPotencia>): string {
  return `${numConSigno(r.margenDb, 1, idiomaActual)} dB`;
}
function datoCarga(r: ReturnType<typeof evaluarCarga>, spk: ReturnType<typeof buscarParlante>): string {
  if (r.severidad === 'sin-datos') return '—';
  if (r.epdrOhm !== null) return `EPDR ${num(r.epdrOhm, 1, idiomaActual)} Ω`;
  return spk.impedanciaMinOhm !== null ? `${num(spk.impedanciaMinOhm, 1, idiomaActual)} Ω` : '—';
}
function datoAmortiguamiento(r: ReturnType<typeof evaluarAmortiguamiento>): string {
  return r.severidad === 'sin-datos' || r.deltaDb === null ? '—' : `${numConSigno(r.deltaDb, 2, idiomaActual)} dB`;
}
function datoPuente(r: ResultadoPuenteImpedancias): string {
  return r.severidad === 'sin-datos' || r.ratioZ === null ? '—' : `${num(r.ratioZ, 1, idiomaActual)}×`;
}
function datoRecorrido(r: ResultadoRecorridoVolumen): string {
  return r.severidad === 'sin-datos' || r.margenV === null ? '—' : `${num(r.margenV, 1, idiomaActual)}×`;
}
/** Frecuencia del nulo de escucha si hay uno; si no, la del par agrupado
 * de menor frecuencia; si no, el % de acoplamiento del peor modo; si
 * ninguno de los tres aplica ("bien distribuidos"), sin dato que mostrar. */
function datoModos(
  a: UltimoAnalisis,
  resNulo: ReturnType<typeof evaluarNuloEscucha>,
  resAcoplamiento: ReturnType<typeof evaluarAcoplamientoModal>
): string {
  if (resNulo.codigo === 'nulo-cerca') return `${num(resNulo.frecuenciaHz, 1, idiomaActual)} Hz`;
  if (a.resModos.agrupados.length > 0) return `${num(a.resModos.agrupados[0]!.modoA.frecuenciaHz, 1, idiomaActual)} Hz`;
  if (resAcoplamiento.severidad === 'warn') {
    return `${num(Math.max(...resAcoplamiento.modos.map((m) => m.producto)) * 100, 0, idiomaActual)}%`;
  }
  return '—';
}
function datoFiltroPeine(resultados: ReturnType<typeof evaluarFiltroPeine>): string {
  const n = resultados.filter((r) => r.severidad === 'warn').length;
  return n > 0 ? `${n}/10` : '—';
}
function datoTriangulo(resAngulo: ReturnType<typeof evaluarAnguloEscucha>): string {
  return `${num(resAngulo.anguloGrados, 0, idiomaActual)}°`;
}
function datoReverberacion(r: ReturnType<typeof evaluarReverberacion>): string {
  const [amoblado, vacio] = r.rt60RangoS;
  return amoblado === null || vacio === null ? '—' : `≈${num(amoblado, 1, idiomaActual)}–${num(vacio, 1, idiomaActual)} s`;
}

/**
 * Consulta PRIMERO el registro en memoria (equipos hallados por búsqueda
 * web o ingresados a mano, ver datos/registroEquipos.ts) y recién si no
 * hay nada ahí cae al catálogo curado — la pieza que evita reescribir el
 * resto del frontend: `estado.spk/amp/streamer/dac` siguen siendo
 * `string | null` con un id, `chipsParlante`/`infoHtmlParlante` y todo lo
 * que ya consume estas 3 funciones no se entera de dónde salió el
 * equipo. El cast es seguro: un id registrado bajo 'parlante:' siempre
 * se construyó con `construirParlanteWeb` (mismo criterio en las otras
 * dos), nunca se registra un tipo equivocado bajo esa categoría.
 */
function buscarParlante(id: string): ParlanteCat {
  const registrado = buscarEnRegistro(id);
  if (registrado) return registrado as ParlanteCat;
  const p = CATALOGO.parlantes.find((x) => x.id === id);
  if (!p) throw new Error(`parlante no encontrado: ${id}`);
  return p;
}
function buscarAmplificador(id: string): AmplificadorCat {
  const registrado = buscarEnRegistro(id);
  if (registrado) return registrado as AmplificadorCat;
  const a = CATALOGO.amplificadores.find((x) => x.id === id);
  if (!a) throw new Error(`amplificador no encontrado: ${id}`);
  return a;
}
function buscarFuente(id: string): FuenteCat {
  const registrado = buscarEnRegistro(id);
  if (registrado) return registrado as FuenteCat;
  const f = [...CATALOGO.streamers, ...CATALOGO.dacs].find((x) => x.id === id);
  if (!f) throw new Error(`fuente no encontrada: ${id}`);
  return f;
}

/** Geometría de sala derivada del estado actual — delega en el motor real.
 * Sólo se usa en la pantalla de configurar (antes de "Analizar"), donde
 * todavía no hay disposición manual posible: el arrastre sólo existe en el
 * plano de la pantalla de resultado. */
function disposicionActual() {
  const sala = { anchoM: estado.W, largoM: estado.L, altoM: estado.H };
  return { sala, disposicion: calcularDisposicion(sala) };
}

/** Los tres valores de dimensión (v-W/v-L/v-H) no son data-i18n: son número
 * formateado + "m", hay que reformatearlos a mano en cada cambio de idioma. */
function actualizarTextosDimension(): void {
  (['W', 'L', 'H'] as const).forEach((dim) => {
    const decimales = dim === 'H' ? 2 : 1;
    const el = document.getElementById('v-' + dim);
    if (el) el.textContent = num(estado[dim], decimales, idiomaActual) + ' m';
  });
  // Lectura en vivo del modo axial de orden 1 de la dimensión mayor
  // (ancho o largo, la que sea más grande en cada momento) — misma
  // fórmula real que usa evaluarModos() (frecuenciaModoAxialHz,
  // unidades.ts), no un número aparte inventado para esta vista previa.
  const modoAxialEl = document.getElementById('v-modo-axial');
  if (modoAxialEl) {
    const dimensionMayorM = Math.max(estado.W, estado.L);
    modoAxialEl.textContent = num(frecuenciaModoAxialHz(dimensionMayorM, 1), 1, idiomaActual) + ' Hz';
  }
}

/** Banda de 500 Hz — misma "banda de referencia" que ya usa la tarjeta de
 * Reverberación para el desglose superficie por superficie (CoefBandas es
 * [125, 500, 2000] Hz). Puramente informativo acá: sólo redondea a la
 * vista un coeficiente que el motor ya declara en reverberacion.ts, no
 * calcula nada nuevo. */
const BANDA_REFERENCIA_INDICE = 1;

function actualizarAlfas(): void {
  const filas: Array<[string, number]> = [
    ['alfa-murofrontal', ABSORCION_MURO_BANDAS[estado.muroFrontal][BANDA_REFERENCIA_INDICE]],
    ['alfa-muroposterior', ABSORCION_MURO_BANDAS[estado.muroPosterior][BANDA_REFERENCIA_INDICE]],
    ['alfa-muroizquierdo', ABSORCION_MURO_BANDAS[estado.muroIzquierdo][BANDA_REFERENCIA_INDICE]],
    ['alfa-muroderecho', ABSORCION_MURO_BANDAS[estado.muroDerecho][BANDA_REFERENCIA_INDICE]],
    ['alfa-piso', ABSORCION_PISO_BANDAS[estado.piso][BANDA_REFERENCIA_INDICE]],
    ['alfa-techo', ABSORCION_TECHO_BANDAS[estado.techo][BANDA_REFERENCIA_INDICE]],
  ];
  for (const [id, valor] of filas) {
    const el = document.getElementById(id);
    if (el) el.textContent = 'α ' + num(valor, 2, idiomaActual);
  }
}

/** Badges mono de los botones de Nivel de escucha / Género musical (ver
 * index.html .cfg-seg3) — mismos números que ya usa el motor
 * (PICO_OBJETIVO_DB en potencia.ts, CREST_FACTOR_DB en genero.ts), nunca
 * un valor aparte inventado para que el botón "se vea con datos" como en
 * la maqueta de Stitch (esa mostraba dBA/DR sin relación con este motor). */
function actualizarBadgesNivelGenero(): void {
  const t = textosDe(idiomaActual).config;
  const nivelBadges: Array<[string, NivelUI]> = [
    ['v-pico-mod', 'mod'],
    ['v-pico-alto', 'alto'],
    ['v-pico-ref', 'ref'],
  ];
  for (const [id, lvl] of nivelBadges) {
    const el = document.getElementById(id);
    if (el) el.textContent = t.nivelPico({ db: num(PICO_OBJETIVO_DB[NIVEL_MOTOR[lvl]], 0, idiomaActual) });
  }
  const generoBadges: Array<[string, Genero]> = [
    ['v-cresta-rockpop', 'rockpop'],
    ['v-cresta-jazzvocal', 'jazzvocal'],
    ['v-cresta-clasica', 'clasica'],
  ];
  for (const [id, genero] of generoBadges) {
    const el = document.getElementById(id);
    if (el) el.textContent = t.generoCresta({ db: num(CREST_FACTOR_DB[genero], 0, idiomaActual) });
  }
}

/** Configurar en 3 pasos (vista/pasos.ts): se crea en main() una vez que el
 * DOM existe; hasta entonces, `actualizarPasosUi()` no hace nada. */
let controlPasos: ControlPasos | null = null;
let controlPestanasRes: ControlPestanas | null = null;
let controlTemasGuia: ControlPestanas | null = null;

/** "Mis sistemas": lo guardado en este navegador y la configuración con la que
 * se calculó el ÚLTIMO análisis — "Guardar" guarda lo que se está viendo en
 * Resultado, no lo que se haya tocado después en Configurar sin volver a
 * analizar. */
let sistemasGuardados: SistemaGuardado[] = [];
let configAnalizada: ReturnType<typeof configDesdeEstado> | null = null;

function actualizarPasosUi(): void {
  if (!controlPasos) return;
  const t = textosDe(idiomaActual).config;
  const nombreFuente = (id: string | null): string | null => (id ? buscarFuente(id).nombre : null);
  const nivel = { mod: t.nivelModerado, alto: t.nivelAlto, ref: t.nivelReferencia }[estado.lvl];
  const genero = { rockpop: t.generoRockPop, jazzvocal: t.generoJazzVocal, clasica: t.generoClasica }[estado.genero];
  const datos: DatosResumenConfig = {
    spk: estado.spk ? buscarParlante(estado.spk).nombre : null,
    amp: estado.amp ? buscarAmplificador(estado.amp).nombre : null,
    streamer: nombreFuente(estado.streamer),
    dac: nombreFuente(estado.dac),
    dimensiones: `${num(estado.W, 1, idiomaActual)} × ${num(estado.L, 1, idiomaActual)} × ${num(estado.H, 2, idiomaActual)} m`,
    nivel,
    genero,
  };
  const hechos = (datos.spk !== null ? 1 : 0) + (datos.amp !== null ? 1 : 0);
  controlPasos.actualizar({
    listo: requeridosCompletos(datos),
    salaValida: dimensionesEnError.size === 0,
    contador: t.pcContador({ hechos: String(hechos), total: '2' }),
    filas: filasResumenConfig(datos, idiomaActual),
  });
}

/** Tarjetas de equipo de Configurar: nombre, tipo y acciones según lo elegido.
 * Las etiquetas fijas ("Por seleccionar", "Seleccionar equipo +") las pone
 * data-i18n; acá se pisan cuando hay un equipo, y refrescar() corre después
 * de cada cambio de idioma para que no se pierdan. */
function actualizarSlots(): void {
  const t = textosDe(idiomaActual).config;
  for (const kind of ['spk', 'amp', 'streamer', 'dac'] as const) {
    const id = estado[kind];
    const nombreEl = document.getElementById(`slot-nombre-${kind}`);
    const tipoEl = document.getElementById(`slot-tipo-${kind}`);
    const abrir = document.getElementById(`btn-abrir-${kind}`);
    const quitar = document.getElementById(`btn-quitar-${kind}`);
    const equipo = id ? (kind === 'spk' ? buscarParlante(id) : kind === 'amp' ? buscarAmplificador(id) : buscarFuente(id)) : null;
    if (nombreEl) nombreEl.textContent = equipo ? equipo.nombre : t.pcSinSeleccionar;
    if (tipoEl) tipoEl.textContent = equipo ? equipo.tipo[idiomaActual] : t.pcSlotVacio;
    if (abrir) abrir.textContent = equipo ? t.pcCambiarEquipo : t.pcSeleccionarEquipo;
    if (quitar) quitar.hidden = !equipo;
    document.getElementById(`slot-${kind}`)?.classList.toggle('pc-slot-lleno', equipo !== null);
  }
  if (estado.streamer || estado.dac) {
    const opcionales = document.getElementById('pc-opcionales') as HTMLDetailsElement | null;
    if (opcionales) opcionales.open = true;
  }
}

function refrescar(): void {
  const { disposicion } = disposicionActual();
  const vDist = document.getElementById('v-dist');
  const vVol = document.getElementById('v-vol');
  if (vDist) vDist.textContent = num(disposicion.distanciaEscuchaM, 1, idiomaActual) + ' m';
  if (vVol) vVol.textContent = num(disposicion.volumenM3, 0, idiomaActual) + ' m³';

  actualizarSlots();
  actualizarPasosUi();
}

function infoHTML(kind: 'spk' | 'amp' | 'streamer' | 'dac', id: string): string {
  if (kind === 'spk') return infoHtmlParlante(buscarParlante(id), idiomaActual);
  if (kind === 'amp') return infoHtmlAmplificador(buscarAmplificador(id), idiomaActual);
  return infoHtmlFuente(buscarFuente(id), idiomaActual);
}

/**
 * Elige (o limpia, con `valor === ''`) el equipo de una categoría.
 * Streamer y DAC son independientes y opcionales, igual que parlante/
 * amplificador — el usuario puede elegir uno, otro, los dos o ninguno;
 * cada uno evalúa su propio puente/recorrido contra el amplificador (ver
 * pintarGanancia), así que no hace falta exclusión mutua. Ya no depende
 * de un `<select id="sel-{kind}">` — los 2 `<select>` en cascada de esta
 * categoría se reemplazaron por el buscador de un solo campo (ver
 * `iniciarBuscadorEquipos()` más abajo); esta función sigue siendo el
 * único lugar que toca `estado[kind]` y repinta la tarjeta `.info`.
 */
function pick(kind: 'spk' | 'amp' | 'streamer' | 'dac', valor: string): void {
  const box = document.getElementById('info-' + kind);
  if (!box) return;

  if (!valor) {
    estado[kind] = null;
    box.innerHTML = '';
  } else {
    estado[kind] = valor;
    box.innerHTML = infoHTML(kind, valor);
    const dialogo = document.getElementById(`dlg-equipo-${kind}`) as HTMLDialogElement | null;
    if (dialogo?.open) dialogo.close();
  }
  refrescar();
}

// ── Buscador de equipos: un solo campo de texto → catálogo curado
// (Fuse.js) o búsqueda web (packages/buscador) o ficha manual. Ver
// packages/buscador/src/buscador.ts para el porqué de cada decisión de
// fondo (rangos físicos, las 2 llamadas a Gemini, el geo-gate); acá
// sólo se orquesta la UI.
const CATEGORIA_BUSQUEDA: Record<CategoriaLocal, CategoriaBusqueda> = {
  spk: 'parlante',
  amp: 'amplificador',
  streamer: 'streamer',
  dac: 'dac',
};

interface PanelBuscador {
  kind: CategoriaLocal;
  input: HTMLInputElement;
  panel: HTMLElement;
}

/** Cuánto esperar sin tecleo antes de buscar en la web sola, cuando el
 * catálogo local no encontró nada — corto para sentirse automático,
 * largo para no lanzar una búsqueda real (costo de Tavily+Gemini) por
 * cada letra de una marca larga. */
const ESPERA_BUSQUEDA_WEB_MS = 600;
const temporizadoresBusquedaWeb = new Map<CategoriaLocal, ReturnType<typeof setTimeout>>();
/** Evita 2 búsquedas web idénticas en vuelo a la vez para la misma
 * categoría (costo real): guarda qué texto está buscando cada una
 * ahora mismo, si alguna. Ej.: el temporizador de abajo ya disparó la
 * búsqueda y, antes de que vuelva, el usuario presiona Enter para
 * "apurarla" — sin esto, dispararía una segunda llamada idéntica. */
const busquedaWebEnCurso = new Map<CategoriaLocal, string>();

function cancelarBusquedaWebAutomatica(kind: CategoriaLocal): void {
  const id = temporizadoresBusquedaWeb.get(kind);
  if (id !== undefined) {
    clearTimeout(id);
    temporizadoresBusquedaWeb.delete(kind);
  }
}

/** Sólo se llama cuando el catálogo local ya no encontró nada para lo
 * tipeado (`ejecutarBusqueda`) — todo llamador de acá ya canceló
 * cualquier temporizador anterior de esta misma categoría antes de
 * tipear o de forzar la búsqueda, así que no hace falta repetirlo acá. */
function programarBusquedaWebAutomatica(p: PanelBuscador): void {
  const id = setTimeout(() => {
    temporizadoresBusquedaWeb.delete(p.kind);
    void ejecutarBusqueda(p, true);
  }, ESPERA_BUSQUEDA_WEB_MS);
  temporizadoresBusquedaWeb.set(p.kind, id);
}

function panelesBuscador(): PanelBuscador[] {
  const kinds: CategoriaLocal[] = ['spk', 'amp', 'streamer', 'dac'];
  const resultado: PanelBuscador[] = [];
  for (const kind of kinds) {
    const input = document.getElementById(`in-${kind}`) as HTMLInputElement | null;
    const panel = document.getElementById(`panel-${kind}`);
    if (input && panel) resultado.push({ kind, input, panel });
  }
  return resultado;
}

function ocultarPanelBuscador(p: PanelBuscador): void {
  p.panel.innerHTML = '';
  p.panel.classList.add('hidden');
}

function mostrarPanelBuscador(p: PanelBuscador, html: string): void {
  p.panel.innerHTML = html;
  p.panel.classList.remove('hidden');
}

/** Vacía la categoría elegida: limpia el equipo, el campo de texto y
 * cualquier panel de resultados abierto — el botón "Quitar" de
 * Configurar (ver `wireEventos`). También cancela una búsqueda web
 * automática que estuviera por dispararse todavía para esta categoría. */
function quitarEquipo(kind: CategoriaLocal): void {
  pick(kind, '');
  cancelarBusquedaWebAutomatica(kind);
  const p = panelesBuscador().find((x) => x.kind === kind);
  if (p) {
    p.input.value = '';
    ocultarPanelBuscador(p);
  }
}

/** Un equipo encontrado (local, web o manual) siempre termina acá: reusa
 * `pick()` — misma limpieza de estado, mismo repintado de `.info`, mismo
 * `refrescar()` que ya habilita "Analizar" — cero lógica nueva. Además
 * refleja en el campo de texto el nombre completo (marca incluida, tal
 * cual lo guarda el catálogo) de lo que quedó elegido, para que el
 * usuario vea confirmado lo que tipeó (o corrigió, si había un error). */
function elegirEquipoEncontrado(p: PanelBuscador, id: string, nombre: string): void {
  pick(p.kind, id);
  p.input.value = nombre;
  ocultarPanelBuscador(p);
}

/** Sólo para resolver el click de un resultado ya mostrado (local o de
 * una búsqueda anterior) — el id siempre existe en catálogo o registro
 * en ese momento, pero el try/catch cubre el caso defensivo de que no. */
function buscarEquipoPorId(kind: CategoriaLocal, id: string): string | null {
  try {
    if (kind === 'spk') return buscarParlante(id).nombre;
    if (kind === 'amp') return buscarAmplificador(id).nombre;
    return buscarFuente(id).nombre;
  } catch {
    return null;
  }
}

/**
 * Panel de "no se encontró" — deliberadamente sin campos numéricos para
 * parlante/amplificador (ver el comentario de cabecera de
 * `modeloPanelManual` en vista/resultadosBusqueda.ts): sensibilidad,
 * impedancia y potencia las entrega el buscador, nunca el usuario a
 * mano. La única acción ahí es "Avisar al sitio sobre este equipo".
 * Streamer/DAC siguen con "usar sin datos de salida" — no le pide un
 * número a nadie, el motor no exige ninguno para esa categoría.
 */
function mostrarPanelManual(p: PanelBuscador, textoEstado: string | null, marca: string, modelo: string): void {
  const estadoHtml = textoEstado ? modeloEstadoBusqueda(textoEstado) : '';
  mostrarPanelBuscador(p, estadoHtml + modeloPanelManual(p.kind, idiomaActual));
  wireAccionesSinResultado(p, marca, modelo);
}

function wireAccionesSinResultado(p: PanelBuscador, marca: string, modelo: string): void {
  p.panel.querySelector('.manual-solicitar-alta')?.addEventListener('click', () => {
    abrirContactoPopup(`Solicitud de equipo — ${marca} ${modelo}`.trim());
  });

  // `kind` capturado en una const local — el estrechamiento de tipo de
  // `p.kind` (propiedad de un objeto) no sobrevive dentro de una
  // clausura para TypeScript, aunque en los hechos nunca cambie; una
  // const local sí se estrecha de forma estable dentro del closure.
  const kind = p.kind;
  if (kind === 'streamer' || kind === 'dac') {
    p.panel.querySelector('.manual-usar-sin-datos')?.addEventListener('click', () => {
      const equipo = construirFuenteWeb(kind, marca, modelo, { salidaV: null, impedanciaSalidaOhm: null }, null);
      registrarEquipo(equipo);
      elegirEquipoEncontrado(p, equipo.id, equipo.nombre);
    });
  }
}

/**
 * Orquesta el flujo completo de una búsqueda a partir de un único campo
 * de texto: catálogo curado local primero (Fuse.js, $0, instantáneo —
 * el texto completo entra como una sola consulta, sin separar marca de
 * modelo, ver `buscarLocal`) → si no hay nada Y el campo no está vacío,
 * búsqueda web (`/api/buscar-equipo`) → si tampoco, ficha manual. Con
 * el campo vacío, lista el catálogo completo de la categoría (explorar
 * sin saber qué buscar).
 *
 * `forzarWeb` (default false): salta el catálogo local y va directo a
 * la web. La dispara el botón "ninguno de estos es mi equipo" de
 * `modeloListaResultados`, la tecla Enter, o — sin que el usuario haga
 * nada — el temporizador de `programarBusquedaWebAutomatica` cuando el
 * catálogo local no encontró nada. Sin el botón explícito, un candidato
 * local parecido pero equivocado (ej. "Yamaha A-S1200" al buscar "Yamaha
 * A-S3200") bloquearía la búsqueda web sin dar ningún camino hacia
 * adelante — bug real reportado por el usuario; por eso ese caso
 * (Fuse.js SÍ encuentra algo, aunque sea lo que no es) nunca programa el
 * temporizador automático, sólo ofrece el botón.
 *
 * Sólo para la búsqueda web hace falta marca y modelo por separado —
 * `separarMarcaModelo` los separa recién acá, nunca antes.
 */
async function ejecutarBusqueda(p: PanelBuscador, forzarWeb = false): Promise<void> {
  const texto = p.input.value.trim();
  const t = textosDe(idiomaActual).config;

  if (!forzarWeb) {
    const locales = buscarLocal(p.kind, texto, '');
    const explorando = texto === '';
    if (explorando || locales.length > 0) {
      mostrarPanelBuscador(p, modeloListaResultados(locales, p.kind, idiomaActual, !explorando, !explorando));
      return;
    }
    mostrarPanelBuscador(p, modeloSinCoincidenciasLocales(idiomaActual));
    programarBusquedaWebAutomatica(p);
    return;
  }

  const { marca, modelo } = separarMarcaModelo(texto, p.kind);
  if (modelo === '') {
    // Nada tipeado (o sólo una marca reconocida, sin nada más): no hay
    // modelo que buscar en la web, directo a la ficha manual.
    mostrarPanelManual(p, t.buscarEstadoSinResultado, marca, modelo);
    return;
  }
  if (location.protocol === 'file:') {
    // Mismo guardia que ya usa enviarContacto: por file:// un fetch no
    // falla de forma recuperable, la URL ni siquiera resuelve a un host.
    mostrarPanelManual(p, t.buscarEstadoOffline, marca, modelo);
    return;
  }
  if (busquedaWebEnCurso.get(p.kind) === texto) return; // ya hay una búsqueda idéntica en vuelo

  mostrarPanelBuscador(p, modeloEstadoBusqueda(t.buscarEstadoBuscandoWeb));
  busquedaWebEnCurso.set(p.kind, texto);
  try {
    const res = await fetch('/api/buscar-equipo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ categoria: CATEGORIA_BUSQUEDA[p.kind], marca, modelo }),
    });
    const datos = await res.json();
    if (p.input.value.trim() !== texto) return; // el usuario ya tipeó otra cosa: esta respuesta quedó obsoleta
    if (datos.ok) {
      registrarEquipo(datos.equipo);
      elegirEquipoEncontrado(p, datos.equipo.id, datos.equipo.nombre);
    } else {
      const textoPorCodigo: Record<string, string> = {
        'region-restringida': t.buscarEstadoRegionRestringida,
        'cupo-agotado': t.buscarEstadoCupoAgotado,
        'sin-resultado': t.buscarEstadoSinResultado,
        'datos-insuficientes': t.buscarEstadoSinResultado,
      };
      mostrarPanelManual(p, textoPorCodigo[datos.codigo] ?? t.buscarEstadoError, marca, modelo);
    }
  } catch {
    if (p.input.value.trim() === texto) mostrarPanelManual(p, t.buscarEstadoError, marca, modelo);
  } finally {
    if (busquedaWebEnCurso.get(p.kind) === texto) busquedaWebEnCurso.delete(p.kind);
  }
}

function iniciarBuscadorEquipos(): void {
  for (const p of panelesBuscador()) {
    p.input.addEventListener('input', () => {
      cancelarBusquedaWebAutomatica(p.kind); // el usuario sigue escribiendo: reinicia la espera
      void ejecutarBusqueda(p);
    });
    p.input.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        cancelarBusquedaWebAutomatica(p.kind);
        void ejecutarBusqueda(p, true);
      }
    });
    // Delegado (el contenido de p.panel se reemplaza en cada búsqueda): un
    // listener puesto directo en un botón se perdería en el primer repintado.
    p.panel.addEventListener('click', (ev) => {
      const target = ev.target as HTMLElement;
      if (target.closest('.buscar-ninguno-web')) {
        cancelarBusquedaWebAutomatica(p.kind);
        void ejecutarBusqueda(p, true);
        return;
      }
      const boton = target.closest<HTMLElement>('.resultado-item');
      const id = boton?.dataset.elegirId;
      if (!id) return;
      const nombre = buscarEquipoPorId(p.kind, id);
      if (nombre) elegirEquipoEncontrado(p, id, nombre);
    });
  }
}

/** Dimensiones que hoy están fuera de sus límites: mientras haya alguna, el
 * estado conserva el último valor válido (los cálculos nunca ven un número
 * fuera de rango) y Configurar no deja pasar a la revisión. */
const dimensionesEnError = new Set<DimensionSala>();

function actualizarErrorDimensiones(): void {
  const el = document.getElementById('pc-dim-error');
  if (!el) return;
  const t = textosDe(idiomaActual).config;
  const f = (n: number): string => num(n, Number.isInteger(n) ? 0 : 1, idiomaActual);
  const { W, L, H } = LIMITES_DIMENSION_M;
  el.textContent = t.pcDimError({
    anchoMin: f(W.min), anchoMax: f(W.max),
    largoMin: f(L.min), largoMax: f(L.max),
    altoMin: f(H.min), altoMax: f(H.max),
  });
  el.hidden = dimensionesEnError.size === 0;
}

function wireCampoDim(id: string, dim: DimensionSala): void {
  const input = document.getElementById(id) as HTMLInputElement | null;
  if (!input) return;
  input.value = String(estado[dim]);
  input.addEventListener('input', () => {
    const valor = input.valueAsNumber;
    const ok = validarDimension(dim, valor) === 'ok';
    if (ok) {
      dimensionesEnError.delete(dim);
      setDim(dim, valor);
    } else {
      dimensionesEnError.add(dim);
    }
    input.setAttribute('aria-invalid', String(!ok));
    actualizarErrorDimensiones();
    actualizarPasosUi();
  });
}

function setDim(dim: 'W' | 'L' | 'H', valor: number): void {
  estado[dim] = valor;
  actualizarTextosDimension();
  actualizarResumenSala();
  refrescar();
}

function setNivel(lvl: NivelUI): void {
  estado.lvl = lvl;
  document.querySelectorAll<HTMLButtonElement>('.cfg-seg3 button[data-lvl]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.lvl === lvl));
  });
  actualizarPasosUi();
}

// Los 6 selectores de material son <select> nativos (menú desplegable, ver
// index.html #sel-murofrontal etc.) — el propio control ya muestra la
// selección actual, así que estos setters sólo actualizan el estado, sin
// el manejo de aria-pressed que sí necesitan los grupos de botones .segs.
function setMuroFrontal(muro: MaterialMuro): void {
  estado.muroFrontal = muro;
  actualizarResumenSala();
  actualizarAlfas();
}
function setMuroPosterior(muro: MaterialMuro): void {
  estado.muroPosterior = muro;
  actualizarAlfas();
}
function setMuroIzquierdo(muro: MaterialMuro): void {
  estado.muroIzquierdo = muro;
  actualizarAlfas();
}
function setMuroDerecho(muro: MaterialMuro): void {
  estado.muroDerecho = muro;
  actualizarAlfas();
}
function setPiso(piso: MaterialPiso): void {
  estado.piso = piso;
  actualizarResumenSala();
  actualizarAlfas();
}
function setTecho(techo: MaterialTecho): void {
  estado.techo = techo;
  actualizarAlfas();
}

function setGenero(genero: Genero): void {
  estado.genero = genero;
  document.querySelectorAll<HTMLButtonElement>('.cfg-seg3 button[data-genero]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.genero === genero));
  });
  actualizarPasosUi();
}

/** A diferencia de los demás `set*`, esto vive en la pantalla de resultado
 * (no en configurar): sólo cambia el ángulo de cámara del plano ya
 * calculado, así que repinta directo en vez de esperar un nuevo
 * "Analizar". */
function setVistaPlano(vista: Vista): void {
  estado.vistaPlano = vista;
  document.querySelectorAll<HTMLButtonElement>('.segs button[data-vista]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.vista === vista));
  });
  repintarPlano();
}

/** Arma el snapshot completo (potencia + veredicto + resumen) de UNA
 * disposición de parlantes, reusando la parte compartida ya calculada en
 * `ultimoAnalisis` — no recalcula carga/puente/recorrido/modos/
 * reverberación, sólo lo que sí depende de dónde están los parlantes.
 * `candadoAbierto` es el estado del candado CON el que se generó esta
 * `disposicion` (no se lee de `estado` acá para que un snapshot ya
 * congelado — "Análisis original" — nunca cambie de opinión si el usuario
 * sigue tocando el candado después). */
function construirSnapshot(a: UltimoAnalisis, disposicion: DisposicionSala, candadoAbierto: boolean): SnapshotAnalisis {
  const dimensionMayorSalaM = Math.max(a.sala.anchoM, a.sala.largoM, a.sala.altoM);
  const resPot = evaluarPotencia(a.parlanteM, a.ampM, disposicion.distanciaEscuchaIzqM, disposicion.distanciaEscuchaDerM, NIVEL_MOTOR[estado.lvl], dimensionMayorSalaM);
  const mPot = modeloPotencia(a.spk, a.amp, resPot, disposicion.distanciaEscuchaM, a.nivelTexto, a.picoObjetivo, estado.genero, idiomaActual);

  // Cruce geometría↔modo: depende de dónde cae el punto dulce en ESTA
  // disposición, así que se recalcula por snapshot (como potencia), no una
  // sola vez por "Analizar" como resModos (que sólo mira dimensiones).
  const resNuloEscucha = evaluarNuloEscucha(a.sala, disposicion.puntoDulce.y);

  // Acoplamiento modal del PARLANTE (Cambio 2): se evalúa por canal (izq/
  // der pueden estar a distinta profundidad con arrastre independiente) y
  // se muestra/propaga el peor de los dos — comparar por el producto máximo
  // de cada canal alcanza para elegir el correcto: la severidad es
  // monótona en ese máximo (un único umbral global), así que el canal con
  // mayor producto siempre determina la severidad combinada correcta sin
  // necesidad de combinarlas aparte.
  const resAcopIzq = evaluarAcoplamientoModal(a.sala, disposicion.parlanteIzq.y, disposicion.puntoDulce.y);
  const resAcopDer = evaluarAcoplamientoModal(a.sala, disposicion.parlanteDer.y, disposicion.puntoDulce.y);
  const maxProdIzq = Math.max(...resAcopIzq.modos.map((m) => m.producto));
  const maxProdDer = Math.max(...resAcopDer.modos.map((m) => m.producto));
  const resAcoplamiento = maxProdIzq >= maxProdDer ? resAcopIzq : resAcopDer;

  const mModos = modeloModos(a.resModos, resNuloEscucha, resAcoplamiento, idiomaActual);
  const severidadModosCombinada: 'ok' | 'warn' = a.resModos.severidad === 'warn' || resNuloEscucha.severidad === 'warn' ? 'warn' : 'ok';

  // Filtro peine por reflexión (Cambio 3) y triángulo de escucha —
  // asimetría + ángulo (Cambio 4): las dos dependen de la disposición
  // completa (parlantes Y punto dulce), así que se recalculan por
  // snapshot, igual que potencia/modos.
  const resFiltroPeine = evaluarFiltroPeine(disposicion, a.materiales);
  const mFiltroPeine = modeloFiltroPeine(resFiltroPeine, idiomaActual);
  const filtroPeineSeveridad: 'ok' | 'warn' = resFiltroPeine.some((r) => r.severidad === 'warn') ? 'warn' : 'ok';

  const resAsimetria = evaluarAsimetria(disposicion);
  const resAngulo = evaluarAnguloEscucha(disposicion);
  const asimetriaSeveridad: 'ok' | 'warn' = resAsimetria.some((r) => r.severidad === 'warn') ? 'warn' : 'ok';
  const mTriangulo = modeloTrianguloEscucha(resAsimetria, resAngulo, resPot.diferenciaCanalesDb, idiomaActual);

  // "Veredicto" + tres estados — la única evaluación de conjunto del sitio
  // (ver CLAUDE.md). Depende de resPot/mModos (calculados arriba, propios
  // de este snapshot) además de los componentes posición-independientes de
  // `a`, así que se recalcula por snapshot igual que potencia/modos.
  const veredicto = calcularVeredicto({
    potencia: resPot.severidad,
    carga: a.resCarga.severidad,
    amortiguamiento: a.resAmortiguamiento.severidad,
    puenteStreamer: a.resPuenteStreamer ? a.resPuenteStreamer.severidad : null,
    recorridoStreamer: a.resRecorridoStreamer ? a.resRecorridoStreamer.severidad : null,
    puenteDac: a.resPuenteDac ? a.resPuenteDac.severidad : null,
    recorridoDac: a.resRecorridoDac ? a.resRecorridoDac.severidad : null,
    modos: severidadModosCombinada,
    reverberacion: a.resReverb.severidad,
    acoplamientoModal: resAcoplamiento.severidad,
    filtroPeine: filtroPeineSeveridad,
    asimetria: asimetriaSeveridad,
    anguloEscucha: resAngulo.severidad,
  });
  const mVeredicto = modeloVeredicto(
    veredicto,
    {
      mPot,
      mCarga: a.mCarga,
      mAmortiguamiento: a.mAmortiguamiento,
      mPuenteStreamer: a.mPuenteStreamer,
      mRecorridoStreamer: a.mRecorridoStreamer,
      mPuenteDac: a.mPuenteDac,
      mRecorridoDac: a.mRecorridoDac,
      mModos,
      mReverb: a.mReverb,
      mFiltroPeine,
      mTriangulo,
    },
    idiomaActual
  );

  const t = textosDe(idiomaActual);
  const nombreComponente = t.motor.componentes.nombre;
  const componentesResumen: ComponenteResumen[] = [
    {
      nombre: nombreComponente.potencia,
      verdictoClase: mPot.verdictoClase,
      verdictoTexto: mPot.verdictoTexto,
      detalle: `${numConSigno(resPot.margenDb, 1, idiomaActual)} dB`,
      avisoHtml: mPot.avisoHtml,
    },
    { nombre: nombreComponente.carga, verdictoClase: a.mCarga.verdictoClase, verdictoTexto: a.mCarga.verdictoTexto, avisoHtml: a.mCarga.avisoHtml },
    {
      nombre: t.motor.amortiguamiento.nombreCorto,
      verdictoClase: a.mAmortiguamiento.verdictoClase,
      verdictoTexto: a.mAmortiguamiento.verdictoTexto,
      avisoHtml: a.mAmortiguamiento.avisoHtml,
    },
    { nombre: nombreComponente.modos, verdictoClase: mModos.verdictoClase, verdictoTexto: mModos.verdictoTexto, avisoHtml: mModos.sugerenciaHtml },
    { nombre: nombreComponente.filtroPeine, verdictoClase: mFiltroPeine.verdictoClase, verdictoTexto: mFiltroPeine.verdictoTexto, avisoHtml: mFiltroPeine.avisoHtml },
    { nombre: nombreComponente.trianguloEscucha, verdictoClase: mTriangulo.verdictoClase, verdictoTexto: mTriangulo.verdictoTexto, avisoHtml: mTriangulo.avisoHtml },
  ];
  if (a.mPuenteStreamer && a.resPuenteStreamer) {
    componentesResumen.push({
      nombre: nombreComponente.puenteStreamer,
      verdictoClase: a.mPuenteStreamer.verdictoClase,
      verdictoTexto: a.mPuenteStreamer.verdictoTexto,
      detalle: a.resPuenteStreamer.ratioZ !== null ? `ratioZ ${num(a.resPuenteStreamer.ratioZ, 1, idiomaActual)}×` : undefined,
      avisoHtml: a.mPuenteStreamer.avisoHtml,
    });
  }
  if (a.mRecorridoStreamer && a.resRecorridoStreamer) {
    componentesResumen.push({
      nombre: nombreComponente.recorridoStreamer,
      verdictoClase: a.mRecorridoStreamer.verdictoClase,
      verdictoTexto: a.mRecorridoStreamer.verdictoTexto,
      detalle: a.resRecorridoStreamer.margenV !== null ? `${num(a.resRecorridoStreamer.margenV, 1, idiomaActual)}×` : undefined,
      avisoHtml: a.mRecorridoStreamer.avisoHtml,
    });
  }
  if (a.mPuenteDac && a.resPuenteDac) {
    componentesResumen.push({
      nombre: nombreComponente.puenteDac,
      verdictoClase: a.mPuenteDac.verdictoClase,
      verdictoTexto: a.mPuenteDac.verdictoTexto,
      detalle: a.resPuenteDac.ratioZ !== null ? `ratioZ ${num(a.resPuenteDac.ratioZ, 1, idiomaActual)}×` : undefined,
      avisoHtml: a.mPuenteDac.avisoHtml,
    });
  }
  if (a.mRecorridoDac && a.resRecorridoDac) {
    componentesResumen.push({
      nombre: nombreComponente.recorridoDac,
      verdictoClase: a.mRecorridoDac.verdictoClase,
      verdictoTexto: a.mRecorridoDac.verdictoTexto,
      detalle: a.resRecorridoDac.margenV !== null ? `${num(a.resRecorridoDac.margenV, 1, idiomaActual)}×` : undefined,
      avisoHtml: a.mRecorridoDac.avisoHtml,
    });
  }

  return { disposicion, resPot, mPot, resNuloEscucha, resAcoplamiento, mModos, mFiltroPeine, mTriangulo, veredicto, mVeredicto, componentesResumen, candadoAbierto };
}

/** Pinta un snapshot completo — potencia, "La cadena", "Sala", veredicto,
 * "En resumen" y el plano — reusando la parte compartida de
 * `ultimoAnalisis`. Un solo lugar sabe pintar "el resultado de una
 * disposición dada", tanto para el primer "Analizar" como para cada
 * cambio de pestaña o "Recalcular" — nada de esto recalcula el motor, sólo
 * asigna al DOM lo que el snapshot ya trae calculado. */
function pintarSnapshot(a: UltimoAnalisis, snap: SnapshotAnalisis): void {
  pintarPotencia(snap.mPot, idiomaActual, datoPotencia(snap.resPot));

  const t = textosDe(idiomaActual);
  const items = [
    { categoria: t.resultado.itemParlantes, nombre: a.spk.nombre, espec: especParlante(a.spk, idiomaActual), comentario: a.mCarga.verdictoTexto },
    { categoria: t.resultado.itemAmplificador, nombre: a.amp.nombre, espec: especAmplificador(a.amp, idiomaActual), comentario: snap.mPot.verdictoTexto },
  ];
  if (a.streamer) {
    items.push({
      categoria: t.resultado.itemStreamer,
      nombre: a.streamer.nombre,
      espec: especFuente(a.streamer, idiomaActual),
      comentario: `${a.mPuenteStreamer!.verdictoTexto} · ${a.mRecorridoStreamer!.verdictoTexto}`,
    });
  }
  if (a.dac) {
    items.push({
      categoria: t.resultado.itemDac,
      nombre: a.dac.nombre,
      espec: especFuente(a.dac, idiomaActual),
      comentario: `${a.mPuenteDac!.verdictoTexto} · ${a.mRecorridoDac!.verdictoTexto}`,
    });
  }
  pintarCadena(items);

  pintarSala(
    `${num(a.sala.anchoM, 1, idiomaActual)} × ${num(a.sala.largoM, 1, idiomaActual)} m`,
    `${num(a.sala.altoM, 2, idiomaActual)} m`,
    `≈ ${num(snap.disposicion.distanciaEscuchaM, 1, idiomaActual)} m`,
    a.nivelTexto,
    `${num(a.picoObjetivo, 0, idiomaActual)} dB`
  );

  // resumenFinal ya no se pinta acá (la tarjeta "En resumen" quedó
  // reemplazada por el veredicto + "Qué conviene hacer") pero sigue
  // calculándose: modeloDocumento (informe) todavía lo consume. Reusa
  // snap.mVeredicto (ya calculado en construirSnapshot) en vez de un
  // puntaje 1-10 aparte — el veredicto es la única evaluación de conjunto
  // del sitio.
  const resumenFinal = modeloResumenFinal(snap.componentesResumen, snap.mVeredicto, idiomaActual);

  pintarModos(snap.mModos, datoModos(a, snap.resNuloEscucha, snap.resAcoplamiento));
  pintarFiltroPeine(snap.mFiltroPeine, datoFiltroPeine(evaluarFiltroPeine(snap.disposicion, a.materiales)));
  pintarTrianguloEscucha(snap.mTriangulo, datoTriangulo(evaluarAnguloEscucha(snap.disposicion)));
  pintarVeredicto(snap.mVeredicto);
  pintarRecomendacionesTop(modeloRecomendacionesTop(snap.componentesResumen, idiomaActual));
  pintarNotaSinDatos(modeloNotaSinDatos(snap.componentesResumen, idiomaActual));

  // Banda de resumen y pestaña "Datos y fuentes": sólo re-muestran números y
  // citas ya calculados/declarados (ver vista/resumenResultado.ts y
  // vista/datosYFuentes.ts); la confianza más baja es la de los datos que
  // alimentaron las reglas (potencia ya la trae degradada por convención).
  const confianzaMasBaja = peorConfianza(
    snap.resPot.confianza,
    ...[a.streamer, a.dac].filter((f): f is NonNullable<typeof f> => f !== null).map((f) => f.confianza)
  );
  pintarBandaResultado(
    modeloBandaResultado(
      {
        spkNombre: a.spk.nombre,
        ampNombre: a.amp.nombre,
        streamerNombre: a.streamer?.nombre ?? null,
        dacNombre: a.dac?.nombre ?? null,
        anchoM: a.sala.anchoM,
        largoM: a.sala.largoM,
        altoM: a.sala.altoM,
        nivelTexto: a.nivelTexto,
        picoObjetivoDb: a.picoObjetivo,
        distanciaEscuchaM: snap.disposicion.distanciaEscuchaM,
        splDisponibleDb: snap.resPot.splDisponibleDb,
        splDisponibleRangoDb: snap.resPot.splDisponibleRangoDb,
        margenDb: snap.resPot.margenDb,
        margenRangoDb: snap.resPot.margenRangoDb,
        primerModoHz: primerModoAxialHz(a.resModos.modos),
        confianzaMasBaja,
      },
      idiomaActual
    )
  );
  pintarDatosYFuentes(
    modeloDatosYFuentes(
      {
        spk: a.spk,
        amp: a.amp,
        streamer: a.streamer,
        dac: a.dac,
        anchoM: a.sala.anchoM,
        largoM: a.sala.largoM,
        altoM: a.sala.altoM,
        nivelTexto: a.nivelTexto,
        picoObjetivoDb: a.picoObjetivo,
      },
      idiomaActual
    ),
    idiomaActual
  );

  const referenciaSimetricaM = snap.candadoAbierto ? calcularDisposicionManual(a.sala, snap.disposicion.parlanteIzq, snap.disposicion.parlanteDer).puntoDulce : null;
  ultimoPlano = { sala: a.sala, disposicion: snap.disposicion, murosVista: a.murosVista, referenciaSimetricaM };
  actualizarNavHabilitada();
  repintarPlano();
  const ubicacionEl = document.getElementById('plan-ubicacion');
  if (ubicacionEl) ubicacionEl.innerHTML = modeloUbicacionParlantes(a.sala, snap.disposicion, idiomaActual);
  actualizarUiCandado(snap.candadoAbierto);
  actualizarAvisoCandadoComparador();

  // "Documento" (#s-documento, ahora con pestaña propia — ver
  // actualizarNavHabilitada()): se repinta junto con el resto del
  // resultado para que siempre muestre el análisis vigente. fechaTexto no
  // es un dato del motor, se arma acá con Date.
  const fechaTexto = new Date().toLocaleDateString(idiomaActual === 'es' ? 'es-CL' : 'en-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  pintarDocumento(
    modeloDocumento(
      a.spk,
      a.amp,
      a.streamer,
      a.dac,
      a.sala,
      snap.disposicion.distanciaEscuchaM,
      a.nivelTexto,
      a.picoObjetivo,
      snap.mVeredicto,
      {
        mPot: snap.mPot,
        mCarga: a.mCarga,
        mAmortiguamiento: a.mAmortiguamiento,
        mPuenteStreamer: a.mPuenteStreamer,
        mRecorridoStreamer: a.mRecorridoStreamer,
        mPuenteDac: a.mPuenteDac,
        mRecorridoDac: a.mRecorridoDac,
        mModos: snap.mModos,
        agrupadosModos: a.resModos.agrupados,
        mFiltroPeine: snap.mFiltroPeine,
        mTriangulo: snap.mTriangulo,
        mReverb: a.mReverb,
        disposicion: snap.disposicion,
        murosVista: a.murosVista,
        resumenFinal,
      },
      fechaTexto,
      idiomaActual
    ),
    snap.resPot.margenDb,
    idiomaActual
  );
}

/** Posición de partida de los parlantes: la última posición "en curso" si ya
 * se movió algo desde el último "Analizar"/cambio de pestaña (en la vista 3D
 * o con el candado), o si no, la de la pestaña actualmente activa. */
function posicionBaseParaArrastre(): { parlanteIzq: Punto; parlanteDer: Punto } | null {
  if (disposicionManual) return disposicionManual;
  const snap = pestanaActiva === 'original' ? analisisOriginal : analisisModificado;
  return snap ? { parlanteIzq: snap.disposicion.parlanteIzq, parlanteDer: snap.disposicion.parlanteDer } : null;
}

/** Posición de partida del ASIENTO — la última posición manual guardada
 * (sobrevive a que el candado se haya cerrado y reabierto, ver
 * `asientoManualGuardado`), o si nunca se movió, la posición derivada
 * actual de los parlantes dados (mediatriz) — nunca la del análisis viejo. */
function posicionBaseAsiento(parlantes: { parlanteIzq: Punto; parlanteDer: Punto }): Punto {
  if (asientoManualGuardado) return asientoManualGuardado;
  return calcularDisposicionManual(ultimoAnalisis!.sala, parlantes.parlanteIzq, parlantes.parlanteDer).puntoDulce;
}

/** Abre/cierra el candado del punto de escucha — no mueve el asiento al
 * abrir ("arranca exactamente donde estaba"): la primera vez que se abre
 * en esta sesión, `asientoManualGuardado` se fija a la posición derivada
 * ACTUAL (mediatriz de los parlantes tal como están ahora, no la del
 * análisis original) antes de recalcular con ella. Cerrar NO borra
 * `asientoManualGuardado` — reabrir lo restituye tal cual.
 *
 * Confirma de inmediato (`recalcular`): antes alternar el candado sólo
 * mostraba una vista previa y quedaba a la espera del botón RECALCULAR, que
 * ya no existe — la vista 3D recalcula sola al volver, y esto hace lo mismo.
 * Sin esto, el plano mostraría un candado que las cifras de abajo no
 * reflejan. */
function setCandado(abierto: boolean): void {
  if (!ultimoAnalisis) return;
  const base = posicionBaseParaArrastre();
  if (!base) return;
  estado.candadoAbierto = abierto;
  if (abierto && asientoManualGuardado === null) {
    asientoManualGuardado = calcularDisposicionManual(ultimoAnalisis.sala, base.parlanteIzq, base.parlanteDer).puntoDulce;
  }
  const asientoAntes = asientoManualGuardado;
  recalcular();
  // `activarPestana` (dentro de `recalcular`) reinicia `asientoManualGuardado`
  // desde el snapshot: con el candado cerrado lo deja en `null`, y eso
  // destruiría el trabajo de arrastre que cerrar el candado promete conservar.
  if (!abierto) asientoManualGuardado = asientoAntes;
  actualizarUiCandado(abierto);
}

/** Trazo del candado abierto/cerrado — mismo ícono de líneas (Feather
 * "lock"/"unlock"), sólo cambia el atributo `d` del shackle; el resto del
 * SVG (el cuerpo, `<rect>`) es fijo. `stroke="currentColor"` en el propio
 * SVG (index.html) ya hereda el color del texto del botón, incluido el
 * cambio a `--warn` cuando está abierto (`.candado-btn[aria-pressed=true]`,
 * estilos.css) — aquí no hay que tocar color, sólo la forma. */
const CANDADO_SHACKLE_CERRADO = 'M7 11V7a5 5 0 0 1 10 0v4';
const CANDADO_SHACKLE_ABIERTO = 'M7 11V7a5 5 0 0 1 9.9-1';

/** Refleja el estado del candado en el botón (ícono + texto + aria-pressed). */
function actualizarUiCandado(abierto: boolean): void {
  const t = textosDe(idiomaActual).resultado.plano;
  const btn = document.getElementById('btn-candado');
  const texto = document.getElementById('btn-candado-texto');
  const shackle = document.getElementById('candado-shackle');
  if (btn) btn.setAttribute('aria-pressed', String(abierto));
  if (texto) texto.textContent = abierto ? t.candadoAbierto : t.candadoCerrado;
  if (shackle) shackle.setAttribute('d', abierto ? CANDADO_SHACKLE_ABIERTO : CANDADO_SHACKLE_CERRADO);
}

/** Si "Análisis original" (candado siempre cerrado) y "Modificado" difieren
 * en estado de candado, una diferencia de MÉTODO (asiento derivado vs.
 * arrastrado a mano) podría leerse como si fuera un efecto de mover los
 * parlantes — se declara explícitamente para que no se confunda una cosa
 * con la otra. */
function actualizarAvisoCandadoComparador(): void {
  const el = document.getElementById('candado-comparador-aviso');
  if (!el) return;
  const difiere = analisisOriginal !== null && analisisModificado !== null && analisisOriginal.candadoAbierto !== analisisModificado.candadoAbierto;
  el.classList.toggle('hidden', !difiere);
}

function mostrarPestanaModificado(): void {
  document.querySelector('[data-pestana="modificado"]')?.classList.remove('hidden');
}

/** Cambia de pestaña repintando el snapshot ya calculado — nunca recalcula
 * el motor. También retoma el arrastre desde donde quedó esa pestaña
 * (parlantes Y candado/asiento), no desde el estado de otra pestaña. */
function activarPestana(pestana: 'original' | 'modificado'): void {
  const snap = pestana === 'original' ? analisisOriginal : analisisModificado;
  if (!snap || !ultimoAnalisis) return;
  pestanaActiva = pestana;
  disposicionManual = { parlanteIzq: snap.disposicion.parlanteIzq, parlanteDer: snap.disposicion.parlanteDer };
  estado.candadoAbierto = snap.candadoAbierto;
  asientoManualGuardado = snap.candadoAbierto ? snap.disposicion.puntoDulce : null;
  pintarSnapshot(ultimoAnalisis, snap);
  document.querySelectorAll<HTMLButtonElement>('[data-pestana]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.pestana === pestana));
  });
  // Sólo "Modificado" recalculó con una disposición distinta — "Análisis
  // original" nunca cambia. El aviso vive en la banda de Resultado (las
  // pestañas están en "Explorar mi sala", otra pantalla): sin él, al volver
  // a Resultado no se sabría qué análisis muestran las cifras.
  document.getElementById('res-modificado-aviso')?.classList.toggle('hidden', pestana !== 'modificado');
}

/** "Recalcular": congela la posición actual del arrastre (parlantes y,
 * si el candado está abierto, el asiento) en un snapshot completo y lo
 * publica como la pestaña "Modificado" — la crea la primera vez, reemplaza
 * su contenido las veces siguientes (nunca hay una tercera pestaña). La
 * pestaña "Análisis original" nunca se toca. */
function recalcular(): void {
  if (!ultimoAnalisis) return;
  // Antes exigía disposicionManual (parlante movido) — con el candado
  // abierto puede haber trabajo que recalcular aunque nunca se haya
  // arrastrado un PARLANTE (sólo el asiento, o el candado recién abierto):
  // cualquiera de los dos cuenta como "hay algo que congelar".
  if (!disposicionManual && !estado.candadoAbierto) return;
  const base = posicionBaseParaArrastre();
  if (!base) return;
  const disposicion = estado.candadoAbierto
    ? calcularDisposicionAsientoManual(ultimoAnalisis.sala, base.parlanteIzq, base.parlanteDer, posicionBaseAsiento(base))
    : calcularDisposicionManual(ultimoAnalisis.sala, base.parlanteIzq, base.parlanteDer);
  analisisModificado = construirSnapshot(ultimoAnalisis, disposicion, estado.candadoAbierto);
  mostrarPestanaModificado();
  activarPestana('modificado');
}

/** El núcleo de "Analizar": calcula la parte compartida del análisis, la
 * disposición automática como pestaña "Análisis original", y resetea
 * cualquier pestaña "Modificado" previa — un "Analizar" nuevo siempre
 * vuelve a partir de cero. Separado de analizar() para poder llamarlo de
 * nuevo al cambiar de idioma sin forzar la navegación a esa pantalla. */
function renderizarResultado(): void {
  if (!estado.spk || !estado.amp) return;

  const spk = buscarParlante(estado.spk);
  const amp = buscarAmplificador(estado.amp);
  const streamer = estado.streamer ? buscarFuente(estado.streamer) : null;
  const dac = estado.dac ? buscarFuente(estado.dac) : null;

  const parlanteM = parlanteDelCatalogo(spk, idiomaActual);
  const ampM = amplificadorDelCatalogo(amp, idiomaActual);

  const sala: Sala = { anchoM: estado.W, largoM: estado.L, altoM: estado.H };
  const t = textosDe(idiomaActual);
  const nivelTexto = nivelTextoDe(estado.lvl, idiomaActual);
  const picoObjetivo = PICO_OBJETIVO_DB[NIVEL_MOTOR[estado.lvl]];

  const resCarga = evaluarCarga(parlanteM, ampM);
  const mCarga = modeloCarga(spk, amp, resCarga, idiomaActual);
  pintarCarga(mCarga, datoCarga(resCarga, spk));

  // Igual que resCarga: no depende de la disposición de parlantes, sólo
  // del equipo elegido — se calcula una sola vez por "Analizar".
  const resAmortiguamiento = evaluarAmortiguamiento(parlanteM, ampM);
  const mAmortiguamiento = modeloAmortiguamiento(resAmortiguamiento, idiomaActual);
  pintarAmortiguamiento(mAmortiguamiento, datoAmortiguamiento(resAmortiguamiento));

  let resPuenteStreamer: ResultadoPuenteImpedancias | null = null;
  let resRecorridoStreamer: ResultadoRecorridoVolumen | null = null;
  let mPuenteStreamer: ReturnType<typeof modeloPuente> | null = null;
  let mRecorridoStreamer: ReturnType<typeof modeloRecorrido> | null = null;
  if (streamer) {
    const streamerM = fuenteDelCatalogo(streamer, idiomaActual);
    resPuenteStreamer = evaluarPuenteImpedancias(streamerM, ampM);
    resRecorridoStreamer = evaluarRecorridoVolumen(streamerM, ampM);
    mPuenteStreamer = modeloPuente(streamer, amp, resPuenteStreamer, idiomaActual);
    mRecorridoStreamer = modeloRecorrido(streamer, amp, resRecorridoStreamer, idiomaActual);
    pintarGanancia('streamer', mPuenteStreamer, mRecorridoStreamer, datoPuente(resPuenteStreamer), datoRecorrido(resRecorridoStreamer));
  } else {
    pintarGanancia('streamer', null, null, '—', '—');
  }

  let resPuenteDac: ResultadoPuenteImpedancias | null = null;
  let resRecorridoDac: ResultadoRecorridoVolumen | null = null;
  let mPuenteDac: ReturnType<typeof modeloPuente> | null = null;
  let mRecorridoDac: ReturnType<typeof modeloRecorrido> | null = null;
  if (dac) {
    const dacM = fuenteDelCatalogo(dac, idiomaActual);
    resPuenteDac = evaluarPuenteImpedancias(dacM, ampM);
    resRecorridoDac = evaluarRecorridoVolumen(dacM, ampM);
    mPuenteDac = modeloPuente(dac, amp, resPuenteDac, idiomaActual);
    mRecorridoDac = modeloRecorrido(dac, amp, resRecorridoDac, idiomaActual);
    pintarGanancia('dac', mPuenteDac, mRecorridoDac, datoPuente(resPuenteDac), datoRecorrido(resRecorridoDac));
  } else {
    pintarGanancia('dac', null, null, '—', '—');
  }

  const materiales = {
    muroFrontal: estado.muroFrontal,
    muroPosterior: estado.muroPosterior,
    muroIzquierdo: estado.muroIzquierdo,
    muroDerecho: estado.muroDerecho,
    piso: estado.piso,
    techo: estado.techo,
  };
  const murosVista: MurosVista = {
    frontal: materiales.muroFrontal,
    posterior: materiales.muroPosterior,
    izquierdo: materiales.muroIzquierdo,
    derecho: materiales.muroDerecho,
  };

  // resReverb primero: evaluarModos necesita su frecuencia de Schroeder
  // como techo dinámico de listado (ver modos.ts, techoModosDesdeSchroeder)
  // para que la región que "Modos de sala" cubre y la región donde
  // "Reverberación" empieza a ser válida queden contiguas, sin hueco.
  const resReverb = evaluarReverberacion(sala, materiales);
  const mReverb = modeloReverberacion(resReverb, materiales, idiomaActual);
  pintarReverberacion(mReverb, datoReverberacion(resReverb));

  // resModos sólo depende de las dimensiones — se calcula una vez acá,
  // como el resto de ultimoAnalisis. El veredicto/pintado de la tarjeta
  // "Modos de sala" se recalcula por snapshot (construirSnapshot/
  // pintarSnapshot) porque ahora también depende de dónde cae el punto
  // dulce (evaluarNuloEscucha) — ver SnapshotAnalisis.mModos.
  const techoModosHz = techoModosDesdeSchroeder(resReverb.frecuenciaSchroederHz);
  const resModos = evaluarModos(sala, techoModosHz);
  pintarCurvasModales(construirCurvasModalesSvg(sala, resModos.agrupados, idiomaActual), t.motor.modos.curvasCaption);
  // Mismos modos, dibujados como marcas por eje en "Lectura general": sólo
  // depende de las dimensiones, así que se pinta una vez por Analizar.
  pintarGraficoModos(construirGraficoModosSvg(resModos.modos, resModos.agrupados, idiomaActual));

  // Modos tangenciales/oblicuos — calculado, SIN severidad (ver cabecera de
  // modos.ts): no entra a ningún veredicto, así que no hace falta pasar por
  // ultimoAnalisis/snapshot; se recalcula aquí mismo, mismo techo que la
  // lista de axiales, igual que pintarCurvasModales/pintarGraficoModos.
  const resModos3D = evaluarModos3D(sala, techoModosHz);
  pintarModos3D(modeloModos3D(resModos3D, techoModosHz, idiomaActual));

  ultimoAnalisis = {
    sala,
    spk,
    amp,
    parlanteM,
    ampM,
    streamer,
    dac,
    resCarga,
    mCarga,
    resAmortiguamiento,
    mAmortiguamiento,
    resPuenteStreamer,
    mPuenteStreamer,
    resRecorridoStreamer,
    mRecorridoStreamer,
    resPuenteDac,
    mPuenteDac,
    resRecorridoDac,
    mRecorridoDac,
    resModos,
    resReverb,
    mReverb,
    materiales,
    murosVista,
    nivelTexto,
    picoObjetivo,
  };

  configAnalizada = configDesdeEstado(estado);

  // "Analizar" nuevo siempre vuelve a partir de cero: candado cerrado y sin
  // posición manual de asiento guardada, igual que un sistema recién
  // elegido — nada de un arrastre de un análisis anterior sobrevive acá
  // (sí sobrevive un cierre/apertura del candado DENTRO del mismo análisis,
  // ver setCandado).
  estado.candadoAbierto = false;
  asientoManualGuardado = null;
  rackManual = null;
  mesaManual = null;
  analisisOriginal = construirSnapshot(ultimoAnalisis, calcularDisposicion(sala), false);
  analisisModificado = null;
  disposicionManual = null;
  pestanaActiva = 'original';
  document.querySelector('[data-pestana="original"]')?.setAttribute('aria-pressed', 'true');
  const pestanaModEl = document.querySelector('[data-pestana="modificado"]');
  pestanaModEl?.setAttribute('aria-pressed', 'false');
  pestanaModEl?.classList.add('hidden');
  document.getElementById('res-modificado-aviso')?.classList.add('hidden');

  pintarSnapshot(ultimoAnalisis, analisisOriginal);
  // Un análisis nuevo abre en "Lectura general", no en la pestaña que
  // hubiera quedado abierta del análisis anterior.
  controlPestanasRes?.activar(0);
}

function analizar(): void {
  renderizarResultado();
  ir('results');
}

/** Cambia el idioma activo: guarda la preferencia, repinta el cromo
 * estático (data-i18n), reformatea lo que no es data-i18n (dimensiones,
 * "falta elegir…", tarjetas .info ya elegidas) y, si ya hay una cadena
 * completa, vuelve a calcular el resultado en el nuevo idioma sin
 * navegar — el usuario puede estar todavía en la pantalla de configurar.
 * Esto reinicia a la pestaña "Análisis original" igual que un "Analizar"
 * nuevo — es el mismo recálculo completo, sólo disparado por otro gatillo. */
function cambiarIdioma(idioma: Idioma): void {
  if (idioma === idiomaActual) return;
  idiomaActual = idioma;
  guardarIdioma(idioma);
  aplicarCromoEstatico(idioma);
  actualizarTextosDimension();
  actualizarAlfas();
  actualizarBadgesNivelGenero();
  actualizarResumenSala();
  repintarMatchDelMes();

  (['spk', 'amp', 'streamer', 'dac'] as const).forEach((kind) => {
    const valor = estado[kind];
    const box = document.getElementById('info-' + kind);
    if (valor && box) box.innerHTML = infoHTML(kind, valor);
  });

  refrescar();
  renderizarResultado();
  repintarSistemas();
}

type InfoClave =
  | 'capas'
  | 'confianza'
  | 'potencia'
  | 'carga'
  | 'amortiguamiento'
  | 'ganancia'
  | 'modos'
  | 'filtroPeine'
  | 'triangulo'
  | 'reverberacion'
  | 'plano'
  | 'veredicto';

function abrirPopup(titulo: string, cuerpoHtml: string): void {
  const dialog = document.getElementById('info-popup') as HTMLDialogElement | null;
  const tituloEl = document.getElementById('info-popup-titulo');
  const cuerpoEl = document.getElementById('info-popup-cuerpo');
  if (!dialog || !tituloEl || !cuerpoEl) return;
  tituloEl.textContent = titulo;
  cuerpoEl.innerHTML = cuerpoHtml;
  if (!dialog.open) dialog.showModal();
}

/** Popup con la misma explicación de la pantalla "Guía del análisis"
 * (`info.*`), abierta desde el botón "i" de cada tarjeta — atajo
 * contextual, no reemplaza la guía completa (que además cubre capas y
 * confianza, sin tarjeta propia a la que atarse). */
function abrirInfoPopup(clave: InfoClave): void {
  const info = textosDe(idiomaActual).info[clave];
  abrirPopup(info.titulo, info.cuerpoHtml);
}

/** "Mis sistemas" guarda en localStorage — que en Safari por file:// o con los
 * datos del sitio bloqueados tira SecurityError. `null` = no hay dónde guardar. */
function almacenLocal(): AlmacenLike | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** ¿El navegador deja escribir de verdad? (una lectura no lo prueba) */
function almacenPermiteEscribir(): boolean {
  const a = almacenLocal();
  if (!a) return false;
  try {
    a.setItem(CLAVE_ALMACEN + '.prueba', '1');
    (a as Storage).removeItem(CLAVE_ALMACEN + '.prueba');
    return true;
  } catch {
    return false;
  }
}

function repintarSistemas(): void {
  pintarSistemas(sistemasGuardados.map((s) => modeloTarjetaSistema(s, idiomaActual)), idiomaActual);
  const pie = document.getElementById('sis-pie');
  const t = textosDe(idiomaActual).sistemas;
  if (pie) pie.textContent = almacenPermiteEscribir() ? t.pie : t.pieBloqueado;
}

/** Cuadro para nombrar y guardar el sistema que se está viendo en Resultado. */
function abrirGuardarSistema(): void {
  const t = textosDe(idiomaActual).sistemas;
  const cfg = configAnalizada;
  if (!cfg || !estado.spk || !estado.amp) {
    abrirPopup(t.guardarTitulo, cuerpoErrorHtml('sin-equipos', idiomaActual));
    return;
  }
  if (!cfg.ok) {
    abrirPopup(t.guardarTitulo, cuerpoErrorHtml(cfg.codigo, idiomaActual));
    return;
  }
  const sugerido = nombreSugerido(buscarParlante(cfg.config.spk).nombre, buscarAmplificador(cfg.config.amp).nombre);
  abrirPopup(t.guardarTitulo, cuerpoGuardarHtml(sugerido, idiomaActual));
  (document.getElementById('gs-nombre') as HTMLInputElement | null)?.select();
}

function confirmarGuardarSistema(nombre: string): void {
  const t = textosDe(idiomaActual).sistemas;
  const cfg = configAnalizada;
  const mostrarError = (codigo: keyof typeof t.error): void => {
    const el = document.getElementById('gs-error');
    if (!el) return;
    el.textContent = t.error[codigo];
    el.classList.remove('hidden');
  };
  if (!cfg || !cfg.ok) {
    mostrarError(cfg && !cfg.ok ? cfg.codigo : 'sin-equipos');
    return;
  }
  const r = guardarSistema(almacenLocal(), sistemasGuardados, nombre, configConPosiciones(cfg.config), Date.now());
  if (!r.ok) {
    mostrarError(r.codigo);
    return;
  }
  sistemasGuardados = r.sistemas;
  repintarSistemas();
  abrirPopup(t.guardadoTitulo, cuerpoGuardadoHtml(r.sistemas[0]!.nombre, idiomaActual));
}

/** La configuración a guardar: la del análisis (`configAnalizada`, calculada
 * al pulsar "Analizar", antes de cualquier movimiento) más la disposición que
 * se está viendo ahora. Se guarda lo que muestra la pestaña activa: con
 * «Modificado» activa, las posiciones de sus parlantes (y del asiento, si el
 * candado está abierto); con «Análisis original», ninguna — es la disposición
 * automática y se recalcula sola al abrir. Rack y mesa son de la sala, no de
 * una pestaña: se guardan si se movieron. `candadoAbierto` se pisa con el
 * valor del snapshot mostrado — el de `configAnalizada` quedó del instante en
 * que se analizó. */
function configConPosiciones(base: ConfiguracionGuardada): ConfiguracionGuardada {
  const snap = pestanaActiva === 'modificado' ? analisisModificado : null;
  return {
    ...base,
    candadoAbierto: snap?.candadoAbierto ?? false,
    posicionParlanteIzq: snap?.disposicion.parlanteIzq,
    posicionParlanteDer: snap?.disposicion.parlanteDer,
    posicionAsiento: snap?.candadoAbierto ? snap.disposicion.puntoDulce : undefined,
    posicionRack: rackManual ?? undefined,
    posicionMesa: mesaManual ?? undefined,
  };
}

/** Restaura las posiciones de un sistema guardado después de analizarlo —
 * mismo camino que volver de la vista 3D (`aplicarPosicionesSala3d`), con el
 * mismo recorte contra la sala (aquí las posiciones ya vienen validadas como
 * números finitos por `leerSistemas`, pero no necesariamente dentro de la
 * sala). Un sistema sin posiciones guardadas (todos los anteriores a esta
 * función, o guardados sobre «Análisis original») no cambia nada. */
function restaurarPosicionesGuardadas(c: ConfiguracionGuardada): void {
  if (!ultimoAnalisis) return;
  const r = recortarRetornoSala3d(
    { parlanteIzq: c.posicionParlanteIzq, parlanteDer: c.posicionParlanteDer, asiento: c.posicionAsiento, rack: c.posicionRack, mesa: c.posicionMesa },
    ultimoAnalisis.sala
  );
  if (r) aplicarPosicionesSala3d(r);
}

/** Vuelve a poner en los controles de Configurar lo que se guardó, pasando por
 * los mismos `pick`/`set*` de siempre (así el resumen, los pasos y las
 * validaciones no se enteran de que vino de un guardado). */
function aplicarConfiguracion(c: ConfiguracionGuardada): void {
  pick('spk', c.spk);
  pick('amp', c.amp);
  pick('streamer', c.streamer ?? '');
  pick('dac', c.dac ?? '');
  for (const [id, valor] of [['in-W', c.W], ['in-L', c.L], ['in-H', c.H]] as const) {
    const input = document.getElementById(id) as HTMLInputElement | null;
    if (!input) continue;
    input.value = String(valor);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
  const material = (id: string, valor: string, set: (v: never) => void): void => {
    const sel = document.getElementById(id) as HTMLSelectElement | null;
    if (sel) sel.value = valor;
    set(valor as never);
  };
  material('sel-murofrontal', c.muroFrontal, setMuroFrontal);
  material('sel-muroposterior', c.muroPosterior, setMuroPosterior);
  material('sel-muroizquierdo', c.muroIzquierdo, setMuroIzquierdo);
  material('sel-muroderecho', c.muroDerecho, setMuroDerecho);
  material('sel-piso', c.piso, setPiso);
  material('sel-techo', c.techo, setTecho);
  setNivel(c.lvl);
  setGenero(c.genero as Genero);
}

/** "Abrir": restaura la configuración y la analiza — se llega a Resultado. */
function abrirSistema(id: string): void {
  const s = sistemasGuardados.find((x) => x.id === id);
  if (!s) return;
  aplicarConfiguracion(s.config);
  analizar();
  restaurarPosicionesGuardadas(s.config);
}

function pedirEliminarSistema(id: string): void {
  const s = sistemasGuardados.find((x) => x.id === id);
  if (!s) return;
  const t = textosDe(idiomaActual).sistemas;
  abrirPopup(t.eliminarTitulo, cuerpoEliminarHtml(s.id, s.nombre, idiomaActual));
}

function confirmarEliminarSistema(id: string): void {
  const r = eliminarSistema(almacenLocal(), sistemasGuardados, id);
  const dialog = document.getElementById('info-popup') as HTMLDialogElement | null;
  if (r.ok) {
    sistemasGuardados = r.sistemas;
    repintarSistemas();
    dialog?.close();
  } else {
    abrirPopup(textosDe(idiomaActual).sistemas.eliminarTitulo, cuerpoErrorHtml(r.codigo, idiomaActual));
  }
}

/** Los botones de los cuadros de "Mis sistemas" se inyectan con innerHTML: un
 * solo listener delegado en el cuadro los atiende. */
function wireSistemas(): void {
  const dialog = document.getElementById('info-popup') as HTMLDialogElement | null;
  dialog?.addEventListener('click', (ev) => {
    const boton = (ev.target as HTMLElement).closest<HTMLElement>('[data-popup-accion]');
    if (!boton) return;
    const accion = boton.dataset.popupAccion;
    if (accion === 'cerrar') dialog.close();
    else if (accion === 'ir-sistemas') {
      dialog.close();
      ir('sistemas');
    } else if (accion === 'eliminar' && boton.dataset.id) confirmarEliminarSistema(boton.dataset.id);
  });
  dialog?.addEventListener('submit', (ev) => {
    const form = ev.target as HTMLFormElement;
    if (form.id !== 'form-guardar-sistema') return;
    ev.preventDefault();
    const nombre = (form.elements.namedItem('nombre') as HTMLInputElement | null)?.value ?? '';
    confirmarGuardarSistema(nombre);
  });
  document.getElementById('sis-lista')?.addEventListener('click', (ev) => {
    const boton = (ev.target as HTMLElement).closest<HTMLElement>('[data-sis-abrir], [data-sis-eliminar]');
    if (!boton) return;
    if (boton.dataset.sisAbrir) abrirSistema(boton.dataset.sisAbrir);
    else if (boton.dataset.sisEliminar) pedirEliminarSistema(boton.dataset.sisEliminar);
  });
  document.getElementById('btn-sis-ejemplo')?.addEventListener('click', () => {
    cargarEjemplo();
    ir('config');
  });
  document.querySelectorAll<HTMLButtonElement>('[data-nav-ir="sistemas"]').forEach((b) => {
    b.addEventListener('click', () => repintarSistemas());
  });
  document.getElementById('btn-contacto-sistemas')?.addEventListener('click', () => abrirContactoPopup());
}

/** Guardar y comparar con CUENTA (Análisis 2, Comparar, Descargar PDF del
 * informe) sigue diferido — necesita backend/auth — y sólo declara la
 * limitación. Guardar EN ESTE NAVEGADOR es "Mis sistemas" (`abrirGuardarSistema`). */
function abrirGuardarPopup(): void {
  const t = textosDe(idiomaActual).resultado;
  abrirPopup(t.guardarPopupTitulo, t.guardarPopupCuerpo);
}

/**
 * "Ver en AR" navega a ar.html (página separada, servida por red — ver
 * vite.ar.config.ts) siempre que haya red real (nunca por file://, mismo
 * guardia que ya usa enviarContacto). `ar.html` es quien decide qué
 * mostrar — WebXR real, Quick Look, el código QR de respaldo para
 * escritorio, o "no disponible" — porque es la única página que puede
 * correr el chequeo AUTORITATIVO (`soportaArInmersiva`,
 * `isSessionSupported('immersive-ar')`) sin infringir la regla de
 * `verificar-build.mjs`: ese chequeo (y `three.js`, que ar.html ya carga
 * aparte) no puede vivir en este archivo — `main.ts` se bundlea dentro
 * de `index.html`, que tiene que abrir por `file://` liviano, y el
 * propio build falla si el string "immersive-ar" se cuela ahí.
 *
 * Bug real encontrado en producción, reportado por el usuario ("en el
 * PC no genera el código QR"): la versión anterior de esta función SÍ
 * intentaba decidir acá mismo, con `tieneNavigatorXr` (sólo mira si
 * `navigator.xr` existe) en vez del chequeo autoritativo — y Chrome de
 * escritorio (Windows/Mac/Linux) SIEMPRE expone `navigator.xr` como
 * objeto, tenga o no una fuente XR real conectada (mismo hallazgo que ya
 * se había documentado para Chrome headless al verificar esta función
 * por primera vez). Con eso, cualquier PC con Chrome normal navegaba
 * derecho a `ar.html` sin pasar nunca por el código QR. Intentar
 * corregirlo con el chequeo autoritativo ACÁ (`await soportaArInmersiva`)
 * generaba el bug inverso: el string `"immersive-ar"` termina igual
 * dentro de `dist/index.html` sin importar si llega por import o
 * inline, así que el canario de `verificar-build.mjs` lo detecta y
 * rompe el build — la única forma correcta es no decidir acá.
 */
function irAVerEnAr(): void {
  if (!ultimoPlano) return;
  const estadoAr: EstadoAr = {
    sala: ultimoPlano.sala,
    parlanteIzq: ultimoPlano.disposicion.parlanteIzq,
    parlanteDer: ultimoPlano.disposicion.parlanteDer,
    asiento: ultimoPlano.disposicion.puntoDulce,
    muroFrontalVacio: ultimoPlano.murosVista.frontal === 'vacio',
    muroPosteriorVacio: ultimoPlano.murosVista.posterior === 'vacio',
    muroIzquierdoVacio: ultimoPlano.murosVista.izquierdo === 'vacio',
    muroDerechoVacio: ultimoPlano.murosVista.derecho === 'vacio',
  };
  const rutaAr = 'ar.html?' + codificarEstadoAr(estadoAr);

  if (location.protocol === 'file:') {
    const t = textosDe(idiomaActual).ar;
    abrirPopup(t.noSoportadoTitulo, t.noSoportadoCuerpo);
    return;
  }
  location.href = rutaAr;
}

/**
 * "Mover en 3D" navega a sala3d.html (página separada, servida por red): el
 * arrastre de parlantes, asiento, rack y mesa vive ahí, no en el plano. Por
 * qué una página aparte y no una sección de ésta: `three` no puede ser
 * alcanzable desde este archivo — `vite-plugin-singlefile` lo inlinearía en
 * `index.html` (ADR-011). Mismo traspaso que `irAVerEnAr`: la ida va por la
 * URL (aquí no hay forma de compartir memoria entre dos documentos HTML); la
 * vuelta, por `localStorage` + `history.back()` (`aplicarRetornoSala3d`).
 *
 * Lo que se manda es lo que el plano muestra AHORA (la disposición de la
 * pestaña activa), no lo recalculado: los parlantes siempre, el asiento sólo
 * con el candado abierto (cerrado, la página 3D lo deriva sola de los
 * parlantes — `calcularDisposicionManual` reproduce la disposición
 * automática exacta), y rack y mesa si ya se habían movido. Los materiales
 * de los muros, piso y techo son los del análisis mostrado; el resto de los
 * campos de la sala en 3D (apertura, elementos de muro, apoyo, asiento) los
 * lee de `estado`, donde hoy sólo valen sus valores por defecto.
 */
function irAMoverEn3d(): void {
  if (!ultimoAnalisis || !ultimoPlano) return;
  if (location.protocol === 'file:') {
    const t = textosDe(idiomaActual).sala3d;
    abrirPopup(t.noSoportadoTitulo, t.noSoportadoCuerpo);
    return;
  }
  const a = ultimoAnalisis;
  const d = ultimoPlano.disposicion;
  const formaParlante = formaDeParlante(a.spk);
  const estado3d: EstadoSala3d = {
    sala: ultimoPlano.sala,
    abiertaHacia: estado.abiertaHacia,
    tamanoAperturaM: estado.tamanoAperturaM,
    muroFrontal: a.materiales.muroFrontal,
    muroPosterior: a.materiales.muroPosterior,
    muroIzquierdo: a.materiales.muroIzquierdo,
    muroDerecho: a.materiales.muroDerecho,
    elementoMuroFrontal: estado.elementoMuroFrontal,
    elementoMuroPosterior: estado.elementoMuroPosterior,
    elementoMuroIzquierdo: estado.elementoMuroIzquierdo,
    elementoMuroDerecho: estado.elementoMuroDerecho,
    piso: a.materiales.piso,
    techo: a.materiales.techo,
    apoyoParlantes: estado.apoyoParlantes,
    asiento: estado.asiento,
    parlanteIzq: { presente: true, forma: formaParlante },
    parlanteDer: { presente: true, forma: formaParlante },
    amplificador: { presente: true, forma: formaDeAmplificador(a.amp) },
    streamer: { presente: a.streamer !== null, forma: a.streamer ? formaDeFuente(a.streamer) : FORMA_FUENTE_POR_DEFECTO },
    dac: { presente: a.dac !== null, forma: a.dac ? formaDeFuente(a.dac) : FORMA_FUENTE_POR_DEFECTO },
    posicionParlanteIzq: d.parlanteIzq,
    posicionParlanteDer: d.parlanteDer,
    posicionAsiento: estado.candadoAbierto ? d.puntoDulce : undefined,
    posicionRack: rackManual ?? undefined,
    posicionMesa: mesaManual ?? undefined,
  };
  try {
    // Un retorno viejo (de un viaje abandonado) no puede colarse como si
    // fuera de éste: se empieza siempre sin clave.
    localStorage.removeItem(CLAVE_RETORNO_SALA3D);
  } catch {
    // sin localStorage tampoco habrá retorno: la página 3D igual abre.
  }
  location.href = 'sala3d.html?' + codificarEstadoSala3d(estado3d);
}

/** Aplica al análisis en memoria lo que se movió en la vista 3D (o lo que
 * trae un sistema guardado): fija los overrides y recalcula, como si se
 * hubiera pulsado el viejo botón RECALCULAR. Rack y mesa no tienen efecto
 * acústico — sólo se recuerdan; si es lo único que se movió, no hay nada que
 * recalcular (no aparece una pestaña «Modificado» idéntica a la original).
 * Arrastrar el ASIENTO abre el candado; si no se arrastró, el candado queda
 * como estaba (con el candado cerrado, el asiento sigue a los parlantes y se
 * recalcula derivado, igual que en la vista 3D). `r` ya viene recortado. */
function aplicarPosicionesSala3d(r: RetornoSala3d): void {
  if (!ultimoAnalisis) return;
  if (r.rack) rackManual = r.rack;
  if (r.mesa) mesaManual = r.mesa;
  if (!r.parlanteIzq && !r.parlanteDer && !r.asiento) return;
  const base = posicionBaseParaArrastre();
  if (!base) return;
  disposicionManual = {
    parlanteIzq: r.parlanteIzq ?? base.parlanteIzq,
    parlanteDer: r.parlanteDer ?? base.parlanteDer,
  };
  if (r.asiento) {
    asientoManualGuardado = r.asiento;
    estado.candadoAbierto = true;
  }
  recalcular();
}

/**
 * Vuelta de `sala3d.html` (listener de `pageshow`, ver wireEventos): lee la
 * clave de `localStorage` que dejó «Listo», la BORRA en el mismo gesto (de un
 * solo uso) y, si hay un análisis en memoria, aplica lo que se movió.
 *
 * Sin análisis en memoria (carga en frío, o el navegador no restauró esta
 * página y la recargó) no hay a qué aplicarlo: se descarta, pero igual se
 * borra — una clave que sobrevive a su viaje se aplicaría después a otro
 * análisis. Es la misma limitación que ya tiene `ar.html` (ADR-006: el
 * estado del análisis vive en memoria, no en la URL): la vuelta sólo
 * conserva el análisis si el navegador restaura la página desde su caché.
 */
function aplicarRetornoSala3d(): void {
  let texto: string | null = null;
  try {
    texto = localStorage.getItem(CLAVE_RETORNO_SALA3D);
    if (texto !== null) localStorage.removeItem(CLAVE_RETORNO_SALA3D);
  } catch {
    return; // sin localStorage no hay retorno posible
  }
  if (!ultimoAnalisis) return;
  const r = leerRetornoSala3d(texto, ultimoAnalisis.sala);
  if (r) aplicarPosicionesSala3d(r);
}

/** Destino del enlace `mailto:` de respaldo cuando el sitio corre por
 * `file://` (ahí no se puede llamar a `/api/contact` — ni siquiera resuelve
 * a un host). Independiente de `CONTACT_TO_EMAIL` (esa es la variable de
 * entorno del lado del servidor); si esa dirección cambia, actualizar
 * también acá. */
const CONTACTO_EMAIL_FALLBACK = 'thehmcontacto@gmail.com';

/** `Date.now()` al abrir el diálogo — junto con el momento del envío,
 * alimenta el chequeo de "muy rápido" de `validarContacto` (ver
 * `packages/contact/src/contacto.ts`). */
let contactoAbiertoEnMs = 0;

/** `mensajePrefill` opcional — usado por el botón "Avisar al sitio sobre
 * este equipo" del buscador (ver wireFormularioManual) para precargar el
 * mensaje con la marca/modelo que no se pudo resolver. Sin argumento,
 * mismo comportamiento de siempre (formulario vacío). */
function abrirContactoPopup(mensajePrefill?: string): void {
  const dialog = document.getElementById('contacto-popup') as HTMLDialogElement | null;
  const form = document.getElementById('form-contacto') as HTMLFormElement | null;
  const estadoEl = document.getElementById('contacto-estado');
  if (!dialog || !form || !estadoEl) return;
  form.reset();
  if (mensajePrefill) {
    const mensajeEl = document.getElementById('ct-mensaje') as HTMLTextAreaElement | null;
    if (mensajeEl) mensajeEl.value = mensajePrefill;
  }
  estadoEl.classList.add('hidden');
  estadoEl.classList.remove('exito', 'error');
  contactoAbiertoEnMs = Date.now();
  dialog.showModal();
}

function leerEntradaContacto(form: HTMLFormElement): EntradaContacto {
  const datos = new FormData(form);
  return {
    nombre: String(datos.get('nombre') ?? '').trim(),
    email: String(datos.get('email') ?? '').trim(),
    mensaje: String(datos.get('mensaje') ?? ''),
    honeypot: String(datos.get('sitio_web') ?? ''),
    cargadoEnMs: contactoAbiertoEnMs,
    enviadoEnMs: Date.now(),
  };
}

function mostrarEstadoContacto(texto: string, clase: 'exito' | 'error' | null): void {
  const estadoEl = document.getElementById('contacto-estado');
  if (!estadoEl) return;
  estadoEl.innerHTML = texto;
  estadoEl.classList.remove('hidden', 'exito', 'error');
  if (clase) estadoEl.classList.add(clase);
}

/** El sitio tiene que seguir funcionando por `file://` (`docs/despliegue.md`)
 * — ahí un `fetch('/api/contact')` no falla de forma recuperable, la URL
 * ni siquiera resuelve a un host. Se detecta ANTES de intentar la red y se
 * muestra directo el enlace `mailto:` con el mensaje precargado, en vez de
 * un error de red genérico y confuso. */
function mostrarFallbackMailto(entrada: EntradaContacto): void {
  const asunto = encodeURIComponent(`Contacto — ${entrada.nombre || 'sin nombre'}`);
  const cuerpo = encodeURIComponent(entrada.mensaje);
  const mailto = `mailto:${CONTACTO_EMAIL_FALLBACK}?subject=${asunto}&body=${cuerpo}`;
  mostrarEstadoContacto(textosDe(idiomaActual).contacto.fallbackMailtoHtml({ mailto }), null);
}

async function enviarContacto(e: SubmitEvent): Promise<void> {
  e.preventDefault();
  const form = e.currentTarget as HTMLFormElement;
  const boton = document.getElementById('contacto-enviar') as HTMLButtonElement | null;
  const t = textosDe(idiomaActual).contacto;
  const entrada = leerEntradaContacto(form);

  // Validación client-side: feedback instantáneo, no es el borde de
  // seguridad real — eso vuelve a correr server-side en /api/contact.ts.
  const validacion = validarContacto(entrada);
  if (!validacion.ok) {
    mostrarEstadoContacto(t.error[validacion.codigo], 'error');
    return;
  }

  if (location.protocol === 'file:') {
    mostrarFallbackMailto(entrada);
    return;
  }

  if (boton) boton.disabled = true;
  mostrarEstadoContacto(t.enviando, null);

  try {
    const resp = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entrada),
    });
    const json = (await resp.json()) as { ok: boolean; codigo?: keyof typeof t.error };
    if (json.ok) {
      mostrarEstadoContacto(t.exito, 'exito');
      form.reset();
    } else {
      mostrarEstadoContacto(t.error[json.codigo ?? 'error-servidor'], 'error');
    }
  } catch {
    mostrarEstadoContacto(t.error['error-servidor'], 'error');
  } finally {
    if (boton) boton.disabled = false;
  }
}

// ── Muro de mensajes públicos (packages/mensajes, api/mensajes.ts) ──
// Mismo esqueleto que Contacto (validación client-side instantánea +
// borde real server-side), con dos diferencias: acá SÍ hay una lista
// pública para leer (no sólo un formulario), y no existe un respaldo
// tipo `mailto:` para `file://` — no hay forma de "publicar en una
// lista pública" ni de "leerla" sin red real, así que ese caso sólo
// declara la limitación.

/** `Date.now()` al entrar a la pantalla de Mensajes — alimenta el mismo
 * chequeo de "muy rápido" que ya usa Contacto, ver `validarMensaje`. */
let mensajesAbiertosEnMs = 0;

function leerEntradaMensaje(form: HTMLFormElement): EntradaMensaje {
  const datos = new FormData(form);
  return {
    nombre: String(datos.get('nombre') ?? '').trim(),
    email: String(datos.get('email') ?? '').trim(),
    mensaje: String(datos.get('mensaje') ?? ''),
    honeypot: String(datos.get('sitio_web') ?? ''),
    cargadoEnMs: mensajesAbiertosEnMs,
    enviadoEnMs: Date.now(),
  };
}

function mostrarEstadoMensajes(texto: string, clase: 'exito' | 'error' | null): void {
  const estadoEl = document.getElementById('mensajes-estado');
  if (!estadoEl) return;
  estadoEl.textContent = texto;
  estadoEl.classList.remove('hidden', 'exito', 'error');
  if (clase) estadoEl.classList.add(clase);
}

/** Trae la lista pública y la pinta — se llama cada vez que se navega a
 * "Mensajes" (nunca se cachea entre visitas, el dataset es chico) y de
 * nuevo justo después de publicar, para que el propio mensaje aparezca
 * sin recargar. Por `file://` no hay red real que alcanzar (ni para
 * leer ni para publicar) — se declara la limitación en vez de intentar
 * un `fetch` que nunca puede funcionar. */
async function cargarYRenderizarMensajes(): Promise<void> {
  const lista = document.getElementById('mensajes-lista');
  if (!lista) return;

  if (location.protocol === 'file:') {
    lista.innerHTML = estadoFileProtocolMensajesHtml(idiomaActual);
    return;
  }

  lista.innerHTML = estadoCargandoMensajesHtml(idiomaActual);
  try {
    const resp = await fetch('/api/mensajes');
    const json = (await resp.json()) as { ok: boolean; mensajes?: MensajePublico[] };
    if (json.ok && json.mensajes) {
      lista.innerHTML = listaMensajesHtml(json.mensajes, idiomaActual);
    } else {
      lista.innerHTML = estadoErrorMensajesHtml(idiomaActual);
    }
  } catch {
    lista.innerHTML = estadoErrorMensajesHtml(idiomaActual);
  }
}

async function enviarMensaje(e: SubmitEvent): Promise<void> {
  e.preventDefault();
  const form = e.currentTarget as HTMLFormElement;
  const boton = document.getElementById('mensajes-enviar') as HTMLButtonElement | null;
  const t = textosDe(idiomaActual).mensajes;
  const entrada = leerEntradaMensaje(form);

  // Validación client-side: feedback instantáneo, no es el borde de
  // seguridad real — eso vuelve a correr server-side en /api/mensajes.ts.
  const validacion = validarMensaje(entrada);
  if (!validacion.ok) {
    mostrarEstadoMensajes(t.error[validacion.codigo], 'error');
    return;
  }

  if (location.protocol === 'file:') {
    mostrarEstadoMensajes(t.fileProtocolAviso, null);
    return;
  }

  if (boton) boton.disabled = true;
  mostrarEstadoMensajes(t.enviando, null);

  try {
    const resp = await fetch('/api/mensajes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entrada),
    });
    const json = (await resp.json()) as { ok: boolean; codigo?: keyof typeof t.error };
    if (json.ok) {
      mostrarEstadoMensajes(t.exito, 'exito');
      form.reset();
      void cargarYRenderizarMensajes();
    } else {
      mostrarEstadoMensajes(t.error[json.codigo ?? 'error-servidor'], 'error');
    }
  } catch {
    mostrarEstadoMensajes(t.error['error-servidor'], 'error');
  } finally {
    if (boton) boton.disabled = false;
  }
}

function inicializarSplash(): void {
  iniciarContadorProof();
  iniciarNovedadesPopup();

  // "The Match Recomendado" corre una sola vez, contra la fecha real de
  // carga — determinístico por mes (ver datos/matchDelMes.ts), no depende
  // de nada que el usuario elija todavía.
  matchDelMesCache = elegirMatchDelMes(new Date());
  repintarMatchDelMes();
  if (matchDelMesCache) {
    for (const id of ['btn-cargar-ejemplo', 'btn-probar-ejemplo']) {
      const el = document.getElementById(id);
      if (el) el.hidden = false;
    }
    const guia = document.getElementById('btn-guia-hero');
    if (guia) guia.hidden = true;
  }
}

function repintarMatchDelMes(): void {
  pintarMatchDelMes(matchDelMesCache ? modeloMatchDelMes(matchDelMesCache, idiomaActual) : null);
}

const CLAVE_NOVEDADES_CERRADO = 'cadena.novedadesCerrado';

/** localStorage puede tirar (Safari sobre file://, modo privado en algunos
 * navegadores) — mismo try/catch que ya usa idioma.ts para
 * leerIdiomaGuardado/guardarIdioma: si no persiste, el popup simplemente
 * vuelve a aparecer en la próxima carga, nunca rompe el arranque. */
function novedadesYaCerradas(): boolean {
  try {
    return localStorage.getItem(CLAVE_NOVEDADES_CERRADO) === '1';
  } catch {
    return false;
  }
}

function marcarNovedadesCerradas(): void {
  try {
    localStorage.setItem(CLAVE_NOVEDADES_CERRADO, '1');
  } catch {
    // no persiste, pero no debe romper nada.
  }
}

/** Popup pequeño de "nuevas funciones" en la portada (splash.novedades*) —
 * aparece una vez, se cierra con la "×" y no vuelve a molestar en cargas
 * futuras del mismo navegador. */
function iniciarNovedadesPopup(): void {
  const popup = document.getElementById('novedades-popup');
  const cerrar = document.getElementById('novedades-cerrar');
  if (!popup || !cerrar) return;
  if (!novedadesYaCerradas()) popup.classList.remove('hidden');
  cerrar.addEventListener('click', () => {
    popup.classList.add('hidden');
    marcarNovedadesCerradas();
  });
}

/** Cuenta rápido de 0 al valor final de cada `.proof-num` — el sufijo ("+",
 * "%") vive en el propio `data-count-to` y se conserva tal cual, nunca se
 * cuenta. Arranca ~1,1s después de cargar, el mismo momento en que asienta
 * la animación del logo (`.the`/`.hm-base`, ver estilos.css) y en que
 * `.proof` termina su propio fundido — se lee como un solo gesto, no dos
 * animaciones sueltas. Con prefers-reduced-motion va directo al valor
 * final, sin conteo (mismo criterio que el resto de las animaciones del
 * sitio). */
function iniciarContadorProof(): void {
  const numeros = document.querySelectorAll<HTMLElement>('.proof-num[data-count-to]');
  if (!numeros.length) return;
  const reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducido) {
    numeros.forEach((el) => {
      el.textContent = el.dataset.countTo ?? '';
    });
    return;
  }
  const contar = (el: HTMLElement): void => {
    const m = (el.dataset.countTo ?? '').match(/^(\d+)(.*)$/);
    if (!m) return;
    const destino = parseInt(m[1]!, 10);
    const sufijo = m[2] ?? '';
    const inicio = performance.now();
    const duracionMs = 900;
    const easeOutQuart = (t: number): number => 1 - Math.pow(1 - t, 4);
    const frame = (ahora: number): void => {
      const t = Math.min(1, (ahora - inicio) / duracionMs);
      el.textContent = Math.round(destino * easeOutQuart(t)) + sufijo;
      if (t < 1) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  };
  setTimeout(() => numeros.forEach(contar), 1100);
}

/** Franja de datos del paso "Sala y escucha": volumen, RT60 estimado (rango
 * amoblado/vacío, sin veredicto) y — desde actualizarTextosDimension — el
 * primer modo axial. Todo sale del motor, con los materiales elegidos. */
function actualizarResumenSala(): void {
  const vol = document.getElementById('v-vol-franja');
  if (vol) vol.textContent = num(estado.W * estado.L * estado.H, 0, idiomaActual) + ' m³';
  const rt = document.getElementById('v-rt60');
  if (rt) {
    const res = evaluarReverberacion(
      { anchoM: estado.W, largoM: estado.L, altoM: estado.H },
      {
        muroFrontal: estado.muroFrontal,
        muroPosterior: estado.muroPosterior,
        muroIzquierdo: estado.muroIzquierdo,
        muroDerecho: estado.muroDerecho,
        piso: estado.piso,
        techo: estado.techo,
      }
    );
    rt.textContent = datoReverberacion(res);
  }
  actualizarErrorDimensiones();
}

/** Habilita/deshabilita las pestañas "Resultado", "Documento" y "AR" de
 * .head-nav según si ya existe un análisis real (`ultimoPlano`, misma
 * variable que ya usa irAVerEnAr() para su propio guardia) — evita
 * mostrar un informe vacío, intentar una sesión de AR sin geometría que
 * anclar, o entrar a un "Resultado" que sólo tiene guiones. Pedido
 * explícito del usuario: antes "Resultado" quedaba afuera de este
 * guardia a propósito (su estado sin analizar ya era un placeholder
 * honesto, no a medias) — ahora se suma al mismo mecanismo. Los botones
 * "← Volver al análisis" de Guía/Documento (`btn-info-volver-2`/
 * `btn-doc-volver-2`) no usan `data-nav-ir`, así que no se ven afectados
 * — sólo son alcanzables desde pantallas que ya exigen un análisis
 * previo (esas dos también están detrás de este mismo guardia). */
function actualizarNavHabilitada(): void {
  const disponible = ultimoPlano !== null;
  document.querySelectorAll<HTMLButtonElement>('[data-nav-ir="results"], [data-nav-ir="documento"]').forEach((b) => {
    b.disabled = !disponible;
  });
  const btnAr = document.getElementById('btn-nav-ar') as HTMLButtonElement | null;
  if (btnAr) btnAr.disabled = !disponible;
}

/** Desde la portada, cada concepto enlaza a su tarjeta de la Guía: la abre y
 * la deja a la vista. `clave` es la de `info.<clave>.titulo` (ver #s-info). */
function abrirTarjetaGuia(clave: string): void {
  const tarjeta = document.querySelector(`#s-info [data-i18n="info.${clave}.titulo"]`)?.closest('details');
  if (!tarjeta) return;
  // La tarjeta vive en el panel de un tema: hay que activar ese tema antes de
  // abrirla, o queda dentro de un panel oculto y no hay nada que mostrar.
  const panel = tarjeta.closest('[role="tabpanel"]');
  const paneles = [...document.querySelectorAll('#s-info [role="tabpanel"]')];
  if (panel) controlTemasGuia?.activar(paneles.indexOf(panel));
  tarjeta.open = true;
  tarjeta.scrollIntoView({ block: 'start' });
}

/** Carga en la cadena el sistema que el propio motor eligió este mes ("The
 * Match Recomendado", equipos reales, ver datos/matchDelMes.ts). No inventa
 * nada: sólo usa los ids ya calculados. */
function cargarEjemplo(): void {
  const m = matchDelMesCache;
  if (!m) return;
  pick('spk', m.parlanteId);
  pick('amp', m.amplificadorId);
  pick('streamer', m.streamerId ?? '');
  pick('dac', m.dacId ?? '');
  controlPasos?.ir(0);
}

function wireEventos(): void {
  document.getElementById('btn-entrar')?.addEventListener('click', () => ir('config'));
  document.getElementById('btn-cargar-ejemplo')?.addEventListener('click', () => cargarEjemplo());
  document.getElementById('btn-probar-ejemplo')?.addEventListener('click', () => {
    cargarEjemplo();
    ir('config');
  });
  document.querySelectorAll<HTMLButtonElement>('[data-abrir-equipo]').forEach((b) => {
    b.addEventListener('click', () => {
      (document.getElementById(`dlg-equipo-${b.dataset.abrirEquipo}`) as HTMLDialogElement | null)?.showModal();
    });
  });
  document.querySelectorAll<HTMLButtonElement>('[data-quitar-equipo]').forEach((b) => {
    b.addEventListener('click', () => {
      const kind = b.dataset.quitarEquipo as CategoriaLocal;
      quitarEquipo(kind);
    });
  });
  document.querySelectorAll<HTMLDialogElement>('dialog.equipo-dialogo').forEach((d) => {
    d.addEventListener('click', (ev) => {
      if (ev.target === d) d.close();
    });
    d.querySelector('[data-cerrar-dialogo]')?.addEventListener('click', () => d.close());
  });
  document.getElementById('btn-info-volver-2')?.addEventListener('click', () => ir('results'));
  document.getElementById('btn-guardar')?.addEventListener('click', () => abrirGuardarSistema());
  document.getElementById('btn-guardar-res')?.addEventListener('click', () => abrirGuardarSistema());
  wireSistemas();
  document.getElementById('btn-ver-original')?.addEventListener('click', () => activarPestana('original'));
  controlPestanasRes = iniciarPestanas(document.getElementById('res-tabs'));
  controlTemasGuia = iniciarPestanas(document.getElementById('info-temas'), 'vertical');

  // Navegación de las 6 secciones (.head-nav, ver estilos.css) — un solo
  // listener delegado por tipo de botón, en vez de uno por pantalla:
  // los 5 destinos alcanzables con ir() comparten el mismo atributo
  // data-nav-ir; AR es un caso aparte (página distinta, con su propio
  // chequeo de soporte ya resuelto en irAVerEnAr()). El resaltado del
  // botón activo (aria-current) lo actualiza ir() mismo, en
  // vista/pantallas.ts — corre para cualquier navegación, no sólo la
  // disparada desde acá.
  document
    .querySelectorAll<HTMLButtonElement>('.head-nav-btn[data-nav-ir], .pc-enlace[data-nav-ir], .pc-carril-item[data-nav-ir], .pc-cta[data-nav-ir], .pc-btn-linea[data-nav-ir], .res-btn[data-nav-ir]')
    .forEach((boton) => {
      const clave = boton.dataset.infoAbrir;
      boton.addEventListener('click', () => {
        ir(boton.dataset.navIr as Pantalla, clave ? () => abrirTarjetaGuia(clave) : undefined);
      });
    });
  document.getElementById('btn-nav-ar')?.addEventListener('click', () => irAVerEnAr());

  // "Documento" (#s-documento) ahora SÍ tiene una entrada visible (la
  // pestaña "Documento" de arriba) — ya no es una pantalla oculta
  // alcanzable sólo desde la consola. Se habilita recién con un análisis
  // real (ver actualizarNavHabilitada()) para no mostrar un informe vacío
  // a quien todavía no configuró nada. "Análisis 2"/"Comparar"/"Descargar
  // PDF", adentro de esa pantalla, siguen reusando el mismo popup que
  // #btn-guardar.
  document.getElementById('btn-doc-volver-2')?.addEventListener('click', () => ir('results'));
  document.getElementById('btn-doc-comparar')?.addEventListener('click', () => abrirGuardarPopup());
  document.getElementById('btn-doc-pdf')?.addEventListener('click', () => abrirGuardarPopup());
  document.querySelector('[data-doc-tab="2"]')?.addEventListener('click', () => abrirGuardarPopup());

  document.querySelectorAll<HTMLButtonElement>('.infobtn[data-info]').forEach((b) => {
    // Varios infobtn viven ahora dentro de un <summary> (cada fila de
    // evidencia es un <details>) — sin esto, el click abriría el popup Y
    // además togglearía el acordeón, porque el navegador interpreta
    // cualquier click dentro de <summary> como "abrir/cerrar" salvo que se
    // le haga preventDefault().
    b.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      abrirInfoPopup(b.dataset.info as InfoClave);
    });
  });
  const infoPopup = document.getElementById('info-popup') as HTMLDialogElement | null;
  document.getElementById('info-popup-cerrar')?.addEventListener('click', () => infoPopup?.close());
  infoPopup?.addEventListener('click', (e) => {
    if (e.target === infoPopup) infoPopup.close();
  });

  document.getElementById('btn-contacto-splash')?.addEventListener('click', () => abrirContactoPopup());
  document.getElementById('btn-contacto-config')?.addEventListener('click', () => abrirContactoPopup());
  document.getElementById('btn-contacto-config-foot')?.addEventListener('click', () => abrirContactoPopup());
  document.getElementById('btn-contacto-resultado')?.addEventListener('click', () => abrirContactoPopup());
  document.getElementById('btn-contacto-sala')?.addEventListener('click', () => abrirContactoPopup());
  document.getElementById('btn-contacto-info')?.addEventListener('click', () => abrirContactoPopup());
  document.getElementById('btn-contacto-documento')?.addEventListener('click', () => abrirContactoPopup());
  document.getElementById('btn-contacto-mensajes')?.addEventListener('click', () => abrirContactoPopup());
  const contactoPopup = document.getElementById('contacto-popup') as HTMLDialogElement | null;
  document.getElementById('contacto-cerrar')?.addEventListener('click', () => contactoPopup?.close());
  contactoPopup?.addEventListener('click', (e) => {
    if (e.target === contactoPopup) contactoPopup.close();
  });
  document.getElementById('form-contacto')?.addEventListener('submit', enviarContacto);

  // Muro de mensajes públicos: cargar la lista fresca cada vez que se
  // navega a la pantalla (además del cambio de pantalla en sí, que ya
  // manejan los `data-nav-ir` genéricos de más abajo) y publicar.
  document.querySelectorAll<HTMLButtonElement>('[data-nav-ir="mensajes"]').forEach((b) => {
    b.addEventListener('click', () => {
      mensajesAbiertosEnMs = Date.now();
      void cargarYRenderizarMensajes();
    });
  });
  document.getElementById('form-mensajes')?.addEventListener('submit', enviarMensaje);

  wireCampoDim('in-W', 'W');
  wireCampoDim('in-L', 'L');
  wireCampoDim('in-H', 'H');

  document.querySelectorAll<HTMLButtonElement>('.cfg-seg3 button[data-lvl]').forEach((b) => {
    b.addEventListener('click', () => setNivel(b.dataset.lvl as NivelUI));
  });

  document.getElementById('sel-murofrontal')?.addEventListener('change', (e) => setMuroFrontal((e.target as HTMLSelectElement).value as MaterialMuro));
  document.getElementById('sel-muroposterior')?.addEventListener('change', (e) => setMuroPosterior((e.target as HTMLSelectElement).value as MaterialMuro));
  document.getElementById('sel-muroizquierdo')?.addEventListener('change', (e) => setMuroIzquierdo((e.target as HTMLSelectElement).value as MaterialMuro));
  document.getElementById('sel-muroderecho')?.addEventListener('change', (e) => setMuroDerecho((e.target as HTMLSelectElement).value as MaterialMuro));
  document.getElementById('sel-piso')?.addEventListener('change', (e) => setPiso((e.target as HTMLSelectElement).value as MaterialPiso));
  document.getElementById('sel-techo')?.addEventListener('change', (e) => setTecho((e.target as HTMLSelectElement).value as MaterialTecho));

  document.querySelectorAll<HTMLButtonElement>('.cfg-seg3 button[data-genero]').forEach((b) => {
    b.addEventListener('click', () => setGenero(b.dataset.genero as Genero));
  });

  document.querySelectorAll<HTMLButtonElement>('.segs button[data-vista]').forEach((b) => {
    b.addEventListener('click', () => setVistaPlano(b.dataset.vista as Vista));
  });

  document.querySelectorAll<HTMLButtonElement>('[data-pestana]').forEach((b) => {
    b.addEventListener('click', () => activarPestana(b.dataset.pestana as 'original' | 'modificado'));
  });
  document.getElementById('btn-candado')?.addEventListener('click', () => setCandado(!estado.candadoAbierto));
  document.getElementById('btn-ver-ar')?.addEventListener('click', irAVerEnAr);
  document.getElementById('btn-mover-3d')?.addEventListener('click', irAMoverEn3d);
  // `pageshow` y no `DOMContentLoaded`: es el único evento que también
  // dispara cuando el navegador RESTAURA esta página desde su caché de
  // adelante/atrás (bfcache) al volver de `sala3d.html` con `history.back()`
  // — ahí no se vuelve a ejecutar ningún script, y la memoria del análisis
  // (`ultimoAnalisis`, las pestañas) sigue intacta, igual que con `ar.html`.
  window.addEventListener('pageshow', aplicarRetornoSala3d);

  document.getElementById('btn-an')?.addEventListener('click', analizar);

  document.querySelectorAll<HTMLButtonElement>('[data-idioma]').forEach((b) => {
    b.addEventListener('click', () => cambiarIdioma(b.dataset.idioma as Idioma));
  });
}

// Vercel Web Analytics: sin cookies, visitante identificado por un hash
// de la request que se descarta a las 24 h (ver public/privacy.html) —
// nunca corre por file:// (ahí `inject()` intentaría cargar un script
// desde una ruta relativa que no resuelve a ningún host, mismo problema
// ya resuelto para el formulario de contacto en `enviarContacto`).
function inicializarAnalytics(): void {
  if (location.protocol === 'file:') return;
  inicializarVercelAnalytics();
}

function main(): void {
  inicializarAnalytics();
  inicializarSplash();
  aplicarCromoEstatico(idiomaActual);
  wireEventos();
  iniciarBuscadorEquipos();

  const escala = document.getElementById('pw-scale');
  if (escala) construirEscala(escala);

  actualizarTextosDimension();
  actualizarAlfas();
  actualizarBadgesNivelGenero();
  actualizarResumenSala();
  actualizarNavHabilitada();
  controlPasos = iniciarPasos();
  refrescar();
  sistemasGuardados = leerSistemas(almacenLocal());
  repintarSistemas();

  // Hook de devtools, ya no el único camino a "Documento" (tiene su propia
  // pestaña en .head-nav) — se conserva como atajo para saltar la
  // deshabilitación de la pestaña durante pruebas manuales.
  (window as unknown as { ir: typeof ir }).ir = ir;
}

main();
