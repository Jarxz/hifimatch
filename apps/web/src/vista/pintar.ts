/**
 * Única capa que escribe en el DOM del resultado. Todo el texto ya viene
 * formateado desde resultado.ts (puro); acá sólo se asigna a elementos.
 */
import type {
  ModeloTarjetaPotencia,
  ModeloTarjetaCarga,
  ModeloTarjetaAmortiguamiento,
  ModeloTarjetaPuente,
  ModeloTarjetaRecorrido,
  ModeloTarjetaModos,
  ModeloModos3D,
  ModeloTarjetaFiltroPeine,
  ModeloTarjetaTrianguloEscucha,
  ModeloTarjetaReverberacion,
  ModeloDocumento,
  ModeloVeredicto,
  ModeloEstadoGrupo,
} from './resultado.ts';
import type { Idioma } from '../../../../packages/data/src/idioma.ts';
import type { ModeloMatchDelMes } from './matchDelMes.ts';
import type { ModeloBandaResultado } from './resumenResultado.ts';
import type { GrupoDatosFuentes } from './datosYFuentes.ts';
import type { TarjetaSistema } from './sistemas.ts';
import { textosDe } from '../idioma/idioma.ts';
import { actualizarMedidor, construirEscala } from './medidor.ts';

function el(id: string): HTMLElement {
  const e = document.getElementById(id);
  if (!e) throw new Error(`elemento no encontrado: #${id}`);
  return e;
}

function pintarVerdict(id: string, sinDatos: boolean, clase: string, texto: string): void {
  const v = el(id);
  if (sinDatos) {
    v.className = 'verdict';
    v.style.color = 'var(--dim)';
  } else {
    v.className = 'verdict ' + clase;
    v.style.color = '';
  }
  v.textContent = texto;
}

function pintarFlag(id: string, avisoHtml: string | null, esSinDatos: boolean): void {
  const flag = el(id);
  if (avisoHtml) {
    flag.className = esSinDatos ? 'flag sindato' : 'flag';
    flag.innerHTML = avisoHtml;
  } else {
    flag.className = 'flag hidden';
  }
}

/** Caja `.calc` opcional — a diferencia de potencia/puente/recorrido
 * (siempre tienen cálculo), carga y amortiguamiento sólo lo muestran
 * cuando el dato de base (ángulo de fase / factor de amortiguamiento)
 * permitió calcularlo. */
function pintarCalcOpcional(id: string, calcHtml: string | null): void {
  const calc = el(id);
  if (calcHtml) {
    calc.classList.remove('hidden');
    calc.innerHTML = calcHtml;
  } else {
    calc.classList.add('hidden');
    calc.innerHTML = '';
  }
}

export interface ItemCadena {
  categoria: string;
  nombre: string;
  espec: string;
  comentario: string;
}

export function pintarCadena(items: ItemCadena[]): void {
  el('chain').innerHTML = items
    .map(
      (it) =>
        `<div class="chainitem"><div class="ci-cat">${it.categoria}</div><div class="ci-name">${it.nombre}</div><div class="ci-spec">${it.espec}</div><div class="ci-comment">${it.comentario}</div></div>`
    )
    .join('');
}

export function pintarSala(anchoLargo: string, alto: string, distancia: string, nivel: string, pico: string): void {
  el('r-wl').textContent = anchoLargo;
  el('r-h').textContent = alto;
  el('r-dist').textContent = distancia;
  el('r-lvl').textContent = nivel;
  el('r-peak').textContent = pico;
}

export function pintarPotencia(m: ModeloTarjetaPotencia, idioma: Idioma, dato: string): void {
  pintarVerdict('pw-verdict', false, m.verdictoClase, m.verdictoTexto);
  el('pw-dato').textContent = dato;
  el('pw-simple').textContent = m.simpleHtml;
  el('pw-text').innerHTML = m.textoHtml;
  el('pw-calc').innerHTML = m.calcHtml;
  pintarFlag('pw-flag', m.avisoHtml, false);
  el('pw-src').innerHTML = m.fuenteHtml;
  el('pw-crest').innerHTML = m.crestFactorHtml;
  actualizarMedidor(m.margenDb, idioma);
}

/**
 * "sin-datos" ya no se publica como tarjeta propia en el análisis
 * principal — se saca de acá y queda como nota en "En resumen"
 * (modeloResumenFinal/pintarResumenFinal). La tarjeta se oculta entera en
 * vez de mostrar un veredicto "Sin dato" que ocupa lugar sin decir nada
 * evaluable.
 */
export function pintarCarga(m: ModeloTarjetaCarga, dato: string): void {
  const card = el('card-carga');
  if (m.sinDatos) {
    card.classList.add('hidden');
    return;
  }
  card.classList.remove('hidden');
  pintarVerdict('z-verdict', false, m.verdictoClase, m.verdictoTexto);
  el('z-dato').textContent = dato;
  el('z-simple').textContent = m.simpleHtml;
  el('z-text').innerHTML = m.textoHtml;
  pintarCalcOpcional('z-calc', m.calcHtml);
  pintarFlag('z-flag', m.avisoHtml, false);
  el('z-src').innerHTML = m.fuenteHtml;
}

/** Igual patrón que pintarCarga: tarjeta entera oculta si falta el factor
 * de amortiguamiento o la impedancia mínima (sin-datos, catálogo todavía
 * sin poblar estos campos para ningún equipo). */
export function pintarAmortiguamiento(m: ModeloTarjetaAmortiguamiento, dato: string): void {
  const card = el('card-amortiguamiento');
  if (m.sinDatos) {
    card.classList.add('hidden');
    return;
  }
  card.classList.remove('hidden');
  pintarVerdict('am-verdict', false, m.verdictoClase, m.verdictoTexto);
  el('am-dato').textContent = dato;
  el('am-simple').textContent = m.simpleHtml;
  el('am-text').innerHTML = m.textoHtml;
  pintarCalcOpcional('am-calc', m.calcHtml);
  pintarFlag('am-flag', m.avisoHtml, false);
  el('am-src').innerHTML = m.fuenteHtml;
}

/**
 * Streamer y DAC son dos categorías independientes que pueden estar
 * elegidas a la vez (ver estado.ts) — cada una tiene su propio par de
 * tarjetas (card-puente-streamer/card-recorrido-streamer,
 * card-puente-dac/card-recorrido-dac) para no mezclar dos evaluaciones de
 * ganancia distintas en una sola tarjeta. `null` oculta el par de esa
 * categoría sin tocar su contenido; lo mismo si el resultado es
 * "sin-datos" — no se publica como tarjeta, sólo como nota en el resumen
 * final (ver pintarCarga).
 */
export function pintarGanancia(
  categoria: 'streamer' | 'dac',
  puente: ModeloTarjetaPuente | null,
  recorrido: ModeloTarjetaRecorrido | null,
  datoPuente: string,
  datoRecorrido: string
): void {
  const cardPuente = el('card-puente-' + categoria);
  const cardRecorrido = el('card-recorrido-' + categoria);

  if (!puente || puente.sinDatos) {
    cardPuente.classList.add('hidden');
  } else {
    cardPuente.classList.remove('hidden');
    pintarVerdict('pz-verdict-' + categoria, false, puente.verdictoClase, puente.verdictoTexto);
    el('pz-dato-' + categoria).textContent = datoPuente;
    el('pz-simple-' + categoria).textContent = puente.simpleHtml;
    el('pz-text-' + categoria).innerHTML = puente.textoHtml;
    el('pz-calc-' + categoria).innerHTML = puente.calcHtml;
    pintarFlag('pz-flag-' + categoria, puente.avisoHtml, false);
    el('pz-src-' + categoria).innerHTML = puente.fuenteHtml;
  }

  if (!recorrido || recorrido.sinDatos) {
    cardRecorrido.classList.add('hidden');
  } else {
    cardRecorrido.classList.remove('hidden');
    pintarVerdict('pv-verdict-' + categoria, false, recorrido.verdictoClase, recorrido.verdictoTexto);
    el('pv-dato-' + categoria).textContent = datoRecorrido;
    el('pv-simple-' + categoria).textContent = recorrido.simpleHtml;
    el('pv-text-' + categoria).innerHTML = recorrido.textoHtml;
    el('pv-calc-' + categoria).innerHTML = recorrido.calcHtml;
    pintarFlag('pv-flag-' + categoria, recorrido.avisoHtml, false);
    el('pv-src-' + categoria).innerHTML = recorrido.fuenteHtml;
  }
}

export function pintarPlano(svg: string): void {
  el('plan').innerHTML = svg;
}

/** A diferencia de potencia/carga/ganancia, modos de sala siempre tiene dato
 * (sólo depende de las dimensiones, nunca de equipos) — nunca "sin-datos". */
export function pintarModos(m: ModeloTarjetaModos, dato: string): void {
  pintarVerdict('mo-verdict', false, m.verdictoClase, m.verdictoTexto);
  el('mo-dato').textContent = dato;
  el('mo-simple').textContent = m.simpleHtml;
  el('mo-text').innerHTML = m.textoHtml;
  pintarFlag('mo-flag', m.avisoHtml, false);
  el('mo-src').innerHTML = m.fuenteHtml;
}

/** Modos tangenciales/oblicuos — dato calculado, nunca toca `mo-verdict`/
 * `mo-dato` (sin severidad propia, ver modos.ts). Independiente de
 * `pintarModos`: no depende de la disposición de parlantes, así que se
 * llama una sola vez por "Analizar"/cambio de idioma, no por snapshot. */
export function pintarModos3D(m: ModeloModos3D): void {
  el('mo-calc3d').innerHTML = m.calcHtml;
  el('mo-calc3d-todas').innerHTML = m.calcHtmlTodas;
  el('mo-3d-todas-wrap').classList.toggle('hidden', !m.hayDatos);
}

/** Filtro peine por reflexión — igual patrón que pintarModos: siempre tiene
 * dato (sólo depende de disposición + materiales, nunca del catálogo),
 * nunca "sin-datos". `calcHtml` ya viene recortado a lo sumo 3 filas (o la
 * línea de "ninguna reflexión..."); `calcHtmlTodas` es el listado completo
 * de las 10 combinaciones, detrás del toggle anidado "Ver las diez". */
export function pintarFiltroPeine(m: ModeloTarjetaFiltroPeine, dato: string): void {
  pintarVerdict('fp-verdict', false, m.verdictoClase, m.verdictoTexto);
  el('fp-dato').textContent = dato;
  el('fp-simple').textContent = m.simpleHtml;
  el('fp-text').innerHTML = m.textoHtml;
  el('fp-calc').innerHTML = m.calcHtml;
  el('fp-calc-todas').innerHTML = m.calcHtmlTodas;
  pintarFlag('fp-flag', m.avisoHtml, false);
  el('fp-src').innerHTML = m.fuenteHtml;
}

/** Triángulo de escucha (asimetría + ángulo) — mismo patrón, siempre tiene dato. */
export function pintarTrianguloEscucha(m: ModeloTarjetaTrianguloEscucha, dato: string): void {
  pintarVerdict('te-verdict', false, m.verdictoClase, m.verdictoTexto);
  el('te-dato').textContent = dato;
  el('te-simple').textContent = m.simpleHtml;
  el('te-text').innerHTML = m.textoHtml;
  el('te-calc').innerHTML = m.calcHtml;
  pintarFlag('te-flag', m.avisoHtml, false);
  el('te-src').innerHTML = m.fuenteHtml;
}

/** La tarjeta siempre se muestra (nunca se oculta, a diferencia de
 * carga/ganancia con datos realmente faltantes) — pero el RT60 estimado ya
 * no emite veredicto ok/warn: `m.verdictoClase` es siempre 'dim', así que
 * el badge se pinta en gris (mismo tratamiento que "sin-datos" en el resto
 * del sitio), nunca con un color de severidad. */
export function pintarReverberacion(m: ModeloTarjetaReverberacion, dato: string): void {
  pintarVerdict('rt-verdict', m.verdictoClase === 'dim', m.verdictoClase, m.verdictoTexto);
  el('rt-dato').textContent = dato;
  el('rt-simple').textContent = m.simpleHtml;
  el('rt-text').innerHTML = m.textoHtml;
  el('rt-calc').innerHTML = m.calcHtml;
  el('rt-src').innerHTML = m.fuenteHtml;
}

/** '' cuando ningún componente quedó "sin-datos" (catálogo sin el dato que
 * la regla necesita) — oculta la nota entera en vez de una confirmación
 * vacía de que "todo tenía dato". Deliberadamente distinta de la tarjeta
 * de Reverberación (ver `pintarReverberacion`): esa siempre se muestra
 * como "todavía no medido"; esto es sólo huecos de catálogo, y sólo
 * aparece cuando hay al menos uno. */
export function pintarNotaSinDatos(html: string): void {
  const cont = el('nota-sindatos');
  if (!html) {
    cont.classList.add('hidden');
    cont.innerHTML = '';
    return;
  }
  cont.classList.remove('hidden');
  cont.innerHTML = html;
}

/** '' cuando no hay modos agrupados (construirCurvasModalesSvg ya lo
 * resuelve) — oculta el bloque en vez de dejar un contenedor vacío. */
export function pintarCurvasModales(svg: string, caption: string): void {
  const cont = el('mo-curvas');
  if (!svg) {
    cont.classList.add('hidden');
    cont.innerHTML = '';
    return;
  }
  cont.classList.remove('hidden');
  cont.innerHTML = svg + `<div class="src">${caption}</div>`;
}

/** Un grupo de "Tres estados" (Potencia / Acople eléctrico / Sala) —
 * `prefijo` es 'potencia'|'acople'|'sala', matching los ids de
 * index.html (`est-<prefijo>-nombre/estado/detalle`). */
function pintarEstadoGrupo(prefijo: string, g: ModeloEstadoGrupo): void {
  el(`est-${prefijo}`).className = 'estado-item est-' + g.clase;
  el(`est-${prefijo}-nombre`).textContent = g.nombre;
  const estadoEl = el(`est-${prefijo}-estado`);
  estadoEl.textContent = g.estadoTexto;
  estadoEl.className = 'est-estado est-' + g.clase;
  el(`est-${prefijo}-detalle`).textContent = g.detalleTexto;
}

/** Resumen de grupo en el summary de cada acordeón de evidencia
 * (`#grupo-<prefijo>-estado/-linea`) — misma `ModeloEstadoGrupo` que ya
 * pinta la grilla de "Tres estados" del veredicto (`pintarEstadoGrupo`),
 * sólo que acá encabeza la evidencia plegada de ese grupo en vez de la
 * tarjeta de veredicto: una sola fuente de verdad, pintada en dos
 * lugares. */
function pintarGrupoResumen(prefijo: string, g: ModeloEstadoGrupo): void {
  const estadoEl = el(`grupo-${prefijo}-estado`);
  estadoEl.textContent = g.estadoTexto;
  estadoEl.className = 'grupo-estado est-' + g.clase;
  el(`grupo-${prefijo}-linea`).textContent = g.detalleTexto;
}

/** "Veredicto" + "Tres estados" — la única evaluación de conjunto del
 * sitio (ver CLAUDE.md, "Veredicto y tres estados"); reemplazó por
 * completo a un puntaje 1-10 de una ronda anterior, ya retirado. */
export function pintarVeredicto(m: ModeloVeredicto): void {
  // classList y no className: el contenedor trae sus clases base en index.html
  // (la banda de Resultado no es una .card), aquí sólo cambia la de severidad.
  const card = el('veredicto-card');
  card.classList.remove('veredicto-ok', 'veredicto-warn', 'veredicto-alert');
  card.classList.add('veredicto-' + m.clase);
  el('vd-titulo').textContent = m.tituloHtml;
  el('vd-subtexto').textContent = m.subtextoHtml;
  pintarEstadoGrupo('potencia', m.potencia);
  pintarEstadoGrupo('acople', m.acopleElectrico);
  pintarEstadoGrupo('sala', m.sala);
  pintarGrupoResumen('potencia', m.potencia);
  pintarGrupoResumen('acople', m.acopleElectrico);
  pintarGrupoResumen('sala', m.sala);
}

/** Banda de Resultado: tabla Cadena / Espacio / Escucha / Confianza y las tres
 * cifras. Todo con textContent: los nombres de equipo pueden venir de una
 * búsqueda web, nunca se interpolan como HTML. */
export function pintarBandaResultado(m: ModeloBandaResultado): void {
  const dl = el('res-sum');
  dl.replaceChildren();
  for (const f of m.filas) {
    const dt = document.createElement('dt');
    dt.textContent = f.etiqueta;
    const dd = document.createElement('dd');
    dd.textContent = f.valor;
    dd.dataset.clave = f.clave;
    dl.append(dt, dd);
  }
  const cont = el('res-metricas');
  cont.replaceChildren();
  for (const x of m.metricas) {
    const caja = document.createElement('div');
    caja.className = 'res-metrica';
    const et = document.createElement('span');
    et.className = 'res-metrica-et';
    et.textContent = x.etiqueta;
    const valor = document.createElement('strong');
    valor.className = 'res-metrica-valor';
    valor.textContent = x.valor;
    const unidad = document.createElement('small');
    unidad.textContent = ' ' + x.unidad;
    valor.append(unidad);
    const texto = document.createElement('p');
    texto.textContent = x.texto;
    caja.append(et, valor, texto);
    if (x.rango) {
      const rango = document.createElement('p');
      rango.className = 'res-metrica-rango';
      rango.textContent = x.rango;
      caja.append(rango);
    }
    cont.append(caja);
  }
}

/** Gráfico "Tu sala en frecuencia" (Lectura general). El SVG lo arma
 * `graficoModos.ts` a partir de los modos que ya calculó el motor; sin modos
 * en el rango se oculta el gráfico en vez de dejar un recuadro vacío. */
export function pintarGraficoModos(svg: string): void {
  const cont = el('res-modos');
  cont.innerHTML = svg;
  cont.classList.toggle('hidden', svg === '');
}

/** Tabla "Datos y fuentes": un <tbody> por equipo (más uno para la sala). El
 * origen puede ser una URL hallada en la web — sólo textContent. `data-label`
 * repite el encabezado de cada columna para la vista apilada en móvil. */
export function pintarDatosYFuentes(grupos: GrupoDatosFuentes[], idioma: Idioma): void {
  const d = textosDe(idioma).resultado.datos;
  const tabla = el('res-tabla');
  tabla.querySelectorAll('tbody').forEach((b) => b.remove());
  const celda = (etiqueta: string, texto: string): HTMLTableCellElement => {
    const td = document.createElement('td');
    td.dataset.label = etiqueta;
    td.textContent = texto;
    return td;
  };
  for (const g of grupos) {
    const cuerpo = document.createElement('tbody');
    const cab = document.createElement('tr');
    cab.className = 'res-tabla-grupo';
    const th = document.createElement('th');
    th.colSpan = 4;
    th.scope = 'colgroup';
    th.textContent = g.titulo;
    cab.append(th);
    cuerpo.append(cab);
    for (const f of g.filas) {
      const tr = document.createElement('tr');
      const origen = celda(d.colOrigen, f.origen);
      if (f.nota) {
        const nota = document.createElement('span');
        nota.className = 'res-tabla-nota';
        nota.textContent = f.nota;
        origen.append(nota);
      }
      tr.append(celda(d.colDato, f.dato), celda(d.colValor, f.valor), origen, celda(d.colEstado, f.estado));
      cuerpo.append(tr);
    }
    if (g.nota) {
      const tr = document.createElement('tr');
      tr.className = 'res-tabla-aviso';
      const td = document.createElement('td');
      td.colSpan = 4;
      td.textContent = g.nota;
      tr.append(td);
      cuerpo.append(tr);
    }
    tabla.append(cuerpo);
  }
}

/** "Mis sistemas": una tarjeta por sistema guardado. Todo con textContent (el
 * nombre lo escribe el usuario). Sin sistemas se muestra el estado vacío. */
/** `con3d`: «Abrir» lleva a la sala 3D y se ofrece aparte la vista simple
 * (ADR-019); sin ella (página abierta como archivo), «Abrir» ya es la vista
 * simple y el segundo botón sobra. */
export function pintarSistemas(tarjetas: TarjetaSistema[], idioma: Idioma, con3d: boolean): void {
  const t = textosDe(idioma).sistemas;
  const lista = el('sis-lista');
  lista.replaceChildren();
  el('sis-vacio').classList.toggle('hidden', tarjetas.length > 0);
  for (const s of tarjetas) {
    const art = document.createElement('article');
    art.className = 'sis-tarjeta';
    const fecha = document.createElement('div');
    fecha.className = 'sis-fecha';
    fecha.textContent = s.fechaTexto;
    const nombre = document.createElement('h3');
    nombre.className = 'sis-nombre';
    nombre.textContent = s.nombre;
    const datos = document.createElement('p');
    datos.className = 'sis-datos';
    // El nombre sugerido al guardar ya es "parlante + amplificador": no se repite debajo.
    for (const linea of [s.equipos === s.nombre ? '' : s.equipos, s.sala, s.escucha]) {
      if (!linea) continue;
      const span = document.createElement('span');
      span.textContent = linea;
      datos.append(span);
    }
    const acciones = document.createElement('div');
    acciones.className = 'sis-acciones';
    const abrir = document.createElement('button');
    abrir.type = 'button';
    abrir.className = 'pc-enlace';
    abrir.dataset.sisAbrir = s.id;
    abrir.textContent = t.abrir;
    acciones.append(abrir);
    if (con3d) {
      const simple = document.createElement('button');
      simple.type = 'button';
      simple.className = 'pc-enlace';
      simple.dataset.sisSimple = s.id;
      simple.textContent = t.abrirSimple;
      acciones.append(simple);
    }
    const eliminar = document.createElement('button');
    eliminar.type = 'button';
    eliminar.className = 'pc-enlace pc-quitar';
    eliminar.dataset.sisEliminar = s.id;
    eliminar.textContent = t.eliminar;
    acciones.append(eliminar);
    art.append(fecha, nombre, datos, acciones);
    lista.append(art);
  }
}

/** "Qué conviene hacer" — máximo 3 recomendaciones, las de mayor
 * severidad primero (ver `modeloRecomendacionesTop`). */
export function pintarRecomendacionesTop(html: string): void {
  el('top-recomendaciones').innerHTML = html;
}

/** Pinta la vista previa interna "Documento" (#s-documento, sin botón
 * visible — ver CLAUDE.md). Se llama junto con pintarSnapshot para que
 * siempre muestre el análisis vigente, aunque la pantalla misma no tenga
 * ningún punto de entrada real todavía. */
export function pintarDocumento(m: ModeloDocumento, margenDbPotencia: number, idioma: Idioma): void {
  el('doc-fecha').textContent = m.fechaTexto;
  el('doc-equipos').innerHTML = m.equiposHtml;
  el('doc-r-wl').textContent = m.anchoLargoTexto;
  el('doc-r-h').textContent = m.altoTexto;
  el('doc-r-dist').textContent = m.distanciaTexto;
  el('doc-r-lvl').textContent = m.nivelTexto;
  el('doc-r-peak').textContent = m.picoTexto;
  el('doc-plano').innerHTML = m.planoHtml;
  const veredictoEl = el('doc-veredicto-titulo');
  veredictoEl.textContent = m.veredictoTituloHtml;
  veredictoEl.className = 'doc-veredicto-titulo doc-veredicto-' + m.veredictoClase;
  el('doc-secciones').innerHTML = m.seccionesHtml;
  el('doc-resumen').innerHTML = m.resumenHtml;

  // El medidor de potencia (medidor.ts) es DOM, no texto puro — se
  // reconstruye acá después de inyectar seccionesHtml (que ya trajo el
  // <div id="doc-pw-scale"> vacío), con prefijo 'doc-pw' para no chocar
  // con los ids del medidor de la tarjeta de potencia (prefijo 'pw').
  const escalaDoc = document.getElementById('doc-pw-scale');
  if (escalaDoc) {
    construirEscala(escalaDoc, 'doc-pw');
    actualizarMedidor(margenDbPotencia, idioma, 'doc-pw');
  }
}

/**
 * "The Match Recomendado" — sección de la portada. `null` cuando
 * `elegirMatchDelMes` no encontró ningún candidato contra el catálogo
 * vigente (caso límite, no esperado hoy): la sección se oculta entera,
 * mismo patrón que `pintarCarga`/`pintarGanancia` con "sin-datos", en vez
 * de mostrar una tarjeta vacía.
 *
 * El veredicto reusa exactamente las clases CSS ya existentes de la
 * tarjeta de veredicto de Resultado (`card veredicto-card veredicto-*`,
 * `vd-titulo`) — mismo color por clase, sin CSS nuevo para eso.
 */
export function pintarMatchDelMes(modelo: ModeloMatchDelMes | null): void {
  const contenedor = document.getElementById('splash-match-mes');
  if (!contenedor) return;
  if (!modelo) {
    contenedor.classList.add('hidden');
    contenedor.innerHTML = '';
    return;
  }
  contenedor.classList.remove('hidden');

  const itemsHtml = modelo.items
    .map(
      (item) =>
        `<div class="match-mes-item">` +
        `<div class="match-mes-icono">${item.iconoSvg}</div>` +
        `<div class="match-mes-cat">${item.categoriaLabel}</div>` +
        `<div class="match-mes-nombre">${item.nombre}</div>` +
        `<div class="chips">${item.chips.map((c) => `<span>${c}</span>`).join('')}</div>` +
        `</div>`
    )
    .join('');

  contenedor.innerHTML =
    `<div class="match-mes-head">` +
    `<span class="layer">${modelo.rotuloCriterio}</span>` +
    `<h2 class="match-mes-titulo">${modelo.tituloSeccion}</h2>` +
    `<p class="match-mes-intro">${modelo.introHtml} · ${modelo.mesEtiqueta}</p>` +
    `</div>` +
    // --mm-items: la grilla usa exactamente tantas columnas como piezas
    // trae el match (2 a 4) — con la grilla siempre a 4 columnas fijas,
    // un match sin streamer ni dac (el caso más común, sólo parlante +
    // amplificador) dejaba la mitad derecha de la caja vacía en vez de
    // repartir el ancho real entre las piezas que sí hay.
    `<div class="match-mes-grid" style="--mm-items:${modelo.items.length}">${itemsHtml}</div>` +
    `<div class="card veredicto-card veredicto-${modelo.veredictoClase} match-mes-veredicto">` +
    `<div class="vd-titulo">${modelo.veredictoTituloHtml}</div>` +
    `<div class="vd-subtexto">${modelo.veredictoSubtextoHtml}</div>` +
    `</div>` +
    `<div class="info-linkwrap"><span class="info-link">${modelo.verFicha}</span></div>`;
}
