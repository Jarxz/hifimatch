/**
 * Piezas de HTML que comparten las secciones del panel del configurador 3D
 * (`panelConfigurador.ts`, `panelMuros.ts`, `panelMedidas.ts`,
 * `panelSonido.ts`, `panelNumeros.ts`). Puro: sólo arma strings, sin DOM.
 */
import type { EstadoReflexion } from './geometriaSala3d.ts';

export function escapar(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export interface BotonOpcion {
  /** Los `data-*` del botón, en este orden: lo que lee `configurador.ts`. */
  datos: Readonly<Record<string, string>>;
  texto: string;
  pulsado: boolean;
  /** Nombre completo para lectores de pantalla, si el texto es corto. */
  aria?: string;
  /** Un punto de color con el estado de un rebote (Ver el sonido). */
  tono?: EstadoReflexion;
  /** Lo que dice el punto, sólo para lectores de pantalla. */
  tonoTexto?: string;
}

/** Un grupo de botones de opción: el rótulo (con id) nombra al grupo. */
export function botonera(id: string, rotulo: string, botones: readonly BotonOpcion[], clase = ''): string {
  const html = botones
    .map((b) => {
      const datos = Object.entries(b.datos)
        .map(([k, v]) => ` data-${k}="${escapar(v)}"`)
        .join('');
      const aria = b.aria ? ` aria-label="${escapar(b.aria)}"` : '';
      const punto = b.tono ? `<i class="punto ${b.tono}" aria-hidden="true"></i>` : '';
      const oculto = b.tonoTexto ? `<span class="oculto"> · ${b.tonoTexto}</span>` : '';
      return `<button type="button"${datos} aria-pressed="${b.pulsado}"${aria}>${punto}${b.texto}${oculto}</button>`;
    })
    .join('');
  return `<p class="lab" id="lab-${id}">${rotulo}</p><div class="seg${clase ? ' ' + clase : ''}" role="group" aria-labelledby="lab-${id}">${html}</div>`;
}
