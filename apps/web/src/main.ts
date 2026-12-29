import './estilos.css';
import { inject as inicializarVercelAnalytics } from '@vercel/analytics';
import { CATALOGO } from '../../../packages/data/src/catalogo.ts';
import { calcularDisposicion, calcularDisposicionManual, calcularDisposicionAsientoManual } from '../../../packages/engine/src/sala.ts';
import type { Sala, DisposicionSala, Punto } from '../../../packages/engine/src/sala.ts';
import { evaluarPotencia, PICO_OBJETIVO_DB } from '../../../packages/engine/src/potencia.ts';
import { evaluarCarga } from '../../../packages/engine/src/carga.ts';
import { evaluarAmortiguamiento } from '../../../packages/engine/src/amortiguamiento.ts';
import type { ResultadoPuenteImpedancias, ResultadoRecorridoVolumen } from '../../../packages/engine/src/ganancia.ts';
import { evaluarModos3D, evaluarNuloEscucha, evaluarAcoplamientoModal } from '../../../packages/engine/src/modos.ts';
import { evaluarReverberacion, ABSORCION_MURO_BANDAS, ABSORCION_PISO_BANDAS, ABSORCION_TECHO_BANDAS } from '../../../packages/engine/src/reverberacion.ts';
import type { MaterialMuro, MaterialPiso, MaterialTecho, Materiales } from '../../../packages/engine/src/reverberacion.ts';
import { frecuenciaModoAxialHz } from '../../../packages/engine/src/unidades.ts';
import { evaluarFiltroPeine, evaluarAnguloEscucha } from '../../../packages/engine/src/colocacion.ts';
import type { Genero } from '../../../packages/engine/src/genero.ts';
import { CREST_FACTOR_DB } from '../../../packages/engine/src/genero.ts';
import { peorConfianza } from '../../../packages/engine/src/tipos.ts';
import type { Idioma } from '../../../packages/data/src/idioma.ts';
import { validarContacto } from '../../../packages/contact/src/contacto.ts';
import type { EntradaContacto } from '../../../packages/contact/src/contacto.ts';
import { validarMensaje } from '../../../packages/mensajes/src/mensajes.ts';
import type { EntradaMensaje, MensajePublico } from '../../../packages/mensajes/src/mensajes.ts';
import { construirFuenteWeb } from '../../../packages/buscador/src/buscador.ts';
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
import type { AlmacenLike, ConfiguracionGuardada, EstadoGuardable, SistemaGuardado } from './datos/sistemasGuardados.ts';
import { destinoConfigurar, HASH_VISTA_SIMPLE, PAGINA_SALA3D } from './sala3d/destinoConfigurar.ts';
import { CLAVE_CONFIGURADOR, leerConfigurador, serializarConfigurador } from './sala3d/estadoConfigurador.ts';
import type { CategoriaEquipo, EstadoConfigurador } from './sala3d/estadoConfigurador.ts';
import { configuradorDesdeConfig, configuradorDesdeVistaSimple, posicionesDeConfigurador } from './sala3d/sistemasSala3d.ts';
import type { SistemaVistaSimple } from './sala3d/sistemasSala3d.ts';
import { mandarEquiposEnViaje, recibirEquiposEnViaje } from './datos/equiposEnViaje.ts';
import type { AlmacenSesion } from './datos/equiposEnViaje.ts';
import { modeloTarjetaSistema, nombreSugerido, cuerpoGuardarHtml, cuerpoGuardadoHtml, cuerpoEliminarHtml, cuerpoErrorHtml } from './vista/sistemas.ts';
import { filasResumenConfig, requeridosCompletos } from './vista/resumenConfig.ts';
import { LIMITES_DIMENSION_M, validarDimension } from './vista/dimensiones.ts';
import type { DimensionSala } from './vista/dimensiones.ts';
import type { DatosResumenConfig } from './vista/resumenConfig.ts';
import { infoHtmlParlante, infoHtmlAmplificador, infoHtmlFuente } from './vista/selectores.ts';
import { pasoLocal, prepararBusquedaWeb, interpretarRespuestaWeb, textoEstadoBusqueda, combinarResultados, ESPERA_BUSQUEDA_WEB_MS, RUTA_BUSQUEDA_WEB } from './datos/busquedaEquipos.ts';
import type { CategoriaLocal, EquipoCatalogo } from './datos/buscadorLocal.ts';
import { registrarEquipo, buscarEnRegistro } from './datos/registroEquipos.ts';
import { modeloListaResultados, modeloEstadoBusqueda, modeloPanelManual, modeloBuscando } from './vista/resultadosBusqueda.ts';
import { listaMensajesHtml, estadoCargandoMensajesHtml, estadoErrorMensajesHtml, estadoFileProtocolMensajesHtml } from './vista/mensajes.ts';
import { construirEscala } from './vista/medidor.ts';
import { construirPlanoSvg } from './vista/plano.ts';
import type { MurosVista, Vista } from './vista/plano.ts';
import { recortarRetornoSala3d } from './sala3d/retorno.ts';
import type { RetornoSala3d } from './sala3d/retorno.ts';
import { analizarCompartido, construirSnapshot as construirSnapshotAnalisis, NIVEL_MOTOR } from './vista/analisis.ts';
import type { AnalisisCompartido, SnapshotAnalisis } from './vista/analisis.ts';
import { construirCurvasModalesSvg } from './vista/curvamodal.ts';
import { construirGraficoModosSvg } from './vista/graficoModos.ts';
import {
  modeloModos3D,
  modeloUbicacionParlantes,
  modeloResumenFinal,
  modeloNotaSinDatos,
  modeloRecomendacionesTop,
  modeloDocumento,
} from './vista/resultado.ts';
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
import { especParlante, especAmplificador, especFuente } from './datos/etiquetas.ts';
import { num, numConSigno } from './formato/numeros.ts';
import { idiomaInicial, guardarIdioma, aplicarCromoEstatico, textosDe } from './idioma/idioma.ts';
import { codificarEstadoAr } from './ar/estadoUrl.ts';
import type { EstadoAr } from './ar/estadoUrl.ts';

let idiomaActual: Idioma = idiomaInicial();

/** La parte del análisis que no depende de dónde están los parlantes, y el
 * snapshot de una disposición: el cálculo vive en `vista/analisis.ts`, que
 * comparte la sala 3D; aquí sólo se guarda y se pinta. */
type UltimoAnalisis = AnalisisCompartido;

/** "The Match Recomendado" se calcula UNA sola vez al cargar (no depende
 * de nada que el usuario elija) y se cachea acá — cambiar de idioma sólo
 * re-redacta el mismo resultado, nunca vuelve a correr el motor sobre
 * todo el catálogo. */
let matchDelMesCache: ReturnType<typeof elegirMatchDelMes> = null;

/** La persona entró a la vista simple (o la sala 3D no puede abrir): mientras
 * esta página esté abierta, «Configurar» del menú y de Mis sistemas la deja
 * en los formularios en vez de llevarla a la sala 3D (ADR-020). Vive en
 * memoria, como el análisis (ADR-006): recargar vuelve a la portada. */
let enVistaSimple = false;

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
  // en el plano sino en la sala 3D (`irAMoverEn3d`); el plano es sólo lectura.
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

/** El mismo instante que `configAnalizada`, sin validar contra el catálogo:
 * «Mover en 3D» lleva también un equipo hallado en internet (ADR-021), que
 * Mis sistemas no guarda. */
let estadoAnalizado: Omit<SistemaVistaSimple, 'posicionParlanteIzq' | 'posicionParlanteDer' | 'posicionAsiento'> | null = null;

/** El sistema guardado que «Vista simple» de Mis sistemas abrió aquí: lo que
 * sólo conoce la sala 3D (subwoofers, elementos del muro…) sale de él si se
 * pulsa «Mover en 3D», y no de lo último de la sala 3D (ADR-021). Llegar
 * desde la sala 3D lo suelta. */
let sistemaAbiertoEnVistaSimple: ConfiguracionGuardada | null = null;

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
interface PanelBuscador {
  kind: CategoriaLocal;
  input: HTMLInputElement;
  panel: HTMLElement;
}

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
function mostrarPanelManual(p: PanelBuscador, textoEstado: string | null, marca: string, modelo: string, locales: readonly EquipoCatalogo[] = []): void {
  const estadoHtml = textoEstado ? modeloEstadoBusqueda(textoEstado) : '';
  // Lo que el catálogo ya sugirió sigue arriba, en la misma lista: la búsqueda
  // en internet no encontró más, pero la persona puede elegir uno de esos.
  mostrarPanelBuscador(p, modeloListaResultados(locales, p.kind, idiomaActual, true) + estadoHtml + modeloPanelManual(p.kind, idiomaActual));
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
 * Un solo buscador (pedido del dueño, 2026-12-27: «que no separe entre
 * catálogo y web»): un campo y una sola lista. Al escribir, el catálogo
 * curado responde al instante (Fuse.js, el texto entero como una sola
 * consulta). Si no tiene lo tipeado —nada, o sólo algo parecido—, la
 * búsqueda en internet (`/api/buscar-equipo`) sigue sola a los 600 ms sin
 * tecleo (`programarBusquedaWebAutomatica`) y lo hallado se suma a la misma
 * lista. Las decisiones viven en `datos/busquedaEquipos.ts`, compartidas
 * con la sala 3D.
 *
 * `forzarWeb`: busca en internet ya. La disparan el temporizador, la tecla
 * Enter y el botón «Mi equipo no está en la lista» (cuando el catálogo tiene
 * una coincidencia clara y por eso la búsqueda no siguió sola).
 *
 * Con la lista vacía, lo hallado se elige solo (un equipo fuera del catálogo
 * se busca sin elegir nada); con sugerencias del catálogo a la vista, entra
 * primero en la lista y la persona elige.
 */
async function ejecutarBusqueda(p: PanelBuscador, forzarWeb = false): Promise<void> {
  const texto = p.input.value.trim();
  const paso = pasoLocal(p.kind, texto);
  const locales = paso.explorando ? [] : paso.resultados;

  if (!forzarWeb) {
    if (!paso.buscarEnInternet) {
      mostrarPanelBuscador(p, modeloListaResultados(paso.resultados, p.kind, idiomaActual, !paso.explorando, !paso.explorando));
      return;
    }
    mostrarPanelBuscador(p, modeloListaResultados(locales, p.kind, idiomaActual, true) + modeloBuscando(idiomaActual));
    programarBusquedaWebAutomatica(p);
    return;
  }

  const prep = prepararBusquedaWeb(p.kind, texto, location.protocol);
  if (prep.tipo === 'manual') {
    mostrarPanelManual(p, textoEstadoBusqueda(prep.motivo, idiomaActual), prep.marca, prep.modelo, locales);
    return;
  }
  if (busquedaWebEnCurso.get(p.kind) === texto) return; // ya hay una búsqueda idéntica en vuelo

  mostrarPanelBuscador(p, modeloListaResultados(locales, p.kind, idiomaActual, true) + modeloBuscando(idiomaActual));
  busquedaWebEnCurso.set(p.kind, texto);
  try {
    const res = await fetch(RUTA_BUSQUEDA_WEB, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(prep.cuerpo),
    });
    const datos: unknown = await res.json().catch(() => null); // un 404 viene sin cuerpo
    const respuesta = interpretarRespuestaWeb(datos, res.status);
    if (p.input.value.trim() !== texto) return; // el usuario ya tipeó otra cosa: esta respuesta quedó obsoleta
    if (respuesta.tipo === 'encontrado') {
      registrarEquipo(respuesta.equipo);
      if (locales.length === 0) elegirEquipoEncontrado(p, respuesta.equipo.id, respuesta.equipo.nombre);
      else mostrarPanelBuscador(p, modeloListaResultados(combinarResultados<EquipoCatalogo>(respuesta.equipo, locales), p.kind, idiomaActual, true));
    } else {
      mostrarPanelManual(p, textoEstadoBusqueda(respuesta.motivo, idiomaActual), prep.marca, prep.modelo, locales);
    }
  } catch {
    if (p.input.value.trim() === texto) mostrarPanelManual(p, textoEstadoBusqueda('error', idiomaActual), prep.marca, prep.modelo, locales);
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
      if (target.closest('.buscar-no-esta')) {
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

/** El snapshot de UNA disposición (vista/analisis.ts, construirSnapshot),
 * con el nivel y el género que tiene la pantalla en el momento de llamar —
 * igual que cuando este cálculo vivía aquí. `candadoAbierto` es el estado del
 * candado CON el que se generó esta `disposicion`, para que un snapshot ya
 * congelado («Análisis original») nunca cambie de opinión. */
function construirSnapshot(a: UltimoAnalisis, disposicion: DisposicionSala, candadoAbierto: boolean): SnapshotAnalisis {
  return construirSnapshotAnalisis(a, disposicion, candadoAbierto, estado.lvl, estado.genero, idiomaActual);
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
  pintarFiltroPeine(snap.mFiltroPeine, datoFiltroPeine(snap.resFiltroPeine));
  pintarTrianguloEscucha(snap.mTriangulo, datoTriangulo(snap.resAngulo));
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

  const sala: Sala = { anchoM: estado.W, largoM: estado.L, altoM: estado.H };
  const t = textosDe(idiomaActual);
  const materiales: Materiales = {
    muroFrontal: estado.muroFrontal,
    muroPosterior: estado.muroPosterior,
    muroIzquierdo: estado.muroIzquierdo,
    muroDerecho: estado.muroDerecho,
    piso: estado.piso,
    techo: estado.techo,
  };
  // El cálculo (vista/analisis.ts) es el mismo que usa la sala 3D; aquí sólo
  // se pinta, en el mismo orden de siempre.
  const a = analizarCompartido(
    {
      spk: buscarParlante(estado.spk),
      amp: buscarAmplificador(estado.amp),
      streamer: estado.streamer ? buscarFuente(estado.streamer) : null,
      dac: estado.dac ? buscarFuente(estado.dac) : null,
      sala,
      materiales,
      lvl: estado.lvl,
    },
    idiomaActual
  );

  pintarCarga(a.mCarga, datoCarga(a.resCarga, a.spk));
  pintarAmortiguamiento(a.mAmortiguamiento, datoAmortiguamiento(a.resAmortiguamiento));
  if (a.mPuenteStreamer && a.mRecorridoStreamer && a.resPuenteStreamer && a.resRecorridoStreamer) {
    pintarGanancia('streamer', a.mPuenteStreamer, a.mRecorridoStreamer, datoPuente(a.resPuenteStreamer), datoRecorrido(a.resRecorridoStreamer));
  } else {
    pintarGanancia('streamer', null, null, '—', '—');
  }
  if (a.mPuenteDac && a.mRecorridoDac && a.resPuenteDac && a.resRecorridoDac) {
    pintarGanancia('dac', a.mPuenteDac, a.mRecorridoDac, datoPuente(a.resPuenteDac), datoRecorrido(a.resRecorridoDac));
  } else {
    pintarGanancia('dac', null, null, '—', '—');
  }
  pintarReverberacion(a.mReverb, datoReverberacion(a.resReverb));

  // Los modos (sólo dependen de las dimensiones) se dibujan una vez por
  // Analizar: curvas, marcas por eje en "Lectura general" y la lista de
  // tangenciales/oblicuos — esta última, calculada SIN severidad (ver cabecera
  // de modos.ts): no entra a ningún veredicto, con el mismo techo que la lista
  // de axiales.
  pintarCurvasModales(construirCurvasModalesSvg(sala, a.resModos.agrupados, idiomaActual), t.motor.modos.curvasCaption);
  pintarGraficoModos(construirGraficoModosSvg(a.resModos.modos, a.resModos.agrupados, idiomaActual));
  const resModos3D = evaluarModos3D(sala, a.techoModosHz);
  pintarModos3D(modeloModos3D(resModos3D, a.techoModosHz, idiomaActual));

  ultimoAnalisis = a;

  configAnalizada = configDesdeEstado(estado);
  estadoAnalizado = {
    spk: estado.spk,
    amp: estado.amp,
    dac: estado.dac,
    streamer: estado.streamer,
    W: estado.W,
    L: estado.L,
    H: estado.H,
    lvl: estado.lvl,
    genero: estado.genero,
    muroFrontal: estado.muroFrontal,
    muroPosterior: estado.muroPosterior,
    muroIzquierdo: estado.muroIzquierdo,
    muroDerecho: estado.muroDerecho,
    piso: estado.piso,
    techo: estado.techo,
  };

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
  // Analizar es de la vista simple: quien lo hace está en ella (ADR-020).
  enVistaSimple = true;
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
  pintarSistemas(
    sistemasGuardados.map((s) => modeloTarjetaSistema(s, idiomaActual)),
    idiomaActual,
    location.protocol !== 'file:'
  );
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
  return { ...base, ...posicionesMostradas() };
}

/** Lo que muestra el plano ahora (lo usan «Guardar» y «Mover en 3D»): los
 * parlantes de la pestaña «Modificado» si es la activa (con «Análisis
 * original», ninguno: la disposición automática), el asiento sólo con el
 * candado abierto, y rack y mesa si se movieron. */
function posicionesMostradas(): Pick<
  ConfiguracionGuardada,
  'candadoAbierto' | 'posicionParlanteIzq' | 'posicionParlanteDer' | 'posicionAsiento' | 'posicionRack' | 'posicionMesa'
> {
  const snap = pestanaActiva === 'modificado' ? analisisModificado : null;
  return {
    candadoAbierto: snap?.candadoAbierto ?? false,
    posicionParlanteIzq: snap?.disposicion.parlanteIzq,
    posicionParlanteDer: snap?.disposicion.parlanteDer,
    posicionAsiento: snap?.candadoAbierto ? snap.disposicion.puntoDulce : undefined,
    posicionRack: rackManual ?? undefined,
    posicionMesa: mesaManual ?? undefined,
  };
}

/** Restaura lo movido de un sistema después de analizarlo: de Mis sistemas
 * («Vista simple» de una tarjeta) o de la sala 3D (su enlace «Vista simple»),
 * con el recorte contra la sala de `retorno.ts` (las posiciones llegan
 * validadas como números finitos, pero no necesariamente dentro de la sala).
 * Sin posiciones (todo en su lugar automático) no cambia nada. */
function restaurarPosicionesGuardadas(
  c: Pick<ConfiguracionGuardada, 'posicionParlanteIzq' | 'posicionParlanteDer' | 'posicionAsiento' | 'posicionRack' | 'posicionMesa'>
): void {
  if (!ultimoAnalisis) return;
  const r = recortarRetornoSala3d(
    { parlanteIzq: c.posicionParlanteIzq, parlanteDer: c.posicionParlanteDer, asiento: c.posicionAsiento, rack: c.posicionRack, mesa: c.posicionMesa },
    ultimoAnalisis.sala
  );
  if (r) aplicarPosicionesSala3d(r);
}

/** Lo que la vista simple sabe poner en sus controles: un sistema guardado o
 * el estado de la sala 3D (que puede no tener parlantes ni amplificador). */
type ConfiguracionAplicable = Pick<
  EstadoGuardable,
  'spk' | 'amp' | 'streamer' | 'dac' | 'W' | 'L' | 'H' | 'lvl' | 'genero' | 'muroFrontal' | 'muroPosterior' | 'muroIzquierdo' | 'muroDerecho' | 'piso' | 'techo'
>;

/** Vuelve a poner en los controles de Configurar lo que se guardó, pasando por
 * los mismos `pick`/`set*` de siempre (así el resumen, los pasos y las
 * validaciones no se enteran de que vino de un guardado). */
function aplicarConfiguracion(c: ConfiguracionAplicable): void {
  pick('spk', c.spk ?? '');
  pick('amp', c.amp ?? '');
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

/** ¿Puede este navegador abrir la sala 3D? Se prueba al momento de abrir (no
 * al cargar la portada): crear un contexto WebGL cuesta, y se suelta en el
 * acto. `sala3d.html` igual vuelve a probarlo con su escena. */
function hayWebgl(): boolean {
  try {
    const lienzo = document.createElement('canvas');
    const gl = lienzo.getContext('webgl2') ?? lienzo.getContext('webgl');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return gl !== null;
  } catch {
    return false;
  }
}

/** La sala 3D necesita la página servida por la red (como archivo, `file://`,
 * no carga `sala3d.html` con su motor 3D) y WebGL. */
function puedeAbrirSala3d(): boolean {
  return location.protocol !== 'file:' && hayWebgl();
}

/** «Abrir» de Mis sistemas: en la sala 3D (ADR-019), que lee el sistema de
 * la misma lista. Como archivo (`file://`) o sin WebGL, la sala 3D no abre:
 * se abre en la vista simple, como antes. */
function abrirSistemaEn3d(id: string): void {
  if (!puedeAbrirSala3d()) {
    abrirSistema(id);
    return;
  }
  location.href = 'sala3d.html?sistema=' + encodeURIComponent(id);
}

/** "Abrir" en la vista simple: restaura la configuración y la analiza — se
 * llega a Resultado. Lo que sólo conoce la sala 3D (subwoofers, elementos
 * del muro, alfombra…) no se usa aquí. */
function abrirSistema(id: string): void {
  const s = sistemasGuardados.find((x) => x.id === id);
  if (!s) return;
  aplicarConfiguracion(s.config);
  analizar();
  restaurarPosicionesGuardadas(s.config);
  sistemaAbiertoEnVistaSimple = s.config;
}

/** Los formularios de siempre: el respaldo de la sala 3D (ADR-020). */
function entrarAVistaSimple(): void {
  enVistaSimple = true;
  ir('config');
}

/** Configurar (ADR-020): la sala 3D, salvo que no pueda abrir (archivo, sin
 * WebGL) o que, fuera de la portada, la persona esté en la vista simple. Con
 * `ejemplo`, el sistema del mes. */
function irAConfigurar(desdePortada: boolean, ejemplo = false): void {
  const d = destinoConfigurar({ desdePortada, ejemplo, enVistaSimple, puedeSala3d: puedeAbrirSala3d() });
  if (d.vista === 'sala3d') {
    location.href = d.url;
    return;
  }
  if (ejemplo) cargarEjemplo();
  entrarAVistaSimple();
}

const LISTA_DE_CATEGORIA = {
  spk: CATALOGO.parlantes,
  amp: CATALOGO.amplificadores,
  dac: CATALOGO.dacs,
  streamer: CATALOGO.streamers,
} as const;

/** Un id de internet lleva su categoría adentro (`web:dac:...`). */
const CATEGORIA_WEB: Record<CategoriaEquipo, string> = { spk: 'parlante', amp: 'amplificador', dac: 'dac', streamer: 'streamer' };

/** Un equipo que esta página conoce: del catálogo, o hallado en internet y
 * registrado aquí (en esta página o traído por la otra vista, ADR-021). */
const existeEquipo = (categoria: CategoriaEquipo, id: string): boolean =>
  LISTA_DE_CATEGORIA[categoria].some((x) => x.id === id) || (id.startsWith(`web:${CATEGORIA_WEB[categoria]}:`) && buscarEnRegistro(id) !== null);

/** La pestaña (`sessionStorage`): `null` si el navegador no deja usarla. */
function sesion(): AlmacenSesion | null {
  try {
    return sessionStorage;
  } catch {
    return null;
  }
}

/** «Vista simple» de la sala 3D llega con `#vista-simple` (ADR-020): el
 * sistema de la sala 3D pasa a la vista simple, con lo hallado en internet que
 * viajó por la pestaña (ADR-021). Con parlantes y amplificador se analiza con
 * lo que se movió, como «Vista simple» de Mis sistemas, y se llega a
 * Resultado; si falta alguno, a los formularios con lo que haya. */
function abrirVistaSimpleDesdeSala3d(): void {
  sistemaAbiertoEnVistaSimple = null;
  for (const equipo of recibirEquiposEnViaje(sesion())) registrarEquipo(equipo);
  let texto: string | null = null;
  try {
    texto = localStorage.getItem(CLAVE_CONFIGURADOR);
  } catch {
    // Sin almacenamiento: la vista simple abre vacía.
  }
  if (texto === null) {
    entrarAVistaSimple();
    return;
  }
  const e = leerConfigurador(texto, existeEquipo);
  aplicarConfiguracion(e);
  if (!e.spk || !e.amp) {
    entrarAVistaSimple();
    return;
  }
  analizar();
  restaurarPosicionesGuardadas(posicionesDeConfigurador(e));
}

/** Lo que sólo conoce la sala 3D, para «Mover en 3D»: el del sistema guardado
 * que se abrió aquí, o lo último de la sala 3D (una sala nueva si no hay). */
function baseSala3d(): EstadoConfigurador {
  if (sistemaAbiertoEnVistaSimple) return configuradorDesdeConfig(sistemaAbiertoEnVistaSimple, existeEquipo);
  let texto: string | null = null;
  try {
    texto = localStorage.getItem(CLAVE_CONFIGURADOR);
  } catch {
    // Sin almacenamiento: una sala nueva.
  }
  return leerConfigurador(texto, existeEquipo);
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
    const boton = (ev.target as HTMLElement).closest<HTMLElement>('[data-sis-abrir], [data-sis-simple], [data-sis-eliminar]');
    if (!boton) return;
    if (boton.dataset.sisAbrir) abrirSistemaEn3d(boton.dataset.sisAbrir);
    else if (boton.dataset.sisSimple) abrirSistema(boton.dataset.sisSimple);
    else if (boton.dataset.sisEliminar) pedirEliminarSistema(boton.dataset.sisEliminar);
  });
  // «Explorar ejemplo»: en el configurador que se esté usando (ADR-020).
  document.getElementById('btn-sis-ejemplo')?.addEventListener('click', () => irAConfigurar(false, true));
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
 * «Mover en 3D» (ADR-021): el sistema de la vista simple pasa a la sala 3D (el
 * configurador), que se abre con él. Viaja por `cadena.configurador`, el mismo
 * estado que la sala 3D guarda y relee al recargar, así que nada depende de
 * que el navegador guarde esta página en su caché (lo que pedía la vuelta con
 * «Listo» de ADR-012, lección 013). `three` sigue sin ser alcanzable desde
 * este archivo (ADR-011): sólo se escribe el estado y se navega.
 *
 * Manda lo analizado (`estadoAnalizado`, el mismo instante que «Guardar») y
 * lo que muestra el plano: los parlantes de la pestaña activa y el asiento sólo
 * con el candado abierto (`posicionesMostradas`). Lo que sólo conoce la sala
 * 3D —subwoofers, elementos del muro, alfombra, y dónde quedaron el rack y el
 * comedor— sigue como estaba allí, o como lo trae el sistema guardado que se
 * abrió aquí (`baseSala3d`). Lo hallado en internet, que la sala 3D no
 * guarda, viaja aparte por la pestaña. Volver: «Vista simple» de la sala 3D
 * (`abrirVistaSimpleDesdeSala3d`). Sin almacenamiento, la sala 3D abre con lo
 * suyo.
 */
function irAMoverEn3d(): void {
  if (!ultimoAnalisis || !estadoAnalizado) return;
  if (!puedeAbrirSala3d()) {
    const t = textosDe(idiomaActual).sala3d;
    abrirPopup(t.noSoportadoTitulo, location.protocol === 'file:' ? t.noSoportadoCuerpo : t.noSoportadoSinWebgl);
    return;
  }
  const p = posicionesMostradas();
  const e = configuradorDesdeVistaSimple(
    { ...estadoAnalizado, posicionParlanteIzq: p.posicionParlanteIzq, posicionParlanteDer: p.posicionParlanteDer, posicionAsiento: p.posicionAsiento },
    baseSala3d(),
    existeEquipo
  );
  try {
    localStorage.setItem(CLAVE_CONFIGURADOR, serializarConfigurador(e));
  } catch {
    // Sin almacenamiento la sala 3D no recibe el sistema: abre con lo suyo.
  }
  mandarEquiposEnViaje(sesion(), [e.spk, e.amp, e.dac, e.streamer], buscarEnRegistro);
  location.href = PAGINA_SALA3D;
}

/** Aplica al análisis en memoria lo movido que trae un sistema guardado o la
 * sala 3D (`restaurarPosicionesGuardadas`): fija los overrides y recalcula,
 * como si se hubiera pulsado el viejo botón RECALCULAR. Rack y mesa no tienen
 * efecto acústico — sólo se recuerdan; si es lo único que se movió, no hay
 * nada que recalcular (no aparece una pestaña «Modificado» idéntica a la
 * original). Un ASIENTO movido abre el candado; si no, el candado queda como
 * estaba (con el candado cerrado, el asiento sigue a los parlantes y se
 * recalcula derivado, igual que en la sala 3D). `r` ya viene recortado. */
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
/** Cambia cuando la caja de novedades trae algo nuevo: quien la cerró antes
 * (con otra versión guardada, o el '1' de antes de 2026-12) la ve una vez
 * más. 2026-12: la sala en 3D. */
const VERSION_NOVEDADES = '2026-12';

/** localStorage puede tirar (Safari sobre file://, modo privado en algunos
 * navegadores) — mismo try/catch que ya usa idioma.ts para
 * leerIdiomaGuardado/guardarIdioma: si no persiste, el popup simplemente
 * vuelve a aparecer en la próxima carga, nunca rompe el arranque. */
function novedadesYaCerradas(): boolean {
  try {
    return localStorage.getItem(CLAVE_NOVEDADES_CERRADO) === VERSION_NOVEDADES;
  } catch {
    return false;
  }
}

function marcarNovedadesCerradas(): void {
  try {
    localStorage.setItem(CLAVE_NOVEDADES_CERRADO, VERSION_NOVEDADES);
  } catch {
    // no persiste, pero no debe romper nada.
  }
}

/** Popup pequeño de "nuevas funciones" en la portada (splash.novedades*) —
 * aparece hasta que se cierra con la "×" y no vuelve a molestar en cargas
 * futuras del mismo navegador, salvo que cambie `VERSION_NOVEDADES`. */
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
  // La portada abre la sala 3D; «Vista simple», los formularios (ADR-020).
  document.getElementById('btn-entrar')?.addEventListener('click', () => irAConfigurar(true));
  document.getElementById('btn-probar-ejemplo')?.addEventListener('click', () => irAConfigurar(true, true));
  document.getElementById('btn-vista-simple')?.addEventListener('click', entrarAVistaSimple);
  document.getElementById('btn-cargar-ejemplo')?.addEventListener('click', () => cargarEjemplo());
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
        // «Configurar» lleva al configurador que corresponde (ADR-020); los de
        // la portada llevan `data-portada`.
        if (boton.dataset.navIr === 'config') {
          irAConfigurar(boton.hasAttribute('data-portada'));
          return;
        }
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
  // Desde la sala 3D, «Mis sistemas» llega con `#sistemas` (ADR-019). La
  // marca se quita: recargar después de navegar no tiene que volver aquí.
  if (location.hash === '#sistemas') {
    ir('sistemas');
    history.replaceState(history.state, '', location.pathname + location.search);
  }
  // «Vista simple» de la sala 3D llega con `#vista-simple` (ADR-020).
  if (location.hash === HASH_VISTA_SIMPLE) {
    history.replaceState(history.state, '', location.pathname + location.search);
    abrirVistaSimpleDesdeSala3d();
  }

  // Hook de devtools, ya no el único camino a "Documento" (tiene su propia
  // pestaña en .head-nav) — se conserva como atajo para saltar la
  // deshabilitación de la pestaña durante pruebas manuales.
  (window as unknown as { ir: typeof ir }).ir = ir;
}

main();
