/**
 * HTML puro para el buscador de equipos: un solo campo y una sola lista,
 * donde lo hallado en internet entra junto al catálogo, marcado como no
 * revisado (decisiones en `datos/busquedaEquipos.ts`) — mismo patrón que `vista/selectores.ts` (infoHtml*):
 * arma strings de HTML sin tocar `document`, así corre con `node --test`.
 * El pintado real (asignar a `.innerHTML`) y los listeners viven en
 * `main.ts`, igual que ya hace `infoHTML()` con estas funciones.
 */
import type { ParlanteCat, AmplificadorCat, FuenteCat } from '../../../../packages/data/src/tipos-catalogo.ts';
import type { Idioma } from '../../../../packages/data/src/idioma.ts';
import { chipsParlante, chipsAmplificador, chipsFuente } from '../datos/etiquetas.ts';
import type { CategoriaLocal } from '../datos/buscadorLocal.ts';
import { EQUIPO_WEB_PREFIJO } from '../../../../packages/buscador/src/buscador.ts';
import { textosDe } from '../idioma/idioma.ts';

export type EquipoCatalogo = ParlanteCat | AmplificadorCat | FuenteCat;

/** Una línea corta que acompaña a una fila: en la sala 3D, lo que dice el
 * motor de un amplificador frente a los parlantes ya elegidos. El texto llega
 * redactado (diccionario); aquí sólo se escapa y se pinta con su tono. */
export interface EtiquetaResultado {
  texto: string;
  tono: 'ok' | 'warn' | 'alert' | 'sin-datos';
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function chipsDe(eq: EquipoCatalogo, categoria: CategoriaLocal, idioma: Idioma): string[] {
  if (categoria === 'spk') return chipsParlante(eq as ParlanteCat, idioma);
  if (categoria === 'amp') return chipsAmplificador(eq as AmplificadorCat, idioma);
  return chipsFuente(eq as FuenteCat, idioma);
}

function filaResultado(eq: EquipoCatalogo, categoria: CategoriaLocal, idioma: Idioma, etiquetas: readonly EtiquetaResultado[]): string {
  const chips = chipsDe(eq, categoria, idioma).slice(0, 3).join(' · ');
  // Lo hallado en internet va en la misma lista, pero se nota: su ficha no
  // la revisó nadie (confianza baja, fuente a la vista en su tarjeta).
  const origen = eq.id.startsWith(EQUIPO_WEB_PREFIJO) ? `<span class="ri-origen">${escapeHtml(textosDe(idioma).config.buscarOrigenWeb)}</span>` : '';
  const conEtiquetas =
    etiquetas.length > 0 ? `<span class="ri-etiquetas">${etiquetas.map((x) => `<span class="ri-etiqueta tono-${x.tono}">${escapeHtml(x.texto)}</span>`).join('')}</span>` : '';
  return (
    `<button type="button" class="resultado-item" data-elegir-id="${escapeHtml(eq.id)}">` +
    `<span class="ri-marca">${escapeHtml(eq.marca)}</span>` +
    `<span class="ri-nombre">${escapeHtml(eq.nombre)}</span>` +
    (chips ? `<span class="ri-chips">${escapeHtml(chips)}</span>` : '') +
    origen +
    conEtiquetas +
    `</button>`
  );
}

/** localeCompare para que "explorar todo" (sin marca/modelo tipeados)
 * se lea alfabéticamente por marca, mismo criterio que ya usa
 * `marcasUnicas` en selectores.ts. Un resultado de búsqueda con Fuse.js
 * (`ordenarPorRelevancia:true`) mantiene en cambio el orden que ya trae
 * — reordenar por marca destruiría el ranking por parecido.
 *
 * `mostrarNoEsta` (default false): agrega «Mi equipo no está en la lista»,
 * que fuerza la búsqueda en internet. Sólo hace falta cuando la lista tiene
 * una coincidencia clara y por eso la búsqueda no sigue sola (ver
 * `pasoLocal`): ej. el catálogo tiene el «KEF LS50 Meta» y la persona tiene
 * el LS50 original. Nunca en «explorar todo», donde no hay nada tipeado.
 *
 * `etiquetasDe` (opcional): líneas cortas por fila; la sala 3D las usa para
 * decir qué calcula el motor de cada amplificador con los parlantes elegidos
 * (sala3d-especificacion.md, «Buscador único»). */
export function modeloListaResultados(
  equipos: readonly EquipoCatalogo[],
  categoria: CategoriaLocal,
  idioma: Idioma,
  ordenarPorRelevancia: boolean,
  mostrarNoEsta = false,
  etiquetasDe?: (eq: EquipoCatalogo) => readonly EtiquetaResultado[]
): string {
  if (equipos.length === 0) return '';
  const lista = ordenarPorRelevancia ? equipos : [...equipos].sort((a, b) => a.marca.localeCompare(b.marca) || a.nombre.localeCompare(b.nombre));
  const filas = `<div class="resultados-lista">${lista.map((eq) => filaResultado(eq, categoria, idioma, etiquetasDe ? etiquetasDe(eq) : [])).join('')}</div>`;
  if (!mostrarNoEsta) return filas;
  const t = textosDe(idioma).config;
  return filas + `<button type="button" class="back buscar-no-esta">${escapeHtml(t.buscarNoEstaEnLaLista)}</button>`;
}

/** Un único párrafo de estado (buscando/sin resultado/error/etc.) —
 * mismo `.resultado-estado` para las 4 categorías, texto ya redactado
 * por el diccionario (idioma/es.ts + en.ts), nunca armado acá. */
export function modeloEstadoBusqueda(texto: string): string {
  return `<p class="resultado-estado">${escapeHtml(texto)}</p>`;
}

/** Mientras sigue la búsqueda (la espera de 600 ms sin tecleo y la consulta
 * en internet): un solo aviso, debajo de lo que el catálogo ya mostró. */
export function modeloBuscando(idioma: Idioma): string {
  return modeloEstadoBusqueda(textosDe(idioma).config.buscarEstadoBuscando);
}

/**
 * Panel de "no se encontró" — el respaldo universal de todo camino que
 * no llega a un dato (sin conexión, región restringida, cupo agotado,
 * sin resultado, error). Deliberadamente SIN campos numéricos: la
 * sensibilidad/impedancia de un parlante o la potencia de un
 * amplificador las entrega el buscador (catálogo local o búsqueda web),
 * nunca el usuario a mano — pedirle esos números es exactamente la
 * fricción que "escribir marca y modelo" vino a evitar. La única salida
 * para parlante/amplificador es "Avisar al sitio sobre este equipo"
 * (reusa el formulario de contacto). Streamer/DAC son la única
 * excepción real: el motor no exige ningún numérico ahí
 * (packages/engine/src/tipos.ts `Fuente`), así que "usar sin datos de
 * salida" no le pide un solo número a nadie — sigue siendo 100%
 * automático, sólo declara que faltan esos dos campos opcionales.
 *
 * `conAvisar` (por defecto `true`): la sala 3D no tiene el formulario de
 * contacto de la vista simple, así que ahí el botón no se ofrece — y el
 * texto de parlante/amplificador tampoco lo promete (`buscarSinResultadoSinAvisar`).
 */
export function modeloPanelManual(categoria: CategoriaLocal, idioma: Idioma, conAvisar = true): string {
  const t = textosDe(idioma).config;
  const avisar = conAvisar ? `<button type="button" class="back manual-solicitar-alta">${t.buscarSolicitarAlta}</button>` : '';
  const acciones = (extra: string) => (extra || avisar ? `<div class="manual-acciones">${extra}${avisar}</div>` : '');

  if (categoria === 'streamer' || categoria === 'dac') {
    return `<div class="manual-form">` + `<p class="manual-intro">${t.buscarManualIntroFuente}</p>` + acciones(`<button type="button" class="cta-sec manual-usar-sin-datos">${t.buscarManualUsarSinDatos}</button>`) + `</div>`;
  }
  const intro = conAvisar ? t.buscarSinResultadoIntro : t.buscarSinResultadoSinAvisar;
  return `<div class="manual-form">` + `<p class="manual-intro">${intro}</p>` + acciones('') + `</div>`;
}
