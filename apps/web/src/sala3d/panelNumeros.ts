/**
 * «Los números» del configurador 3D (decisión del dueño: «solo lo de la
 * maqueta»): las cifras clave y, debajo, el detalle de cada regla con su capa
 * y su fuente. Sólo cifras que calcula el motor, con el mismo análisis que la
 * vista simple (`vista/analisis.ts`, ADR-013): nada se recalcula aquí. Lo que
 * el motor no calcula (la «potencia necesaria» de la maqueta) no aparece; una
 * regla sin datos se muestra con su «sin datos», no se esconde. Puro: arma
 * HTML, sin DOM.
 */
import type { Idioma } from '../../../../packages/data/src/idioma.ts';
import type { Sala, DisposicionSala } from '../../../../packages/engine/src/sala.ts';
import type { Materiales } from '../../../../packages/engine/src/reverberacion.ts';
import { evaluarAnguloEscucha, evaluarAsientoMuroTrasero } from '../../../../packages/engine/src/colocacion.ts';
import type { NivelUI } from '../estado.ts';
import { num, numConSigno } from '../formato/numeros.ts';
import { textosDe } from '../idioma/idioma.ts';
import type { AnalisisCompartido, SnapshotAnalisis } from '../vista/analisis.ts';
import { analizarSala } from '../vista/analisis.ts';
import { tituloYSubtextoVeredicto } from '../vista/resultado.ts';

export interface EntradaNumeros {
  sala: Sala;
  d: DisposicionSala;
  materiales: Materiales;
  lvl: NivelUI;
  /** `null` mientras falten parlantes o amplificador. */
  a: AnalisisCompartido | null;
  s: SnapshotAnalisis | null;
}

interface Tarjeta {
  verdictoClase: string;
  verdictoTexto: string;
  simpleHtml: string;
  textoHtml: string;
  calcHtml?: string | null;
  avisoHtml?: string | null;
  fuenteHtml: string;
}

function regla(capa: string, clase: string, verdicto: string, titulo: string, cuerpo: string): string {
  return `<details class="regla"><summary><span class="capa">${capa}</span><span class="v v-${clase}">${verdicto}</span><b>${titulo}</b></summary>${cuerpo}</details>`;
}

function reglaDeTarjeta(capa: string, titulo: string, m: Tarjeta, extra = ''): string {
  const cuerpo =
    `<p>${m.simpleHtml}</p><div class="tx">${m.textoHtml}</div>` +
    (m.calcHtml ? `<div class="calc">${m.calcHtml}</div>` : '') +
    (m.avisoHtml ? `<p class="aviso">${m.avisoHtml}</p>` : '') +
    extra +
    `<p class="fuente">${m.fuenteHtml}</p>`;
  return regla(capa, m.verdictoClase, m.verdictoTexto, titulo, cuerpo);
}

export function modeloSeccionNumeros(x: EntradaNumeros, idioma: Idioma): string {
  const t = textosDe(idioma);
  const n = t.sala3d;
  const fila = (rotulo: string, valor: string): string => `<dt>${rotulo}</dt><dd>${valor}</dd>`;
  const metros = (m: number): string => `${num(m, 2, idioma)} m`;
  const { a, s, d } = x;
  let cifras = '';

  if (a && s) {
    const p = s.resPot;
    const rango = (r: [number, number] | null, conSigno: boolean): string => {
      if (!r) return '';
      const f = (v: number): string => (conSigno ? numConSigno(v, 1, idioma) : num(v, 1, idioma));
      return `<small>${t.resultado.pcRango({ min: f(Math.min(...r)), max: f(Math.max(...r)) })}</small>`;
    };
    cifras += fila(n.cifraSpl, `${num(p.splDisponibleDb, 1, idioma)} dB${rango(p.splDisponibleRangoDb, false)}`);
    cifras += fila(n.cifraPico, `${num(a.picoObjetivo, 0, idioma)} dB`);
    cifras += fila(n.cifraMargen, `${numConSigno(p.margenDb, 1, idioma)} dB${rango(p.margenRangoDb, true)}`);
  }

  const angulo = s ? s.resAngulo.anguloGrados : evaluarAnguloEscucha(d).anguloGrados;
  cifras += fila(n.cifraDistancias, n.izqDer({ izq: num(d.distanciaEscuchaIzqM, 2, idioma), der: num(d.distanciaEscuchaDerM, 2, idioma) }));
  cifras += fila(n.cifraAngulo, n.etiquetaAngulo({ grados: num(angulo, 0, idioma) }));
  cifras += fila(n.cifraSeparacion, metros(Math.hypot(d.parlanteDer.x - d.parlanteIzq.x, d.parlanteDer.y - d.parlanteIzq.y)));
  cifras += fila(n.cifraMuroDetras, n.izqDer({ izq: num(d.parlanteIzq.y, 2, idioma), der: num(d.parlanteDer.y, 2, idioma) }));
  const muro = s ? s.resMuroTrasero : evaluarAsientoMuroTrasero(x.sala, d.puntoDulce.y, x.materiales.muroPosterior);
  cifras += fila(n.cifraAsientoMuro, muro.codigo === 'sin-muro-trasero' ? n.cifraSinMuro : metros(muro.distanciaM));

  const { resReverb, resModos } = a ?? analizarSala(x.sala, x.materiales);
  cifras += fila(n.cifraSuperficie, `${num(resReverb.superficiePisoM2, 1, idioma)} m²`);
  cifras += fila(n.cifraVolumen, `${num(resReverb.volumenM3, 1, idioma)} m³`);
  const [amoblado, vacio] = resReverb.rt60RangoS;
  cifras += fila(
    n.cifraReverb,
    amoblado !== null && vacio !== null ? `${n.rangoS({ min: num(amoblado, 2, idioma), max: num(vacio, 2, idioma) })}<small>${n.notaReverb}</small>` : n.sinDatos
  );
  const modos = (['largo', 'ancho', 'alto'] as const)
    .flatMap((eje) => {
      const m = resModos.modos.find((x) => x.eje === eje && x.orden === 1);
      return m ? [n.modoValor({ eje: n.modoEje[eje], hz: num(m.frecuenciaHz, 1, idioma) })] : [];
    })
    .join(' · ');
  cifras += fila(n.cifraModos, modos || n.sinDatos);

  const dl = `<dl class="cifras">${cifras}</dl>`;
  if (!a || !s) return dl + `<p class="note">${n.numerosSinEquipos}</p>`;

  const r = t.resultado;
  const tm = t.motor;
  const v = tituloYSubtextoVeredicto(s.veredicto, idioma, n.grupoFrase);
  const reglas = [
    regla(r.capaCriterioEditorial, s.veredicto.general, v.tituloHtml, n.veredictoTitulo, `<p>${v.subtextoHtml}</p><div class="tx">${t.info.veredicto.cuerpoHtml}</div>`),
    reglaDeTarjeta(r.capaFisica, tm.potencia.titulo, s.mPot, `<p class="fuente">${s.mPot.crestFactorHtml}</p>`),
    reglaDeTarjeta(r.capaFisica, tm.carga.titulo, a.mCarga),
    reglaDeTarjeta(r.capaFisica, tm.amortiguamiento.titulo, a.mAmortiguamiento),
    a.mPuenteStreamer ? reglaDeTarjeta(r.capaFisica, tm.puente.tituloStreamer, a.mPuenteStreamer) : '',
    a.mRecorridoStreamer ? reglaDeTarjeta(r.capaFisica, tm.recorrido.tituloStreamer, a.mRecorridoStreamer) : '',
    a.mPuenteDac ? reglaDeTarjeta(r.capaFisica, tm.puente.tituloDac, a.mPuenteDac) : '',
    a.mRecorridoDac ? reglaDeTarjeta(r.capaFisica, tm.recorrido.tituloDac, a.mRecorridoDac) : '',
    reglaDeTarjeta(r.geometria, tm.modos.titulo, s.mModos, s.mModos.sugerenciaHtml ? `<p class="aviso">${s.mModos.sugerenciaHtml}</p>` : ''),
    reglaDeTarjeta(r.geometria, tm.filtroPeine.titulo, s.mFiltroPeine),
    reglaDeTarjeta(r.geometria, tm.triangulo.titulo, s.mTriangulo),
    reglaDeTarjeta(r.geometria, tm.reverberacion.titulo, a.mReverb),
  ].join('');

  return dl + `<p class="note">${n.notaNumeros}</p>` + `<p class="lab">${n.detalleReglas}</p>` + reglas;
}
