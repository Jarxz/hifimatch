/**
 * El panel del configurador en 3D como HTML puro (sala3d-especificacion.md,
 * «Pantalla» y «Buscador único»): los chips de las secciones, la sección de
 * cada equipo, Mi sala y la frase del resultado. Sin DOM ni `three`: arma
 * strings, igual que `vista/resultadosBusqueda.ts`, y corre con
 * `node --test`. Pintar y escuchar los clics vive en `configurador.ts`.
 *
 * Todo texto sale del diccionario (bloques `sala3d` y `config` de
 * `idioma/es.ts` y `en.ts`); lo que viene de afuera (nombres y fuentes de
 * equipos hallados en internet) se escapa.
 */
import type { ParlanteCat, AmplificadorCat, FuenteCat } from '../../../../packages/data/src/tipos-catalogo.ts';
import type { Idioma } from '../../../../packages/data/src/idioma.ts';
import { CATALOGO } from '../../../../packages/data/src/catalogo.ts';
import type { Sala, DisposicionSala } from '../../../../packages/engine/src/sala.ts';
import { evaluarPotencia } from '../../../../packages/engine/src/potencia.ts';
import { evaluarCarga } from '../../../../packages/engine/src/carga.ts';
import { evaluarAmortiguamiento } from '../../../../packages/engine/src/amortiguamiento.ts';
import { peorSeveridad } from '../../../../packages/engine/src/tipos.ts';
import type { Severidad } from '../../../../packages/engine/src/tipos.ts';
import type { ResultadoVeredicto } from '../../../../packages/engine/src/veredicto.ts';
import { EQUIPO_WEB_PREFIJO } from '../../../../packages/buscador/src/buscador.ts';
import { parlanteDelCatalogo, amplificadorDelCatalogo } from '../datos/adaptadores.ts';
import { chipsParlante, chipsAmplificador, chipsFuente } from '../datos/etiquetas.ts';
import { buscarEnRegistro } from '../datos/registroEquipos.ts';
import type { NivelUI } from '../estado.ts';
import { num } from '../formato/numeros.ts';
import { textosDe } from '../idioma/idioma.ts';
import { NIVEL_MOTOR } from '../vista/analisis.ts';
import { tituloYSubtextoVeredicto } from '../vista/resultado.ts';
import type { EtiquetaResultado } from '../vista/resultadosBusqueda.ts';
import type { CategoriaEquipo, EstadoConfigurador } from './estadoConfigurador.ts';
import { LIMITES, OPCIONES } from './estadoConfigurador.ts';

export type Seccion = CategoriaEquipo | 'sala';
/** Las secciones de la etapa 1, en el orden de la maqueta. Subwoofer, Muros,
 * Medidas, Ver el sonido y Los números entran en las etapas siguientes. */
export const SECCIONES: readonly Seccion[] = ['spk', 'amp', 'dac', 'streamer', 'sala'];

export type EquipoElegido = ParlanteCat | AmplificadorCat | FuenteCat;

function escapar(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Un id de la sección pedida: primero lo hallado en internet en esta página
 * (`registroEquipos.ts`), después el catálogo. `null` si no está: nunca se
 * inventa un equipo. */
export function resolverEquipo(categoria: 'spk', id: string): ParlanteCat | null;
export function resolverEquipo(categoria: 'amp', id: string): AmplificadorCat | null;
export function resolverEquipo(categoria: 'dac' | 'streamer', id: string): FuenteCat | null;
export function resolverEquipo(categoria: CategoriaEquipo, id: string): EquipoElegido | null;
export function resolverEquipo(categoria: CategoriaEquipo, id: string): EquipoElegido | null {
  const registrado = buscarEnRegistro(id);
  if (registrado) {
    // Un id de internet lleva su categoría adentro (`web:dac:...`).
    const categoriaWeb = { spk: 'parlante', amp: 'amplificador', dac: 'dac', streamer: 'streamer' }[categoria];
    return id.startsWith(`${EQUIPO_WEB_PREFIJO}${categoriaWeb}:`) ? (registrado as EquipoElegido) : null;
  }
  const lista: readonly EquipoElegido[] =
    categoria === 'spk' ? CATALOGO.parlantes : categoria === 'amp' ? CATALOGO.amplificadores : categoria === 'dac' ? CATALOGO.dacs : CATALOGO.streamers;
  return lista.find((x) => x.id === id) ?? null;
}

export function seccionCompleta(e: EstadoConfigurador, s: Seccion): boolean {
  return s !== 'sala' && e[s] !== null;
}

function nombreSeccion(s: Seccion, idioma: Idioma): string {
  const t = textosDe(idioma);
  return { spk: t.config.parlantes, amp: t.config.amplificador, dac: t.config.dac, streamer: t.config.streamer, sala: t.sala3d.seccionSala }[s];
}

/** Los chips de arriba del panel: `aria-pressed` = la sección abierta; la
 * clase `on` (✓ en pantalla, texto oculto para lectores) = equipo elegido. */
export function modeloChips(e: EstadoConfigurador, activa: Seccion, idioma: Idioma): string {
  const t = textosDe(idioma).sala3d;
  return SECCIONES.map((s) => {
    const completa = seccionCompleta(e, s);
    const oculto = completa ? `<span class="oculto">${t.chipElegido}</span>` : '';
    return `<button type="button" class="chip${completa ? ' on' : ''}" data-seccion="${s}" aria-pressed="${s === activa}">${nombreSeccion(s, idioma)}${oculto}</button>`;
  }).join('');
}

/**
 * Lo que calcula el motor de un amplificador con los parlantes elegidos, en
 * la disposición actual (sala3d-especificacion.md: «En amplificadores, cada
 * resultado indica si combina con los parlantes elegidos, usando el motor del
 * sitio»). Dos líneas: potencia (`evaluarPotencia`) y acople eléctrico, el
 * peor entre carga y amortiguamiento con dato, igual que el grupo «Acople
 * eléctrico» del veredicto. Nunca una afinidad de sonido (CLAUDE.md). Sin
 * parlantes, nada.
 */
export function etiquetasAmplificador(
  spk: ParlanteCat | null,
  amp: AmplificadorCat,
  disposicion: DisposicionSala,
  sala: Sala,
  lvl: NivelUI,
  idioma: Idioma
): EtiquetaResultado[] {
  if (!spk) return [];
  const t = textosDe(idioma).sala3d;
  const parlanteM = parlanteDelCatalogo(spk, idioma);
  const ampM = amplificadorDelCatalogo(amp, idioma);
  const dimensionMayorM = Math.max(sala.anchoM, sala.largoM, sala.altoM);
  const potencia = evaluarPotencia(parlanteM, ampM, disposicion.distanciaEscuchaIzqM, disposicion.distanciaEscuchaDerM, NIVEL_MOTOR[lvl], dimensionMayorM).severidad;
  const conDato = [evaluarCarga(parlanteM, ampM).severidad, evaluarAmortiguamiento(parlanteM, ampM).severidad].filter(
    (s): s is Exclude<Severidad, 'sin-datos'> => s !== 'sin-datos'
  );
  const acople = conDato.length > 0 ? peorSeveridad(...conDato) : null;
  return [
    { texto: t.ampPotencia[potencia], tono: potencia },
    acople ? { texto: t.ampAcople[acople], tono: acople } : { texto: t.ampAcopleSinDatos, tono: 'sin-datos' },
  ];
}

function chipsDe(categoria: CategoriaEquipo, eq: EquipoElegido, idioma: Idioma): string[] {
  if (categoria === 'spk') return chipsParlante(eq as ParlanteCat, idioma);
  if (categoria === 'amp') return chipsAmplificador(eq as AmplificadorCat, idioma);
  return chipsFuente(eq as FuenteCat, idioma);
}

/** Sólo direcciones web: lo que llega de una búsqueda nunca se pinta como
 * enlace si no es `http:` o `https:`. */
function enlaceFuente(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return `<a href="${escapar(u.href)}" target="_blank" rel="noopener noreferrer">${escapar(u.hostname)}</a>`;
  } catch {
    return null;
  }
}

/** El equipo ya elegido, arriba del buscador: su nombre (ya trae la marca),
 * sus datos principales y «Quitar». Lo hallado en internet dice que nadie lo
 * revisó y muestra su fuente (sala3d-especificacion.md: «con confianza baja
 * y su fuente visible, como hoy»). */
export function modeloEquipoActual(categoria: CategoriaEquipo, eq: EquipoElegido | null, idioma: Idioma): string {
  if (!eq) return '';
  const t = textosDe(idioma);
  const datos = chipsDe(categoria, eq, idioma).slice(0, 3).join(' · ');
  let web = '';
  if (eq.id.startsWith(EQUIPO_WEB_PREFIJO)) {
    const enlace = eq.fuentes.map(enlaceFuente).find((x) => x !== null);
    web = `<span class="nota-web">${escapar(t.config.notaNoCurado)}</span>` + (enlace ? `<span class="fuente-web">${t.sala3d.fuente}: ${enlace}</span>` : '');
  }
  return (
    `<div class="cur"><div><b>${escapar(eq.nombre)}</b>` +
    (datos ? `<span>${escapar(datos)}</span>` : '') +
    web +
    `</div><button type="button" class="quitar" data-quitar="${categoria}">${t.config.pcQuitar}</button></div>`
  );
}

/** Una sección de equipo: lo elegido, el buscador único y el lugar de los
 * resultados (los pinta `configurador.ts`, con `resultadosBusqueda.ts`). */
export function modeloSeccionEquipo(categoria: CategoriaEquipo, eq: EquipoElegido | null, idioma: Idioma): string {
  const t = textosDe(idioma).sala3d;
  const placeholder = eq ? t.cambiarPlaceholder : t.buscarPlaceholder;
  const nota = categoria === 'dac' || categoria === 'streamer' ? `<p class="note">${t.notaOpcional}</p>` : '';
  return (
    modeloEquipoActual(categoria, eq, idioma) +
    `<input id="q" type="search" autocomplete="off" spellcheck="false" aria-label="${t.buscarAria[categoria]}" placeholder="${placeholder}">` +
    nota +
    `<div id="res" aria-live="polite"></div>`
  );
}

type CampoDeslizador = 'W' | 'L' | 'H' | 'tamanoAperturaM';

/** Decimales de cada medida en pantalla: el alto avanza de a 5 cm. */
const DECIMALES: Record<CampoDeslizador, number> = { W: 1, L: 1, H: 2, tamanoAperturaM: 1 };

/** «3,6 m» / «3.6 m»: el valor de un deslizador, en el idioma de la página. */
export function textoMedida(campo: CampoDeslizador, valor: number, idioma: Idioma): string {
  return `${num(valor, DECIMALES[campo], idioma)} m`;
}

function deslizador(campo: CampoDeslizador, rotulo: string, valor: number, idioma: Idioma): string {
  const lim = LIMITES[campo];
  return (
    `<label class="row" for="r-${campo}"><span>${rotulo}</span>` +
    `<input type="range" id="r-${campo}" data-campo="${campo}" min="${lim.min}" max="${lim.max}" step="${lim.paso}" value="${valor}">` +
    `<output id="o-${campo}" for="r-${campo}">${textoMedida(campo, valor, idioma)}</output></label>`
  );
}

type CampoBotones = 'abiertaHacia' | 'apoyoParlantes' | 'asiento' | 'piso' | 'lvl' | 'genero';

function grupo<T extends string>(campo: CampoBotones, rotulo: string, opciones: readonly T[], actual: T, texto: (v: T) => string, aria?: (v: T) => string, clase = ''): string {
  const botones = opciones
    .map((v) => {
      const etiqueta = aria ? ` aria-label="${aria(v)}"` : '';
      return `<button type="button" data-campo="${campo}" data-valor="${v}" aria-pressed="${v === actual}"${etiqueta}>${texto(v)}</button>`;
    })
    .join('');
  return `<p class="lab" id="lab-${campo}">${rotulo}</p><div class="seg${clase ? ' ' + clase : ''}" role="group" aria-labelledby="lab-${campo}">${botones}</div>`;
}

/** Mi sala (sala3d-especificacion.md, «Sala»): medidas, apertura, apoyo de
 * los parlantes, asiento, piso, volumen y tipo de música. Los materiales de
 * cada muro y los elementos van en «Muros» (etapa 2). */
export function modeloSeccionSala(e: EstadoConfigurador, libre: boolean, idioma: Idioma): string {
  const t = textosDe(idioma);
  const s = t.sala3d;
  const c = t.config;
  const generos = { rockpop: c.generoRockPop, jazzvocal: c.generoJazzVocal, clasica: c.generoClasica };
  const niveles = { mod: c.nivelModerado, alto: c.nivelAlto, ref: c.nivelReferencia };
  const abierta = e.abiertaHacia !== 'cerrada' ? deslizador('tamanoAperturaM', s.zonaAbierta, e.tamanoAperturaM, idioma) + `<p class="note">${s.zonaAbiertaNota}</p>` : '';
  return (
    deslizador('W', s.frente, e.W, idioma) +
    deslizador('L', s.fondo, e.L, idioma) +
    deslizador('H', s.alto, e.H, idioma) +
    grupo('abiertaHacia', s.abiertaHacia, OPCIONES.abiertaHacia, e.abiertaHacia, (v) => s.abierta[v], (v) => s.abiertaAria[v], 'cuatro') +
    abierta +
    grupo('apoyoParlantes', s.apoyo, OPCIONES.apoyoParlantes, e.apoyoParlantes, (v) => s.apoyoOpciones[v], undefined, 'dos') +
    grupo('asiento', s.asiento, OPCIONES.asiento, e.asiento, (v) => s.asientoOpciones[v], undefined, 'dos') +
    grupo('piso', c.piso, OPCIONES.piso, e.piso, (v) => c.materiales[v], undefined, 'dos') +
    grupo('lvl', s.nivel, OPCIONES.lvl, e.lvl, (v) => niveles[v]) +
    grupo('genero', c.genero, OPCIONES.genero, e.genero, (v) => generos[v]) +
    `<p class="note">${libre ? s.notaMoverLibre : s.notaMover}</p>` +
    `<p class="note">${s.notaGestos}</p>`
  );
}

export interface Frase {
  titulo: string;
  subtitulo: string;
  /** El veredicto general del motor; `null` mientras falte equipo. */
  tono: 'ok' | 'warn' | 'alert' | null;
}

/** La frase sobre la sala: el veredicto del motor en cuanto hay parlantes y
 * amplificador (los mismos textos que el Resultado de la vista simple); antes,
 * lo que falta. */
export function fraseResultado(hay: { spk: boolean; amp: boolean }, veredicto: ResultadoVeredicto | null, idioma: Idioma): Frase {
  const t = textosDe(idioma).sala3d;
  if (!hay.spk && !hay.amp) return { titulo: t.fraseSinEquipos, subtitulo: t.fraseSinEquiposSub, tono: null };
  if (!hay.amp) return { titulo: t.fraseFaltaAmp, subtitulo: t.fraseFaltaSub, tono: null };
  if (!hay.spk || !veredicto) return { titulo: t.fraseFaltaSpk, subtitulo: t.fraseFaltaSub, tono: null };
  const { tituloHtml, subtextoHtml } = tituloYSubtextoVeredicto(veredicto, idioma, t.grupoFrase);
  return { titulo: tituloHtml, subtitulo: subtextoHtml, tono: veredicto.general };
}
