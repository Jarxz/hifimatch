/**
 * Traduce los resultados del motor a texto de pantalla — PURO: recibe
 * datos del catálogo + el resultado ya calculado por el motor + el idioma
 * activo, devuelve strings (algunos HTML, con <b>) listos para que
 * pintar.ts los asigne al DOM. Nada acá importa `document`; por eso es
 * testeable con `node --test` sin levantar nada, igual que el motor.
 *
 * Paso 6: cada función recibe `idioma` y arma su texto vía
 * `textosDe(idioma)` (idioma/es.ts, idioma/en.ts) — el diccionario nunca
 * formatea números, sólo redacta; los parámetros que le pasamos ya vienen
 * formateados por formato/numeros.ts según ese mismo idioma.
 */
import type { ResultadoPotencia } from '../../../../packages/engine/src/potencia.ts';
import type { Genero } from '../../../../packages/engine/src/genero.ts';
import { nivelPromedioEstimadoDb, CREST_FACTOR_DB } from '../../../../packages/engine/src/genero.ts';
import type { ResultadoCarga } from '../../../../packages/engine/src/carga.ts';
import type { ResultadoAmortiguamiento } from '../../../../packages/engine/src/amortiguamiento.ts';
import { DELTA_DB_OPTIMO_MAX, TEXTO_TIER_MODERADO_MAX_DB, TEXTO_TIER_SEVERO_MAX_DB } from '../../../../packages/engine/src/amortiguamiento.ts';
import type { ResultadoPuenteImpedancias, ResultadoRecorridoVolumen } from '../../../../packages/engine/src/ganancia.ts';
import { RATIO_BRIDGING_OK, UMBRAL_RECORRIDO } from '../../../../packages/engine/src/ganancia.ts';
import type { ResultadoModos, ModoAgrupado, ResultadoNuloEscucha, ResultadoAcoplamientoModal, ResultadoModos3D, ModoTangencial, ModoOblicuo } from '../../../../packages/engine/src/modos.ts';
import { TECHO_AGRUPAMIENTO_HZ, UMBRAL_AGRUPAMIENTO, UMBRAL_AGRUPAMIENTO_EXACTO, MIN_PARES_AGRUPADOS, VENTANA_NULO_MODAL, UMBRAL_PRODUCTO_ACOPLAMIENTO_ALTO } from '../../../../packages/engine/src/modos.ts';
import type { ResultadoReverberacion, Materiales, MaterialMuro, MaterialPiso, MaterialTecho } from '../../../../packages/engine/src/reverberacion.ts';
import { ABSORCION_MURO_BANDAS, ABSORCION_PISO_BANDAS, ABSORCION_TECHO_BANDAS } from '../../../../packages/engine/src/reverberacion.ts';
import type { ResultadoVeredicto } from '../../../../packages/engine/src/veredicto.ts';
import type { ResultadoFiltroPeine, ResultadoAsimetria, ResultadoAnguloEscucha, ResultadoAsientoMuroTrasero, NombreReflexion } from '../../../../packages/engine/src/colocacion.ts';
import { FILTRO_PEINE_RANGO_MIN_HZ, FILTRO_PEINE_RANGO_MAX_HZ, FILTRO_PEINE_ALPHA_REFLECTANTE_MAX, ASIMETRIA_UMBRAL_M, ANGULO_ESCUCHA_MIN_GRADOS, ANGULO_ESCUCHA_MAX_GRADOS } from '../../../../packages/engine/src/colocacion.ts';
import type { DisposicionSala, Sala } from '../../../../packages/engine/src/sala.ts';
import type { ParlanteCat, AmplificadorCat, FuenteCat } from '../../../../packages/data/src/tipos-catalogo.ts';
import type { Idioma } from '../../../../packages/data/src/idioma.ts';
import { num, numConSigno, listaY } from '../formato/numeros.ts';
import { textosDe } from '../idioma/idioma.ts';
import { especParlante, especAmplificador, especFuente } from '../datos/etiquetas.ts';
import type { MurosVista } from './plano.ts';
import { construirPlanoSvg } from './plano.ts';
import { construirCurvasModalesSvg } from './curvamodal.ts';

export type ClaseVerdicto = 'ok' | 'warn' | 'alert' | 'dim';

export interface ModeloTarjetaPotencia {
  verdictoClase: ClaseVerdicto;
  verdictoTexto: string;
  simpleHtml: string;
  margenDb: number;
  textoHtml: string;
  calcHtml: string;
  avisoHtml: string | null;
  fuenteHtml: string;
  crestFactorHtml: string;
}

const GENERO_LABEL: Record<Genero, (t: ReturnType<typeof textosDe>) => string> = {
  rockpop: (t) => t.config.generoRockPop,
  jazzvocal: (t) => t.config.generoJazzVocal,
  clasica: (t) => t.config.generoClasica,
};

export function modeloPotencia(
  spk: ParlanteCat,
  amp: AmplificadorCat,
  r: ResultadoPotencia,
  distM: number,
  nivelTexto: string,
  picoObjetivoDb: number,
  genero: Genero,
  idioma: Idioma
): ModeloTarjetaPotencia {
  const t = textosDe(idioma);
  const nivelMinuscula = nivelTexto.toLowerCase();
  const margenDb = num(r.margenDb, 1, idioma);
  const distFmt = num(distM, 1, idioma);

  let textoHtml: string;
  if (r.severidad === 'ok') {
    textoHtml = t.motor.potencia.conMargen({ amp: amp.nombre, nivel: nivelMinuscula, margenDb, distM: distFmt });
  } else if (r.severidad === 'warn') {
    textoHtml = t.motor.potencia.justoTexto({ nivel: nivelMinuscula, margenDb });
  } else {
    textoHtml = t.motor.potencia.insuficienteTexto({
      margenAbsDb: num(Math.abs(r.margenDb), 1, idioma),
      nivel: nivelMinuscula,
      distM: distFmt,
    });
  }

  // Potencia realmente usada por el motor (cambio 2: 4 Ω cuando el parlante
  // es de esa impedancia nominal y el amplificador publica ese dato) — la
  // vista replica la misma condición para elegir de qué DatoCitado sacar
  // fuente/confianza, ya que ResultadoPotencia sólo trae el número crudo.
  const usaPotencia4Ohm = spk.impedanciaNominalOhm <= 4 && amp.potencia4OhmW !== null;
  const potenciaUsadaCitada = usaPotencia4Ohm ? amp.potencia4OhmW! : amp.potencia8OhmW;
  const ohmUsados = usaPotencia4Ohm ? '4' : '8';

  const calcHtml =
    t.motor.potencia.calc({
      sens: num(r.sensibilidadEfectivaDb, 1, idioma),
      distM: distFmt,
      potenciaUsada: num(r.potenciaUsadaW, 0, idioma),
      ohmUsados,
      splDb: num(r.splDisponibleDb, 1, idioma),
      nivel: nivelMinuscula,
      picoDb: num(picoObjetivoDb, 0, idioma),
      margenSigno: numConSigno(r.margenDb, 1, idioma),
    }) +
    (spk.sensibilidadConvencion === '2.83V'
      ? `<br>${t.motor.potencia.sensibilidadNormalizada({ citada: num(spk.sensibilidadDb.valor, 1, idioma), efectiva: num(r.sensibilidadEfectivaDb, 1, idioma) })}`
      : '') +
    (r.sensibilidadRangoAplica && r.sensibilidadEfectivaRangoDb && r.margenRangoDb
      ? `<br>${
          r.margenCruzaUmbral && r.codigoRangoOptimista
            ? t.motor.potencia.sensibilidadRangoCruzaUmbralHtml({
                pesimista: num(r.sensibilidadEfectivaRangoDb[0], 1, idioma),
                optimista: num(r.sensibilidadEfectivaRangoDb[1], 1, idioma),
                codigoPesimista: t.motor.potencia.verdicto[r.codigo].toLowerCase(),
                codigoOptimista: t.motor.potencia.verdicto[r.codigoRangoOptimista].toLowerCase(),
              })
            : t.motor.potencia.sensibilidadRangoHtml({
                pesimista: num(r.sensibilidadEfectivaRangoDb[0], 1, idioma),
                optimista: num(r.sensibilidadEfectivaRangoDb[1], 1, idioma),
                margenOptimista: numConSigno(r.margenRangoDb[1], 1, idioma),
              })
        }`
      : r.sensibilidadSinConvencion
        ? `<br>${t.motor.potencia.sensibilidadSinConvencionIrrelevanteHtml}`
        : '') +
    (r.potenciaDeCargaEstimada ? `<br>${t.motor.potencia.potenciaCargaEstimadaHtml}` : '') +
    `<br>${t.motor.potencia.gananciaSalaInfo({ gananciaDb: num(r.gananciaSalaDb, 0, idioma), frecuenciaHz: num(r.frecuenciaGananciaSalaHz, 0, idioma) })}`;

  const avisoHtml =
    r.avisos.length > 0
      ? t.motor.potencia.avisoRecMin({
          recomendadaW: num(r.avisos[0]!.recomendadaW, 0, idioma),
          entregadaW: num(r.avisos[0]!.entregadaW, 0, idioma),
        })
      : null;

  const fuenteHtml = t.motor.potencia.fuente({
    sensFuente: spk.sensibilidadDb.fuente[idioma],
    sensNota: spk.sensibilidadDb.nota ? ` — ${spk.sensibilidadDb.nota[idioma]}` : '',
    sensConf: t.catalogo.confianza[spk.sensibilidadDb.confianza],
    potFuente: potenciaUsadaCitada.fuente[idioma],
    potConf: t.catalogo.confianza[potenciaUsadaCitada.confianza],
    ohmUsados,
  });

  const crestFactorHtml = t.motor.potencia.crestFactor({
    genero: GENERO_LABEL[genero](t),
    crestFactorDb: String(CREST_FACTOR_DB[genero]),
    nivelPromedio: num(nivelPromedioEstimadoDb(picoObjetivoDb, genero), 0, idioma),
  });

  // % de la capacidad del amplificador que exige este pico — reexpresa
  // margenDb (ya calculado por potencia.ts) como porcentaje en vez de dB,
  // más intuitivo para quien no piensa en logaritmos: margenDb es una
  // relación de potencia (dB = 10·log₁₀(ratio)), así que ratio=10^(margen/10)
  // y "% de capacidad usada" = 100/ratio. Puede superar 100% cuando falta
  // potencia (ratio<1) — el propio texto lo declara como "más de lo que tiene".
  const porcentajeCapacidad = num(100 * Math.pow(10, -r.margenDb / 10), 0, idioma);

  // Cuando el rango de sensibilidad cruza un umbral de severidad, el
  // veredicto mismo depende de un dato de catálogo que falta — la frase
  // simple (la que se lee sin abrir "Ver detalle técnico") lo declara en
  // vez de mostrar el % de capacidad como si el pesimista fuera el único
  // resultado posible. Es la pieza más accionable de esta ambigüedad, no
  // un detalle técnico de segunda: se muestra arriba, no sólo en calcHtml.
  const simpleHtml =
    r.margenCruzaUmbral && r.codigoRangoOptimista
      ? t.motor.potencia.simpleRangoCruzaUmbral({
          codigoPesimista: t.motor.potencia.verdicto[r.codigo].toLowerCase(),
          codigoOptimista: t.motor.potencia.verdicto[r.codigoRangoOptimista].toLowerCase(),
        })
      : t.motor.potencia.simple[r.codigo]({ porcentaje: porcentajeCapacidad });

  return {
    verdictoClase: r.severidad,
    verdictoTexto: t.motor.potencia.verdicto[r.codigo],
    simpleHtml,
    margenDb: r.margenDb,
    textoHtml,
    calcHtml,
    avisoHtml,
    fuenteHtml,
    crestFactorHtml,
  };
}

export interface ModeloTarjetaCarga {
  sinDatos: boolean;
  verdictoClase: ClaseVerdicto;
  verdictoTexto: string;
  simpleHtml: string;
  textoHtml: string;
  calcHtml: string | null; // EPDR — sólo cuando hay ángulo de fase (real o supuesto) para calcularlo
  avisoHtml: string | null;
  avisoEsSinDatos: boolean;
  fuenteHtml: string;
}

export function modeloCarga(spk: ParlanteCat, amp: AmplificadorCat, r: ResultadoCarga, idioma: Idioma): ModeloTarjetaCarga {
  const t = textosDe(idioma);

  if (r.severidad === 'sin-datos') {
    return {
      sinDatos: true,
      verdictoClase: 'dim',
      verdictoTexto: t.motor.carga.verdicto[r.codigo],
      simpleHtml: t.motor.carga.simple[r.codigo],
      textoHtml: t.motor.carga.sinDatosTexto,
      calcHtml: null,
      avisoHtml: t.motor.carga.sinDatosAviso,
      avisoEsSinDatos: true,
      fuenteHtml: t.motor.carga.sinDatosFuente({ nomZ: num(spk.impedanciaNominalOhm, 0, idioma) }),
    };
  }

  const minZ = spk.impedanciaMinOhm as number; // no null: severidad !== 'sin-datos'
  const minZFmt = num(minZ, 1, idioma);
  let textoHtml: string;
  let avisoHtml: string | null;

  if (r.codigo === 'epdr-critico' || r.codigo === 'epdr-ajustado') {
    textoHtml = t.motor.carga.epdrTexto({ epdr: num(r.epdrOhm as number, 1, idioma), theta: num(r.thetaGrados as number, 0, idioma) });
    avisoHtml = t.motor.carga.warnAviso;
  } else if (r.codigo === 'exige-corriente') {
    textoHtml = t.motor.carga.warnTexto({ minZ: minZFmt });
    avisoHtml = t.motor.carga.warnAviso;
  } else if (r.dura && r.reserva) {
    textoHtml = t.motor.carga.duroPrefix({ minZ: minZFmt }) + t.motor.carga.duroClauseConReserva;
    avisoHtml = null;
  } else if (r.dura) {
    const clausula =
      amp.potencia4OhmW !== null
        ? t.motor.carga.duroClauseConDatoP4({ ratio: num(amp.potencia4OhmW.valor / amp.potencia8OhmW.valor, 1, idioma) })
        : t.motor.carga.duroClauseSinDatoP4;
    textoHtml = t.motor.carga.duroPrefix({ minZ: minZFmt }) + clausula;
    avisoHtml = null;
  } else {
    textoHtml = t.motor.carga.benignaTexto;
    avisoHtml = null;
  }

  // EPDR: se muestra el cálculo cuando se pudo hacer, independiente de si
  // terminó siendo la parte más grave del veredicto o no — transparencia
  // completa, no sólo cuando "gana".
  let calcHtml: string | null = null;
  if (r.epdrOhm !== null) {
    const thetaFmt = num(r.thetaGrados as number, 0, idioma);
    calcHtml =
      t.motor.carga.epdrCalc({ minZ: minZFmt, theta: thetaFmt, epdr: num(r.epdrOhm, 1, idioma) }) +
      '<br>' +
      (r.thetaEsSupuesto ? t.motor.carga.epdrSupuesto : t.motor.carga.epdrFuente);
  }

  return {
    sinDatos: false,
    verdictoClase: r.severidad,
    verdictoTexto: t.motor.carga.verdicto[r.codigo],
    simpleHtml: t.motor.carga.simple[r.codigo],
    textoHtml,
    calcHtml,
    avisoHtml,
    avisoEsSinDatos: false,
    fuenteHtml: t.motor.carga.fuente({ nomZ: num(spk.impedanciaNominalOhm, 0, idioma), minZ: minZFmt }),
  };
}

export interface ModeloTarjetaAmortiguamiento {
  sinDatos: boolean;
  verdictoClase: ClaseVerdicto;
  verdictoTexto: string;
  simpleHtml: string;
  textoHtml: string;
  calcHtml: string | null;
  avisoHtml: string | null;
  avisoEsSinDatos: boolean;
  fuenteHtml: string;
}

/**
 * Granularidad de TEXTO dentro de la misma severidad — no reemplaza
 * `codigo`/`severidad` de `ResultadoAmortiguamiento` (esos siguen
 * gobernados por DELTA_DB_OPTIMO_MAX/DELTA_DB_WARN_MAX, ver
 * amortiguamiento.ts), sólo elige cuál de 4 explicaciones mostrar. Un
 * ΔdB de 1,6 y uno de 4,0 pueden compartir severidad "alert" pero no son
 * igual de graves — acá se distinguen en la redacción, no en el semáforo.
 */
type TierTextoAmortiguamiento = 'optimo' | 'moderado' | 'severo' | 'critico';

function tierDeAmortiguamiento(deltaDb: number): TierTextoAmortiguamiento {
  if (deltaDb <= DELTA_DB_OPTIMO_MAX) return 'optimo';
  if (deltaDb <= TEXTO_TIER_MODERADO_MAX_DB) return 'moderado';
  if (deltaDb <= TEXTO_TIER_SEVERO_MAX_DB) return 'severo';
  return 'critico';
}

export function modeloAmortiguamiento(r: ResultadoAmortiguamiento, idioma: Idioma): ModeloTarjetaAmortiguamiento {
  const t = textosDe(idioma);

  if (r.severidad === 'sin-datos') {
    return {
      sinDatos: true,
      verdictoClase: 'dim',
      verdictoTexto: t.motor.amortiguamiento.verdicto[r.codigo],
      simpleHtml: t.motor.amortiguamiento.simple[r.codigo],
      textoHtml: t.motor.amortiguamiento.sinDatosTexto,
      calcHtml: null,
      avisoHtml: t.motor.amortiguamiento.sinDatosAviso,
      avisoEsSinDatos: true,
      fuenteHtml: t.motor.amortiguamiento.fuente,
    };
  }

  const zOutFmt = num(r.zOutOhm as number, 2, idioma);
  const zMinFmt = num(r.zMinOhm as number, 1, idioma);
  const zMaxFmt = num(r.zMaxOhm as number, 1, idioma);
  const deltaDbFmt = num(r.deltaDb as number, 2, idioma);
  const p = { zOut: zOutFmt, zMin: zMinFmt, zMax: zMaxFmt, deltaDb: deltaDbFmt };

  const tier = tierDeAmortiguamiento(r.deltaDb as number);
  const tt = t.motor.amortiguamiento.tiers[tier];
  const textoHtml = `<p><b>${tt.titulo}</b></p><p>${tt.explicacionFisica(p)}</p><p>${tt.consecuenciaMedible(p)}</p>`;

  // Tier "óptimo" no lleva flag — mismo criterio que carga.ts/reverberacion.ts:
  // el aviso se reserva para cuando hay algo que conviene revisar.
  let avisoHtml: string | null = tier === 'optimo' ? null : tt.accionSugerida(p);
  if (r.zMaxEsSupuesto) {
    avisoHtml = avisoHtml ? avisoHtml + '<br>' + t.motor.amortiguamiento.zMaxSupuesto : t.motor.amortiguamiento.zMaxSupuesto;
  }

  const calcHtml = t.motor.amortiguamiento.calc(p);

  return {
    sinDatos: false,
    verdictoClase: r.severidad,
    verdictoTexto: t.motor.amortiguamiento.verdicto[r.codigo],
    simpleHtml: t.motor.amortiguamiento.simple[r.codigo],
    textoHtml,
    calcHtml,
    avisoHtml,
    avisoEsSinDatos: false,
    fuenteHtml: t.motor.amortiguamiento.fuente,
  };
}

export interface ModeloTarjetaPuente {
  sinDatos: boolean;
  verdictoClase: ClaseVerdicto;
  verdictoTexto: string;
  simpleHtml: string;
  textoHtml: string;
  calcHtml: string;
  avisoHtml: string | null;
  avisoEsSinDatos: boolean;
  fuenteHtml: string;
}

export function modeloPuente(
  fuente: FuenteCat,
  amp: AmplificadorCat,
  r: ResultadoPuenteImpedancias,
  idioma: Idioma
): ModeloTarjetaPuente {
  const t = textosDe(idioma);

  if (r.severidad === 'sin-datos') {
    return {
      sinDatos: true,
      verdictoClase: 'dim',
      verdictoTexto: t.motor.puente.verdicto[r.codigo],
      simpleHtml: t.motor.puente.simple[r.codigo],
      textoHtml: t.motor.puente.sinDatosTexto({ fuente: fuente.nombre, amp: amp.nombre }),
      calcHtml: '',
      avisoHtml: t.motor.puente.sinDatosAviso,
      avisoEsSinDatos: true,
      fuenteHtml: '',
    };
  }

  const ratioZ = r.ratioZ as number;
  const ratioFmt = num(ratioZ, 1, idioma);
  const calcHtml = t.motor.puente.calc({
    amp: amp.nombre,
    fuente: fuente.nombre,
    inZ: num(amp.impedanciaEntradaOhm ?? 0, 0, idioma),
    outZ: num(fuente.impedanciaSalidaOhm ?? 0, 0, idioma),
    ratio: ratioFmt,
  });

  let textoHtml: string;
  let avisoHtml: string | null;
  if (r.severidad === 'ok') {
    textoHtml = t.motor.puente.okTexto({ ratio: ratioFmt, umbral: RATIO_BRIDGING_OK });
    avisoHtml = null;
  } else if (r.severidad === 'warn') {
    textoHtml = t.motor.puente.warnTexto({ ratio: ratioFmt, umbral: RATIO_BRIDGING_OK });
    avisoHtml = t.motor.puente.warnAviso;
  } else {
    textoHtml = t.motor.puente.alertTexto({ ratio: num(ratioZ, 2, idioma) });
    avisoHtml = t.motor.puente.alertAviso;
  }

  return {
    sinDatos: false,
    verdictoClase: r.severidad,
    verdictoTexto: t.motor.puente.verdicto[r.codigo],
    simpleHtml: t.motor.puente.simple[r.codigo],
    textoHtml,
    calcHtml,
    avisoHtml,
    avisoEsSinDatos: false,
    fuenteHtml: t.motor.puente.fuente({ umbral: RATIO_BRIDGING_OK, confianza: t.catalogo.confianza[fuente.confianza] }),
  };
}

export interface ModeloTarjetaRecorrido {
  sinDatos: boolean;
  verdictoClase: ClaseVerdicto;
  verdictoTexto: string;
  simpleHtml: string;
  textoHtml: string;
  calcHtml: string;
  avisoHtml: string | null;
  avisoEsSinDatos: boolean;
  fuenteHtml: string;
}

export function modeloRecorrido(
  fuente: FuenteCat,
  amp: AmplificadorCat,
  r: ResultadoRecorridoVolumen,
  idioma: Idioma
): ModeloTarjetaRecorrido {
  const t = textosDe(idioma);

  if (r.severidad === 'sin-datos') {
    return {
      sinDatos: true,
      verdictoClase: 'dim',
      verdictoTexto: t.motor.recorrido.verdicto[r.codigo],
      simpleHtml: t.motor.recorrido.simple[r.codigo],
      textoHtml: t.motor.recorrido.sinDatosTexto({ fuente: fuente.nombre, amp: amp.nombre }),
      calcHtml: '',
      avisoHtml: t.motor.recorrido.sinDatosAviso,
      avisoEsSinDatos: true,
      fuenteHtml: '',
    };
  }

  const margenV = r.margenV as number;
  const sensEntradaV = (amp.sensEntradaMv ?? 0) / 1000;
  const calcHtml = t.motor.recorrido.calc({
    fuente: fuente.nombre,
    amp: amp.nombre,
    salidaV: num(fuente.salidaV ?? 0, 2, idioma),
    sensV: num(sensEntradaV, 2, idioma),
    margen: num(margenV, 1, idioma),
  });

  let textoHtml: string;
  let avisoHtml: string | null;
  if (r.severidad === 'ok') {
    textoHtml = t.motor.recorrido.okTexto({ margen: num(margenV, 1, idioma) });
    avisoHtml = null;
  } else if (r.severidad === 'warn') {
    textoHtml = t.motor.recorrido.warnTexto({ margen: num(margenV, 1, idioma) });
    avisoHtml = null;
  } else {
    textoHtml = t.motor.recorrido.alertTexto({ margen: num(margenV, 2, idioma) });
    avisoHtml = t.motor.recorrido.alertAviso;
  }

  return {
    sinDatos: false,
    verdictoClase: r.severidad,
    verdictoTexto: t.motor.recorrido.verdicto[r.codigo],
    simpleHtml: t.motor.recorrido.simple[r.codigo],
    textoHtml,
    calcHtml,
    avisoHtml,
    avisoEsSinDatos: false,
    fuenteHtml: t.motor.recorrido.fuente({ umbral: UMBRAL_RECORRIDO, confianza: t.catalogo.confianza[fuente.confianza] }),
  };
}

export interface ModeloTarjetaModos {
  verdictoClase: ClaseVerdicto; // 'ok' | 'warn' — nunca 'alert'/'dim': ver CLAUDE.md, techo de severidad de sala
  verdictoTexto: string;
  simpleHtml: string;
  textoHtml: string;
  avisoHtml: string | null; // lista de pares agrupados — dato, no consejo
  sugerenciaHtml: string | null; // consejo accionable (para la tarjeta y para el resumen final)
  fuenteHtml: string;
}

/**
 * `resNulo` es el cruce geometría↔modo (¿el punto de escucha calculado cae
 * en el nulo del primer modo axial de largo?) y `resAcoplamiento` es el
 * acoplamiento modal del PARLANTE (¿la fuente misma cae en un nodo de
 * presión de alguno de los 3 primeros modos axiales de largo? — misma
 * cos(nπy/L), aplicada a la fuente en vez de al oyente, ver
 * `evaluarAcoplamientoModal` en modos.ts) — a diferencia del resto de `r`
 * (que sólo depende de las dimensiones), los dos dependen de la
 * disposición de parlantes, así que quien llama tiene que recalcularlos en
 * cada "Analizar"/arrastre+Recalcular. La severidad final es el peor de
 * los tres — ninguno de los tres se pisa entre sí, cualquiera alcanza para
 * "warn". Con 2+ problemas activos a la vez, el texto no enumera las 8
 * combinaciones posibles: nombra el que corresponde cuando hay uno solo, y
 * generaliza a "varios problemas" cuando hay más — evita una matriz de
 * texto combinatoria sin perder precisión (`avisoHtml` sigue concatenando
 * el detalle de cada uno, como ya hacía con agrupamiento+nulo).
 */
export function modeloModos(r: ResultadoModos, resNulo: ResultadoNuloEscucha, resAcoplamiento: ResultadoAcoplamientoModal, idioma: Idioma): ModeloTarjetaModos {
  const t = textosDe(idioma);
  const eje = t.motor.modos.eje;

  const techoFmt = String(TECHO_AGRUPAMIENTO_HZ);
  const hayAgrupados = r.agrupados.length > 0;
  const hayNulo = resNulo.codigo === 'nulo-cerca';
  const hayAcoplamiento = resAcoplamiento.severidad === 'warn';
  const nProblemas = [hayAgrupados, hayNulo, hayAcoplamiento].filter(Boolean).length;

  const textoHtml =
    r.severidad === 'ok'
      ? t.motor.modos.textoOk({ techo: techoFmt })
      : t.motor.modos.textoWarn({ n: String(r.agrupados.length), techo: techoFmt });

  const verdictoClase: ClaseVerdicto = nProblemas > 0 ? 'warn' : 'ok';
  // agrupamiento+nulo ya tenía texto dedicado ("verdictoAmbos"/"simpleAmbos")
  // desde antes de que existiera acoplamiento — se preserva tal cual para
  // ese combo específico. La generalización a "varios problemas" sólo entra
  // cuando acoplamiento se suma a cualquiera de los otros dos (3ª señal,
  // sin texto de a pares propio) — evita una matriz de 8 combinaciones sin
  // perder precisión en el caso de 2 que ya existía.
  const soloAgrupamientoYNulo = hayAgrupados && hayNulo && !hayAcoplamiento;
  const verdictoTexto =
    nProblemas === 0
      ? t.motor.modos.verdicto[r.codigo]
      : soloAgrupamientoYNulo
        ? t.motor.modos.verdictoAmbos
        : nProblemas > 1
          ? t.motor.modos.verdictoVarios({ n: String(nProblemas) })
          : hayAgrupados
            ? t.motor.modos.verdicto[r.codigo]
            : hayNulo
              ? t.motor.modos.verdictoNulo
              : t.motor.modos.verdictoAcoplamiento;
  const simpleHtml =
    nProblemas === 0
      ? t.motor.modos.simple[r.codigo]
      : soloAgrupamientoYNulo
        ? t.motor.modos.simpleAmbos
        : nProblemas > 1
          ? t.motor.modos.simpleVarios
          : hayAgrupados
            ? t.motor.modos.simple[r.codigo]
            : hayNulo
              ? t.motor.modos.simpleNulo
              : t.motor.modos.simpleAcoplamiento;

  const partesAviso: string[] = [];
  if (hayAgrupados) {
    partesAviso.push(
      r.agrupados
        .map((a) =>
          t.motor.modos.parAgrupado({
            a: `${eje[a.modoA.eje]} · ${a.modoA.orden}`,
            b: `${eje[a.modoB.eje]} · ${a.modoB.orden}`,
            frecuenciaA: num(a.modoA.frecuenciaHz, 1, idioma),
            frecuenciaB: num(a.modoB.frecuenciaHz, 1, idioma),
          })
        )
        .join('<br>')
    );
  }
  if (hayNulo) {
    partesAviso.push(t.motor.modos.nuloEscucha({ frecuencia: num(resNulo.frecuenciaHz, 1, idioma) }));
  }
  if (hayAcoplamiento) {
    const peorModo = resAcoplamiento.modos.reduce((peor, actual) => (actual.producto > peor.producto ? actual : peor));
    partesAviso.push(
      t.motor.modos.acoplamientoAlto({
        orden: String(peorModo.orden),
        frecuencia: num(peorModo.frecuenciaHz, 1, idioma),
        productoPct: num(peorModo.producto * 100, 0, idioma),
      })
    );
  }
  const avisoHtml = partesAviso.length > 0 ? partesAviso.join('<br><br>') : null;

  const partesSugerencia: string[] = [];
  if (hayAgrupados) partesSugerencia.push(t.motor.modos.sugerencia);
  if (hayNulo) partesSugerencia.push(t.motor.modos.sugerenciaNulo);
  if (hayAcoplamiento) partesSugerencia.push(t.motor.modos.sugerenciaAcoplamiento);
  const sugerenciaHtml = partesSugerencia.length > 0 ? partesSugerencia.join(' ') : null;

  return {
    verdictoClase,
    verdictoTexto,
    simpleHtml,
    textoHtml,
    avisoHtml,
    sugerenciaHtml,
    fuenteHtml:
      t.motor.modos.fuente({
        techo: techoFmt,
        umbralExacto: String(Math.round(UMBRAL_AGRUPAMIENTO_EXACTO * 100)),
        umbral: String(Math.round(UMBRAL_AGRUPAMIENTO * 100)),
        minPares: String(MIN_PARES_AGRUPADOS),
      }) +
      ' ' +
      t.motor.modos.fuenteNulo({ ventana: String(Math.round(VENTANA_NULO_MODAL * 100)) }) +
      ' ' +
      t.motor.modos.fuenteAcoplamiento({ umbral: String(Math.round(UMBRAL_PRODUCTO_ACOPLAMIENTO_ALTO * 100)) }),
  };
}

export interface ModeloModos3D {
  /** Intro (nivel de incertidumbre: calculado, no es un veredicto) + listas
   * curadas a `TOP_N_MODOS_3D` por tipo — o el texto de "ninguno" cuando
   * las dos listas vienen vacías. */
  calcHtml: string;
  /** Intro + las listas completas, sin recortar — detrás de "Ver todos". */
  calcHtmlTodas: string;
  /** `false` si no hay ningún tangencial/oblicuo bajo el techo — oculta el
   * toggle "Ver todos" (nada que expandir). */
  hayDatos: boolean;
}

/** Cuántos tangenciales/oblicuos mostrar en el resumen de cada lista — el
 * resto vive detrás de "Ver todos los modos 3D calculados", nunca se
 * pierde. Curación de UI, mismo criterio que `TOP_N_AGRUPADOS`/
 * `TOP_N_FILTRO_PEINE`: no es un umbral físico. */
const TOP_N_MODOS_3D = 5;

/**
 * Modos tangenciales/oblicuos — SIN severidad (ver cabecera de modos.ts):
 * esta función sólo redacta la lista calculada + la nota de incertidumbre
 * declarada, nunca un veredicto. No toca `ModeloTarjetaModos.verdictoClase`
 * ni nada de la fila "Modos de sala" — es contenido adicional dentro de la
 * misma tarjeta.
 */
export function modeloModos3D(r: ResultadoModos3D, techoHz: number, idioma: Idioma): ModeloModos3D {
  const t = textosDe(idioma).motor.modos;
  const eje = t.eje;

  const filaTangencial = (m: ModoTangencial): string => {
    const [ejeA, ejeB] = m.ejes.split('-') as ['ancho' | 'largo', 'alto' | 'largo'];
    return t.fila3dTangencial({
      ejes: `${eje[ejeA]} × ${eje[ejeB]}`,
      ordenes: `${m.ordenes[0]},${m.ordenes[1]}`,
      frecuencia: num(m.frecuenciaHz, 1, idioma),
    });
  };
  const filaOblicuo = (m: ModoOblicuo): string =>
    t.fila3dOblicuo({
      ordenes: `${m.ordenes[0]},${m.ordenes[1]},${m.ordenes[2]}`,
      frecuencia: num(m.frecuenciaHz, 1, idioma),
    });

  const hayDatos = r.tangenciales.length > 0 || r.oblicuos.length > 0;

  const listasHtml = (tangenciales: ModoTangencial[], oblicuos: ModoOblicuo[]): string => {
    const partes: string[] = [];
    if (tangenciales.length > 0) partes.push(`<b>${t.etiquetaTangenciales}</b><br>${tangenciales.map(filaTangencial).join('<br>')}`);
    if (oblicuos.length > 0) partes.push(`<b>${t.etiquetaOblicuos}</b><br>${oblicuos.map(filaOblicuo).join('<br>')}`);
    return partes.join('<br><br>');
  };

  const introHtml = t.intro3d({ techo: num(techoHz, 0, idioma) });
  const vacioHtml = t.vacio3d({ techo: num(techoHz, 0, idioma) });
  const cuerpo = hayDatos ? listasHtml(r.tangenciales.slice(0, TOP_N_MODOS_3D), r.oblicuos.slice(0, TOP_N_MODOS_3D)) : vacioHtml;
  const cuerpoTodas = hayDatos ? listasHtml(r.tangenciales, r.oblicuos) : vacioHtml;

  return {
    calcHtml: `${introHtml}<br><br>${cuerpo}`,
    calcHtmlTodas: `${introHtml}<br><br>${cuerpoTodas}`,
    hayDatos,
  };
}

/** Filtro peine por reflexión — capa Geometría, techo `warn` (nunca
 * `alert`/`dim`, siempre tiene dato: sólo depende de la disposición y los
 * materiales ya elegidos, nunca del catálogo). `resultados` son las 10
 * combinaciones (5 reflexiones × 2 canales) que ya calculó
 * `evaluarFiltroPeine()`, siempre en el mismo orden — se reagrupan acá por
 * nombre de reflexión para el desglose de `calcHtml` (mostrando el peor de
 * los 2 canales por fila, ya que casi siempre coinciden salvo con
 * disposición asimétrica). */
export interface ModeloTarjetaFiltroPeine {
  verdictoClase: ClaseVerdicto; // 'ok' | 'warn'
  verdictoTexto: string;
  simpleHtml: string;
  textoHtml: string;
  /** Máximo 3 filas — las de peor severidad (ya ponderada por absorción),
   * o una sola línea declarando que ninguna reflexión cae en zona
   * problemática cuando las 10 combinaciones dan "ok". Nunca las 10 de
   * una: diez filas es ruido, no evidencia (ver "Jerarquía de la página
   * de resultado"). */
  calcHtml: string;
  /** Las 10 combinaciones completas, siempre en el mismo orden — detrás
   * del toggle "Ver las diez" de la tarjeta, para quien quiera la
   * transparencia completa del cálculo. */
  calcHtmlTodas: string;
  avisoHtml: string | null;
  fuenteHtml: string;
}

const ORDEN_REFLEXIONES: NombreReflexion[] = ['frontal', 'lateral', 'trasera', 'piso', 'techo'];

/** Cuántas de las 10 combinaciones mostrar en el resumen colapsado de la
 * fila — el resto vive detrás de "Ver las diez", nunca se pierde. */
const TOP_N_FILTRO_PEINE = 3;

/** El primer nulo de los dos rebotes traseros (uno por parlante), ya
 * formateado: un valor si coinciden al hertz; si no, el rango, sin elegir
 * uno. `null` con geometría degenerada. */
function nuloTraseroTexto(resultados: ResultadoFiltroPeine[], idioma: Idioma): string | null {
  const hz = [...new Set(resultados.filter((r) => r.reflexion === 'trasera' && Number.isFinite(r.primerNuloHz)).map((r) => Math.round(r.primerNuloHz)))].sort((a, b) => a - b);
  if (hz.length === 0) return null;
  const f = (v: number): string => num(v, 0, idioma);
  return hz.length === 1 ? f(hz[0]!) : `${f(hz[0]!)}–${f(hz[hz.length - 1]!)}`;
}

/** El aviso del asiento cerca del muro de atrás; `null` si no corresponde.
 * Lo muestran igual la tarjeta de reflexiones y «Ver el sonido» de la sala 3D. */
export function avisoMuroTraseroHtml(resultados: ResultadoFiltroPeine[], muro: ResultadoAsientoMuroTrasero, idioma: Idioma): string | null {
  if (muro.severidad !== 'warn') return null;
  const t = textosDe(idioma).motor.filtroPeine;
  const distancia = num(muro.distanciaM, 2, idioma);
  const umbral = num(muro.umbralM, 1, idioma);
  const ideal = num(muro.idealM, 1, idioma);
  const nulo = nuloTraseroTexto(resultados, idioma);
  return nulo ? t.avisoMuroTrasero({ distancia, umbral, ideal, nulo }) : t.avisoMuroTraseroSinNulo({ distancia, umbral, ideal });
}

/** `muroTrasero` (opcional, `evaluarAsientoMuroTrasero`): el asiento contra
 * el muro de atrás va en esta tarjeta porque es el mismo rebote de la fila
 * «Trasera»; sin él, la tarjeta es la de siempre. */
export function modeloFiltroPeine(resultados: ResultadoFiltroPeine[], idioma: Idioma, muroTrasero?: ResultadoAsientoMuroTrasero): ModeloTarjetaFiltroPeine {
  const t = textosDe(idioma).motor.filtroPeine;
  const nombreReflexion = t.nombreReflexion;

  const conAviso = resultados.filter((r) => r.severidad === 'warn');
  const hayPeine = conAviso.length > 0;
  const hayMuro = muroTrasero?.severidad === 'warn';
  const verdictoClase: ClaseVerdicto = hayPeine || hayMuro ? 'warn' : 'ok';
  const verdictoTexto = hayPeine && hayMuro ? t.verdictoAmbos : hayPeine ? t.verdictoWarn : hayMuro ? t.verdictoMuroTrasero : t.verdictoOk;
  const simpleHtml = hayPeine && hayMuro ? `${t.simpleWarn} ${t.simpleMuroTrasero}` : hayPeine ? t.simpleWarn : hayMuro ? t.simpleMuroTrasero : t.simpleOk;
  const textoHtml = hayPeine ? t.textoWarn({ n: String(conAviso.length) }) : t.textoOk;
  const umbral = muroTrasero ? num(muroTrasero.umbralM, 1, idioma) : '';
  const ideal = muroTrasero ? num(muroTrasero.idealM, 1, idioma) : '';
  const distancia = muroTrasero ? num(muroTrasero.distanciaM, 2, idioma) : '';
  const lineaMuro = !muroTrasero
    ? ''
    : '<br>' + (muroTrasero.codigo === 'sin-muro-trasero' ? t.calcSinMuroTrasero : t.calcMuroTrasero({ distancia, umbral }));

  const filaHtml = (r: ResultadoFiltroPeine): string =>
    Number.isFinite(r.primerNuloHz)
      ? t.fila({
          nombre: `${nombreReflexion[r.reflexion]} (${r.canal === 'izq' ? t.canalIzq : t.canalDer})`,
          deltaM: num(r.deltaM, 2, idioma),
          nuloHz: num(r.primerNuloHz, 0, idioma),
          refuerzoHz: num(r.primerRefuerzoHz, 0, idioma),
          alpha: num(r.coeficienteAbsorcion, 2, idioma),
          severidad: r.severidad === 'warn' ? t.severidadWarn : t.severidadOk,
        })
      : t.filaDegenerada({ nombre: `${nombreReflexion[r.reflexion]} (${r.canal === 'izq' ? t.canalIzq : t.canalDer})` });

  // Resumen: peor severidad primero, y dentro de la misma severidad, la
  // superficie más reflectante primero (coeficiente de absorción más
  // bajo) — "ya ponderada por absorción". `Array.prototype.sort` es
  // estable, así que los empates (ej. los dos canales de una misma
  // reflexión, casi siempre idénticos) conservan el orden original.
  const ordenados = [...resultados].sort((a, b) => {
    const porSeveridad = (a.severidad === 'warn' ? 0 : 1) - (b.severidad === 'warn' ? 0 : 1);
    return porSeveridad !== 0 ? porSeveridad : a.coeficienteAbsorcion - b.coeficienteAbsorcion;
  });
  const calcHtml = (conAviso.length === 0 ? t.sinNulos : ordenados.slice(0, TOP_N_FILTRO_PEINE).map(filaHtml).join('<br>')) + lineaMuro;
  const calcHtmlTodas = ORDEN_REFLEXIONES.flatMap((nombre) => resultados.filter((r) => r.reflexion === nombre).map(filaHtml)).join('<br>') + lineaMuro;

  const partesAviso: string[] = [];
  if (hayPeine) {
    partesAviso.push(
      conAviso
        .map((r) => t.avisoFila({ nombre: `${nombreReflexion[r.reflexion]} (${r.canal === 'izq' ? t.canalIzq : t.canalDer})`, nuloHz: num(r.primerNuloHz, 0, idioma) }))
        .join('<br>') +
        '<br><br>' +
        t.sugerencia
    );
  }
  const avisoMuro = muroTrasero ? avisoMuroTraseroHtml(resultados, muroTrasero, idioma) : null;
  if (avisoMuro) partesAviso.push(avisoMuro);
  const avisoHtml = partesAviso.length > 0 ? partesAviso.join('<br><br>') : null;

  return {
    verdictoClase,
    verdictoTexto,
    simpleHtml,
    textoHtml,
    calcHtml,
    calcHtmlTodas,
    avisoHtml,
    fuenteHtml:
      t.fuente({
        rangoMin: String(FILTRO_PEINE_RANGO_MIN_HZ),
        rangoMax: String(FILTRO_PEINE_RANGO_MAX_HZ),
        alphaMax: num(FILTRO_PEINE_ALPHA_REFLECTANTE_MAX, 2, idioma),
      }) + (muroTrasero ? '<br>' + t.fuenteMuroTrasero({ umbral, ideal }) : ''),
  };
}

/** Triángulo de escucha — asimetría izquierda/derecha (Cambio 4) + ángulo
 * contra la convención de 60° (`colocacion.ts`), combinadas en una sola
 * tarjeta porque las dos describen la forma del mismo triángulo. Capa
 * Geometría, techo `warn`. `diferenciaCanalesDb` (opcional: null cuando la
 * potencia no llegó a calcularse) es el mismo `ResultadoPotencia.
 * diferenciaCanalesDb` ya calculado por potencia.ts — se muestra junto a la
 * diferencia de TIEMPO del camino directo, no como una fila nueva de
 * cálculo: es la traducción a nivel (dB) de la misma asimetría de
 * distancia que ya reporta `resAsimetria` en microsegundos. */
export interface ModeloTarjetaTrianguloEscucha {
  verdictoClase: ClaseVerdicto; // 'ok' | 'warn'
  verdictoTexto: string;
  simpleHtml: string;
  textoHtml: string;
  calcHtml: string;
  avisoHtml: string | null;
  fuenteHtml: string;
}

/**
 * Ángulo que da la disposición automática de este sitio (factor 1,2 de
 * `filaEscuchaM`/`puntoDulceDesdeParlantes` en `sala.ts` — ver
 * `docs/motor-mvp.md` sección 4quater): siempre ≈45,24° en cualquier
 * sala, nunca 60° (la convención de triángulo equilátero estéreo, dato
 * real que `colocacion.ts` sigue citando sin cambios). "Opción B" de la
 * decisión pendiente sobre esto: en vez de mover el factor 1,2 para que
 * el default caiga en 60° (cambio de motor), se declara 45° como
 * criterio PROPIO del sitio — texto, no código. No participa de ningún
 * cálculo ni umbral: `ANGULO_ESCUCHA_MIN_GRADOS`/`MAX_GRADOS` de
 * `colocacion.ts` (40°-65°) siguen siendo la única fuente de verdad
 * para la severidad. Sólo cambia cómo se explica el número en pantalla,
 * para que el sitio deje de leerse como si estuviera fallando su propia
 * convención en todos los análisis por defecto.
 */
const ANGULO_REFERENCIA_SITIO_GRADOS = 45;

export function modeloTrianguloEscucha(
  resAsimetria: ResultadoAsimetria[],
  resAngulo: ResultadoAnguloEscucha,
  diferenciaCanalesDb: number | null,
  idioma: Idioma
): ModeloTarjetaTrianguloEscucha {
  const t = textosDe(idioma).motor.triangulo;
  const nombreCategoria: Record<ResultadoAsimetria['categoria'], string> = {
    directo: t.categoriaDirecto,
    frontal: t.nombreReflexion.frontal,
    lateral: t.nombreReflexion.lateral,
    trasera: t.nombreReflexion.trasera,
    piso: t.nombreReflexion.piso,
    techo: t.nombreReflexion.techo,
  };

  const asimetriasConAviso = resAsimetria.filter((r) => r.severidad === 'warn');
  const hayAsimetria = asimetriasConAviso.length > 0;
  const hayAngulo = resAngulo.severidad === 'warn';

  const verdictoClase: ClaseVerdicto = hayAsimetria || hayAngulo ? 'warn' : 'ok';
  const verdictoTexto =
    hayAsimetria && hayAngulo ? t.verdictoAmbos : hayAsimetria ? t.verdictoAsimetria : hayAngulo ? t.verdictoAngulo[resAngulo.codigo] : t.verdictoOk;
  const simpleHtml =
    hayAsimetria && hayAngulo ? t.simpleAmbos : hayAsimetria ? t.simpleAsimetria : hayAngulo ? t.simpleAngulo[resAngulo.codigo] : t.simpleOk;

  const anguloFmt = num(resAngulo.anguloGrados, 0, idioma);
  const referenciaFmt = String(ANGULO_REFERENCIA_SITIO_GRADOS);
  const textoHtml = t.texto({ angulo: anguloFmt, convencion: String(resAngulo.anguloConvencionGrados), referencia: referenciaFmt });

  const directo = resAsimetria.find((r) => r.categoria === 'directo')!;
  const calcHtml =
    t.calcAngulo({ angulo: anguloFmt, min: String(ANGULO_ESCUCHA_MIN_GRADOS), max: String(ANGULO_ESCUCHA_MAX_GRADOS) }) +
    '<br>' +
    resAsimetria
      .map((r) => t.filaAsimetria({ nombre: nombreCategoria[r.categoria], deltaM: num(r.deltaM, 3, idioma), deltaUs: num(r.deltaUs, 0, idioma) }))
      .join('<br>') +
    (directo.severidad === 'warn' && diferenciaCanalesDb !== null
      ? '<br>' + t.diferenciaNivel({ db: num(diferenciaCanalesDb, 2, idioma) })
      : '');

  const partesAviso: string[] = [];
  if (hayAsimetria) {
    partesAviso.push(t.avisoAsimetria({ items: asimetriasConAviso.map((r) => nombreCategoria[r.categoria]).join(', ') }));
  }
  if (hayAngulo) {
    partesAviso.push(resAngulo.codigo === 'angulo-estrecho' ? t.avisoAnguloEstrecho : t.avisoAnguloAmplio);
  }
  const avisoHtml = partesAviso.length > 0 ? partesAviso.join('<br><br>') : null;

  return {
    verdictoClase,
    verdictoTexto,
    simpleHtml,
    textoHtml,
    calcHtml,
    avisoHtml,
    fuenteHtml: t.fuente({
      umbralM: num(ASIMETRIA_UMBRAL_M, 2, idioma),
      convencion: String(resAngulo.anguloConvencionGrados),
      referencia: referenciaFmt,
      min: String(ANGULO_ESCUCHA_MIN_GRADOS),
      max: String(ANGULO_ESCUCHA_MAX_GRADOS),
    }),
  };
}

export interface ModeloTarjetaReverberacion {
  verdictoClase: ClaseVerdicto; // siempre 'dim' — el RT60 estimado ya no emite veredicto, ver CLAUDE.md/reverberacion.ts
  verdictoTexto: string;
  simpleHtml: string;
  textoHtml: string;
  calcHtml: string;
  fuenteHtml: string;
}

type MaterialCualquiera = MaterialMuro | MaterialPiso | MaterialTecho;

function materialLabel(material: MaterialCualquiera, t: ReturnType<typeof textosDe>): string {
  return t.config.materiales[material];
}

export function modeloReverberacion(r: ResultadoReverberacion, materiales: Materiales, idioma: Idioma): ModeloTarjetaReverberacion {
  const t = textosDe(idioma);

  const [rtAmobladoS, rtVacioS] = r.rt60RangoS;
  // 'rt60-fuera-de-dominio': ni Sabine ni Eyring describen ya la sala (ver
  // ALPHA_CAMPO_DIFUSO_MAX en reverberacion.ts) — no hay número que
  // formatear, así que ni siquiera se llama a num() sobre el null.
  let textoHtml =
    r.codigo === 'rt60-fuera-de-dominio'
      ? t.motor.reverberacion.textoFueraDeDominio
      : t.motor.reverberacion.texto({
          rtAmoblado: num(rtAmobladoS!, 1, idioma),
          rtVacio: num(rtVacioS!, 1, idioma),
          fs: num(r.frecuenciaSchroederHz!, 0, idioma),
        });

  // El aviso de muro(s) "vacío" (abertura) vive dentro de esta misma
  // tarjeta — no hay una tarjeta "En resumen" en vivo que lo muestre
  // aparte (esta sección de Geometría es siempre visible, a diferencia de
  // esa otra pantalla, retirada de #s-results hace varias rondas).
  const murosVacios = (['muroFrontal', 'muroPosterior', 'muroIzquierdo', 'muroDerecho'] as const)
    .filter((k) => materiales[k] === 'vacio')
    .map((k) => t.config[k]);
  if (murosVacios.length > 0) {
    textoHtml += '<br><br>' + t.motor.reverberacion.avisoVacio({ muros: murosVacios.join(', ') });
  }

  const s = t.motor.reverberacion.superficies;
  const idx500Hz = 1;
  const fila = (nombre: string, superficieM2: number, alpha: number, absorcion: number) => ({
    nombre,
    superficie: num(superficieM2, 2, idioma),
    alpha: num(alpha, 2, idioma),
    absorcion: num(absorcion, 2, idioma),
  });
  const bandaFila = (b: ResultadoReverberacion['bandas'][number]) => ({
    hz: String(b.hz),
    alphaBar: num(b.alphaBar, 2, idioma),
    rt60: b.rt60S === null ? null : num(b.rt60S, 2, idioma),
    metodo: b.metodo === 'sabine' ? 'Sabine' : b.metodo === 'eyring' ? 'Eyring' : '',
  });
  const calcHtml = t.motor.reverberacion.calc({
    filas: [
      fila(
        `${s.frontal} (${materialLabel(materiales.muroFrontal, t)})`,
        r.superficieFrontalM2,
        ABSORCION_MURO_BANDAS[materiales.muroFrontal][idx500Hz],
        r.absorcionFrontalSabines
      ),
      fila(
        `${s.posterior} (${materialLabel(materiales.muroPosterior, t)})`,
        r.superficiePosteriorM2,
        ABSORCION_MURO_BANDAS[materiales.muroPosterior][idx500Hz],
        r.absorcionPosteriorSabines
      ),
      fila(
        `${s.izquierdo} (${materialLabel(materiales.muroIzquierdo, t)})`,
        r.superficieIzquierdaM2,
        ABSORCION_MURO_BANDAS[materiales.muroIzquierdo][idx500Hz],
        r.absorcionIzquierdaSabines
      ),
      fila(
        `${s.derecho} (${materialLabel(materiales.muroDerecho, t)})`,
        r.superficieDerechaM2,
        ABSORCION_MURO_BANDAS[materiales.muroDerecho][idx500Hz],
        r.absorcionDerechaSabines
      ),
      fila(`${s.piso} (${materialLabel(materiales.piso, t)})`, r.superficiePisoM2, ABSORCION_PISO_BANDAS[materiales.piso][idx500Hz], r.absorcionPisoSabines),
      fila(
        `${s.techo} (${materialLabel(materiales.techo, t)})`,
        r.superficieTechoM2,
        ABSORCION_TECHO_BANDAS[materiales.techo][idx500Hz],
        r.absorcionTechoSabines
      ),
    ],
    absorcionEstructura: num(r.absorcionTotalSabines, 2, idioma),
    absorcionContenido: num(r.absorcionContenidoSabines, 2, idioma),
    volumen: num(r.volumenM3, 1, idioma),
    rtAmoblado: rtAmobladoS === null ? null : num(rtAmobladoS, 2, idioma),
    rtVacio: rtVacioS === null ? null : num(rtVacioS, 2, idioma),
    bandasAmoblado: r.bandas.map(bandaFila),
    bandasVacio: r.bandasVacio.map(bandaFila),
    schroeder: r.frecuenciaSchroederHz === null ? null : num(r.frecuenciaSchroederHz, 0, idioma),
  });

  return {
    verdictoClase: 'dim',
    verdictoTexto: t.motor.reverberacion.verdicto[r.codigo],
    simpleHtml: t.motor.reverberacion.simple[r.codigo],
    textoHtml,
    calcHtml,
    fuenteHtml: t.motor.reverberacion.fuente,
  };
}

/** Narra la disposición de referencia que sala.ts ya calculó (no evalúa
 * nada nuevo): distancia de CADA parlante a la pared frontal y a su
 * propia pared lateral (izquierdo contra x=0, derecho contra
 * `anchoM − parlanteDer.x`), más la separación entre ambos. Reporta los
 * dos parlantes por separado porque, con arrastre manual, ya no son
 * necesariamente simétricos — en la disposición automática (sin
 * arrastrar nada) los pares de valores coinciden, así que el texto se
 * lee igual que antes de que existiera el arrastre. Es la misma
 * geometría que alimenta potencia.ts (`distanciaEscuchaM`) y el plano
 * isométrico; esto sólo la pone en palabras. */
export function modeloUbicacionParlantes(sala: Sala, disp: DisposicionSala, idioma: Idioma): string {
  const t = textosDe(idioma).resultado.plano;
  return t.ubicacion({
    frontalIzq: num(disp.parlanteIzq.y, 2, idioma),
    lateralIzq: num(disp.parlanteIzq.x, 2, idioma),
    frontalDer: num(disp.parlanteDer.y, 2, idioma),
    lateralDer: num(sala.anchoM - disp.parlanteDer.x, 2, idioma),
    separacion: num(disp.separacionM, 2, idioma),
  });
}

/** Un componente ya evaluado (potencia, carga, puente de una fuente,
 * recorrido de una fuente, o modos), con su nombre ya traducido y listo
 * para mostrar en el resumen — reusa exactamente lo que ya calculó su
 * modeloX correspondiente, no inventa una evaluación nueva. `detalle` es
 * una anotación numérica corta opcional (ej. "+4,8 dB", "ratioZ 4300×"),
 * ya formateada por formato/numeros.ts según el idioma activo. */
export interface ComponenteResumen {
  nombre: string;
  verdictoClase: ClaseVerdicto;
  verdictoTexto: string;
  detalle?: string;
  avisoHtml: string | null;
}

export interface ModeloResumenFinal {
  comportamientoHtml: string;
  resumenHtml: string;
  fortalezasHtml: string;
  debilidadesHtml: string;
  /** '' cuando no hay ningún componente "dim" — la sección entera se oculta
   * en pintar.ts en vez de mostrar un "todos tenían dato" que nadie pidió
   * leer. Sólo se menciona cuando hay algo real que declarar. */
  sinDatosHtml: string;
  recomendacionesHtml: string;
}

/** Clase general 'ok'/'warn'/'alert' del veredicto (ver veredicto.ts) — la
 * única evaluación de conjunto del sitio desde que se retiró el puntaje
 * 1-10 (ver CLAUDE.md). Alias local en vez de importar un tipo del motor
 * porque acá sólo hace falta la unión de 3 literales, igual que ya la usa
 * `ModeloVeredicto.clase` sin un tipo con nombre. */
export type ClaseVeredictoGeneral = 'ok' | 'warn' | 'alert';

/**
 * Recapitulación en lenguaje simple de lo que ya mostraron las tarjetas de
 * arriba — no evalúa nada nuevo, sólo reorganiza y detalla. "dim"
 * (sin-datos) no cuenta ni como fortaleza ni como debilidad: un dato
 * faltante no es ni bueno ni malo, es desconocido (misma doctrina que el
 * resto del proyecto) — pero tampoco desaparece: el componente ya no se
 * publica como tarjeta propia en el análisis principal (ver
 * pintarCarga/pintarGanancia), así que esta es la única mención visible de
 * que ese componente no se pudo evaluar, y sólo aparece cuando hay al menos
 * uno — nunca como confirmación vacía de que "todo estaba bien". Cada
 * recomendación reusa el `avisoHtml` que la regla correspondiente ya
 * redactó — una por cada debilidad encontrada, no sólo la peor, para que
 * el detalle físico quede completo. `comportamientoHtml` es la sola
 * oración que resume "cómo se comporta el match completo" — reusa el
 * título del veredicto ya redactado (capa criterio-editorial, ver
 * veredicto.ts), no inventa una evaluación nueva.
 */
export function modeloResumenFinal(
  componentes: ComponenteResumen[],
  veredicto: { tituloHtml: string; clase: ClaseVeredictoGeneral },
  idioma: Idioma
): ModeloResumenFinal {
  const t = textosDe(idioma).motor.resumen;

  const fortalezas = componentes.filter((c) => c.verdictoClase === 'ok');
  const debilidades = componentes.filter((c) => c.verdictoClase === 'warn' || c.verdictoClase === 'alert');
  const sinDatos = componentes.filter((c) => c.verdictoClase === 'dim');

  const comportamientoHtml = t.comportamiento[veredicto.clase]({ titulo: veredicto.tituloHtml });

  const resumenHtml = t.resumenConteo({
    evaluados: String(componentes.length - sinDatos.length),
    fortalezas: String(fortalezas.length),
    debilidades: String(debilidades.length),
  });

  const itemHtml = (c: ComponenteResumen): string =>
    c.detalle
      ? `<li>${t.itemConDetalle({ nombre: c.nombre, verdicto: c.verdictoTexto, detalle: c.detalle })}</li>`
      : `<li>${t.itemFortaleza({ nombre: c.nombre, verdicto: c.verdictoTexto })}</li>`;

  const fortalezasHtml = fortalezas.length > 0 ? fortalezas.map(itemHtml).join('') : `<li>${t.sinFortalezas}</li>`;
  const debilidadesHtml = debilidades.length > 0 ? debilidades.map(itemHtml).join('') : `<li>${t.sinDebilidades}</li>`;
  const sinDatosHtml = sinDatos.length > 0 ? sinDatos.map((c) => `<li>${t.itemSinDatos({ nombre: c.nombre })}</li>`).join('') : '';

  const conAviso = debilidades.filter((c): c is ComponenteResumen & { avisoHtml: string } => c.avisoHtml !== null);
  const recomendacionesHtml =
    conAviso.length > 0
      ? conAviso.map((c) => `<li>${t.recomendacionConAviso({ nombre: c.nombre, aviso: c.avisoHtml })}</li>`).join('')
      : `<li>${t.recomendacionTodoOk}</li>`;

  return { comportamientoHtml, resumenHtml, fortalezasHtml, debilidadesHtml, sinDatosHtml, recomendacionesHtml };
}

/**
 * Nota al pie del análisis en vivo — los componentes "sin-datos" (carga,
 * amortiguamiento, puente/recorrido de streamer y/o dac) que hoy quedan
 * ocultos del todo en #s-results (`pintarCarga`/`pintarGanancia`,
 * `.hidden`) sin ninguna mención visible. Deliberadamente **distinta** de
 * la tarjeta de Reverberación ("todavía no medido" — el usuario puede
 * resolverlo él mismo con una app, ver `reverberacion.ts`): acá no hay
 * nada que el usuario pueda hacer, es un límite del catálogo, no del
 * sistema — por eso Reverberación nunca entra a `componentes` (ya se
 * excluyó de `componentesResumen` en `main.ts`) y esta nota es sólo para
 * huecos de dato de fabricante. Una frase corta, no una lista de tarjetas
 * — "una nota al pie honesta", no un muro de grises. Vacía si no hay
 * ningún componente "dim" — no se menciona cuando no aplica, mismo
 * principio que `sinDatosHtml` de arriba.
 */
export function modeloNotaSinDatos(componentes: ComponenteResumen[], idioma: Idioma): string {
  const sinDatos = componentes.filter((c) => c.verdictoClase === 'dim');
  if (sinDatos.length === 0) return '';
  const t = textosDe(idioma).resultado;
  return t.notaSinDatos({ items: listaY(sinDatos.map((c) => c.nombre), idioma) });
}

/** Máximo 3, las de mayor severidad primero — "qué conviene hacer" antes
 * que nada más en la pantalla, no una lista larga. Mismas plantillas que
 * ya usa `modeloResumenFinal` (`recomendacionConAviso`/`recomendacionTodoOk`)
 * — no redacta de nuevo, sólo prioriza y recorta. */
export function modeloRecomendacionesTop(componentes: ComponenteResumen[], idioma: Idioma, maximo = 3): string {
  const t = textosDe(idioma).motor.resumen;
  const orden: Record<ClaseVerdicto, number> = { alert: 0, warn: 1, ok: 2, dim: 3 };
  const conAviso = componentes
    .filter((c): c is ComponenteResumen & { avisoHtml: string } => c.avisoHtml !== null && (c.verdictoClase === 'warn' || c.verdictoClase === 'alert'))
    .sort((a, b) => orden[a.verdictoClase] - orden[b.verdictoClase])
    .slice(0, maximo);
  return conAviso.length > 0
    ? conAviso.map((c) => `<li>${t.recomendacionConAviso({ nombre: c.nombre, aviso: c.avisoHtml })}</li>`).join('')
    : `<li>${t.recomendacionTodoOk}</li>`;
}

export interface ModeloEstadoGrupo {
  nombre: string;
  clase: ClaseVerdicto;
  estadoTexto: string;
  detalleTexto: string;
}

export interface ModeloVeredicto {
  tituloHtml: string;
  subtextoHtml: string;
  clase: 'ok' | 'warn' | 'alert';
  potencia: ModeloEstadoGrupo;
  acopleElectrico: ModeloEstadoGrupo;
  sala: ModeloEstadoGrupo;
}

interface EntradasEstadoGrupo {
  mPot: ModeloTarjetaPotencia;
  mCarga: ModeloTarjetaCarga;
  mAmortiguamiento: ModeloTarjetaAmortiguamiento;
  mPuenteStreamer: ModeloTarjetaPuente | null;
  mRecorridoStreamer: ModeloTarjetaRecorrido | null;
  mPuenteDac: ModeloTarjetaPuente | null;
  mRecorridoDac: ModeloTarjetaRecorrido | null;
  mModos: ModeloTarjetaModos;
  mReverb: ModeloTarjetaReverberacion;
  mFiltroPeine: ModeloTarjetaFiltroPeine;
  mTriangulo: ModeloTarjetaTrianguloEscucha;
}

/** El peor de los items dados, por clase de veredicto (dim < ok < warn <
 * alert) — mismo orden que `peorSeveridad()` del motor, aplicado acá
 * sobre los objetos de pantalla (que ya traen su propio texto) en vez de
 * sobre el código crudo, para no tener que volver a cruzar contra el
 * nombre localizado de cada componente. */
function peorEntre<T extends { verdictoClase: ClaseVerdicto }>(items: Array<T | null>): T | null {
  const orden: Record<ClaseVerdicto, number> = { dim: -1, ok: 0, warn: 1, alert: 2 };
  const aplicables = items.filter((i): i is T => i !== null && i.verdictoClase !== 'dim');
  if (aplicables.length === 0) return null;
  return aplicables.reduce((peor, actual) => (orden[actual.verdictoClase] > orden[peor.verdictoClase] ? actual : peor));
}

/**
 * "Veredicto" (frase única) + "Tres estados" (Potencia / Acople eléctrico
 * / Sala) — CAPA CRITERIO-EDITORIAL, la única evaluación de conjunto del
 * sitio (reemplazó por completo a un puntaje 1-10 de una ronda anterior,
 * ya retirado — ver CLAUDE.md). `v` ya trae el código de
 * cada grupo calculado por `calcularVeredicto()` (motor, peor-eslabón-
 * gana, no promedio); acá sólo se redacta: el titular sale de una matriz
 * fija (algún grupo "alert" → no recomendada; si no, algún "warn" →
 * soportada con límites; si no, compatible), y el texto de cada estado
 * reusa el `verdictoTexto` del componente más grave de ese grupo — nunca
 * inventa una evaluación nueva.
 */
/**
 * Sólo el titular + subtexto del veredicto (sin el detalle por grupo, que
 * exige toda `EntradasEstadoGrupo` con el texto ya redactado de cada
 * tarjeta) — separado de `modeloVeredicto()` para que un consumidor que
 * sólo necesita el titular (ej. `datos/matchDelMes.ts`, que no calcula
 * ninguna de esas tarjetas) pueda reusarlo sin arrastrar esa dependencia.
 * Mismo criterio de siempre: reusar la redacción ya hecha, nunca
 * inventar una nueva.
 */
export type GrupoVeredicto = 'potencia' | 'acopleElectrico' | 'sala';

/** `nombres`: cómo se nombra cada grupo dentro de la frase. Por defecto, como
 * las tarjetas de la vista simple («Potencia», «Sala»); la sala 3D, que no
 * tiene esas tarjetas, los nombra en palabras («la potencia», «la sala»). */
export function tituloYSubtextoVeredicto(
  v: ResultadoVeredicto,
  idioma: Idioma,
  nombres?: Readonly<Record<GrupoVeredicto, string>>
): { tituloHtml: string; subtextoHtml: string } {
  const t = textosDe(idioma).motor.veredicto;

  const nombreGrupo: Readonly<Record<GrupoVeredicto, string>> = nombres ?? {
    potencia: t.nombrePotencia,
    acopleElectrico: t.nombreAcople,
    sala: t.nombreSala,
  };

  const enFalta = (['potencia', 'acopleElectrico', 'sala'] as const).filter((k) => v[k] === v.general).map((k) => nombreGrupo[k]);
  const gruposTexto = listaY(enFalta, idioma);

  const tituloHtml = v.general === 'alert' ? t.tituloAlert : v.general === 'warn' ? t.tituloWarn : t.tituloOk;
  const subtextoHtml =
    v.general === 'alert' ? t.subtextoAlert({ grupos: gruposTexto }) : v.general === 'warn' ? t.subtextoWarn({ grupos: gruposTexto }) : t.subtextoOk;

  return { tituloHtml, subtextoHtml };
}

export function modeloVeredicto(v: ResultadoVeredicto, e: EntradasEstadoGrupo, idioma: Idioma): ModeloVeredicto {
  const t = textosDe(idioma).motor.veredicto;
  const { tituloHtml, subtextoHtml } = tituloYSubtextoVeredicto(v, idioma);

  const peorPotencia = e.mPot; // potencia siempre tiene un único componente, es directo
  const peorAcople = peorEntre([e.mCarga, e.mAmortiguamiento, e.mPuenteStreamer, e.mRecorridoStreamer, e.mPuenteDac, e.mRecorridoDac]);
  const peorSala = peorEntre([e.mModos, e.mReverb, e.mFiltroPeine, e.mTriangulo]);

  const estadoAcopleTexto = v.acopleElectrico === 'sin-datos' ? t.estadoAcopleSinDatos : t.estadoAcople[v.acopleElectrico];

  return {
    tituloHtml,
    subtextoHtml,
    clase: v.general,
    potencia: {
      nombre: t.nombrePotencia,
      clase: v.potencia,
      estadoTexto: t.estadoPotencia[v.potencia],
      detalleTexto: peorPotencia.verdictoTexto,
    },
    acopleElectrico: {
      nombre: t.nombreAcople,
      clase: v.acopleElectrico === 'sin-datos' ? 'dim' : v.acopleElectrico,
      estadoTexto: estadoAcopleTexto,
      detalleTexto: peorAcople ? peorAcople.verdictoTexto : t.sinDatosDetalle,
    },
    sala: {
      nombre: t.nombreSala,
      clase: v.sala,
      estadoTexto: t.estadoSala[v.sala],
      detalleTexto: peorSala ? peorSala.verdictoTexto : t.sinDatosDetalle,
    },
  };
}

export interface ModeloDocumento {
  fechaTexto: string;
  equiposHtml: string;
  anchoLargoTexto: string;
  altoTexto: string;
  distanciaTexto: string;
  nivelTexto: string;
  picoTexto: string;
  planoHtml: string;
  veredictoTituloHtml: string;
  veredictoClase: ClaseVeredictoGeneral;
  seccionesHtml: string;
  resumenHtml: string;
}

/**
 * Todo lo que `modeloDocumento` necesita más allá de equipo/sala/veredicto —
 * son los mismos modelos de tarjeta que ya calculó `construirSnapshot()`
 * en `main.ts` (cero recálculo del motor), agrupados en un solo objeto
 * porque son demasiados campos para pasarlos sueltos.
 */
export interface DatosSeccionesDocumento {
  mPot: ModeloTarjetaPotencia;
  mCarga: ModeloTarjetaCarga;
  mAmortiguamiento: ModeloTarjetaAmortiguamiento;
  mPuenteStreamer: ModeloTarjetaPuente | null;
  mRecorridoStreamer: ModeloTarjetaRecorrido | null;
  mPuenteDac: ModeloTarjetaPuente | null;
  mRecorridoDac: ModeloTarjetaRecorrido | null;
  mModos: ModeloTarjetaModos;
  agrupadosModos: ModoAgrupado[];
  mFiltroPeine: ModeloTarjetaFiltroPeine;
  mTriangulo: ModeloTarjetaTrianguloEscucha;
  mReverb: ModeloTarjetaReverberacion;
  disposicion: DisposicionSala;
  murosVista: MurosVista;
  resumenFinal: ModeloResumenFinal;
}

interface SeccionInput {
  capa: string;
  verdictoClase: ClaseVerdicto;
  verdictoTexto: string;
  titulo: string;
  simpleHtml: string;
  textoHtml: string;
  calcHtml?: string;
  avisoHtml?: string | null;
  extraHtml?: string;
  fuenteHtml: string;
  graficoHtml?: string;
}

/** Una tarjeta de evaluación reformateada como sección del informe: mismo
 * contenido que ya pinta pintar.ts en la pantalla de resultado (simple +
 * técnico + cálculo + aviso + fuente), siempre visible — un informe no
 * tiene "Ver detalle técnico" para desplegar, todo se muestra de una. El
 * gráfico (medidor/curvas), cuando existe, va envuelto en un panel oscuro
 * — ver `panelOscuro`. */
function seccionDocumento(s: SeccionInput): string {
  return (
    `<div class="doc-seccion">` +
    `<div class="doc-seccion-ct"><span class="doc-badge">${s.capa}</span><span class="doc-verdict doc-verdict-${s.verdictoClase}">${s.verdictoTexto}</span></div>` +
    `<h3 class="doc-seccion-titulo">${s.titulo}</h3>` +
    `<p class="doc-simple-seccion">${s.simpleHtml}</p>` +
    `<div class="doc-cuerpo">${s.textoHtml}</div>` +
    (s.calcHtml ? `<div class="doc-calc">${s.calcHtml}</div>` : '') +
    (s.avisoHtml ? `<div class="doc-flag">${s.avisoHtml}</div>` : '') +
    (s.extraHtml ?? '') +
    (s.graficoHtml ?? '') +
    `<div class="doc-fuente">${s.fuenteHtml}</div>` +
    `</div>`
  );
}

/** Envuelve un gráfico (SVG del motor, o el medidor de potencia) en un
 * panel de fondo oscuro dentro de la hoja blanca — el resto del sitio ya
 * dibuja estos gráficos con colores pensados para fondo oscuro
 * (`plano.ts`/`curvamodal.ts` usan hex fijos, no custom properties), así
 * que en vez de mantener una segunda paleta clara para cada uno, el panel
 * les da el mismo fondo oscuro donde ya se ven bien — sin tocar esos
 * archivos ni sus tests. */
function panelOscuro(contenidoHtml: string): string {
  return `<div class="doc-dark-panel">${contenidoHtml}</div>`;
}

/**
 * Reformatea los datos ya calculados de un análisis como un informe — sin
 * recalcular nada del motor, mismo principio que `modeloResumenFinal`.
 * Vista previa interna de "Documento" (pantalla, ver CLAUDE.md): reusa
 * las mismas etiquetas de categoría y las mismas tarjetas de modelo que
 * ya arma `construirSnapshot()` en `main.ts` para la pantalla de
 * resultado, para no inventar redacción ni gráficos nuevos. `fechaTexto`
 * no es un dato del motor — lo arma `main.ts` con `Date`, se pasa ya
 * formateado.
 */
export function modeloDocumento(
  spk: ParlanteCat,
  amp: AmplificadorCat,
  streamer: FuenteCat | null,
  dac: FuenteCat | null,
  sala: Sala,
  distanciaEscuchaM: number,
  nivelTexto: string,
  picoObjetivoDb: number,
  veredicto: { tituloHtml: string; clase: ClaseVeredictoGeneral },
  datos: DatosSeccionesDocumento,
  fechaTexto: string,
  idioma: Idioma
): ModeloDocumento {
  const t = textosDe(idioma).resultado;
  const tm = textosDe(idioma).motor;
  const td = textosDe(idioma).documento;

  const equipoFila = (categoria: string, nombre: string, espec: string): string =>
    `<div class="doc-equipo"><div class="doc-equipo-cat">${categoria}</div><div class="doc-equipo-nombre">${nombre}</div><div class="doc-equipo-espec">${espec}</div></div>`;

  let equiposHtml = equipoFila(t.itemParlantes, spk.nombre, especParlante(spk, idioma));
  equiposHtml += equipoFila(t.itemAmplificador, amp.nombre, especAmplificador(amp, idioma));
  if (streamer) equiposHtml += equipoFila(t.itemStreamer, streamer.nombre, especFuente(streamer, idioma));
  if (dac) equiposHtml += equipoFila(t.itemDac, dac.nombre, especFuente(dac, idioma));

  // Vista Superior fija en el informe (no la que esté activa en la
  // pantalla de resultado): la más compacta/legible para un reporte —
  // todo el layout de reflexiones de un vistazo, sin la altura extra
  // que pide la proyección isométrica.
  const planoSvg = construirPlanoSvg(sala, datos.disposicion, datos.murosVista, 'superior', idioma, false);
  const planoHtml =
    `<h3 class="doc-h2">${td.planoTitulo}</h3>` +
    `<p class="doc-cuerpo">${t.plano.texto}</p>` +
    panelOscuro(planoSvg) +
    `<h4 class="doc-h4">${t.plano.ubicacionTitulo}</h4>` +
    `<p class="doc-cuerpo">${modeloUbicacionParlantes(sala, datos.disposicion, idioma)}</p>`;

  const secciones: string[] = [];

  secciones.push(
    seccionDocumento({
      capa: t.capaFisica,
      verdictoClase: datos.mPot.verdictoClase,
      verdictoTexto: datos.mPot.verdictoTexto,
      titulo: tm.potencia.titulo,
      simpleHtml: datos.mPot.simpleHtml,
      textoHtml: datos.mPot.textoHtml,
      calcHtml: datos.mPot.calcHtml,
      avisoHtml: datos.mPot.avisoHtml,
      extraHtml: `<p class="doc-fuente">${datos.mPot.crestFactorHtml}</p>`,
      fuenteHtml: datos.mPot.fuenteHtml,
      graficoHtml: panelOscuro(
        `<div class="meter"><div class="scale" id="doc-pw-scale"></div>` +
          `<div class="scap"><span>${tm.potencia.escalaInsuficiente}</span><span>${tm.potencia.escalaEje}</span><span>${tm.potencia.escalaSobra}</span></div></div>`
      ),
    })
  );

  if (!datos.mCarga.sinDatos) {
    secciones.push(
      seccionDocumento({
        capa: t.capaFisica,
        verdictoClase: datos.mCarga.verdictoClase,
        verdictoTexto: datos.mCarga.verdictoTexto,
        titulo: tm.carga.titulo,
        simpleHtml: datos.mCarga.simpleHtml,
        textoHtml: datos.mCarga.textoHtml,
        calcHtml: datos.mCarga.calcHtml ?? undefined,
        avisoHtml: datos.mCarga.avisoHtml,
        fuenteHtml: datos.mCarga.fuenteHtml,
      })
    );
  }

  if (!datos.mAmortiguamiento.sinDatos) {
    secciones.push(
      seccionDocumento({
        capa: t.capaFisica,
        verdictoClase: datos.mAmortiguamiento.verdictoClase,
        verdictoTexto: datos.mAmortiguamiento.verdictoTexto,
        titulo: tm.amortiguamiento.titulo,
        simpleHtml: datos.mAmortiguamiento.simpleHtml,
        textoHtml: datos.mAmortiguamiento.textoHtml,
        calcHtml: datos.mAmortiguamiento.calcHtml ?? undefined,
        avisoHtml: datos.mAmortiguamiento.avisoHtml,
        fuenteHtml: datos.mAmortiguamiento.fuenteHtml,
      })
    );
  }

  const fuenteSeccion = (
    m: ModeloTarjetaPuente | ModeloTarjetaRecorrido | null,
    titulo: string
  ): SeccionInput | null => {
    if (!m || m.sinDatos) return null;
    return {
      capa: t.capaFisica,
      verdictoClase: m.verdictoClase,
      verdictoTexto: m.verdictoTexto,
      titulo,
      simpleHtml: m.simpleHtml,
      textoHtml: m.textoHtml,
      calcHtml: m.calcHtml,
      avisoHtml: m.avisoHtml,
      fuenteHtml: m.fuenteHtml,
    };
  };
  for (const s of [
    fuenteSeccion(datos.mPuenteStreamer, tm.puente.tituloStreamer),
    fuenteSeccion(datos.mRecorridoStreamer, tm.recorrido.tituloStreamer),
    fuenteSeccion(datos.mPuenteDac, tm.puente.tituloDac),
    fuenteSeccion(datos.mRecorridoDac, tm.recorrido.tituloDac),
  ]) {
    if (s) secciones.push(seccionDocumento(s));
  }

  const svgModos = construirCurvasModalesSvg(sala, datos.agrupadosModos, idioma);
  secciones.push(
    seccionDocumento({
      capa: t.geometria,
      verdictoClase: datos.mModos.verdictoClase,
      verdictoTexto: datos.mModos.verdictoTexto,
      titulo: tm.modos.titulo,
      simpleHtml: datos.mModos.simpleHtml,
      textoHtml: datos.mModos.textoHtml,
      avisoHtml: datos.mModos.avisoHtml,
      extraHtml: datos.mModos.sugerenciaHtml ? `<div class="doc-flag">${datos.mModos.sugerenciaHtml}</div>` : '',
      fuenteHtml: datos.mModos.fuenteHtml,
      graficoHtml: svgModos ? panelOscuro(svgModos + `<div class="src">${tm.modos.curvasCaption}</div>`) : '',
    })
  );

  secciones.push(
    seccionDocumento({
      capa: t.geometria,
      verdictoClase: datos.mFiltroPeine.verdictoClase,
      verdictoTexto: datos.mFiltroPeine.verdictoTexto,
      titulo: tm.filtroPeine.titulo,
      simpleHtml: datos.mFiltroPeine.simpleHtml,
      textoHtml: datos.mFiltroPeine.textoHtml,
      calcHtml: datos.mFiltroPeine.calcHtml,
      avisoHtml: datos.mFiltroPeine.avisoHtml,
      fuenteHtml: datos.mFiltroPeine.fuenteHtml,
    })
  );

  secciones.push(
    seccionDocumento({
      capa: t.geometria,
      verdictoClase: datos.mTriangulo.verdictoClase,
      verdictoTexto: datos.mTriangulo.verdictoTexto,
      titulo: tm.triangulo.titulo,
      simpleHtml: datos.mTriangulo.simpleHtml,
      textoHtml: datos.mTriangulo.textoHtml,
      calcHtml: datos.mTriangulo.calcHtml,
      avisoHtml: datos.mTriangulo.avisoHtml,
      fuenteHtml: datos.mTriangulo.fuenteHtml,
    })
  );

  secciones.push(
    seccionDocumento({
      capa: t.geometria,
      verdictoClase: datos.mReverb.verdictoClase,
      verdictoTexto: datos.mReverb.verdictoTexto,
      titulo: tm.reverberacion.titulo,
      simpleHtml: datos.mReverb.simpleHtml,
      textoHtml: datos.mReverb.textoHtml,
      calcHtml: datos.mReverb.calcHtml,
      fuenteHtml: datos.mReverb.fuenteHtml,
    })
  );

  const rf = datos.resumenFinal;
  const tmr = tm.resumen;
  const resumenHtml =
    `<p class="doc-simple-seccion">${rf.comportamientoHtml}</p>` +
    `<p class="doc-cuerpo">${rf.resumenHtml}</p>` +
    `<h4 class="doc-h4">${tmr.fortalezasTitulo}</h4><ul class="doc-lista">${rf.fortalezasHtml}</ul>` +
    `<h4 class="doc-h4">${tmr.debilidadesTitulo}</h4><ul class="doc-lista">${rf.debilidadesHtml}</ul>` +
    (rf.sinDatosHtml ? `<h4 class="doc-h4">${tmr.sinDatosTitulo}</h4><ul class="doc-lista">${rf.sinDatosHtml}</ul>` : '') +
    `<h4 class="doc-h4">${tmr.recomendacionTitulo}</h4><ul class="doc-lista">${rf.recomendacionesHtml}</ul>`;

  return {
    fechaTexto,
    equiposHtml,
    anchoLargoTexto: `${num(sala.anchoM, 1, idioma)} × ${num(sala.largoM, 1, idioma)} m`,
    altoTexto: `${num(sala.altoM, 2, idioma)} m`,
    distanciaTexto: `≈ ${num(distanciaEscuchaM, 1, idioma)} m`,
    nivelTexto,
    picoTexto: `${num(picoObjetivoDb, 0, idioma)} dB`,
    planoHtml,
    veredictoTituloHtml: veredicto.tituloHtml,
    veredictoClase: veredicto.clase,
    seccionesHtml: secciones.join(''),
    resumenHtml,
  };
}
