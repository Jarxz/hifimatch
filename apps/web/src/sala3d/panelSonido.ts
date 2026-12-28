/**
 * «Ver el sonido» del configurador 3D (sala3d-especificacion.md): los
 * rebotes de la regla de reflexiones del motor (`evaluarFiltroPeine`), por
 * superficie, con «Tratar». Nada se calcula aquí: los estados salen de
 * `estadoReflexion` y los puntos de rebote de `lineasReflexion`
 * (`geometriaSala3d.ts`), los dos sobre lo que entrega el motor.
 *
 * «Tratar» cambia el material de TODA la superficie (`tratarSuperficie`): el
 * motor sólo conoce el material de cada superficie entera. Se ofrece sólo si
 * el motor, con ese cambio, deja de ver el rebote fuerte; si no, se explica
 * por qué (el piso con alfombra, en la sala por defecto). Un rebote fuerte se
 * pinta ámbar, nunca rojo: ninguna regla de sala pasa de advertencia
 * (CLAUDE.md). Arriba, el aviso del asiento cerca del muro de atrás
 * (`evaluarAsientoMuroTrasero`, 0,8 m como criterio del sitio), que pide la
 * especificación en esta sección.
 *
 * «Graves»: el mapa de graves del motor (`graves.ts`), con lo que da el grave
 * (los subwoofers si hay; si no, los parlantes), el asiento, la variación
 * alrededor y, con dos subwoofers, la comparación con uno. Los botones
 * Reflexiones y Graves se encienden por separado, como en la maqueta. Puro:
 * arma HTML, sin DOM.
 */
import type { Idioma } from '../../../../packages/data/src/idioma.ts';
import type { DisposicionSala, Punto, Sala } from '../../../../packages/engine/src/sala.ts';
import type { ResultadoMapaGraves, ResultadoSegundoSubwoofer } from '../../../../packages/engine/src/graves.ts';
import {
  calcularMapaGraves,
  compararSegundoSubwoofer,
  BANDA_GRAVES_MIN_HZ,
  BANDA_GRAVES_MAX_HZ,
  RADIO_ZONA_ESCUCHA_M,
  UMBRAL_ASIENTO_GRAVES_DB,
  UMBRAL_SEGUNDO_SUB_CLARO_DB,
  UMBRAL_SEGUNDO_SUB_LEVE_DB,
} from '../../../../packages/engine/src/graves.ts';
import type { ResultadoFiltroPeine } from '../../../../packages/engine/src/colocacion.ts';
import { evaluarFiltroPeine, evaluarAsientoMuroTrasero, FILTRO_PEINE_RANGO_MIN_HZ, FILTRO_PEINE_RANGO_MAX_HZ } from '../../../../packages/engine/src/colocacion.ts';
import { fraccionAPorcentaje } from '../../../../packages/engine/src/unidades.ts';
import { num } from '../formato/numeros.ts';
import { textosDe } from '../idioma/idioma.ts';
import { modeloFiltroPeine, avisoMuroTraseroHtml } from '../vista/resultado.ts';
import type { EstadoConfigurador, SuperficieSala } from './estadoConfigurador.ts';
import { SUPERFICIES, materialesDe, materialDe, salaDe, tratarSuperficie, ladoAbierto, pideAbertura } from './estadoConfigurador.ts';
import type { EstadoReflexion } from './geometriaSala3d.ts';
import { estadoReflexion, lineasReflexion } from './geometriaSala3d.ts';
import { botonesSuperficie, esMuro } from './panelMuros.ts';
import { botonera } from './panelComun.ts';

/** La superficie donde rebota cada resultado del motor: el rebote lateral
 * de cada parlante va al muro de su lado. */
export function superficieDeReflexion(r: Pick<ResultadoFiltroPeine, 'reflexion' | 'canal'>): SuperficieSala {
  switch (r.reflexion) {
    case 'lateral':
      return r.canal === 'izq' ? 'izquierdo' : 'derecho';
    case 'frontal':
      return 'frontal';
    case 'trasera':
      return 'posterior';
    case 'piso':
      return 'piso';
    case 'techo':
      return 'techo';
  }
}

const PESO: Record<EstadoReflexion, number> = { absorbida: 0, fueraDeRango: 1, fuerte: 2 };

export interface ReflexionesSuperficie {
  superficie: SuperficieSala;
  /** El peor de sus rebotes: «absorbida» sólo si todos lo están. */
  estado: EstadoReflexion;
  reflexiones: ResultadoFiltroPeine[];
  /** Posición de cada rebote en el resultado del motor (y en `lineasReflexion`). */
  indices: number[];
}

export function reflexionesPorSuperficie(filtro: readonly ResultadoFiltroPeine[]): ReflexionesSuperficie[] {
  return SUPERFICIES.map((superficie) => {
    const indices = filtro.flatMap((r, i) => (superficieDeReflexion(r) === superficie ? [i] : []));
    const reflexiones = indices.map((i) => filtro[i]!);
    const estado = reflexiones.map(estadoReflexion).reduce<EstadoReflexion>((a, b) => (PESO[b] > PESO[a] ? b : a), 'absorbida');
    return { superficie, estado, reflexiones, indices };
  });
}

/** ¿El motor deja de ver un rebote fuerte en esa superficie si se trata? */
export function tratarResuelve(e: EstadoConfigurador, d: DisposicionSala, s: SuperficieSala): boolean {
  const despues = evaluarFiltroPeine(d, materialesDe(tratarSuperficie(e, s)));
  return !despues.some((r) => superficieDeReflexion(r) === s && estadoReflexion(r) === 'fuerte');
}

/** Al abrir la sección: la superficie actual si tiene un rebote fuerte; si
 * no, la primera que lo tenga; si no hay ninguno, la actual. */
export function superficieInicial(filtro: readonly ResultadoFiltroPeine[], actual: SuperficieSala): SuperficieSala {
  const grupos = reflexionesPorSuperficie(filtro);
  if (grupos.find((g) => g.superficie === actual)?.estado === 'fuerte') return actual;
  return grupos.find((g) => g.estado === 'fuerte')?.superficie ?? actual;
}

// ---- Graves ----

export type OrigenGraves = 'parlantes' | 'subwoofer' | 'subwoofers';

/** Lo que el panel necesita de los subwoofers dibujados (`DisposicionVisualSala3d`). */
export interface SubwoofersGraves {
  sub1: { presente: boolean; posicion: Punto };
  sub2: { presente: boolean; posicion: Punto };
}

/** Lo que da el grave: los subwoofers si hay (la maqueta); si no, los dos
 * parlantes. */
export function fuentesDeGraves(d: DisposicionSala, subs: SubwoofersGraves): { fuentes: Punto[]; origen: OrigenGraves } {
  if (subs.sub1.presente) {
    const fuentes = [{ x: subs.sub1.posicion.x, y: subs.sub1.posicion.y }];
    if (subs.sub2.presente) fuentes.push({ x: subs.sub2.posicion.x, y: subs.sub2.posicion.y });
    return { fuentes, origen: fuentes.length === 2 ? 'subwoofers' : 'subwoofer' };
  }
  return { fuentes: [{ x: d.parlanteIzq.x, y: d.parlanteIzq.y }, { x: d.parlanteDer.x, y: d.parlanteDer.y }], origen: 'parlantes' };
}

/** 48 puntos a lo ancho (la maqueta) y, a lo largo, los que dejan la celda
 * casi cuadrada, entre 24 y 72. */
export const PUNTOS_MAPA_GRAVES_X = 48;
export function resolucionMapaGraves(sala: Sala): { puntosX: number; puntosY: number } {
  const puntosY = Math.min(72, Math.max(24, Math.round((PUNTOS_MAPA_GRAVES_X * sala.largoM) / sala.anchoM)));
  return { puntosX: PUNTOS_MAPA_GRAVES_X, puntosY };
}

export interface GravesPanel {
  mapa: ResultadoMapaGraves;
  /** Sólo con dos subwoofers. */
  segundo: ResultadoSegundoSubwoofer | null;
  origen: OrigenGraves;
}

/** El mapa del motor con el asiento de la disposición y los materiales de la
 * sala; con dos subwoofers, también la comparación con uno. */
export function gravesDe(e: EstadoConfigurador, d: DisposicionSala, subs: SubwoofersGraves): GravesPanel {
  const sala = salaDe(e);
  const materiales = materialesDe(e);
  const { fuentes, origen } = fuentesDeGraves(d, subs);
  const mapa = calcularMapaGraves({ sala, materiales, fuentes, asiento: d.puntoDulce, ...resolucionMapaGraves(sala) });
  const segundo = origen === 'subwoofers' ? compararSegundoSubwoofer({ sala, materiales, sub1: fuentes[0]!, sub2: fuentes[1]!, asiento: d.puntoDulce }) : null;
  return { mapa, segundo, origen };
}

/** +2,9 / −2,9 / 0,0, con un decimal. */
function conSigno(db: number, idioma: Idioma): string {
  const r = Math.round(db * 10) / 10;
  if (r === 0) return num(0, 1, idioma);
  return (r > 0 ? '+' : '−') + num(Math.abs(r), 1, idioma);
}

const TONO_ASIENTO = {
  'asiento-refuerza-graves': 'refuerza',
  'asiento-pierde-graves': 'pierde',
  'asiento-graves-parejo': 'parejo',
} as const;

function modeloGraves(e: EstadoConfigurador, g: GravesPanel, idioma: Idioma): string {
  const t = textosDe(idioma);
  const n = t.sala3d;
  const m = g.mapa;
  const fuente = `<p class="fuente"><span class="capa">${t.resultado.capaFisica}</span> ${n.fuenteGraves}</p>`;
  if (m.codigo !== 'graves-calculado' || m.asiento === null || m.variacionDb === null || m.rt60S === null) {
    const codigo = m.codigo === 'graves-calculado' ? 'graves-sin-rt60' : m.codigo;
    return `<p class="aviso" data-graves-sin-datos="${codigo}">${n.gravesSinDatos[codigo]}</p>` + fuente;
  }
  const tono = TONO_ASIENTO[m.asiento.codigo];
  const sg = g.segundo;
  const segundo =
    sg && sg.codigo !== 'segundo-sin-datos' && sg.variacionUnoDb !== null && sg.variacionDosDb !== null
      ? `<div class="fact graves-segundo"><p><b>${n.gravesSegundo[sg.codigo].titulo}</b> ${n.gravesSegundo[sg.codigo].consejo}</p>` +
        `<p class="fact-detalle">${n.gravesSegundoCifras({ uno: num(sg.variacionUnoDb, 1, idioma), dos: num(sg.variacionDosDb, 1, idioma) })}</p></div>`
      : '';
  // La zona abierta no entra al motor (estado.ts): el mapa trata la sala como cerrada.
  const abierta = e.abiertaHacia !== 'cerrada' ? `<p class="note">${n.gravesSalaAbierta({ lado: n.gravesLadoAbierto[e.abiertaHacia] })}</p>` : '';
  const criterio = n.criterioGraves({
    asiento: num(UMBRAL_ASIENTO_GRAVES_DB, 1, idioma),
    leve: num(UMBRAL_SEGUNDO_SUB_LEVE_DB, 1, idioma),
    claro: num(UMBRAL_SEGUNDO_SUB_CLARO_DB, 1, idioma),
  });
  return (
    `<div class="fact graves ${tono}"><p><i class="punto ${tono}" data-graves="${tono}" aria-hidden="true"></i><b>${n.gravesAsiento[m.asiento.codigo]}</b></p>` +
    `<p class="fact-detalle">${n.gravesAsientoDetalle({ db: conSigno(m.asiento.nivelDb, idioma) })} ${n.gravesLeyenda} ${n.gravesMover[g.origen]}</p></div>` +
    `<p class="note">${n.gravesOrigen[g.origen]} ${n.gravesVariacion({ db: num(m.variacionDb, 1, idioma), radio: num(RADIO_ZONA_ESCUCHA_M, 1, idioma) })}</p>` +
    segundo +
    abierta +
    `<p class="note">${n.notaGraves({ min: num(BANDA_GRAVES_MIN_HZ, 0, idioma), max: num(BANDA_GRAVES_MAX_HZ, 0, idioma), rt60: num(m.rt60S, 2, idioma) })}</p>` +
    fuente +
    `<p class="fuente"><span class="capa">${t.resultado.capaCriterioEditorial}</span> ${criterio}</p>`
  );
}

/** Lo que muestra «Ver el sonido»: cada botón se enciende por separado. */
export interface VistaSonido {
  reflexiones: boolean;
  graves: boolean;
}

export function modeloSeccionSonido(
  e: EstadoConfigurador,
  d: DisposicionSala,
  filtro: readonly ResultadoFiltroPeine[],
  s: SuperficieSala,
  idioma: Idioma,
  vista: VistaSonido = { reflexiones: true, graves: false },
  graves: GravesPanel | null = null
): string {
  const t = textosDe(idioma);
  const n = t.sala3d;
  const materiales = t.config.materiales as Record<string, string>;
  const grupos = reflexionesPorSuperficie(filtro);
  const lineas = lineasReflexion(d, filtro, e.H);
  const estadoDe = (x: SuperficieSala): EstadoReflexion => grupos.find((g) => g.superficie === x)!.estado;
  const g = grupos.find((x) => x.superficie === s)!;

  const items = g.indices
    .map((i) => {
      const r = filtro[i]!;
      const punto = lineas[i]!.punto;
      const lugar =
        r.reflexion === 'frontal' || r.reflexion === 'trasera'
          ? n.reflexionLugar.desdeIzquierdo({ m: num(punto.x, 2, idioma) })
          : n.reflexionLugar.desdeParlantes({ m: num(punto.y, 2, idioma) });
      const detalle = Number.isFinite(r.primerNuloHz)
        ? n.reflexionDetalle({
            delta: num(r.deltaM, 2, idioma),
            nulo: num(r.primerNuloHz, 0, idioma),
            absorbe: num(fraccionAPorcentaje(r.coeficienteAbsorcion), 0, idioma),
          })
        : n.reflexionDegenerada;
      return `<li>${n.reflexionCanal[r.canal]}: ${lugar} · ${detalle}</li>`;
    })
    .join('');

  // El lado abierto: lo que corresponde es usar la abertura en el cálculo,
  // no poner un panel en un muro que no se dibuja.
  const abierto = esMuro(s) && ladoAbierto(e) === s;
  let accion = '';
  if (abierto && pideAbertura(e, s)) {
    const material = materiales[materialDe(e, s)] ?? materialDe(e, s);
    accion = `<p class="aviso">${n.pideAbertura({ material })}</p><button type="button" class="wide" data-accion="usarAbertura">${n.usarAbertura}</button>`;
  } else if (g.estado === 'fuerte') {
    accion = tratarResuelve(e, d, s)
      ? `<button type="button" class="wide primario" data-tratar="${s}" aria-label="${n.tratarAria[s]}">${n.tratar}</button><p class="note">${n.notaTratar}</p>`
      : `<p class="note">${s === 'piso' ? n.noResuelvePiso : n.noResuelve}</p>`;
  }

  // El asiento cerca del muro de atrás (0,8 m, criterio del sitio): arriba de
  // todo, porque habla del asiento y no de una superficie. Mismo texto que la
  // tarjeta de reflexiones (`avisoMuroTraseroHtml`).
  const muro = evaluarAsientoMuroTrasero(salaDe(e), d.puntoDulce.y, materialesDe(e).muroPosterior);
  const avisoMuro = avisoMuroTraseroHtml([...filtro], muro, idioma);

  const rango = { min: num(FILTRO_PEINE_RANGO_MIN_HZ, 0, idioma), max: num(FILTRO_PEINE_RANGO_MAX_HZ, 0, idioma) };
  const botones = botonera('ver-sonido', n.verSonido, [
    { datos: { tog: 'reflexiones' }, texto: n.verReflexiones, pulsado: vista.reflexiones },
    { datos: { tog: 'graves' }, texto: n.verGraves, pulsado: vista.graves },
  ], 'dos');
  const reflexiones = !vista.reflexiones
    ? ''
    : botonesSuperficie(s, idioma, n.sonidoSuperficie, (x) => ({ tono: estadoDe(x), texto: n.estadoReflexion[estadoDe(x)] })) +
    `<div class="fact ${g.estado}"><p><b>${n.superficiesAria[s]}</b>: ${n.estadoReflexion[g.estado]}</p><ul>${items}</ul>${accion}</div>` +
    `<p class="note">${n.notaSonido}</p>` +
    `<p class="note">${n.notaLineas(rango)}</p>` +
    `<p class="fuente"><span class="capa">${t.resultado.geometria}</span> ${modeloFiltroPeine([...filtro], idioma, muro).fuenteHtml}</p>`;
  const gravesHtml = vista.graves && graves ? modeloGraves(e, graves, idioma) : '';
  const nada = !vista.reflexiones && !vista.graves ? `<p class="note">${n.verNada}</p>` : '';
  // El grave va antes que los rebotes: al encenderlo se lee justo debajo de los
  // botones, sin desplazar el panel.
  return (avisoMuro ? `<p class="aviso" data-aviso="muro-trasero">${avisoMuro}</p>` : '') + botones + gravesHtml + reflexiones + nada;
}
