/**
 * «Muros» del configurador 3D (sala3d-especificacion.md, «Sala»): cada muro,
 * el piso y el cielo por separado, con su material y lo que hay en cada muro:
 * lo que lo cubre entero (`data-cubierta`) y lo que se cuelga o se apoya,
 * varios por muro (`data-agregar`, una fila por elemento con su distancia y
 * su altura, `data-elegir-elemento`, `data-quitar-elemento`;
 * `elementosMuro.ts`). El material entra al cálculo (sólo los del motor, con
 * absorción publicada: `reverberacion.ts`); lo que hay en el muro y la
 * alfombra sólo se dibujan, y se dice en pantalla. Puro: arma HTML, sin DOM.
 */
import type { Idioma } from '../../../../packages/data/src/idioma.ts';
import { textosDe } from '../idioma/idioma.ts';
import { num } from '../formato/numeros.ts';
import type { EstadoConfigurador, SuperficieSala, MuroSala } from './estadoConfigurador.ts';
import { MUROS, SUPERFICIES, opcionesMaterial, materialDe, cubiertaDe, ladoAbierto, pideVidrio, pideAbertura, elementosDe, medidaElemento } from './estadoConfigurador.ts';
import type { TipoElemento } from './elementosMuro.ts';
import { CUBIERTAS, TIPOS_ELEMENTO, enPiso } from './elementosMuro.ts';
import { botonera, escapar } from './panelComun.ts';

export interface OpcionesMuros {
  /** El elemento tocado en la sala o en su fila: su fila queda marcada. */
  elementoElegido?: string | null;
  /** El último «Agregar» que no cupo, para avisarlo en ese muro. */
  noCabe?: { muro: MuroSala; tipo: TipoElemento } | null;
}

/** El nombre de cada elemento de un muro: «Ventana», o «Ventana 1», «Ventana 2»… si hay más de una. */
export function nombresElementos(e: EstadoConfigurador, muro: MuroSala, idioma: Idioma): Map<string, string> {
  const t = textosDe(idioma).sala3d;
  const lista = elementosDe(e, muro);
  const total = new Map<TipoElemento, number>();
  for (const el of lista) total.set(el.tipo, (total.get(el.tipo) ?? 0) + 1);
  const visto = new Map<TipoElemento, number>();
  const nombres = new Map<string, string>();
  for (const el of lista) {
    const n = (visto.get(el.tipo) ?? 0) + 1;
    visto.set(el.tipo, n);
    nombres.set(el.id, (total.get(el.tipo) ?? 0) > 1 ? `${t.tiposElemento[el.tipo]} ${n}` : t.tiposElemento[el.tipo]);
  }
  return nombres;
}

function tablaElementos(e: EstadoConfigurador, muro: MuroSala, idioma: Idioma, elegido: string | null): string {
  const t = textosDe(idioma).sala3d;
  const lista = elementosDe(e, muro);
  const rotulo = `<p class="lab" id="lab-en-muro">${t.enEsteMuro}</p>`;
  if (lista.length === 0) return rotulo + `<p class="note">${t.sinElementos}</p>`;
  const nombres = nombresElementos(e, muro, idioma);
  const lateral = muro === 'izquierdo' || muro === 'derecho';
  const ejeCorto = lateral ? t.ejeCorto.frente : t.ejeCorto.izq;
  const ejeLargo = lateral ? t.ejeLargo.frente : t.ejeLargo.izq;
  const filas = lista
    .map((el) => {
      const nombre = nombres.get(el.id) ?? el.id;
      const m = medidaElemento(e, el.id)!;
      const campo = (eje: 'desde' | 'altura', valor: number, aria: string): string =>
        `<input type="text" inputmode="decimal" id="el-${el.id}-${eje}" data-el="${el.id}" data-el-eje="${eje}" value="${num(valor, 2, idioma)}" aria-label="${escapar(aria)}">`;
      const desde = campo('desde', m.desdeM, t.medidaAria({ objeto: nombre, eje: ejeLargo }));
      const altura = enPiso(el.tipo) ? `<span class="mt-v">${t.enElPiso}</span>` : campo('altura', m.alturaM, t.alturaAria({ objeto: nombre }));
      return (
        `<tr><th scope="row"><button type="button" data-elegir-elemento="${el.id}" aria-pressed="${el.id === elegido}" aria-label="${escapar(t.elegirElementoAria({ objeto: nombre }))}">${escapar(nombre)}</button></th>` +
        `<td>${desde}</td><td>${altura}</td>` +
        `<td><button type="button" class="quitar" data-quitar-elemento="${el.id}" aria-label="${escapar(t.quitarAria({ objeto: nombre }))}">${t.quitar}</button></td></tr>`
      );
    })
    .join('');
  return (
    rotulo +
    `<table class="mt el"><caption class="oculto">${t.tablaElementos}</caption>` +
    `<thead><tr><th scope="col">${t.columnaElemento}</th><th scope="col">${ejeCorto}</th><th scope="col">${t.columnaAltura}</th><td></td></tr></thead>` +
    `<tbody>${filas}</tbody></table><p class="note">${t.notaElementos}</p>`
  );
}

export function esMuro(s: SuperficieSala): s is MuroSala {
  return (MUROS as readonly string[]).includes(s);
}

/** Los chips de las seis superficies (los comparte «Ver el sonido»). */
export function botonesSuperficie(actual: SuperficieSala, idioma: Idioma, rotulo: string, tono?: (s: SuperficieSala) => { tono: 'fuerte' | 'absorbida' | 'fueraDeRango'; texto: string }): string {
  const t = textosDe(idioma).sala3d;
  return botonera(
    'superficie',
    rotulo,
    SUPERFICIES.map((s) => ({
      datos: { superficie: s },
      texto: t.superficies[s],
      pulsado: s === actual,
      aria: t.superficiesAria[s],
      ...(tono ? { tono: tono(s).tono, tonoTexto: tono(s).texto } : {}),
    })),
    'tres'
  );
}

export function modeloSeccionMuros(e: EstadoConfigurador, superficie: SuperficieSala, idioma: Idioma, opciones: OpcionesMuros = {}): string {
  const t = textosDe(idioma);
  const s = t.sala3d;
  const materiales = t.config.materiales as Record<string, string>;
  const actual = materialDe(e, superficie);
  let html =
    botonesSuperficie(superficie, idioma, s.superficie) +
    botonera(
      'material',
      s.material,
      opcionesMaterial(superficie).map((m) => ({ datos: { material: m }, texto: materiales[m] ?? m, pulsado: m === actual })),
      'dos'
    ) +
    `<p class="note">${s.notaMaterial}</p>`;

  if (superficie === 'piso') {
    html += `<p class="note">${s.notaCeramica}</p>`;
    if (e.piso !== 'alfombra') {
      html += botonera(
        'alfombra',
        s.alfombra,
        [
          { datos: { alfombra: 'si' }, texto: s.alfombraOpciones.si, pulsado: e.alfombra },
          { datos: { alfombra: 'no' }, texto: s.alfombraOpciones.no, pulsado: !e.alfombra },
        ],
        'dos'
      );
    }
    return html + `<p class="note">${s.notaAlfombra}</p>`;
  }
  if (superficie === 'techo') return html + `<p class="note">${s.notaCielo}</p>`;

  if (ladoAbierto(e) === superficie) {
    html += `<p class="note">${s.muroAbierto}</p>`;
    if (pideAbertura(e, superficie)) {
      html += `<p class="aviso">${s.pideAbertura({ material: materiales[actual] ?? actual })}</p><button type="button" class="wide" data-accion="usarAbertura">${s.usarAbertura}</button>`;
    }
  } else if (actual === 'vacio') {
    // Con «vacío» en el cálculo el muro no se dibuja: no hay dónde poner nada.
    html += `<p class="note">${s.muroAbierto}</p>`;
  } else {
    const cubierta = cubiertaDe(e, superficie);
    html += botonera(
      'cubierta',
      s.cubierta,
      CUBIERTAS.map((c) => ({ datos: { cubierta: c }, texto: s.cubiertas[c], pulsado: c === cubierta })),
      'dos'
    );
    if (pideVidrio(e, superficie)) {
      html += `<p class="aviso">${s.pideVidrio({ material: materiales[actual] ?? actual })}</p><button type="button" class="wide" data-accion="usarVidrio">${s.usarVidrio}</button>`;
    }
    // Agregar es una acción, no una opción marcada: sin aria-pressed.
    const agregar = TIPOS_ELEMENTO.map((tipo) => `<button type="button" data-agregar="${tipo}"><span aria-hidden="true">+ </span>${s.tiposElemento[tipo]}</button>`).join('');
    html += `<p class="lab" id="lab-agregar">${s.agregar}</p><div class="seg tres" role="group" aria-labelledby="lab-agregar">${agregar}</div>`;
    if (opciones.noCabe && opciones.noCabe.muro === superficie) {
      html += `<p class="aviso" role="status">${s.noCabe({ tipo: s.tiposElemento[opciones.noCabe.tipo] })}</p>`;
    }
    html += tablaElementos(e, superficie, idioma, opciones.elementoElegido ?? null) + `<p class="note">${s.notaElemento}</p>`;
  }
  return html + `<button type="button" class="wide" data-accion="materialEnTodos">${s.materialEnTodos}</button><p class="note">${s.notaTocarMuro}</p>`;
}
