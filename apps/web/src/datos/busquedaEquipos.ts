/**
 * Las decisiones del buscador de equipos, sin DOM ni red: qué mostrar con lo
 * tipeado (catálogo local), cuándo pasar a la búsqueda web, qué pedirle y cómo
 * leer su respuesta. Lo usan la vista simple (`main.ts`) y la sala 3D; cada
 * una pinta, programa la espera y llama a `/api/buscar-equipo` por su cuenta,
 * así este módulo corre con `node --test` sin nada (ficha `buscador`).
 */
import type { CategoriaBusqueda } from '../../../../packages/buscador/src/buscador.ts';
import { completarEquipoWeb } from '../../../../packages/buscador/src/buscador.ts';
import type { Idioma } from '../../../../packages/data/src/idioma.ts';
import { buscarLocal, separarMarcaModelo } from './buscadorLocal.ts';
import type { CategoriaLocal, EquipoCatalogo } from './buscadorLocal.ts';
import type { EquipoRegistrado } from './registroEquipos.ts';
import { textosDe } from '../idioma/idioma.ts';

/** Cuánto esperar sin tecleo antes de buscar en la web sola, cuando el
 * catálogo local no encontró nada — corto para sentirse automático, largo
 * para no lanzar una búsqueda real (costo de Tavily+Gemini) por cada letra
 * de una marca larga (sala3d-especificacion.md: «unos 600 ms»). */
export const ESPERA_BUSQUEDA_WEB_MS = 600;

/** Ruta de la búsqueda web (función de Vercel, `api/buscar-equipo.ts`). */
export const RUTA_BUSQUEDA_WEB = '/api/buscar-equipo';

export const CATEGORIA_BUSQUEDA: Record<CategoriaLocal, CategoriaBusqueda> = {
  spk: 'parlante',
  amp: 'amplificador',
  streamer: 'streamer',
  dac: 'dac',
};

/** Un solo buscador (pedido del dueño, 2026-12-27: «que no separe entre
 * catálogo y web»): una sola lista, y la búsqueda en internet sigue sola
 * cuando el catálogo no tiene el equipo tipeado. `explorando` = campo vacío:
 * se lista la categoría completa, para elegir sin saber qué buscar.
 * `buscarEnInternet` = quien llama programa la búsqueda web a los
 * `ESPERA_BUSQUEDA_WEB_MS` sin tecleo y suma lo hallado a la misma lista. */
export interface PasoLocal {
  resultados: EquipoCatalogo[];
  explorando: boolean;
  buscarEnInternet: boolean;
}

/** Minúsculas, sin tildes y sin nada que no sea letra o número: «LS-50 Meta»,
 * «ls50meta» y « LS 50 META » son la misma consulta. */
export function normalizarConsulta(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/** Lo tipeado aparece entero dentro del nombre de algún resultado (marca y
 * modelo, normalizados), o empieza por su marca y el resto aparece dentro
 * de su nombre («ProAc DB3» para «ProAc Response DB3»: se salta la serie
 * del medio). Distingue «el catálogo tiene lo que escribiste» de «el
 * catálogo tiene algo parecido»: «Yamaha A-S3200» no está dentro de
 * «Yamaha A-S1200», aunque Fuse.js lo sugiera. Es un criterio de la
 * pantalla, no del motor: no juzga ningún equipo. */
export function hayCoincidenciaClara(texto: string, resultados: readonly { marca: string; nombre: string }[]): boolean {
  const consulta = normalizarConsulta(texto);
  if (consulta === '') return false;
  return resultados.some((e) => {
    if (normalizarConsulta(`${e.marca} ${e.nombre}`).includes(consulta)) return true;
    const marca = normalizarConsulta(e.marca);
    return (
      marca !== '' &&
      consulta.length > marca.length &&
      consulta.startsWith(marca) &&
      normalizarConsulta(e.nombre).includes(consulta.slice(marca.length))
    );
  });
}

/** El texto completo entra como una sola consulta, sin separar marca de
 * modelo (ver `buscarLocal`). Con una coincidencia clara no se busca en
 * internet (costo real de Tavily+Gemini); sólo la marca ya es coincidencia
 * clara, porque la lista muestra sus modelos. Si igual no es el equipo, el
 * botón «Mi equipo no está en la lista» fuerza la búsqueda. */
export function pasoLocal(kind: CategoriaLocal, texto: string): PasoLocal {
  const t = texto.trim();
  const resultados = buscarLocal(kind, t, '');
  const explorando = t === '';
  return { resultados, explorando, buscarEnInternet: !explorando && !hayCoincidenciaClara(t, resultados) };
}

/** Lo hallado en internet va primero en la misma lista que el catálogo, sin
 * repetirse si ya estaba (una búsqueda anterior lo registró). */
export function combinarResultados<T extends { id: string }>(hallado: T, locales: readonly T[]): T[] {
  return [hallado, ...locales.filter((e) => e.id !== hallado.id)];
}

/** Por qué se termina en la ficha manual en vez de con un equipo. */
export type MotivoManual = 'sin-modelo' | 'sin-red' | 'no-disponible' | 'region-restringida' | 'cupo-agotado' | 'sin-resultado' | 'error';

export interface CuerpoBusquedaWeb {
  categoria: CategoriaBusqueda;
  marca: string;
  modelo: string;
}

/** Antes de llamar a la red. Sólo aquí se separan marca y modelo
 * (`separarMarcaModelo`), porque sólo la búsqueda web los pide por
 * separado. `protocolo` es `location.protocol`: por `file:` un fetch ni
 * siquiera resuelve a un host. */
export type PreparacionWeb =
  | { tipo: 'manual'; motivo: 'sin-modelo' | 'sin-red'; marca: string; modelo: string }
  | { tipo: 'llamar'; marca: string; modelo: string; cuerpo: CuerpoBusquedaWeb };

export function prepararBusquedaWeb(kind: CategoriaLocal, texto: string, protocolo: string): PreparacionWeb {
  const { marca, modelo } = separarMarcaModelo(texto.trim(), kind);
  // Nada tipeado (o sólo una marca reconocida): no hay modelo que buscar.
  if (modelo === '') return { tipo: 'manual', motivo: 'sin-modelo', marca, modelo };
  if (protocolo === 'file:') return { tipo: 'manual', motivo: 'sin-red', marca, modelo };
  return { tipo: 'llamar', marca, modelo, cuerpo: { categoria: CATEGORIA_BUSQUEDA[kind], marca, modelo } };
}

export type RespuestaWeb = { tipo: 'encontrado'; equipo: EquipoRegistrado } | { tipo: 'manual'; motivo: MotivoManual };

/** Lee el JSON de `/api/buscar-equipo`. Un `ok` sin `id`/`nombre` se trata
 * como error: nunca entra a la sala un equipo a medio armar. Los códigos que
 * no se conocen (`entrada-invalida`, `error-servidor`…) terminan en `error`. */
export function interpretarRespuestaWeb(datos: unknown, estadoHttp?: number): RespuestaWeb {
  // 404: en esa dirección no hay función de búsqueda (una copia local del
  // sitio, sin las funciones de Vercel). No es un error del sitio.
  if (estadoHttp === 404) return { tipo: 'manual', motivo: 'no-disponible' };
  if (!datos || typeof datos !== 'object') return { tipo: 'manual', motivo: 'error' };
  const d = datos as { ok?: unknown; equipo?: unknown; codigo?: unknown };
  if (d.ok === true) {
    const e = d.equipo as { id?: unknown; nombre?: unknown } | null | undefined;
    if (e && typeof e === 'object' && typeof e.id === 'string' && typeof e.nombre === 'string') {
      // Completo antes de la lista: sus etiquetas de potencia y acople salen de la ficha.
      return { tipo: 'encontrado', equipo: completarEquipoWeb(d.equipo as EquipoRegistrado) };
    }
    return { tipo: 'manual', motivo: 'error' };
  }
  switch (d.codigo) {
    case 'region-restringida':
      return { tipo: 'manual', motivo: 'region-restringida' };
    case 'cupo-agotado':
      return { tipo: 'manual', motivo: 'cupo-agotado' };
    case 'no-disponible': // la función existe pero no tiene sus claves (una versión de prueba)
      return { tipo: 'manual', motivo: 'no-disponible' };
    case 'sin-resultado':
    case 'datos-insuficientes':
      return { tipo: 'manual', motivo: 'sin-resultado' };
    default:
      return { tipo: 'manual', motivo: 'error' };
  }
}

/** El aviso que acompaña a la ficha manual, en el idioma pedido. */
export function textoEstadoBusqueda(motivo: MotivoManual, idioma: Idioma): string {
  const t = textosDe(idioma).config;
  const porMotivo: Record<MotivoManual, string> = {
    'sin-modelo': t.buscarEstadoSinResultado,
    'sin-red': t.buscarEstadoOffline,
    'no-disponible': t.buscarEstadoNoDisponible,
    'region-restringida': t.buscarEstadoRegionRestringida,
    'cupo-agotado': t.buscarEstadoCupoAgotado,
    'sin-resultado': t.buscarEstadoSinResultado,
    error: t.buscarEstadoError,
  };
  return porMotivo[motivo];
}
