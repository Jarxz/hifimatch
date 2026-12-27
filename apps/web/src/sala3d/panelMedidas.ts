/**
 * «Medidas» del configurador 3D (sala3d-especificacion.md, «Mover y mirar»):
 * qué cotas se ven en la sala y la tabla con la distancia del centro de cada
 * objeto a los muros; escribir un valor mueve el objeto (`moverAMedida`, en
 * `medidas.ts`). Puro: arma HTML, sin DOM.
 */
import type { Idioma } from '../../../../packages/data/src/idioma.ts';
import type { DisposicionSala } from '../../../../packages/engine/src/sala.ts';
import { num } from '../formato/numeros.ts';
import { textosDe } from '../idioma/idioma.ts';
import type { ObjetoMovible } from './estadoConfigurador.ts';
import type { DisposicionVisualSala3d } from './geometriaSala3d.ts';
import { EJES, filasMedidas, resumenMedidas } from './medidas.ts';
import { botonera } from './panelComun.ts';

export function modeloSeccionMedidas(v: DisposicionVisualSala3d, d: DisposicionSala, libre: boolean, elegido: ObjetoMovible, todas: boolean, idioma: Idioma): string {
  const t = textosDe(idioma).sala3d;
  const cotas = botonera(
    'cotas',
    t.cotas,
    [
      { datos: { cotas: 'elegido' }, texto: t.cotasOpciones.elegido, pulsado: !todas },
      { datos: { cotas: 'todas' }, texto: t.cotasOpciones.todas, pulsado: todas },
    ],
    'dos'
  );
  const cabecera = `<thead><tr><th scope="col">${t.medidasCabecera}</th>${EJES.map((eje) => `<th scope="col">${t.ejeCorto[eje]}</th>`).join('')}</tr></thead>`;
  const filas = filasMedidas(v, libre)
    .map((f) => {
      const celdas = EJES.map((eje) => {
        const texto = num({ izq: f.izqM, der: f.derM, frente: f.frenteM }[eje], 2, idioma);
        if (!f.editable[eje]) return `<td><span class="mt-v">${texto}</span></td>`;
        const aria = t.medidaAria({ objeto: t.objetoLargo[f.objeto], eje: t.ejeLargo[eje] });
        return `<td><input type="text" inputmode="decimal" id="m-${f.objeto}-${eje}" data-objeto="${f.objeto}" data-eje="${eje}" value="${texto}" aria-label="${aria}"></td>`;
      }).join('');
      const boton = `<button type="button" data-elegir="${f.objeto}" aria-pressed="${f.objeto === elegido}" aria-label="${t.elegirAria({ objeto: t.objetoLargo[f.objeto] })}">${t.objetoCorto[f.objeto]}</button>`;
      return `<tr><th scope="row">${boton}</th>${celdas}</tr>`;
    })
    .join('');
  const r = resumenMedidas(d);
  const metros = (m: number): string => `${num(m, 2, idioma)} m`;
  const resumen =
    `<dl class="cifras">` +
    `<dt>${t.entreParlantes}</dt><dd>${metros(r.entreParlantesM)}</dd>` +
    `<dt>${t.asientoIzq}</dt><dd>${metros(r.asientoIzqM)}</dd>` +
    `<dt>${t.asientoDer}</dt><dd>${metros(r.asientoDerM)}</dd>` +
    `</dl>`;
  const abierta = v.muros.some((m) => !m.visible) ? `<p class="note">${t.notaMedidasAbierta}</p>` : '';
  return (
    cotas +
    `<table class="mt"><caption class="oculto">${t.medidasTabla}</caption>${cabecera}<tbody>${filas}</tbody></table>` +
    resumen +
    `<p class="note">${t.notaMedidas}</p>` +
    (libre ? '' : `<p class="note">${t.notaMedidasNormal}</p>`) +
    abierta
  );
}
