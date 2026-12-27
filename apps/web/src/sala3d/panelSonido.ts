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
 * (CLAUDE.md). Puro: arma HTML, sin DOM.
 */
import type { Idioma } from '../../../../packages/data/src/idioma.ts';
import type { DisposicionSala } from '../../../../packages/engine/src/sala.ts';
import type { ResultadoFiltroPeine } from '../../../../packages/engine/src/colocacion.ts';
import { evaluarFiltroPeine, FILTRO_PEINE_RANGO_MIN_HZ, FILTRO_PEINE_RANGO_MAX_HZ } from '../../../../packages/engine/src/colocacion.ts';
import { fraccionAPorcentaje } from '../../../../packages/engine/src/unidades.ts';
import { num } from '../formato/numeros.ts';
import { textosDe } from '../idioma/idioma.ts';
import { modeloFiltroPeine } from '../vista/resultado.ts';
import type { EstadoConfigurador, SuperficieSala } from './estadoConfigurador.ts';
import { SUPERFICIES, materialesDe, materialDe, tratarSuperficie, ladoAbierto, pideAbertura } from './estadoConfigurador.ts';
import type { EstadoReflexion } from './geometriaSala3d.ts';
import { estadoReflexion, lineasReflexion } from './geometriaSala3d.ts';
import { botonesSuperficie, esMuro } from './panelMuros.ts';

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

export function modeloSeccionSonido(e: EstadoConfigurador, d: DisposicionSala, filtro: readonly ResultadoFiltroPeine[], s: SuperficieSala, idioma: Idioma): string {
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

  const rango = { min: num(FILTRO_PEINE_RANGO_MIN_HZ, 0, idioma), max: num(FILTRO_PEINE_RANGO_MAX_HZ, 0, idioma) };
  return (
    botonesSuperficie(s, idioma, n.sonidoSuperficie, (x) => ({ tono: estadoDe(x), texto: n.estadoReflexion[estadoDe(x)] })) +
    `<div class="fact ${g.estado}"><p><b>${n.superficiesAria[s]}</b>: ${n.estadoReflexion[g.estado]}</p><ul>${items}</ul>${accion}</div>` +
    `<p class="note">${n.notaSonido}</p>` +
    `<p class="note">${n.notaLineas(rango)}</p>` +
    `<p class="fuente"><span class="capa">${t.resultado.geometria}</span> ${modeloFiltroPeine([...filtro], idioma).fuenteHtml}</p>`
  );
}
