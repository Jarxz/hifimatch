/**
 * «Muros» del configurador 3D (sala3d-especificacion.md, «Sala»): cada muro,
 * el piso y el cielo por separado, con su material y lo que hay en cada muro.
 * El material entra al cálculo (sólo los del motor, con absorción publicada:
 * `reverberacion.ts`); lo que hay en el muro y la alfombra sólo se dibujan, y
 * se dice en pantalla. Puro: arma HTML, sin DOM.
 */
import type { Idioma } from '../../../../packages/data/src/idioma.ts';
import { textosDe } from '../idioma/idioma.ts';
import type { EstadoConfigurador, SuperficieSala, MuroSala } from './estadoConfigurador.ts';
import { MUROS, SUPERFICIES, OPCIONES, opcionesMaterial, materialDe, elementoDe, ladoAbierto, pideVidrio, pideAbertura } from './estadoConfigurador.ts';
import { botonera } from './panelComun.ts';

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

export function modeloSeccionMuros(e: EstadoConfigurador, superficie: SuperficieSala, idioma: Idioma): string {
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
  } else {
    const elemento = elementoDe(e, superficie);
    // Un mismo valor guardado: en el muro de los parlantes cuelga un
    // televisor; en los otros, un cuadro (ver `piezasDeMuro`).
    const textoElemento = (el: (typeof OPCIONES.elemento)[number]): string =>
      el === 'televisorOCuadro' ? (superficie === 'frontal' ? s.elementos.televisor : s.elementos.cuadro) : s.elementos[el];
    html +=
      botonera(
        'elemento',
        s.elemento,
        OPCIONES.elemento.map((el) => ({ datos: { elemento: el }, texto: textoElemento(el), pulsado: el === elemento })),
        'dos'
      ) + `<p class="note">${s.notaElemento}</p>`;
    if (pideVidrio(e, superficie)) {
      html += `<p class="aviso">${s.pideVidrio({ material: materiales[actual] ?? actual })}</p><button type="button" class="wide" data-accion="usarVidrio">${s.usarVidrio}</button>`;
    }
  }
  return html + `<button type="button" class="wide" data-accion="materialEnTodos">${s.materialEnTodos}</button><p class="note">${s.notaTocarMuro}</p>`;
}
