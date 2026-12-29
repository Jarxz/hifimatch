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
import { formaDeAmplificador, formaDeFuente, FORMA_AMPLIFICADOR_POR_DEFECTO, FORMA_FUENTE_POR_DEFECTO } from '../../../../packages/data/src/forma.ts';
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
import { LIMITES, OPCIONES, ORDEN_EQUIPOS, formaParlanteEfectiva, salaDe, disposicionDe } from './estadoConfigurador.ts';
import type { CruceEjes, DisposicionVisualSala3d } from './geometriaSala3d.ts';
import { construirDisposicionVisual } from './geometriaSala3d.ts';
import { botonera, escapar } from './panelComun.ts';

export type Seccion = CategoriaEquipo | 'sub' | 'sala' | 'muros' | 'medidas' | 'sonido' | 'numeros';
/** Las secciones, en el orden de la maqueta. El subwoofer no es una
 * categoría de equipo: va fuera del catálogo y sin buscador. */
export const SECCIONES: readonly Seccion[] = ['spk', 'amp', 'dac', 'streamer', 'sub', 'sala', 'muros', 'medidas', 'sonido', 'numeros'];

export type EquipoElegido = ParlanteCat | AmplificadorCat | FuenteCat;

export function esSeccionEquipo(s: Seccion): s is CategoriaEquipo {
  return (ORDEN_EQUIPOS as readonly string[]).includes(s);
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

/**
 * Lo que dibuja la sala 3D para un estado: los equipos elegidos con su forma
 * (la ficha manda; si no la dice, la de Mi sala) y el mobiliario donde quedó o,
 * si nunca se movió, en su lugar libre (ADR-018). Puro: lo usan el configurador
 * y su prueba en Chrome, que así compara con el mismo cálculo.
 */
export function visualDelConfigurador(est: EstadoConfigurador, d: DisposicionSala = disposicionDe(est)): DisposicionVisualSala3d {
  const spk = est.spk ? resolverEquipo('spk', est.spk) : null;
  const amp = est.amp ? resolverEquipo('amp', est.amp) : null;
  const dac = est.dac ? resolverEquipo('dac', est.dac) : null;
  const streamer = est.streamer ? resolverEquipo('streamer', est.streamer) : null;
  const parlante = { presente: spk !== null, forma: formaParlanteEfectiva(spk, est) };
  return construirDisposicionVisual(
    salaDe(est),
    d,
    est,
    parlante,
    parlante,
    {
      amplificador: { presente: amp !== null, forma: amp ? formaDeAmplificador(amp) : FORMA_AMPLIFICADOR_POR_DEFECTO },
      streamer: { presente: streamer !== null, forma: streamer ? formaDeFuente(streamer) : FORMA_FUENTE_POR_DEFECTO },
      dac: { presente: dac !== null, forma: dac ? formaDeFuente(dac) : FORMA_FUENTE_POR_DEFECTO },
    },
    est.posiciones.rack,
    est.posiciones.mesa,
    est.posiciones
  );
}

export function seccionCompleta(e: EstadoConfigurador, s: Seccion): boolean {
  if (s === 'sub') return e.subwoofers !== 'ninguno';
  return esSeccionEquipo(s) && e[s] !== null;
}

function nombreSeccion(s: Seccion, idioma: Idioma): string {
  const t = textosDe(idioma);
  const n = t.sala3d;
  return {
    spk: t.config.parlantes,
    amp: t.config.amplificador,
    dac: t.config.dac,
    streamer: t.config.streamer,
    sub: n.seccionSub,
    sala: n.seccionSala,
    muros: n.seccionMuros,
    medidas: n.seccionMedidas,
    sonido: n.seccionSonido,
    numeros: n.seccionNumeros,
  }[s];
}

/** El título de cada sección, al empezar su cuerpo: oculto en pantalla (el
 * chip marcado ya lo dice) y encabezado para quien recorre la página con un
 * lector de pantalla. */
export function modeloTituloSeccion(s: Seccion, idioma: Idioma): string {
  return `<h2 class="oculto">${nombreSeccion(s, idioma)}</h2>`;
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
    // Sin aria-live: la lista entera se leería en cada tecla. El aviso corto
    // va en `#res-estado` (`textoEstadoResultados`).
    `<div id="res"></div>`
  );
}

/** Lo que oye un lector de pantalla mientras se busca: cuántos equipos
 * muestra la lista y lo que dice la búsqueda («Buscando tu equipo…», «No lo
 * encontramos…»), en una línea. Vacío si no hay nada que decir. */
export function textoEstadoResultados(n: number, estado: string, idioma: Idioma): string {
  const partes: string[] = [];
  if (n > 0) partes.push(textosDe(idioma).sala3d.resultadosEnLista({ n: num(n, 0, idioma) }));
  if (estado.trim()) partes.push(estado.trim());
  return partes.join('. ');
}

export type CampoDeslizador = 'W' | 'L' | 'H' | 'tamanoAperturaM' | 'giroParlantesGrados';

/** Decimales de cada medida en pantalla: el alto avanza de a 5 cm; el giro,
 * de a un grado. */
const DECIMALES: Record<CampoDeslizador, number> = { W: 1, L: 1, H: 2, tamanoAperturaM: 1, giroParlantesGrados: 0 };

/** «3,6 m» / «3.6 m» (o «12°» en el giro): el valor de un deslizador, en el
 * idioma de la página. */
export function textoMedida(campo: CampoDeslizador, valor: number, idioma: Idioma): string {
  const v = num(valor, DECIMALES[campo], idioma);
  return campo === 'giroParlantesGrados' ? `${v}°` : `${v} m`;
}

/** Dónde se cruzan los ejes de los parlantes (`cruceEjes`), en palabras. */
export function textoCruce(c: CruceEjes, idioma: Idioma): string {
  const t = textosDe(idioma).sala3d.cruce;
  if (c.tipo === 'delante' || c.tipo === 'detras') return t[c.tipo]({ m: num(c.distanciaM, 2, idioma) });
  return t[c.tipo];
}

/** El nombre es sólo el rótulo (`aria-labelledby`: la etiqueta envuelve
 * también el valor) y el valor se lee como se ve, «3,6 m», no «3.6»
 * (`aria-valuetext`, que `configurador.ts` sigue al mover). */
function deslizador(campo: CampoDeslizador, rotulo: string, valor: number, idioma: Idioma): string {
  const lim = LIMITES[campo];
  return (
    `<label class="row" for="r-${campo}"><span id="l-${campo}">${rotulo}</span>` +
    `<input type="range" id="r-${campo}" data-campo="${campo}" min="${lim.min}" max="${lim.max}" step="${lim.paso}" value="${valor}" aria-labelledby="l-${campo}" aria-valuetext="${textoMedida(campo, valor, idioma)}">` +
    `<output id="o-${campo}" for="r-${campo}">${textoMedida(campo, valor, idioma)}</output></label>`
  );
}

export type CampoBotones =
  | 'abiertaHacia'
  | 'apoyoParlantes'
  | 'formaParlante'
  | 'giroParlantes'
  | 'asiento'
  | 'lvl'
  | 'genero'
  | 'subwoofers'
  | 'tamanoSubwoofer'
  | 'ubicacionSubwoofers';

function grupo<T extends string>(campo: CampoBotones, rotulo: string, opciones: readonly T[], actual: T, texto: (v: T) => string, aria?: (v: T) => string, clase = ''): string {
  return botonera(
    campo,
    rotulo,
    opciones.map((v) => ({ datos: { campo, valor: v }, texto: texto(v), pulsado: v === actual, ...(aria ? { aria: aria(v) } : {}) })),
    clase
  );
}

/** `spk`, el parlante elegido: si su ficha no dice si es de estante o de
 * columna, se pregunta (`formaParlante`, sólo dibujo); uno de columna va en
 * el piso, así que no se ofrecen atriles ni mueble. */
function apoyoYForma(e: EstadoConfigurador, spk: Pick<ParlanteCat, 'forma'> | null, idioma: Idioma): string {
  const s = textosDe(idioma).sala3d;
  const preguntar = spk !== null && spk.forma === undefined;
  const tipo = preguntar
    ? grupo('formaParlante', s.formaParlante, OPCIONES.formaParlante, e.formaParlante, (v) => s.formaParlanteOpciones[v], undefined, 'dos') + `<p class="note">${s.notaFormaParlante}</p>`
    : '';
  const apoyo =
    formaParlanteEfectiva(spk, e) === 'columna'
      ? `<p class="note">${s.apoyoColumna}</p>`
      : grupo('apoyoParlantes', s.apoyo, OPCIONES.apoyoParlantes, e.apoyoParlantes, (v) => s.apoyoOpciones[v], undefined, 'dos');
  return tipo + apoyo;
}

/** Mi sala (sala3d-especificacion.md, «Sala»): medidas, apertura, apoyo y
 * giro de los parlantes, asiento, volumen y tipo de música. Los materiales de
 * muros, piso y cielo, y lo que hay en cada muro, van en «Muros». `cruce`:
 * dónde se cruzan los ejes de los parlantes en la disposición de ahora (el
 * texto con id `cruce-ejes` se actualiza solo durante un arrastre). */
export function modeloSeccionSala(e: EstadoConfigurador, libre: boolean, idioma: Idioma, cruce: CruceEjes, spk: Pick<ParlanteCat, 'forma'> | null = null): string {
  const t = textosDe(idioma);
  const s = t.sala3d;
  const c = t.config;
  const generos = { rockpop: c.generoRockPop, jazzvocal: c.generoJazzVocal, clasica: c.generoClasica };
  const niveles = { mod: c.nivelModerado, alto: c.nivelAlto, ref: c.nivelReferencia };
  const abierta = e.abiertaHacia !== 'cerrada' ? deslizador('tamanoAperturaM', s.zonaAbierta, e.tamanoAperturaM, idioma) + `<p class="note">${s.zonaAbiertaNota}</p>` : '';
  const grados = e.giroParlantes === 'fijo' ? deslizador('giroParlantesGrados', s.giroGrados, e.giroParlantesGrados, idioma) : '';
  const ubicar =
    Object.keys(e.posiciones).length > 0
      ? `<button type="button" class="wide" data-accion="ubicarTodo">${s.botonUbicar}</button><p class="note">${s.notaUbicar}</p>`
      : '';
  return (
    deslizador('W', s.frente, e.W, idioma) +
    deslizador('L', s.fondo, e.L, idioma) +
    deslizador('H', s.alto, e.H, idioma) +
    grupo('abiertaHacia', s.abiertaHacia, OPCIONES.abiertaHacia, e.abiertaHacia, (v) => s.abierta[v], (v) => s.abiertaAria[v], 'cuatro') +
    abierta +
    apoyoYForma(e, spk, idioma) +
    grupo('giroParlantes', s.giro, OPCIONES.giroParlantes, e.giroParlantes, (v) => s.giroOpciones[v], undefined, 'dos') +
    grados +
    `<p class="note" id="cruce-ejes">${textoCruce(cruce, idioma)}</p>` +
    `<p class="note">${s.notaGiro}</p>` +
    grupo('asiento', s.asiento, OPCIONES.asiento, e.asiento, (v) => s.asientoOpciones[v], undefined, 'dos') +
    grupo('lvl', s.nivel, OPCIONES.lvl, e.lvl, (v) => niveles[v]) +
    grupo('genero', c.genero, OPCIONES.genero, e.genero, (v) => generos[v]) +
    `<p class="note">${s.notaMateriales}</p>` +
    ubicar +
    `<p class="note">${libre ? s.notaMoverLibre : s.notaMover}</p>` +
    `<p class="note">${s.notaGestos}</p>`
  );
}

/**
 * Subwoofer (sala3d-especificacion.md: «uno o dos; con dos, uno a cada lado o
 * en esquinas opuestas»): cuántos, de qué tamaño y, con dos, dónde van. Sin
 * buscador ni nombre de modelo: el catálogo y la búsqueda en internet no
 * tienen subwoofers, y el motor todavía no calcula graves (se dice en
 * pantalla).
 */
export function modeloSeccionSub(e: EstadoConfigurador, idioma: Idioma): string {
  const s = textosDe(idioma).sala3d;
  const tamano = e.subwoofers !== 'ninguno' ? grupo('tamanoSubwoofer', s.subTamano, OPCIONES.tamanoSubwoofer, e.tamanoSubwoofer, (v) => s.subTamanoOpciones[v], undefined, 'dos') : '';
  const ubicacion =
    e.subwoofers === 'dos'
      ? grupo('ubicacionSubwoofers', s.subUbicacion, OPCIONES.ubicacionSubwoofers, e.ubicacionSubwoofers, (v) => s.subUbicacionOpciones[v], undefined, 'dos') +
        `<p class="note">${s.notaSubUbicacion}</p>`
      : '';
  return grupo('subwoofers', s.subCantidad, OPCIONES.subwoofers, e.subwoofers, (v) => s.subCantidadOpciones[v]) + tamano + ubicacion + `<p class="note">${s.notaSub}</p>`;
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

/** La frase sobre la sala en una sola oración, para el aviso a lectores de
 * pantalla (`#frase-anuncio`): el título y el detalle, sin punto doble ni un
 * punto después de una pregunta o de puntos suspensivos. */
export function textoAnuncioFrase(f: Pick<Frase, 'titulo' | 'subtitulo'>): string {
  const titulo = f.titulo.trim();
  const sub = f.subtitulo.trim();
  if (!titulo || !sub) return titulo || sub;
  return /[.!?…:]$/.test(titulo) ? `${titulo} ${sub}` : `${titulo}. ${sub}`;
}
