/**
 * El cálculo del análisis, sin tocar la página. Lo usan la vista simple
 * (`main.ts`) y la sala 3D (`sala3d/`), para que el mismo sistema dé el mismo
 * resultado en las dos (sala3d-especificacion.md, lista de aceptación).
 *
 * Dos partes, igual que antes de vivir aquí (estaban en `main.ts`):
 * - `analizarCompartido`: lo que NO depende de dónde están los parlantes
 *   (carga, amortiguamiento, puente/recorrido de ganancia, reverberación,
 *   modos). Una vez por análisis.
 * - `construirSnapshot`: lo que sí depende de la disposición (potencia,
 *   nulo de escucha, acoplamiento modal, reflexiones, triángulo, veredicto y
 *   el resumen). Una vez por disposición.
 *
 * Puro: imports relativos con `.ts`, sin DOM; corre con `node --test`. Los
 * modelos de tarjeta (`vista/resultado.ts`) ya traen el texto en el idioma
 * pedido, por eso las dos funciones reciben `idioma`.
 */
import type { Sala, DisposicionSala } from '../../../../packages/engine/src/sala.ts';
import { evaluarPotencia, PICO_OBJETIVO_DB } from '../../../../packages/engine/src/potencia.ts';
import type { NivelEscucha } from '../../../../packages/engine/src/potencia.ts';
import { evaluarCarga } from '../../../../packages/engine/src/carga.ts';
import { evaluarAmortiguamiento } from '../../../../packages/engine/src/amortiguamiento.ts';
import { evaluarPuenteImpedancias, evaluarRecorridoVolumen } from '../../../../packages/engine/src/ganancia.ts';
import type { ResultadoPuenteImpedancias, ResultadoRecorridoVolumen } from '../../../../packages/engine/src/ganancia.ts';
import { evaluarModos, evaluarNuloEscucha, evaluarAcoplamientoModal, techoModosDesdeSchroeder } from '../../../../packages/engine/src/modos.ts';
import { evaluarReverberacion } from '../../../../packages/engine/src/reverberacion.ts';
import type { Materiales } from '../../../../packages/engine/src/reverberacion.ts';
import { evaluarFiltroPeine, evaluarAsimetria, evaluarAnguloEscucha, evaluarAsientoMuroTrasero } from '../../../../packages/engine/src/colocacion.ts';
import type { Genero } from '../../../../packages/engine/src/genero.ts';
import { calcularVeredicto } from '../../../../packages/engine/src/veredicto.ts';
import type { ParlanteCat, AmplificadorCat, FuenteCat } from '../../../../packages/data/src/tipos-catalogo.ts';
import type { Idioma } from '../../../../packages/data/src/idioma.ts';
import type { NivelUI } from '../estado.ts';
import { parlanteDelCatalogo, amplificadorDelCatalogo, fuenteDelCatalogo } from '../datos/adaptadores.ts';
import { num, numConSigno } from '../formato/numeros.ts';
import { textosDe } from '../idioma/idioma.ts';
import type { MurosVista } from './plano.ts';
import {
  modeloPotencia,
  modeloCarga,
  modeloAmortiguamiento,
  modeloPuente,
  modeloRecorrido,
  modeloModos,
  modeloFiltroPeine,
  modeloTrianguloEscucha,
  modeloReverberacion,
  modeloVeredicto,
} from './resultado.ts';
import type { ComponenteResumen } from './resultado.ts';

/** El nivel de la pantalla («Moderado / Alto / Referencia») en el nombre que
 * usa el motor (potencia.ts). */
export const NIVEL_MOTOR: Record<NivelUI, NivelEscucha> = { mod: 'moderado', alto: 'alto', ref: 'referencia' };

export function nivelTextoDe(lvl: NivelUI, idioma: Idioma): string {
  const t = textosDe(idioma).config;
  return { mod: t.nivelModerado, alto: t.nivelAlto, ref: t.nivelReferencia }[lvl];
}

/** Lo que el análisis necesita saber del sistema y de la sala. Los equipos
 * ya resueltos (catálogo o registro de búsqueda web): quien llama decide de
 * dónde salen. */
export interface EntradaAnalisis {
  spk: ParlanteCat;
  amp: AmplificadorCat;
  streamer: FuenteCat | null;
  dac: FuenteCat | null;
  sala: Sala;
  materiales: Materiales;
  lvl: NivelUI;
}

/**
 * Parte del análisis que NO depende de la posición de los parlantes —
 * carga, puente/recorrido de ganancia, modos y reverberación sólo miran la
 * sala y el equipo elegido, nunca la disposición (sólo evaluarPotencia
 * recibe una distancia). Se calcula una sola vez por análisis, en vez de
 * duplicarse entre la pestaña "Análisis original" y "Modificado".
 */
export interface AnalisisCompartido {
  sala: Sala;
  spk: ParlanteCat;
  amp: AmplificadorCat;
  parlanteM: ReturnType<typeof parlanteDelCatalogo>;
  ampM: ReturnType<typeof amplificadorDelCatalogo>;
  streamer: FuenteCat | null;
  dac: FuenteCat | null;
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
  /** Techo de listado de los modos (Hz): sale de la frecuencia de Schroeder
   * de la reverberación (techoModosDesdeSchroeder, modos.ts), para que la
   * región de «Modos de sala» y la de «Reverberación» queden contiguas. */
  techoModosHz: number;
  resReverb: ReturnType<typeof evaluarReverberacion>;
  mReverb: ReturnType<typeof modeloReverberacion>;
  materiales: Materiales;
  murosVista: MurosVista;
  nivelTexto: string;
  picoObjetivo: number;
}

/** Parte del análisis que sí depende de la posición de los parlantes —
 * una por disposición (en la vista simple, una por pestaña "Análisis
 * original" / "Modificado"). */
export interface SnapshotAnalisis {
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
  resFiltroPeine: ReturnType<typeof evaluarFiltroPeine>;
  /** Asiento y muro de atrás (0,8 m, criterio del sitio): depende de
   * `disposicion.puntoDulce.y`; se muestra dentro de `mFiltroPeine`. */
  resMuroTrasero: ReturnType<typeof evaluarAsientoMuroTrasero>;
  mFiltroPeine: ReturnType<typeof modeloFiltroPeine>;
  resAsimetria: ReturnType<typeof evaluarAsimetria>;
  resAngulo: ReturnType<typeof evaluarAnguloEscucha>;
  mTriangulo: ReturnType<typeof modeloTrianguloEscucha>;
  veredicto: ReturnType<typeof calcularVeredicto>;
  mVeredicto: ReturnType<typeof modeloVeredicto>;
  componentesResumen: ComponenteResumen[];
  /** Candado del punto de escucha con el que se calculó ESTE snapshot — ver
   * estado.ts. "Análisis original" siempre es `false` (nunca pasa por el
   * candado); "Modificado" refleja el estado real al momento de recalcular.
   * El comparador avisa cuando difieren entre pestañas. */
  candadoAbierto: boolean;
}

/** Lo que sólo mira la sala (medidas y materiales), sin equipos: la sala 3D
 * lo muestra en «Los números» antes de que haya parlantes y amplificador.
 * `analizarCompartido` lo usa tal cual, así las dos cifras nunca difieren. */
export interface AnalisisSala {
  resReverb: ReturnType<typeof evaluarReverberacion>;
  techoModosHz: number;
  resModos: ReturnType<typeof evaluarModos>;
}

export function analizarSala(sala: Sala, materiales: Materiales): AnalisisSala {
  // resReverb primero: evaluarModos necesita su frecuencia de Schroeder
  // como techo dinámico de listado (ver modos.ts, techoModosDesdeSchroeder)
  // para que la región que "Modos de sala" cubre y la región donde
  // "Reverberación" empieza a ser válida queden contiguas, sin hueco.
  const resReverb = evaluarReverberacion(sala, materiales);
  // resModos sólo depende de las dimensiones. El veredicto de la tarjeta
  // "Modos de sala" se arma por snapshot (construirSnapshot) porque también
  // depende de dónde cae el punto dulce (evaluarNuloEscucha).
  const techoModosHz = techoModosDesdeSchroeder(resReverb.frecuenciaSchroederHz);
  const resModos = evaluarModos(sala, techoModosHz);
  return { resReverb, techoModosHz, resModos };
}

/** La parte del análisis que no depende de dónde están los parlantes. */
export function analizarCompartido(e: EntradaAnalisis, idioma: Idioma): AnalisisCompartido {
  const { spk, amp, streamer, dac, sala, materiales } = e;
  const parlanteM = parlanteDelCatalogo(spk, idioma);
  const ampM = amplificadorDelCatalogo(amp, idioma);

  const resCarga = evaluarCarga(parlanteM, ampM);
  const mCarga = modeloCarga(spk, amp, resCarga, idioma);

  // Igual que resCarga: no depende de la disposición de parlantes, sólo
  // del equipo elegido.
  const resAmortiguamiento = evaluarAmortiguamiento(parlanteM, ampM);
  const mAmortiguamiento = modeloAmortiguamiento(resAmortiguamiento, idioma);

  let resPuenteStreamer: ResultadoPuenteImpedancias | null = null;
  let resRecorridoStreamer: ResultadoRecorridoVolumen | null = null;
  let mPuenteStreamer: ReturnType<typeof modeloPuente> | null = null;
  let mRecorridoStreamer: ReturnType<typeof modeloRecorrido> | null = null;
  if (streamer) {
    const streamerM = fuenteDelCatalogo(streamer, idioma);
    resPuenteStreamer = evaluarPuenteImpedancias(streamerM, ampM);
    resRecorridoStreamer = evaluarRecorridoVolumen(streamerM, ampM);
    mPuenteStreamer = modeloPuente(streamer, amp, resPuenteStreamer, idioma);
    mRecorridoStreamer = modeloRecorrido(streamer, amp, resRecorridoStreamer, idioma);
  }

  let resPuenteDac: ResultadoPuenteImpedancias | null = null;
  let resRecorridoDac: ResultadoRecorridoVolumen | null = null;
  let mPuenteDac: ReturnType<typeof modeloPuente> | null = null;
  let mRecorridoDac: ReturnType<typeof modeloRecorrido> | null = null;
  if (dac) {
    const dacM = fuenteDelCatalogo(dac, idioma);
    resPuenteDac = evaluarPuenteImpedancias(dacM, ampM);
    resRecorridoDac = evaluarRecorridoVolumen(dacM, ampM);
    mPuenteDac = modeloPuente(dac, amp, resPuenteDac, idioma);
    mRecorridoDac = modeloRecorrido(dac, amp, resRecorridoDac, idioma);
  }

  const murosVista: MurosVista = {
    frontal: materiales.muroFrontal,
    posterior: materiales.muroPosterior,
    izquierdo: materiales.muroIzquierdo,
    derecho: materiales.muroDerecho,
  };

  const { resReverb, techoModosHz, resModos } = analizarSala(sala, materiales);
  const mReverb = modeloReverberacion(resReverb, materiales, idioma);

  return {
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
    techoModosHz,
    resReverb,
    mReverb,
    materiales,
    murosVista,
    nivelTexto: nivelTextoDe(e.lvl, idioma),
    picoObjetivo: PICO_OBJETIVO_DB[NIVEL_MOTOR[e.lvl]],
  };
}

/** Arma el snapshot completo (potencia + veredicto + resumen) de UNA
 * disposición de parlantes, reusando la parte compartida ya calculada — no
 * recalcula carga/puente/recorrido/modos/reverberación, sólo lo que sí
 * depende de dónde están los parlantes. `candadoAbierto` es el estado del
 * candado CON el que se generó esta `disposicion` (no se lee de ningún estado
 * global, para que un snapshot ya congelado nunca cambie de opinión).
 * `lvl` y `genero` los pasa quien llama: la vista simple pasa los de su
 * estado en el momento de llamar, exactamente como antes de vivir aquí. */
export function construirSnapshot(
  a: AnalisisCompartido,
  disposicion: DisposicionSala,
  candadoAbierto: boolean,
  lvl: NivelUI,
  genero: Genero,
  idioma: Idioma
): SnapshotAnalisis {
  const dimensionMayorSalaM = Math.max(a.sala.anchoM, a.sala.largoM, a.sala.altoM);
  const resPot = evaluarPotencia(a.parlanteM, a.ampM, disposicion.distanciaEscuchaIzqM, disposicion.distanciaEscuchaDerM, NIVEL_MOTOR[lvl], dimensionMayorSalaM);
  const mPot = modeloPotencia(a.spk, a.amp, resPot, disposicion.distanciaEscuchaM, a.nivelTexto, a.picoObjetivo, genero, idioma);

  // Cruce geometría↔modo: depende de dónde cae el punto dulce en ESTA
  // disposición, así que se recalcula por snapshot (como potencia), no una
  // sola vez por análisis como resModos (que sólo mira dimensiones).
  const resNuloEscucha = evaluarNuloEscucha(a.sala, disposicion.puntoDulce.y);

  // Acoplamiento modal del PARLANTE: se evalúa por canal (izq/der pueden
  // estar a distinta profundidad con arrastre independiente) y se propaga
  // el peor de los dos — comparar por el producto máximo de cada canal
  // alcanza para elegir el correcto: la severidad es monótona en ese máximo
  // (un único umbral global), así que el canal con mayor producto siempre
  // determina la severidad combinada correcta.
  const resAcopIzq = evaluarAcoplamientoModal(a.sala, disposicion.parlanteIzq.y, disposicion.puntoDulce.y);
  const resAcopDer = evaluarAcoplamientoModal(a.sala, disposicion.parlanteDer.y, disposicion.puntoDulce.y);
  const maxProdIzq = Math.max(...resAcopIzq.modos.map((m) => m.producto));
  const maxProdDer = Math.max(...resAcopDer.modos.map((m) => m.producto));
  const resAcoplamiento = maxProdIzq >= maxProdDer ? resAcopIzq : resAcopDer;

  const mModos = modeloModos(a.resModos, resNuloEscucha, resAcoplamiento, idioma);
  const severidadModosCombinada: 'ok' | 'warn' = a.resModos.severidad === 'warn' || resNuloEscucha.severidad === 'warn' ? 'warn' : 'ok';

  // Filtro peine por reflexión y triángulo de escucha (asimetría + ángulo):
  // dependen de la disposición completa (parlantes Y punto dulce).
  const resFiltroPeine = evaluarFiltroPeine(disposicion, a.materiales);
  const resMuroTrasero = evaluarAsientoMuroTrasero(a.sala, disposicion.puntoDulce.y, a.materiales.muroPosterior);
  const mFiltroPeine = modeloFiltroPeine(resFiltroPeine, idioma, resMuroTrasero);
  const filtroPeineSeveridad: 'ok' | 'warn' = resFiltroPeine.some((r) => r.severidad === 'warn') ? 'warn' : 'ok';

  const resAsimetria = evaluarAsimetria(disposicion);
  const resAngulo = evaluarAnguloEscucha(disposicion);
  const asimetriaSeveridad: 'ok' | 'warn' = resAsimetria.some((r) => r.severidad === 'warn') ? 'warn' : 'ok';
  const mTriangulo = modeloTrianguloEscucha(resAsimetria, resAngulo, resPot.diferenciaCanalesDb, idioma);

  // "Veredicto" + tres estados — la única evaluación de conjunto del sitio
  // (ver CLAUDE.md). Depende de resPot/mModos (propios de este snapshot)
  // además de los componentes posición-independientes de `a`.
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
    asientoMuroTrasero: resMuroTrasero.severidad,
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
    idioma
  );

  const t = textosDe(idioma);
  const nombreComponente = t.motor.componentes.nombre;
  const componentesResumen: ComponenteResumen[] = [
    {
      nombre: nombreComponente.potencia,
      verdictoClase: mPot.verdictoClase,
      verdictoTexto: mPot.verdictoTexto,
      detalle: `${numConSigno(resPot.margenDb, 1, idioma)} dB`,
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
      detalle: a.resPuenteStreamer.ratioZ !== null ? `ratioZ ${num(a.resPuenteStreamer.ratioZ, 1, idioma)}×` : undefined,
      avisoHtml: a.mPuenteStreamer.avisoHtml,
    });
  }
  if (a.mRecorridoStreamer && a.resRecorridoStreamer) {
    componentesResumen.push({
      nombre: nombreComponente.recorridoStreamer,
      verdictoClase: a.mRecorridoStreamer.verdictoClase,
      verdictoTexto: a.mRecorridoStreamer.verdictoTexto,
      detalle: a.resRecorridoStreamer.margenV !== null ? `${num(a.resRecorridoStreamer.margenV, 1, idioma)}×` : undefined,
      avisoHtml: a.mRecorridoStreamer.avisoHtml,
    });
  }
  if (a.mPuenteDac && a.resPuenteDac) {
    componentesResumen.push({
      nombre: nombreComponente.puenteDac,
      verdictoClase: a.mPuenteDac.verdictoClase,
      verdictoTexto: a.mPuenteDac.verdictoTexto,
      detalle: a.resPuenteDac.ratioZ !== null ? `ratioZ ${num(a.resPuenteDac.ratioZ, 1, idioma)}×` : undefined,
      avisoHtml: a.mPuenteDac.avisoHtml,
    });
  }
  if (a.mRecorridoDac && a.resRecorridoDac) {
    componentesResumen.push({
      nombre: nombreComponente.recorridoDac,
      verdictoClase: a.mRecorridoDac.verdictoClase,
      verdictoTexto: a.mRecorridoDac.verdictoTexto,
      detalle: a.resRecorridoDac.margenV !== null ? `${num(a.resRecorridoDac.margenV, 1, idioma)}×` : undefined,
      avisoHtml: a.mRecorridoDac.avisoHtml,
    });
  }

  return {
    disposicion,
    resPot,
    mPot,
    resNuloEscucha,
    resAcoplamiento,
    mModos,
    resFiltroPeine,
    resMuroTrasero,
    mFiltroPeine,
    resAsimetria,
    resAngulo,
    mTriangulo,
    veredicto,
    mVeredicto,
    componentesResumen,
    candadoAbierto,
  };
}
