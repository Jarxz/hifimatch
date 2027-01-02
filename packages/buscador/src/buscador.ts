/**
 * Búsqueda de equipos fuera del catálogo curado — un solo archivo a
 * propósito (mismo motivo que packages/contact/src/contacto.ts: un import
 * relativo interno entre dos archivos queda atrapado entre lo que exige
 * `node --test` en desarrollo y lo que acepta el compilador de Vercel en
 * `/api/**`, dos exigencias contrapuestas confirmadas en producción con
 * `api/contact.ts`. Un solo archivo elimina el punto donde chocarían).
 *
 * Contiene, en este orden:
 *   1. Rangos físicos declarados — la única defensa contra una extracción
 *      absurda, ya que el usuario eligió "sin pantalla de confirmación".
 *   2. Validación por `codigo`, nunca texto armado (misma doctrina que
 *      packages/contact/src/contacto.ts).
 *   3. Construcción de la ficha `ParlanteCat`/`AmplificadorCat`/`FuenteCat`
 *      "no curada" — con confianza 'baja' siempre, id con prefijo
 *      reservado `web:`, y la URL real devuelta por el proveedor como
 *      única entrada de `fuentes` (nunca una cita inventada).
 *   4. `manejarBusqueda()` — orquestación con caché y proveedor
 *      INYECTADOS como dependencias (mismo patrón que `manejarContacto`),
 *      así el flujo completo se testea con `node --test`, sin red ni
 *      credenciales.
 *
 * Un equipo construido acá NUNCA entra a `packages/data/src/catalogo.ts`
 * — vive sólo en el registro en memoria del cliente
 * (`apps/web/src/datos/registroEquipos.ts`) o en la caché del servidor.
 * `packages/data` queda intacto, con sus conteos y tests sin tocar.
 */
import type { Confianza } from '../../engine/src/tipos.ts';
import type { ParlanteCat, AmplificadorCat, FuenteCat } from '../../data/src/tipos-catalogo.ts';
import type { Localizado } from '../../data/src/idioma.ts';

// ── 1. Rangos físicos declarados ───────────────────────────────────────
// Ninguno es un umbral del motor (esos siguen viviendo en packages/engine,
// sin tocar) — son un filtro de sanidad sobre lo que un proveedor de
// búsqueda puede devolver, para descartar una extracción disparatada
// (ej. confundir potencia pico con continua, o mV con V) antes de que
// llegue al veredicto. Declarados como constantes, testeados en el borde.
export const SENSIBILIDAD_MIN_DB = 70;
export const SENSIBILIDAD_MAX_DB = 115;
export const IMPEDANCIA_NOMINAL_MIN_OHM = 1;
export const IMPEDANCIA_NOMINAL_MAX_OHM = 16;
export const IMPEDANCIA_MIN_MIN_OHM = 0.5;
export const IMPEDANCIA_MIN_MAX_OHM = 16;
export const POTENCIA_8OHM_MIN_W = 1;
export const POTENCIA_8OHM_MAX_W = 2000;
export const POTENCIA_4OHM_MIN_W = 1;
export const POTENCIA_4OHM_MAX_W = 3000;
export const CARGA_MIN_MIN_OHM = 0.5;
export const CARGA_MIN_MAX_OHM = 16;
export const SENS_ENTRADA_MIN_MV = 10;
export const SENS_ENTRADA_MAX_MV = 5000;
export const IMPEDANCIA_ENTRADA_MIN_OHM = 1;
export const IMPEDANCIA_ENTRADA_MAX_OHM = 100_000;
export const SALIDA_MIN_V = 0.1;
export const SALIDA_MAX_V = 15;
export const IMPEDANCIA_SALIDA_MIN_OHM = 1;
export const IMPEDANCIA_SALIDA_MAX_OHM = 5000;

/** Prefijo reservado de todo id construido acá — ningún id de
 * `packages/data/src/catalogo.ts` empieza así (test de invariante en
 * apps/web/src/datos/registroEquipos.test.ts, que sí puede importar
 * CATALOGO). */
export const EQUIPO_WEB_PREFIJO = 'web:';

function dentroDe(valor: number, min: number, max: number): boolean {
  return Number.isFinite(valor) && valor >= min && valor <= max;
}

// ── 1b. Estándares de categoría — SOLO para equipos hallados por búsqueda
// web, NUNCA para el catálogo curado real (packages/data/src/catalogo.ts
// sigue con su disciplina de fuente+confianza real, sin cambios). Pedido
// explícito del usuario tras confirmar la tensión con la doctrina de
// "nunca inventes un dato" (ver CLAUDE.md, sección de datos incompletos):
// el catálogo real tiene demasiada dispersión en varios de estos campos
// (impedancia de salida de fuentes: 10 Ω a 500 Ω; sensibilidad de entrada:
// 110 mV a 1600 mV) como para que un valor único sea honesto ahí — pero acá
// el objetivo es distinto: sin ESTOS valores, "Acople eléctrico" queda
// SIEMPRE sin evaluar para cualquier equipo hallado por búsqueda web (el
// esquema de extracción ni siquiera pide factorAmortiguamiento — no hay un
// solo equipo, real o web, que lo tenga poblado hoy). Cada constante está
// justificada individualmente, no es un promedio inventado:
//   - impedancia de entrada: 47 kΩ es la convención casi universal de
//     entrada de línea RCA en electrónica de audio de consumo — no una
//     estimación estadística, una convención de la industria.
//   - tensión de salida: 2,0 V es el nivel "Red Book" (CD) — la referencia
//     de salida analógica más común en DACs/streamers desde hace décadas.
//   - sensibilidad de entrada e impedancia de salida SÍ son campos con
//     dispersión real — se elige el valor observado con más frecuencia en
//     pruebas reales (sensibilidad) o el extremo más exigente para el
//     puente de impedancias (impedancia de salida, favorece señalar un
//     problema real antes que ocultarlo con un supuesto optimista).
//   - factor de amortiguamiento: los dos valores YA existían, aprobados,
//     como specs de los 3 arquetipos genéricos de amplificador
//     (`packages/data/src/catalogo.ts`, sección "Perfiles genéricos") — acá
//     se reusan tal cual en vez de inventar cifras nuevas: el más
//     conservador de los dos arquetipos de estado sólido (60, no el 400 de
//     "alta corriente") y el del arquetipo valvular (8), elegido por
//     palabra clave en la descripción ya extraída.
// Todo supuesto aplicado se declara en la descripción de la ficha
// (`notaSupuestos`/`descripcionWeb` más abajo) — nunca en silencio, mismo
// principio que ya rige el fallback de fase (-45°) y de Zmáx (25 Ω) del
// motor para equipos reales sin ese dato.
export const IMPEDANCIA_ENTRADA_ESTANDAR_OHM = 47_000;
export const SENS_ENTRADA_ESTANDAR_MV = 200;
export const SALIDA_ESTANDAR_V = 2.0;
export const IMPEDANCIA_SALIDA_ESTANDAR_OHM = 200;
export const DF_ESTANDAR_ESTADO_SOLIDO = 60;
export const DF_ESTANDAR_VALVULAR = 8;

const PALABRAS_VALVULAR = ['válvula', 'valvula', 'valvular', 'tubo', 'triodo', 'triode', 'valve', 'tube'];
/** Un híbrido lleva válvulas en la entrada y salida de estado sólido, que es la
 * que fija el factor de amortiguamiento: no es valvular. Mismo criterio que la
 * forma del catálogo (`packages/data/src/forma.test.ts`). */
const PALABRAS_HIBRIDO = ['híbrido', 'hibrido', 'hybrid'];
/** Marcas cuyos amplificadores son a válvulas: un resultado de una de ellas es
 * valvular aunque la descripción extraída no lo diga.
 * - Line Magnetic: su sitio (lm-audio.com, consultado el 2026-12-31) describe a
 *   válvulas 14 amplificadores y a ninguno de estado sólido o híbrido; 7, el
 *   LM-211IA entre ellos, no dicen el tipo en el texto de su página. */
const MARCAS_SOLO_VALVULARES = ['Line Magnetic'];

function compacto(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function esHibrido(texto: string): boolean {
  return PALABRAS_HIBRIDO.some((palabra) => texto.includes(palabra));
}

/** Detecta un amplificador valvular a partir de la descripción YA extraída
 * (nunca un campo nuevo que pedirle al proveedor) o de la marca
 * (`MARCAS_SOLO_VALVULARES`, por el nombre: marca + modelo) — la inmensa
 * mayoría de amplificadores del mercado son de estado sólido, así que ese es
 * el default cuando no hay ninguna palabra clave. */
function esValvular(descripcionEs: string | null | undefined, descripcionEn: string | null | undefined, nombre = ''): boolean {
  const texto = `${descripcionEs ?? ''} ${descripcionEn ?? ''}`.toLowerCase();
  if (esHibrido(texto)) return false;
  const n = compacto(nombre);
  if (MARCAS_SOLO_VALVULARES.some((marca) => n.startsWith(compacto(marca)))) return true;
  return PALABRAS_VALVULAR.some((palabra) => texto.includes(palabra));
}

interface SupuestoDeclarado {
  es: string;
  en: string;
}

/** Une los campos sustituidos por un estándar de categoría en una sola
 * frase, para agregar a la descripción — `null` si no se sustituyó nada
 * (equipo con todos sus datos reales, el caso más común). */
function notaSupuestos(items: readonly SupuestoDeclarado[]): Localizado | null {
  if (items.length === 0) return null;
  return {
    es: `Sin dato propio de esta búsqueda para ${items.map((i) => i.es).join(', ')} — se usa un valor típico de la categoría, no medido de este equipo en particular.`,
    en: `No data from this search for ${items.map((i) => i.en).join(', ')} — a typical value for the category is used, not measured for this specific unit.`,
  };
}

// ── 2. Formas crudas que el proveedor puede devolver ───────────────────
// `tipo` se sintetiza acá mismo (plantilla fija por categoría, ver más
// abajo) — nunca varía, así que pedírselo al proveedor sería tokens
// gastados en nada. `descripcion` SÍ viene del proveedor
// (`descripcionEs`/`descripcionEn` abajo): a diferencia de `tipo`, el
// contenido real (qué es el equipo, cuántas vías tiene un parlante, si
// un DAC usa R2R o delta-sigma...) varía por producto y es justo lo que
// le faltaba a la tarjeta de un equipo no-curado frente a uno curado —
// ver `descripcionWeb()` más abajo. El proveedor la redacta en los dos
// idiomas directo (una sola llamada de extracción, sin traducir aparte)
// con la MISMA restricción que ya rige todo el motor (ver CLAUDE.md,
// "Prohibiciones absolutas"): nunca un juicio de carácter tonal, nunca
// una comparación de calidad de sonido — sólo descripción técnica
// (topología, construcción, conectividad), igual que ya redactan a mano
// las descripciones del catálogo curado.
interface DescripcionExtraida {
  // Opcionales: la ficha manual (construida a mano en apps/web/src/main.ts,
  // "usar sin datos de salida" de streamer/dac) nunca tiene una — cae al
  // texto genérico de descripcionWeb() sin tener que tocar ese call site.
  descripcionEs?: string | null;
  descripcionEn?: string | null;
}

export interface SpecsCrudasParlante extends DescripcionExtraida {
  sensibilidadDb: number | null;
  impedanciaNominalOhm: number | null;
  impedanciaMinOhm: number | null;
  potenciaRecMinW: number | null;
  potenciaRecMaxW: number | null;
}

export interface SpecsCrudasAmplificador extends DescripcionExtraida {
  potencia8OhmW: number | null;
  potencia4OhmW: number | null;
  cargaMinOhm: number | null;
  sensEntradaMv: number | null;
  impedanciaEntradaOhm: number | null;
}

export interface SpecsCrudasFuente extends DescripcionExtraida {
  salidaV: number | null;
  impedanciaSalidaOhm: number | null;
  // Opcional, default `true` cuando el proveedor no lo declara: la inmensa
  // mayoría de streamers/DACs SÍ tiene alguna salida analógica. `false`
  // sólo cuando el proveedor confirma que es un transporte puro (mismo caso
  // que el HiFi Rose RS130/Aurender N200/NAD M50.2 ya catalogados a mano) —
  // distingue "no se encontró el dato" (sí sustituye un estándar, ver más
  // abajo) de "este equipo no tiene ese dato por diseño" (nunca sustituye:
  // inventarle una salida a un transporte puro sería un dato falso, no una
  // aproximación).
  tieneSalidaAnalogica?: boolean;
}

export type CategoriaBusqueda = 'parlante' | 'amplificador' | 'streamer' | 'dac';

// ── 3. Validación por código ────────────────────────────────────────────
export type CodigoValidacionParlante =
  | 'ok'
  | 'sensibilidad-faltante'
  | 'sensibilidad-fuera-de-rango'
  | 'impedancia-nominal-faltante'
  | 'impedancia-nominal-fuera-de-rango'
  | 'impedancia-minima-fuera-de-rango'
  | 'potencia-recomendada-fuera-de-rango';

export function validarParlante(s: SpecsCrudasParlante): CodigoValidacionParlante {
  if (s.sensibilidadDb === null) return 'sensibilidad-faltante';
  if (!dentroDe(s.sensibilidadDb, SENSIBILIDAD_MIN_DB, SENSIBILIDAD_MAX_DB)) return 'sensibilidad-fuera-de-rango';
  if (s.impedanciaNominalOhm === null) return 'impedancia-nominal-faltante';
  if (!dentroDe(s.impedanciaNominalOhm, IMPEDANCIA_NOMINAL_MIN_OHM, IMPEDANCIA_NOMINAL_MAX_OHM)) return 'impedancia-nominal-fuera-de-rango';
  if (s.impedanciaMinOhm !== null && !dentroDe(s.impedanciaMinOhm, IMPEDANCIA_MIN_MIN_OHM, IMPEDANCIA_MIN_MAX_OHM)) return 'impedancia-minima-fuera-de-rango';
  if (s.potenciaRecMinW !== null && !dentroDe(s.potenciaRecMinW, POTENCIA_8OHM_MIN_W, POTENCIA_8OHM_MAX_W)) return 'potencia-recomendada-fuera-de-rango';
  if (s.potenciaRecMaxW !== null && !dentroDe(s.potenciaRecMaxW, POTENCIA_8OHM_MIN_W, POTENCIA_8OHM_MAX_W)) return 'potencia-recomendada-fuera-de-rango';
  return 'ok';
}

export type CodigoValidacionAmplificador =
  | 'ok'
  | 'potencia-8ohm-faltante'
  | 'potencia-8ohm-fuera-de-rango'
  | 'potencia-4ohm-fuera-de-rango'
  | 'carga-minima-fuera-de-rango'
  | 'sens-entrada-fuera-de-rango'
  | 'impedancia-entrada-fuera-de-rango';

export function validarAmplificador(s: SpecsCrudasAmplificador): CodigoValidacionAmplificador {
  if (s.potencia8OhmW === null) return 'potencia-8ohm-faltante';
  if (!dentroDe(s.potencia8OhmW, POTENCIA_8OHM_MIN_W, POTENCIA_8OHM_MAX_W)) return 'potencia-8ohm-fuera-de-rango';
  if (s.potencia4OhmW !== null && !dentroDe(s.potencia4OhmW, POTENCIA_4OHM_MIN_W, POTENCIA_4OHM_MAX_W)) return 'potencia-4ohm-fuera-de-rango';
  if (s.cargaMinOhm !== null && !dentroDe(s.cargaMinOhm, CARGA_MIN_MIN_OHM, CARGA_MIN_MAX_OHM)) return 'carga-minima-fuera-de-rango';
  if (s.sensEntradaMv !== null && !dentroDe(s.sensEntradaMv, SENS_ENTRADA_MIN_MV, SENS_ENTRADA_MAX_MV)) return 'sens-entrada-fuera-de-rango';
  if (s.impedanciaEntradaOhm !== null && !dentroDe(s.impedanciaEntradaOhm, IMPEDANCIA_ENTRADA_MIN_OHM, IMPEDANCIA_ENTRADA_MAX_OHM)) return 'impedancia-entrada-fuera-de-rango';
  return 'ok';
}

export type CodigoValidacionFuente = 'ok' | 'salida-fuera-de-rango' | 'impedancia-salida-fuera-de-rango';

/** Fuente (streamer/DAC) no exige ningún numérico — el motor las oculta
 * solas si faltan (mismo mecanismo que ya usa Cambridge CXN V2 en el
 * catálogo real). Sólo se valida lo que sí llegó. */
export function validarFuente(s: SpecsCrudasFuente): CodigoValidacionFuente {
  if (s.salidaV !== null && !dentroDe(s.salidaV, SALIDA_MIN_V, SALIDA_MAX_V)) return 'salida-fuera-de-rango';
  if (s.impedanciaSalidaOhm !== null && !dentroDe(s.impedanciaSalidaOhm, IMPEDANCIA_SALIDA_MIN_OHM, IMPEDANCIA_SALIDA_MAX_OHM)) return 'impedancia-salida-fuera-de-rango';
  return 'ok';
}

// ── Normalización compartida (marca/modelo → id, clave de caché) ──────
function normalizarTexto(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // quita diacríticos (acentos)
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

function slug(s: string): string {
  return normalizarTexto(s)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Versión del FORMATO de la ficha que construyen los `construir*Web` de
 * más abajo — no del contenido de un equipo puntual. Viaja dentro de la
 * clave de caché a propósito: la caché real dura 180 días
 * (`TTL_CACHE_S` en api/buscar-equipo.ts), así que sin esto un equipo
 * buscado ANTES de un cambio de formato sigue sirviéndose medio año con
 * la forma vieja — `manejarBusqueda` devuelve el objeto cacheado tal cual
 * y nunca vuelve a pasar por `construir*Web`. Pasó de verdad: los
 * estándares de categoría para "Acople eléctrico" (sección 1b) no
 * aparecían en equipos ya buscados, porque esas entradas se habían
 * guardado con `factorAmortiguamiento: null` de la versión anterior.
 *
 * Subir este número cada vez que cambie la FORMA de la ficha (campos
 * nuevos, estándares nuevos, saneo distinto). Las entradas viejas no se
 * borran: quedan inalcanzables y expiran solas por TTL. Subirlo vuelve a
 * pagar cada búsqueda guardada: lo que se deduce de la ficha guardada se
 * completa al leerla (`completarEquipoWeb`), sin subirlo — así entraron la
 * `forma` del amplificador y las reglas de híbrido y de marca de
 * `esValvular` (2026-12-31).
 *
 *   v1 → formato inicial.
 *   v2 → estándares de categoría para acople eléctrico + descripción
 *        técnica extraída (`descripcionEs`/`descripcionEn`).
 */
export const VERSION_FICHA = 2;

/** Clave de caché estable ante may/min, acentos y espacios de más —
 * "Wharfdale" y "wharfdale " deben pegar en la misma entrada. Lleva
 * `VERSION_FICHA` adelante para que un cambio de formato no quede
 * servido por entradas viejas (ver el comentario de arriba). */
export function claveCache(categoria: CategoriaBusqueda, marca: string, modelo: string): string {
  return `v${VERSION_FICHA}:${categoria}:${slug(marca)}:${slug(modelo)}`;
}

function idWeb(categoria: CategoriaBusqueda, marca: string, modelo: string): string {
  return `${EQUIPO_WEB_PREFIJO}${categoria}:${slug(marca)}-${slug(modelo)}`;
}

/** Marca y modelo terminan interpolados en HTML sin escapar
 * (`descripcionWeb`, `nombre`) tanto en la tarjeta `.info` del cliente
 * como en cualquier informe futuro — sanear ACÁ, en el único chokepoint
 * por el que pasan los tres `construir*Web`, cierra la inyección en la
 * fuente en vez de tener que acordarse de escapar en cada sitio que
 * renderiza. Mismo criterio defensivo que ya aplica
 * packages/contact/src/contacto.ts (`sanearNombre`) al nombre del
 * formulario de contacto. */
function sanearMarcaModelo(s: string): string {
  return s.replace(/[<>"'&]/g, '').trim().slice(0, 100);
}

/** Cita corta bilingüe — igual rol que "KEF (ficha oficial)" en el
 * catálogo real, pero declarando el origen no curado. Dos variantes,
 * según haya o no una URL real detrás: la búsqueda web SIEMPRE trae una
 * (si no, `manejarBusqueda` nunca llega a construir la ficha — ver
 * `buscarEquipoEnLaWeb`, api/proveedor-busqueda.ts); la ficha manual
 * (tipeada por el usuario, sea porque
 * la búsqueda no encontró nada, la región está restringida, el cupo se
 * agotó, o el sitio corre por `file://` sin red) nunca tiene una. */
function fuenteCita(fuenteUrl: string | null): Localizado {
  if (fuenteUrl) return { es: 'Búsqueda web automática — no verificada', en: 'Automated web search — unverified' };
  return { es: 'Ingresado manualmente por el usuario — no verificado', en: 'Manually entered by the user — unverified' };
}

const CONFIANZA_WEB: Confianza = 'baja';

const TIPO_POR_CATEGORIA: Record<CategoriaBusqueda, Localizado> = {
  parlante: { es: 'Parlante (hallado por búsqueda web, no curado)', en: 'Speaker (found via web search, uncurated)' },
  amplificador: { es: 'Amplificador (hallado por búsqueda web, no curado)', en: 'Amplifier (found via web search, uncurated)' },
  streamer: { es: 'Streamer (hallado por búsqueda web, no curado)', en: 'Streamer (found via web search, uncurated)' },
  dac: { es: 'DAC (hallado por búsqueda web, no curado)', en: 'DAC (found via web search, uncurated)' },
};

/** Igual saneo defensivo que `sanearMarcaModelo`, con más largo permitido
 * (es prosa, no un campo corto) — la descripción también termina
 * interpolada sin escapar en la tarjeta `.info` del cliente. */
function sanearDescripcion(s: string): string {
  return s.replace(/[<>]/g, '').trim().slice(0, 500);
}

/** El aviso de "no curado" siempre está, sea cual sea el resultado de la
 * extracción — lo que cambia es si HAY o no una descripción técnica real
 * antes del aviso. Sin ella (extracción vacía, o ficha manual sin
 * proveedor), cae al texto genérico de siempre; con ella, la tarjeta de
 * un equipo web queda tan informativa como la de uno curado, que
 * describe a mano qué es el equipo (ver ParlanteCat.descripcion). */
function descripcionWeb(
  marca: string,
  modelo: string,
  descripcionEs?: string | null,
  descripcionEn?: string | null,
  supuestos?: Localizado | null
): Localizado {
  const avisoEs = 'No forma parte del catálogo curado del sitio: nadie lo revisó a mano, y puede contener errores de la extracción.';
  const avisoEn = "Not part of the site's curated catalog: no one reviewed it by hand, and it may contain extraction errors.";
  const tecnicaEs = descripcionEs ? sanearDescripcion(descripcionEs) : null;
  const tecnicaEn = descripcionEn ? sanearDescripcion(descripcionEn) : null;
  const colaEs = supuestos ? ` ${supuestos.es}` : '';
  const colaEn = supuestos ? ` ${supuestos.en}` : '';
  return {
    es: (tecnicaEs ? `${tecnicaEs} ${avisoEs}` : `Datos obtenidos automáticamente de la web para ${marca} ${modelo}. ${avisoEs}`) + colaEs,
    en: (tecnicaEn ? `${tecnicaEn} ${avisoEn}` : `Data obtained automatically from the web for ${marca} ${modelo}. ${avisoEn}`) + colaEn,
  };
}

// ── 3b. Construcción de la ficha — nunca entra a CATALOGO ──────────────
// `fuenteUrl: string | null` — una URL real (búsqueda web) o `null`
// (ficha manual tipeada por el usuario, ver comentario de `fuenteCita`).
export function construirParlanteWeb(marcaCruda: string, modeloCrudo: string, specs: SpecsCrudasParlante, fuenteUrl: string | null): ParlanteCat {
  if (specs.sensibilidadDb === null || specs.impedanciaNominalOhm === null) {
    throw new Error('construirParlanteWeb: llamar sólo tras validarParlante() === "ok"');
  }
  const marca = sanearMarcaModelo(marcaCruda);
  const modelo = sanearMarcaModelo(modeloCrudo);
  return {
    id: idWeb('parlante', marca, modelo),
    marca,
    nombre: `${marca} ${modelo}`.trim(),
    tipo: TIPO_POR_CATEGORIA.parlante,
    descripcion: descripcionWeb(marca, modelo, specs.descripcionEs, specs.descripcionEn),
    sensibilidadDb: { valor: specs.sensibilidadDb, fuente: fuenteCita(fuenteUrl), confianza: CONFIANZA_WEB },
    sensibilidadConvencion: null, // nunca se asume una convención que el proveedor no declaró explícito
    impedanciaNominalOhm: specs.impedanciaNominalOhm,
    impedanciaMinOhm: specs.impedanciaMinOhm,
    impedanciaMaxOhm: null,
    anguloFaseGrados: null,
    potenciaRecMinW: specs.potenciaRecMinW,
    potenciaRecMaxW: specs.potenciaRecMaxW,
    maxSplDb: null,
    chipsExtra: [],
    fuentes: fuenteUrl ? [fuenteUrl] : [],
  };
}

export function construirAmplificadorWeb(marcaCruda: string, modeloCrudo: string, specs: SpecsCrudasAmplificador, fuenteUrl: string | null): AmplificadorCat {
  if (specs.potencia8OhmW === null) {
    throw new Error('construirAmplificadorWeb: llamar sólo tras validarAmplificador() === "ok"');
  }
  const marca = sanearMarcaModelo(marcaCruda);
  const modelo = sanearMarcaModelo(modeloCrudo);
  const cita = fuenteCita(fuenteUrl);

  // Estándares de categoría — sólo para "Acople eléctrico" (ver comentario
  // de cabecera de la sección 1b): factorAmortiguamiento NUNCA llega desde
  // el proveedor (ni un solo equipo, real o web, lo tiene hoy), así que
  // siempre se sustituye; impedanciaEntradaOhm/sensEntradaMv sólo cuando
  // la búsqueda no los trajo.
  const supuestos: SupuestoDeclarado[] = [];
  let impedanciaEntradaOhm = specs.impedanciaEntradaOhm;
  if (impedanciaEntradaOhm === null) {
    impedanciaEntradaOhm = IMPEDANCIA_ENTRADA_ESTANDAR_OHM;
    supuestos.push({ es: 'impedancia de entrada', en: 'input impedance' });
  }
  let sensEntradaMv = specs.sensEntradaMv;
  if (sensEntradaMv === null) {
    sensEntradaMv = SENS_ENTRADA_ESTANDAR_MV;
    supuestos.push({ es: 'sensibilidad de entrada', en: 'input sensitivity' });
  }
  // Valvular: el factor de amortiguamiento del arquetipo valvular y, en la
  // sala 3D, el dibujo con tubos (la misma decisión para las dos cosas). De
  // estado sólido, sin `forma`: la de la categoría.
  const valvular = esValvular(specs.descripcionEs, specs.descripcionEn, `${marca} ${modelo}`);
  const factorAmortiguamiento = valvular ? DF_ESTANDAR_VALVULAR : DF_ESTANDAR_ESTADO_SOLIDO;
  supuestos.push({ es: 'factor de amortiguamiento', en: 'damping factor' });

  return {
    id: idWeb('amplificador', marca, modelo),
    marca,
    nombre: `${marca} ${modelo}`.trim(),
    tipo: TIPO_POR_CATEGORIA.amplificador,
    descripcion: descripcionWeb(marca, modelo, specs.descripcionEs, specs.descripcionEn, notaSupuestos(supuestos)),
    potencia8OhmW: { valor: specs.potencia8OhmW, fuente: cita, confianza: CONFIANZA_WEB },
    potencia4OhmW: specs.potencia4OhmW !== null ? { valor: specs.potencia4OhmW, fuente: cita, confianza: CONFIANZA_WEB } : null,
    cargaMinOhm: specs.cargaMinOhm,
    sensEntradaMv,
    impedanciaEntradaOhm,
    factorAmortiguamiento,
    chipsExtra: [],
    fuentes: fuenteUrl ? [fuenteUrl] : [],
    ...(valvular ? { forma: 'tubos' as const } : {}),
  };
}

const PREFIJO_AMPLIFICADOR_WEB = `${EQUIPO_WEB_PREFIJO}amplificador:`;

/** Un equipo hallado en internet tal como lo arma hoy `construirAmplificadorWeb`.
 * Las fichas que la caché guardó antes (`VERSION_FICHA` 2, hasta 180 días) no
 * traen `forma` ni las reglas de híbrido y de marca de `esValvular`: se
 * completan al leerlas, desde lo que la ficha ya trae, sin pagar otra
 * búsqueda. Lo que no es un amplificador `web:` vuelve tal cual (el mismo
 * objeto); aplicarla dos veces da lo mismo. */
export function completarEquipoWeb<T extends EquipoWeb>(equipo: T): T {
  if (!equipo.id.startsWith(PREFIJO_AMPLIFICADOR_WEB)) return equipo;
  const a = equipo as AmplificadorCat;
  // La respuesta de `/api` sólo se valida en `id` y `nombre`: sin descripción, no se rompe.
  const es = a.descripcion?.es ?? '';
  const en = a.descripcion?.en ?? '';
  // DF 8 = la búsqueda ya lo trató como valvular (sólo `esValvular` lo pone):
  // vale aunque el saneo de la descripción haya cortado la palabra.
  const valvular = esValvular(es, en, a.nombre) || (a.factorAmortiguamiento === DF_ESTANDAR_VALVULAR && !esHibrido(`${es} ${en}`.toLowerCase()));
  const factorAmortiguamiento = valvular ? DF_ESTANDAR_VALVULAR : a.factorAmortiguamiento === DF_ESTANDAR_VALVULAR ? DF_ESTANDAR_ESTADO_SOLIDO : a.factorAmortiguamiento;
  const forma = valvular ? ('tubos' as const) : undefined;
  if (factorAmortiguamiento === a.factorAmortiguamiento && a.forma === forma) return equipo;
  const { forma: _anterior, ...resto } = a;
  const completo: AmplificadorCat = { ...resto, factorAmortiguamiento, ...(forma ? { forma } : {}) };
  return completo as T;
}

export function construirFuenteWeb(categoria: 'streamer' | 'dac', marcaCruda: string, modeloCrudo: string, specs: SpecsCrudasFuente, fuenteUrl: string | null): FuenteCat {
  const marca = sanearMarcaModelo(marcaCruda);
  const modelo = sanearMarcaModelo(modeloCrudo);

  // A diferencia del amplificador, acá SÍ puede no aplicar: un transporte
  // puro (HiFi Rose RS130, Aurender N200, NAD M50.2 ya catalogados a mano)
  // no tiene salida analógica por diseño — sustituir ahí sería un dato
  // falso, no una aproximación. `tieneSalidaAnalogica` default `true`
  // (la mayoría sí tiene) salvo que el proveedor confirme lo contrario.
  const tieneSalidaAnalogica = specs.tieneSalidaAnalogica !== false;
  const supuestos: SupuestoDeclarado[] = [];
  let salidaV = specs.salidaV;
  let impedanciaSalidaOhm = specs.impedanciaSalidaOhm;
  if (tieneSalidaAnalogica) {
    if (salidaV === null) {
      salidaV = SALIDA_ESTANDAR_V;
      supuestos.push({ es: 'tensión de salida', en: 'output voltage' });
    }
    if (impedanciaSalidaOhm === null) {
      impedanciaSalidaOhm = IMPEDANCIA_SALIDA_ESTANDAR_OHM;
      supuestos.push({ es: 'impedancia de salida', en: 'output impedance' });
    }
  }

  return {
    id: idWeb(categoria, marca, modelo),
    marca,
    nombre: `${marca} ${modelo}`.trim(),
    tipo: TIPO_POR_CATEGORIA[categoria],
    descripcion: descripcionWeb(marca, modelo, specs.descripcionEs, specs.descripcionEn, notaSupuestos(supuestos)),
    salidaV,
    impedanciaSalidaOhm,
    fuente: fuenteCita(fuenteUrl),
    confianza: CONFIANZA_WEB,
    chipsExtra: [],
    fuentes: fuenteUrl ? [fuenteUrl] : [],
  };
}

// ── 4. Orquestación con proveedor + caché inyectados ───────────────────
export type EquipoWeb = ParlanteCat | AmplificadorCat | FuenteCat;

export type SpecsCrudas = SpecsCrudasParlante | SpecsCrudasAmplificador | SpecsCrudasFuente;

export interface SolicitudBusqueda {
  categoria: CategoriaBusqueda;
  marca: string;
  modelo: string;
}

export type ResultadoProveedor =
  | { ok: true; specs: SpecsCrudas; fuenteUrl: string }
  | { ok: false; codigo: 'proveedor-error' | 'sin-resultado' | 'cupo-agotado' };

export interface CacheEquipoBuscado {
  get(clave: string): Promise<EquipoWeb | null>;
  set(clave: string, equipo: EquipoWeb): Promise<void>;
}

export interface DependenciasBusqueda {
  cache: CacheEquipoBuscado;
  buscarEnProveedor(solicitud: SolicitudBusqueda): Promise<ResultadoProveedor>;
}

export type CodigoResultadoBusqueda = 'proveedor-error' | 'sin-resultado' | 'cupo-agotado' | 'datos-insuficientes';

export type ResultadoBusqueda = { ok: true; equipo: EquipoWeb; cacheado: boolean } | { ok: false; codigo: CodigoResultadoBusqueda };

/**
 * Igual estructura que `manejarContacto` (packages/contact/src/contacto.ts):
 * `codigo`, nunca texto armado; proveedor y caché inyectados, así el flujo
 * completo corre bajo `node --test` con fakes, sin red ni credenciales.
 * El geo-gate y el límite por IP/cupo diario NO viven acá — son chequeos
 * de infraestructura (headers de la request, contador en Upstash) que
 * corren en el adaptador (api/buscar-equipo.ts) ANTES de llamar a esta
 * función; acá sólo se orquesta caché → proveedor → validación → caché.
 */
export async function manejarBusqueda(solicitud: SolicitudBusqueda, deps: DependenciasBusqueda): Promise<ResultadoBusqueda> {
  const marca = solicitud.marca.trim();
  const modelo = solicitud.modelo.trim();
  const clave = claveCache(solicitud.categoria, marca, modelo);

  const cacheado = await deps.cache.get(clave);
  if (cacheado) return { ok: true, equipo: completarEquipoWeb(cacheado), cacheado: true };

  const resultado = await deps.buscarEnProveedor({ categoria: solicitud.categoria, marca, modelo });
  if (!resultado.ok) return { ok: false, codigo: resultado.codigo };

  const equipo = validarYConstruir(solicitud.categoria, marca, modelo, resultado.specs, resultado.fuenteUrl);
  if (!equipo) return { ok: false, codigo: 'datos-insuficientes' };

  await deps.cache.set(clave, equipo);
  return { ok: true, equipo, cacheado: false };
}

function validarYConstruir(categoria: CategoriaBusqueda, marca: string, modelo: string, specs: SpecsCrudas, fuenteUrl: string): EquipoWeb | null {
  if (categoria === 'parlante') {
    const s = specs as SpecsCrudasParlante;
    if (validarParlante(s) !== 'ok') return null;
    return construirParlanteWeb(marca, modelo, s, fuenteUrl);
  }
  if (categoria === 'amplificador') {
    const s = specs as SpecsCrudasAmplificador;
    if (validarAmplificador(s) !== 'ok') return null;
    return construirAmplificadorWeb(marca, modelo, s, fuenteUrl);
  }
  const s = specs as SpecsCrudasFuente;
  if (validarFuente(s) !== 'ok') return null;
  return construirFuenteWeb(categoria, marca, modelo, s, fuenteUrl);
}
