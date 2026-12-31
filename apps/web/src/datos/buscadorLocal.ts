/**
 * Búsqueda difusa (Fuse.js) sobre el catálogo YA CURADO — resuelve la
 * mitad del problema de "catálogo limitado" que no tiene que ver con
 * datos faltantes, sino con encontrar lo que el catálogo YA tiene: una
 * marca que no se conoce de memoria, o un nombre tipeado con un error
 * ("Wharfdale" en vez de "Wharfedale"). Corre 100% en el navegador
 * contra datos ya cargados — instantáneo, $0, sin red.
 *
 * Cuando esto no encuentra nada razonable, `main.ts` recién ahí intenta
 * la búsqueda web (`/api/buscar-equipo`, packages/buscador) — ver
 * apps/web/src/main.ts, la función que orquesta el flujo de dos pasos.
 */
import Fuse from 'fuse.js';
import { CATALOGO } from '../../../../packages/data/src/catalogo.ts';
import type { ParlanteCat, AmplificadorCat, FuenteCat } from '../../../../packages/data/src/tipos-catalogo.ts';

export type CategoriaLocal = 'spk' | 'amp' | 'streamer' | 'dac';
export type EquipoCatalogo = ParlanteCat | AmplificadorCat | FuenteCat;

const RESULTADOS_MAX = 8;
/** 0=exacto, 1=cualquier cosa. Umbral INTERNO de Fuse — genera candidatos,
 * no rechaza el conjunto marca+modelo (ver UMBRAL_ACEPTACION más abajo,
 * que sí lo hace). */
const UMBRAL = 0.4;

/**
 * Hallazgo real, no documentado en ningún lado de Fuse.js hasta que se
 * midió con vectores del catálogo: con varias `keys` ponderadas, Fuse
 * incluye un ítem si CUALQUIER campo matchea bien — acá "marca" sola con
 * score ~0 — no si el score COMBINADO (marca+modelo) es bueno. El score
 * combinado sólo ordena, nunca excluye. Consecuencia real observada:
 * buscar "WiiM" + "Ultra" (que no existe en el catálogo) devolvía "WiiM
 * Pro Plus" — mismo fabricante, modelo completamente distinto — y la
 * búsqueda web nunca llegaba a intentarse, porque el catálogo local
 * "encontraba algo" aunque fuera lo que no era.
 *
 * Corte calibrado con vectores reales (ver buscadorLocal.test.ts):
 * "Wharfdale Linton" (typo real que SÍ debe aceptarse) da 0,504;
 * "WiiM Ultra"→WiiM Pro Plus y "Sonos Move"→Sonus Faber (falsos
 * positivos que SÍ deben rechazarse) dan 0,797 y 0,567. 0,55 separa
 * limpio los dos casos, con margen de sobra a ambos lados.
 */
const UMBRAL_ACEPTACION = 0.55;

/** Duplicado deliberado de la normalización de
 * packages/buscador/src/buscador.ts (NFD + quitar diacríticos +
 * minúsculas) — evita acoplar esta búsqueda LOCAL sobre el catálogo
 * curado al paquete orientado a servidor que arma equipos no-curados,
 * por 3 líneas de lógica. Mismo criterio que ya usa el proyecto para
 * otras duplicaciones chicas y deliberadas (ver el módulo de AR en
 * CLAUDE.md, "lógica de omisión duplicada a propósito"). */
function normalizarTexto(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

/** Sólo letras y números: «LA-34 Plus» y «la34plus» son lo mismo. */
function compacto(s: string): string {
  return normalizarTexto(s).replace(/[^a-z0-9]/g, '');
}

function catalogoDe(categoria: CategoriaLocal): readonly EquipoCatalogo[] {
  if (categoria === 'spk') return CATALOGO.parlantes;
  if (categoria === 'amp') return CATALOGO.amplificadores;
  if (categoria === 'streamer') return CATALOGO.streamers;
  return CATALOGO.dacs;
}

const indicesPorCategoria = new Map<CategoriaLocal, Fuse<EquipoCatalogo>>();

function indiceDe(categoria: CategoriaLocal): Fuse<EquipoCatalogo> {
  let indice = indicesPorCategoria.get(categoria);
  if (!indice) {
    indice = new Fuse(catalogoDe(categoria) as EquipoCatalogo[], {
      keys: [
        { name: 'marca', weight: 2, getFn: (item) => normalizarTexto(item.marca) },
        { name: 'nombre', weight: 1.5, getFn: (item) => normalizarTexto(item.nombre) },
      ],
      threshold: UMBRAL,
      ignoreLocation: true, // sin esto Fuse sólo acierta cerca del principio de la cadena
      includeScore: true, // necesario para el filtro explícito por UMBRAL_ACEPTACION de abajo
    });
    indicesPorCategoria.set(categoria, indice);
  }
  return indice;
}

/** Marcas únicas de una categoría, alfabéticas, tal cual existen en el
 * catálogo (sin normalizar acentos ni mayúsculas) — usada por
 * `separarMarcaModelo` para reconocer una marca real al principio de lo
 * tipeado. */
export function marcasDe(categoria: CategoriaLocal): string[] {
  const marcas = new Set(catalogoDe(categoria).map((e) => e.marca));
  return [...marcas].sort((a, b) => a.localeCompare(b));
}

/**
 * Separa un texto único tipeado en un solo campo ("Focal Aria 906") en
 * marca+modelo — sólo hace falta para la búsqueda WEB
 * (`/api/buscar-equipo`), que sí espera los dos por separado;
 * `buscarLocal` no lo necesita, ya funciona bien con el texto completo
 * como un solo campo (ver buscadorLocal.test.ts). Nunca adivina una
 * marca: sólo reconoce un prefijo que coincide EXACTO con una marca
 * real de `marcasDe` para esta categoría (normalizando acentos/
 * mayúsculas sólo para comparar, nunca para el valor que se devuelve).
 * Las marcas más largas se prueban primero, para que una de dos
 * palabras ("Cambridge Audio") no quede cortada en la primera. Sin
 * coincidencia, todo el texto queda como `modelo` y `marca` vacía —
 * igual de válido para la API.
 */
export function separarMarcaModelo(texto: string, categoria: CategoriaLocal): { marca: string; modelo: string } {
  const t = texto.trim();
  const tNorm = normalizarTexto(t);
  const marcas = [...marcasDe(categoria)].sort((a, b) => b.length - a.length);
  for (const marca of marcas) {
    const marcaNorm = normalizarTexto(marca);
    if (tNorm === marcaNorm || tNorm.startsWith(marcaNorm + ' ')) {
      return { marca, modelo: t.slice(marca.length).trim() };
    }
  }
  return { marca: '', modelo: t };
}

/**
 * Busca en el catálogo curado de una categoría. Si `marca` y `modelo`
 * están AMBOS vacíos, devuelve el catálogo completo de esa categoría
 * (sin ordenar de nuevo — `vista/resultadosBusqueda.ts` lo agrupa por
 * marca) — permite seguir explorando sin saber qué buscar, lo único
 * bueno que tenían los dos `<select>` en cascada que esto reemplaza.
 */
export function buscarLocal(categoria: CategoriaLocal, marca: string, modelo: string): EquipoCatalogo[] {
  const m = marca.trim();
  const mo = modelo.trim();
  if (m === '' && mo === '') return [...catalogoDe(categoria)];

  const texto = `${m} ${mo}`.trim();
  const consulta = normalizarTexto(texto);
  if (consulta === '') return [];
  const indice = indiceDe(categoria);
  const aceptados = (busqueda: string): EquipoCatalogo[] =>
    indice
      .search(busqueda)
      .filter((r) => (r.score ?? 1) <= UMBRAL_ACEPTACION) // ver UMBRAL_ACEPTACION: Fuse no rechaza esto solo
      .map((r) => r.item);

  // «ProAc DB3» no se parece lo bastante a «ProAc Response DB3» entero (la
  // serie del medio estorba), y así se escribe el modelo de muchas marcas.
  // Con una marca reconocida al principio, el resto se busca también sólo
  // entre los modelos de esa marca, y eso va primero en la lista: antes los
  // que lo contienen tal cual, sin contar guiones ni espacios («LA34» en
  // «LA-34 Plus», que Fuse.js puntúa por debajo del corte), y después los
  // parecidos.
  const { marca: marcaReconocida, modelo: resto } = separarMarcaModelo(texto, categoria);
  const deLaMarca: EquipoCatalogo[] = [];
  if (marcaReconocida !== '' && resto !== '') {
    const restoCompacto = compacto(resto);
    if (restoCompacto !== '') {
      deLaMarca.push(...catalogoDe(categoria).filter((e) => e.marca === marcaReconocida && compacto(e.nombre).includes(restoCompacto)));
    }
    deLaMarca.push(...aceptados(normalizarTexto(resto)).filter((e) => e.marca === marcaReconocida));
  }

  const resultados: EquipoCatalogo[] = [];
  for (const e of [...deLaMarca, ...aceptados(consulta)]) {
    if (!resultados.some((r) => r.id === e.id)) resultados.push(e);
  }
  return resultados.slice(0, RESULTADOS_MAX);
}
