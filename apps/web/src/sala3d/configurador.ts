/**
 * El configurador en 3D: `sala3d.html` sin consulta en la URL
 * (sala3d-especificacion.md, Etapa 1). El sistema se arma dentro de la sala:
 * cada equipo se busca en un solo campo, cae en su lugar y la frase del
 * resultado cambia en vivo. Sin botón «Listo»: el estado se guarda en el
 * navegador a cada cambio (`CLAVE_CONFIGURADOR`), así recargar conserva todo.
 *
 * Impuro (DOM, `localStorage`, `fetch` y la escena). Las decisiones viven en
 * lo puro: `estadoConfigurador.ts` (estado y guardado), `panelConfigurador.ts`
 * (HTML del panel), `vista/analisis.ts` (el mismo cálculo que la vista
 * simple) y `datos/busquedaEquipos.ts` (el buscador único). Importa `three`
 * por `iniciarSala3d.ts`: NUNCA desde `main.ts` (ADR-011).
 */
import type { Idioma } from '../idioma/idioma.ts';
import { textosDe, guardarIdioma, aplicarCromoEstatico } from '../idioma/idioma.ts';
import type { DisposicionSala, Punto } from '../../../../packages/engine/src/sala.ts';
import { evaluarAnguloEscucha, evaluarFiltroPeine } from '../../../../packages/engine/src/colocacion.ts';
import { peorSeveridad } from '../../../../packages/engine/src/tipos.ts';
import type { AmplificadorCat, FuenteCat, ParlanteCat } from '../../../../packages/data/src/tipos-catalogo.ts';
import { construirFuenteWeb } from '../../../../packages/buscador/src/buscador.ts';
import { registrarEquipo } from '../datos/registroEquipos.ts';
import type { EquipoCatalogo } from '../datos/buscadorLocal.ts';
import {
  pasoLocal,
  prepararBusquedaWeb,
  interpretarRespuestaWeb,
  combinarResultados,
  textoEstadoBusqueda,
  ESPERA_BUSQUEDA_WEB_MS,
  RUTA_BUSQUEDA_WEB,
} from '../datos/busquedaEquipos.ts';
import { elegirMatchDelMes } from '../datos/matchDelMes.ts';
import { num } from '../formato/numeros.ts';
import { analizarCompartido, construirSnapshot } from '../vista/analisis.ts';
import type { AnalisisCompartido, SnapshotAnalisis } from '../vista/analisis.ts';
import { modeloListaResultados, modeloBuscando, modeloEstadoBusqueda, modeloPanelManual } from '../vista/resultadosBusqueda.ts';
import type { EtiquetaResultado } from '../vista/resultadosBusqueda.ts';
import { cruceEjes, anguloHaciaAsientoGrados, lineasReflexion } from './geometriaSala3d.ts';
import type { CruceEjes, DisposicionVisualSala3d, LineaReflexion } from './geometriaSala3d.ts';
import { iniciarSala3d, soportaWebgl } from './iniciarSala3d.ts';
import type { CambioEquipos, ControladorSala3d, CotaEscena, ExtrasEscena, MuroTocado, ObjetivoArrastre, SlotEquipo } from './iniciarSala3d.ts';
import {
  CLAVE_CONFIGURADOR,
  OPCIONES,
  LIMITES,
  SUPERFICIES,
  leerConfigurador,
  serializarConfigurador,
  conCambios,
  simetrizar,
  requiereMoverLibre,
  salaDe,
  materialesDe,
  disposicionDe,
  siguienteTras,
  conMaterial,
  conCubierta,
  conElementoAgregado,
  conElementoMovido,
  conMedidaElemento,
  sinElemento,
  materialDe,
  materialEnTodosLosMuros,
  tratarSuperficie,
  ladoAbierto,
  sinPosiciones,
  conSubwoofers,
  subwoofersQueCambian,
} from './estadoConfigurador.ts';
import type { CampoSubwoofer, CategoriaEquipo, EstadoConfigurador, MuroSala, ObjetoMovible, SuperficieSala } from './estadoConfigurador.ts';
import { TIPOS_ELEMENTO } from './elementosMuro.ts';
import type { TipoElemento } from './elementosMuro.ts';
import {
  modeloChips,
  modeloSeccionEquipo,
  modeloSeccionSala,
  modeloSeccionSub,
  etiquetasAmplificador,
  fraseResultado,
  resolverEquipo,
  textoMedida,
  textoCruce,
  esSeccionEquipo,
  visualDelConfigurador,
} from './panelConfigurador.ts';
import type { CampoBotones, CampoDeslizador, Seccion } from './panelConfigurador.ts';
import { esMuro, modeloSeccionMuros, nombresElementos } from './panelMuros.ts';
import { modeloSeccionMedidas } from './panelMedidas.ts';
import { modeloSeccionSonido, reflexionesPorSuperficie, superficieInicial, fuentesDeGraves, gravesDe } from './panelSonido.ts';
import type { GravesPanel, VistaSonido } from './panelSonido.ts';
import { modeloSeccionNumeros } from './panelNumeros.ts';
import { EJES, cotasDe, leerMetros, posicionDeObjeto } from './medidas.ts';
import { moverSinAtravesar, aMedidaSinAtravesar, mobiliarioSinChoques } from './colisiones.ts';
import type { EjeMedida } from './medidas.ts';

/** Qué cae en la sala al elegir cada equipo. */
const SLOTS_DE: Record<CategoriaEquipo, readonly SlotEquipo[]> = {
  spk: ['parlanteIzq', 'parlanteDer'],
  amp: ['amplificador'],
  dac: ['dac'],
  streamer: ['streamer'],
};

/** Tocar un objeto en la sala abre su sección. */
const SECCION_DE_OBJETO: Record<ObjetivoArrastre, Seccion> = {
  parlanteIzq: 'spk',
  parlanteDer: 'spk',
  rack: 'amp',
  asiento: 'sala',
  mesa: 'sala',
  sub1: 'sub',
  sub2: 'sub',
};

/** Los botones de Mi sala (el material del piso pasó a Muros) y de Subwoofer. */
const CAMPOS_BOTONES: Record<CampoBotones, readonly string[]> = {
  abiertaHacia: OPCIONES.abiertaHacia,
  apoyoParlantes: OPCIONES.apoyoParlantes,
  formaParlante: OPCIONES.formaParlante,
  giroParlantes: OPCIONES.giroParlantes,
  asiento: OPCIONES.asiento,
  lvl: OPCIONES.lvl,
  genero: OPCIONES.genero,
  subwoofers: OPCIONES.subwoofers,
  tamanoSubwoofer: OPCIONES.tamanoSubwoofer,
  ubicacionSubwoofers: OPCIONES.ubicacionSubwoofers,
};

/** Los campos de Subwoofer: cambian lo que cae en la sala, como un equipo. */
const CAMPOS_SUBWOOFER: readonly string[] = ['subwoofers', 'tamanoSubwoofer', 'ubicacionSubwoofers'] satisfies readonly CampoSubwoofer[];

/** Lo que tiene cotas y fila en «Medidas» (si se dibuja). */
const OBJETOS_MEDIDAS: readonly ObjetoMovible[] = ['parlanteIzq', 'parlanteDer', 'asiento', 'rack', 'mesa', 'sub1', 'sub2'];

// «Cómo entran los equipos» (sala3d-especificacion.md).
const ESPERA_SIGUIENTE_MS = 1500;
const ESPERA_EJEMPLO_INICIO_MS = 300;
const ESPERA_EJEMPLO_PASO_MS = 650;

/** Cambia un equipo (o lo quita con `null`), con el tipo de cada campo. */
function conEquipo(base: EstadoConfigurador, k: CategoriaEquipo, id: string | null): EstadoConfigurador {
  switch (k) {
    case 'spk':
      return conCambios(base, { spk: id });
    case 'amp':
      return conCambios(base, { amp: id });
    case 'dac':
      return conCambios(base, { dac: id });
    case 'streamer':
      return conCambios(base, { streamer: id });
  }
}

function conMedida(base: EstadoConfigurador, campo: CampoDeslizador, valor: number): EstadoConfigurador {
  const cambios: Partial<Pick<EstadoConfigurador, CampoDeslizador>> = {};
  cambios[campo] = valor;
  return conCambios(base, cambios);
}

/** `valor` ya revisado contra `CAMPOS_BOTONES[campo]`. */
function conOpcion(base: EstadoConfigurador, campo: CampoBotones, valor: string): EstadoConfigurador {
  const cambios: Partial<Record<CampoBotones, string>> = {};
  cambios[campo] = valor;
  return conCambios(base, cambios as Partial<Pick<EstadoConfigurador, CampoBotones>>);
}

function leerGuardado(): string | null {
  try {
    return localStorage.getItem(CLAVE_CONFIGURADOR);
  } catch {
    return null;
  }
}

function porId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`sala3d.html: falta #${id}`);
  return el as T;
}

export function iniciarConfigurador(idiomaDeEntrada: Idioma): void {
  let idioma = idiomaDeEntrada;
  let t = textosDe(idioma);
  document.title = t.sala3d.titulo;

  const vista = porId('vista');
  const canvas = porId<HTMLCanvasElement>('sala3d-canvas');
  const etiquetaAngulo = porId('etiqueta-angulo');
  const frase = porId('frase');
  const fraseTitulo = porId('frase-titulo');
  const fraseSub = porId('frase-sub');
  const panel = porId('panel');
  const chips = porId('chips');
  const cuerpo = porId('cuerpo');
  const btnLibre = porId<HTMLButtonElement>('btn-libre');
  const btnEjemplo = porId<HTMLButtonElement>('btn-ejemplo');
  const btnMedidas = porId<HTMLButtonElement>('btn-medidas');
  const etiquetasCotas = porId('etiquetas-cotas');
  const btnModo = porId<HTMLButtonElement>('btn-modo');
  const btnCentrar = porId<HTMLButtonElement>('btn-centrar');
  const btnIdioma = porId<HTMLButtonElement>('otro-idioma');
  const sinWebgl = porId('sin-webgl');

  const movimientoReducido = window.matchMedia('(prefers-reduced-motion: reduce)');
  const punteroFino = window.matchMedia('(pointer: fine)');

  // Lo guardado antes de que los objetos dejaran de atravesarse puede traer
  // un mueble montado: se corre al abrir (ADR-018).
  let e: EstadoConfigurador = mobiliarioSinChoques(
    leerConfigurador(leerGuardado(), (k, id) => resolverEquipo(k, id) !== null),
    visualDe
  );
  let libre = requiereMoverLibre(e);
  let activa: Seccion = e.spk === null ? 'spk' : e.amp === null ? 'amp' : 'sala';
  let arrastrando = false;
  /** La superficie que muestran Muros y Ver el sonido (la misma en las dos). */
  let superficie: SuperficieSala = 'izquierdo';
  /** Cotas en la sala (botón «Medidas»): del objeto elegido o de todos. */
  let cotasVisibles = false;
  let cotasTodas = false;
  let elegido: ObjetoMovible = 'parlanteIzq';
  /** Ver el sonido: qué se muestra en la sala (los dos botones de la maqueta). */
  let vistaSonido: VistaSonido = { reflexiones: true, graves: false };
  /** El último mapa de graves: se rehace al cambiar la sala o lo que da el
   * grave, y no en cada cuadro de un arrastre (se rehace al soltar). */
  let gravesCache: { clave: string; g: GravesPanel } | null = null;
  /** El elemento de muro elegido (marco arena en la sala, fila marcada en
   * Muros): la tecla Supr o Borrar lo quita. */
  let elementoElegido: string | null = null;
  /** El último «agregar» que no tuvo lugar: el aviso sale en ese muro. */
  let noCabe: { muro: MuroSala; tipo: TipoElemento } | null = null;

  /** Cada cambio pasa por aquí antes de dibujarse: lo movido a mano que el
   * cambio dejó montado sobre otra cosa se corre al lugar libre más cercano. */
  function guardar(): void {
    e = mobiliarioSinChoques(e, visualDe);
    try {
      localStorage.setItem(CLAVE_CONFIGURADOR, serializarConfigurador(e));
    } catch {
      // Sin almacenamiento (modo privado): la sala sigue andando, sólo no se recuerda.
    }
  }

  // ---- equipos y análisis ----

  const spkDe = (): ParlanteCat | null => (e.spk ? resolverEquipo('spk', e.spk) : null);
  const ampDe = (): AmplificadorCat | null => (e.amp ? resolverEquipo('amp', e.amp) : null);
  const dacDe = (): FuenteCat | null => (e.dac ? resolverEquipo('dac', e.dac) : null);
  const streamerDe = (): FuenteCat | null => (e.streamer ? resolverEquipo('streamer', e.streamer) : null);
  const equipoDe = (k: CategoriaEquipo): ParlanteCat | AmplificadorCat | FuenteCat | null =>
    k === 'spk' ? spkDe() : k === 'amp' ? ampDe() : k === 'dac' ? dacDe() : streamerDe();

  // La parte del análisis que no depende de dónde están los parlantes se
  // recalcula sólo cuando cambia algo que la afecta (equipos, sala, materiales,
  // nivel o idioma), no en cada cuadro de un arrastre.
  let claveCompartido = '';
  let compartido: AnalisisCompartido | null = null;

  function analisisCompartido(): AnalisisCompartido | null {
    const spk = spkDe();
    const amp = ampDe();
    if (!spk || !amp) return null;
    const dac = dacDe();
    const streamer = streamerDe();
    const clave = JSON.stringify([idioma, spk.id, amp.id, dac?.id ?? '', streamer?.id ?? '', e.W, e.L, e.H, materialesDe(e), e.lvl]);
    if (clave !== claveCompartido || !compartido) {
      compartido = analizarCompartido({ spk, amp, dac, streamer, sala: salaDe(e), materiales: materialesDe(e), lvl: e.lvl }, idioma);
      claveCompartido = clave;
    }
    return compartido;
  }

  function snapshot(d: DisposicionSala): SnapshotAnalisis | null {
    const a = analisisCompartido();
    return a ? construirSnapshot(a, d, e.posiciones.asiento !== undefined, e.lvl, e.genero, idioma) : null;
  }

  /** El dibujo de un estado: el de la escena y el que miran los choques
   * (`colisiones.ts`, que lo pide para estados de prueba). Sólo lee `est`,
   * nunca el `e` del momento: por eso sirve también antes de que exista `e`. */
  function visualDe(est: EstadoConfigurador, d: DisposicionSala = disposicionDe(est)): DisposicionVisualSala3d {
    return visualDelConfigurador(est, d);
  }

  function visual(d: DisposicionSala): DisposicionVisualSala3d {
    return visualDe(e, d);
  }

  /** El cable de los parlantes toma el color del resultado: el peor entre
   * potencia y acople eléctrico del veredicto del motor. El triángulo, el de
   * la regla del ángulo de escucha, que sólo mira la geometría. Con «Ver el
   * sonido» abierto, los rebotes de la superficie elegida; con «Medidas»
   * encendido, las cotas. */
  function extrasDe(d: DisposicionSala, v: DisposicionVisualSala3d, s: SnapshotAnalisis | null): ExtrasEscena {
    const tonoTriangulo = evaluarAnguloEscucha(d).severidad;
    const base = { tonoTriangulo, reflexiones: reflexionesVisibles(d), cotas: cotasEscena(v), mapaGraves: mapaGravesVisible(d, v), elementoElegido };
    if (!s) return { tonoCable: null, ...base };
    const r = s.veredicto;
    return { tonoCable: r.acopleElectrico === 'sin-datos' ? r.potencia : peorSeveridad(r.potencia, r.acopleElectrico), ...base };
  }

  /** El mapa de graves del motor (`graves.ts`), desde el caché: mientras se
   * arrastra queda el último, y al soltar se rehace. */
  function gravesActual(d: DisposicionSala, v: DisposicionVisualSala3d): GravesPanel {
    const { fuentes } = fuentesDeGraves(d, v.subwoofers);
    const clave = JSON.stringify([e.W, e.L, e.H, materialesDe(e), fuentes, d.puntoDulce.x, d.puntoDulce.y]);
    if (gravesCache && (gravesCache.clave === clave || arrastrando)) return gravesCache.g;
    gravesCache = { clave, g: gravesDe(e, d, v.subwoofers) };
    return gravesCache.g;
  }

  /** El mapa en el piso, sólo con «Ver el sonido» abierto y «Graves» encendido. */
  function mapaGravesVisible(d: DisposicionSala, v: DisposicionVisualSala3d): ExtrasEscena['mapaGraves'] {
    if (activa !== 'sonido' || !vistaSonido.graves) return null;
    const { mapa } = gravesActual(d, v);
    if (!mapa.nivelesDb) return null;
    const sala = salaDe(e);
    return { anchoM: sala.anchoM, largoM: sala.largoM, puntosX: mapa.puntosX, puntosY: mapa.puntosY, nivelesDb: mapa.nivelesDb };
  }

  /** Los rebotes de la superficie elegida (los dos canales), sólo mientras
   * «Ver el sonido» está abierto con «Reflexiones» encendido: las líneas son
   * de esa sección. */
  function reflexionesVisibles(d: DisposicionSala): LineaReflexion[] {
    if (activa !== 'sonido' || !vistaSonido.reflexiones) return [];
    const filtro = evaluarFiltroPeine(d, materialesDe(e));
    const grupo = reflexionesPorSuperficie(filtro).find((g) => g.superficie === superficie);
    if (!grupo) return [];
    const lineas = lineasReflexion(d, filtro, e.H);
    return grupo.indices.map((i) => lineas[i]!);
  }

  function cotasEscena(v: DisposicionVisualSala3d): CotaEscena[] {
    if (!cotasVisibles) return [];
    const objetos = cotasTodas ? OBJETOS_MEDIDAS : [posicionDeObjeto(v, elegido) ? elegido : 'parlanteIzq'];
    return cotasDe(v, objetos).map((c) => ({ a: c.a, b: c.b, texto: `${num(c.valorM, 2, idioma)} m` }));
  }

  /** Dónde se cruzan los ejes de los parlantes (Mi sala), con el giro que se
   * dibuja. */
  function cruceDe(v: DisposicionVisualSala3d): CruceEjes {
    return cruceEjes(v.parlanteIzq.posicion, v.parlanteDer.posicion, v.asiento.posicion, v.giro.izqRad, v.giro.derRad);
  }

  let fraseActual = '';
  function pintarFrase(s: SnapshotAnalisis | null): void {
    const f = fraseResultado({ spk: e.spk !== null, amp: e.amp !== null }, s?.veredicto ?? null, idioma);
    const clave = `${f.titulo}|${f.subtitulo}|${f.tono ?? ''}`;
    // Sólo cuando cambia: la región se anuncia a los lectores de pantalla.
    if (clave === fraseActual) return;
    fraseActual = clave;
    fraseTitulo.textContent = f.titulo;
    fraseSub.textContent = f.subtitulo;
    frase.dataset.tono = f.tono ?? '';
  }

  function textoAngulo(d: DisposicionSala): string {
    return t.sala3d.etiquetaAngulo({ grados: num(d.anguloEscuchaGrados, 0, idioma) });
  }

  // ---- la sala 3D ----

  let controlador: ControladorSala3d | null = null;

  function refrescar(cambio?: CambioEquipos): void {
    const d = disposicionDe(e);
    const s = snapshot(d);
    const v = visual(d);
    controlador?.actualizar(v, extrasDe(d, v, s), cambio);
    controlador?.ponerEtiquetaAngulo(textoAngulo(d));
    pintarFrase(s);
    programarPanelVivo();
  }

  /** Mientras se arrastra: sólo posiciones (barato) y la frase en vivo. */
  function moverEnVivo(): void {
    const d = disposicionDe(e);
    const s = snapshot(d);
    const v = visual(d);
    controlador?.moverEnVivo(v, extrasDe(d, v, s));
    controlador?.ponerEtiquetaAngulo(textoAngulo(d));
    pintarFrase(s);
    programarPanelVivo();
  }

  /** Sólo las líneas de la sala (rebotes y cotas), sin reconstruir nada:
   * cambió la superficie elegida, la sección o las cotas. */
  function refrescarLineas(): void {
    const d = disposicionDe(e);
    const v = visual(d);
    controlador?.moverEnVivo(v, extrasDe(d, v, snapshot(d)));
  }

  // Lo que el panel muestra de la disposición sigue a la sala: en Mi sala,
  // sólo el cruce de los ejes (repintar cortaría un deslizador en uso); en
  // Medidas, Ver el sonido y Los números, la sección, una vez por cuadro.
  let panelPendiente = false;
  function programarPanelVivo(): void {
    if (panelPendiente) return;
    panelPendiente = true;
    requestAnimationFrame(() => {
      panelPendiente = false;
      if (activa === 'sala') {
        const p = document.getElementById('cruce-ejes');
        if (p) p.textContent = textoCruce(cruceDe(visual(disposicionDe(e))), idioma);
      } else if (activa === 'medidas' || activa === 'sonido' || activa === 'numeros' || activa === 'muros') {
        // En Muros, la tabla de elementos sigue al arrastre de uno de ellos.
        repintarConservando();
      }
    });
  }

  /** Repinta la sección sin perder el foco, el desplazamiento ni los
   * detalles abiertos de Los números. Sin `forzar`, una medida a medio
   * escribir no se pisa. */
  function repintarConservando(forzar = false): void {
    const foco = document.activeElement as HTMLElement | null;
    const enCuerpo = !!foco && cuerpo.contains(foco);
    if (!forzar && foco instanceof HTMLInputElement && (foco.dataset.objeto || foco.dataset.el) && enCuerpo) return;
    // El foco vuelve al mismo control: por su id o, si no tiene (los botones
    // de opción), por sus `data-*`.
    const selectorFoco = enCuerpo ? selectorDe(foco!) : '';
    const abiertos = [...cuerpo.querySelectorAll('details')].map((x) => x.open);
    const desplazamiento = cuerpo.scrollTop;
    pintarCuerpo();
    cuerpo.querySelectorAll('details').forEach((x, i) => (x.open = abiertos[i] ?? false));
    cuerpo.scrollTop = desplazamiento;
    if (selectorFoco) cuerpo.querySelector<HTMLElement>(selectorFoco)?.focus({ preventScroll: true });
  }

  function selectorDe(el: HTMLElement): string {
    if (el.id) return `#${CSS.escape(el.id)}`;
    const datos = Object.entries(el.dataset).map(([k, v]) => `[data-${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}="${CSS.escape(v ?? '')}"]`);
    return datos.length > 0 ? `${el.tagName.toLowerCase()}${datos.join('')}` : '';
  }

  let reconstruccionPendiente = false;
  /** Un deslizador dispara muchos `input` por segundo: una reconstrucción por cuadro. */
  function programarReconstruccion(): void {
    if (reconstruccionPendiente) return;
    reconstruccionPendiente = true;
    requestAnimationFrame(() => {
      reconstruccionPendiente = false;
      refrescar();
    });
  }

  // ---- después de elegir: volver a la vista general y abrir lo que falta ----

  let temporizadorSiguiente: ReturnType<typeof setTimeout> | null = null;
  /** La cámara sigue acercada al equipo recién elegido. */
  let enfoqueVigente = false;
  /** Nadie tocó el panel desde la elección: se puede abrir la sección siguiente. */
  let autoSiguiente = false;

  /** `siguiente` en `null`: sólo vuelve la cámara (el subwoofer, cuyo tamaño
   * y ubicación se eligen en la misma sección). */
  function programarSiguiente(k: Seccion, siguiente: Seccion | null): void {
    if (temporizadorSiguiente) clearTimeout(temporizadorSiguiente);
    enfoqueVigente = true;
    autoSiguiente = true;
    temporizadorSiguiente = setTimeout(
      () => {
        temporizadorSiguiente = null;
        if (enfoqueVigente) controlador?.volverAVistaGeneral();
        enfoqueVigente = false;
        if (siguiente && autoSiguiente && activa === k) abrir(siguiente, true);
      },
      movimientoReducido.matches ? 0 : ESPERA_SIGUIENTE_MS
    );
  }

  // ---- «Ejemplo»: el sistema del mes del sitio, equipo por equipo ----

  let ejemplo: { restantes: Array<[CategoriaEquipo, string]>; temporizadores: ReturnType<typeof setTimeout>[] } | null = null;

  function terminarEjemplo(): void {
    if (!ejemplo) return;
    for (const x of ejemplo.temporizadores) clearTimeout(x);
    const restantes = ejemplo.restantes;
    ejemplo = null;
    if (restantes.length === 0) return;
    for (const [k, id] of restantes) e = conEquipo(e, k, id);
    guardar();
    refrescar();
    pintarChips();
  }

  function iniciarEjemplo(): void {
    // Equipos reales del catálogo que el propio motor eligió este mes
    // (datos/matchDelMes.ts), igual que «Probar un ejemplo» de la portada.
    const m = elegirMatchDelMes(new Date());
    if (!m) return;
    terminarEjemplo();
    cancelarBusquedaWeb();
    if (temporizadorSiguiente) clearTimeout(temporizadorSiguiente);
    controlador?.terminarAnimaciones();
    const pasos: Array<[CategoriaEquipo, string | null]> = [
      ['spk', m.parlanteId],
      ['amp', m.amplificadorId],
      ['dac', m.dacId],
      ['streamer', m.streamerId],
    ];
    const conEquipoDelMes = pasos.filter((p): p is [CategoriaEquipo, string] => p[1] !== null);
    // Como en la maqueta: la sala se vacía, la cámara a la vista general y los
    // equipos entran uno tras otro.
    e = conCambios(e, { spk: null, amp: null, dac: null, streamer: null });
    if (movimientoReducido.matches) for (const [k, id] of conEquipoDelMes) e = conEquipo(e, k, id);
    guardar();
    refrescar();
    controlador?.volverAVistaGeneral();
    abrir('sala');
    if (movimientoReducido.matches) return;
    const actual = { restantes: [...conEquipoDelMes], temporizadores: [] as ReturnType<typeof setTimeout>[] };
    ejemplo = actual;
    conEquipoDelMes.forEach(([k, id], i) => {
      actual.temporizadores.push(
        setTimeout(() => {
          if (ejemplo !== actual) return;
          actual.restantes = actual.restantes.filter(([x]) => x !== k);
          if (actual.restantes.length === 0) ejemplo = null;
          e = conEquipo(e, k, id);
          guardar();
          refrescar({ entran: SLOTS_DE[k], salen: [], enfocar: null });
          pintarChips();
        }, ESPERA_EJEMPLO_INICIO_MS + i * ESPERA_EJEMPLO_PASO_MS)
      );
    });
  }

  /** Cualquier toque termina lo que se está animando en su posición final:
   * la animación nunca bloquea. */
  function interrumpir(): void {
    terminarEjemplo();
    enfoqueVigente = false;
    controlador?.terminarAnimaciones();
  }

  // ---- panel ----

  function pintarChips(): void {
    chips.innerHTML = modeloChips(e, activa, idioma);
  }

  function pintarCuerpo(): void {
    if (esSeccionEquipo(activa)) {
      cuerpo.innerHTML = modeloSeccionEquipo(activa, equipoDe(activa), idioma);
      void buscar(activa, false);
      return;
    }
    const d = disposicionDe(e);
    const v = visual(d);
    switch (activa) {
      case 'sub':
        cuerpo.innerHTML = modeloSeccionSub(e, idioma);
        return;
      case 'sala':
        cuerpo.innerHTML = modeloSeccionSala(e, libre, idioma, cruceDe(v), spkDe());
        return;
      case 'muros':
        cuerpo.innerHTML = modeloSeccionMuros(e, superficie, idioma, { elementoElegido, noCabe });
        return;
      case 'medidas':
        // El objeto elegido puede haber dejado de dibujarse (el rack con los
        // parlantes sobre el mueble, el comedor con la sala cerrada).
        if (!posicionDeObjeto(v, elegido)) elegido = 'parlanteIzq';
        cuerpo.innerHTML = modeloSeccionMedidas(v, d, libre, elegido, cotasTodas, idioma);
        return;
      case 'sonido':
        cuerpo.innerHTML = modeloSeccionSonido(e, d, evaluarFiltroPeine(d, materialesDe(e)), superficie, idioma, vistaSonido, vistaSonido.graves ? gravesActual(d, v) : null);
        return;
      case 'numeros':
        cuerpo.innerHTML = modeloSeccionNumeros({ sala: salaDe(e), d, materiales: materialesDe(e), lvl: e.lvl, a: analisisCompartido(), s: snapshot(d) }, idioma);
        return;
    }
  }

  function abrir(s: Seccion, enfocarBuscador = false): void {
    // Ver el sonido abre en un rebote fuerte, si hay; Medidas enciende las cotas.
    if (s === 'sonido' && activa !== 'sonido') superficie = superficieInicial(evaluarFiltroPeine(disposicionDe(e), materialesDe(e)), superficie);
    if (s === 'medidas') cotasVisibles = true;
    // El elemento elegido es cosa de Muros: fuera de ahí, ninguno.
    if (s !== 'muros') elementoElegido = null;
    noCabe = null;
    activa = s;
    cancelarBusquedaWeb();
    pintarChips();
    pintarCuerpo();
    cuerpo.scrollTop = 0;
    chips.querySelector<HTMLElement>('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    pintarBotones();
    refrescarLineas();
    if ((s === 'muros' || s === 'sonido') && esMuro(superficie)) controlador?.mostrarMuro(superficie);
    // El teclado de un teléfono taparía la sala: el foco al buscador, sólo con mouse.
    if (enfocarBuscador && punteroFino.matches) document.getElementById('q')?.focus({ preventScroll: true });
  }

  function elegir(k: CategoriaEquipo, id: string): void {
    if (!resolverEquipo(k, id)) return;
    cancelarBusquedaWeb();
    terminarEjemplo();
    controlador?.terminarAnimaciones();
    const antes = e[k];
    e = conEquipo(e, k, id);
    guardar();
    const slots = SLOTS_DE[k];
    refrescar(antes === id ? undefined : { entran: slots, salen: antes ? slots : [], enfocar: slots[0] ?? null });
    if (activa === k) {
      pintarChips();
      pintarCuerpo();
    } else abrir(k);
    programarSiguiente(k, siguienteTras(e, k) ?? 'sala');
  }

  /** Cuántos subwoofers, de qué tamaño o dónde van: entran (o salen) con la
   * misma secuencia que un equipo; elegir la ubicación sólo los cambia de
   * lugar. */
  function cambiarSubwoofers(campo: CampoSubwoofer, valor: string): void {
    terminarEjemplo();
    controlador?.terminarAnimaciones();
    const antes = e;
    e = conSubwoofers(e, campo, valor);
    if (e !== antes) {
      guardar();
      const { entran, salen } = subwoofersQueCambian(antes, e);
      refrescar(entran.length > 0 || salen.length > 0 ? { entran, salen, enfocar: entran[0] ?? null } : undefined);
      if (entran.length > 0) programarSiguiente('sub', null);
    }
    pintarChips();
    pintarCuerpo();
    enfocar(`button[data-campo="${campo}"][data-valor="${valor}"]`);
  }

  function quitar(k: CategoriaEquipo): void {
    terminarEjemplo();
    controlador?.terminarAnimaciones();
    if (e[k] === null) return;
    e = conEquipo(e, k, null);
    guardar();
    refrescar({ entran: [], salen: SLOTS_DE[k], enfocar: null });
    pintarChips();
    pintarCuerpo();
    // El botón «Quitar» desaparece: el foco pasa al buscador de la misma sección.
    document.getElementById('q')?.focus({ preventScroll: true });
  }

  // ---- buscador único (misma lógica que la vista simple) ----

  let temporizadorWeb: ReturnType<typeof setTimeout> | null = null;
  /** Evita dos búsquedas web idénticas en vuelo (costo real). */
  let busquedaEnCurso: string | null = null;
  let manualPendiente: { k: CategoriaEquipo; marca: string; modelo: string } | null = null;

  function cancelarBusquedaWeb(): void {
    if (temporizadorWeb) clearTimeout(temporizadorWeb);
    temporizadorWeb = null;
  }

  function etiquetasDe(k: CategoriaEquipo): ((eq: EquipoCatalogo) => readonly EtiquetaResultado[]) | undefined {
    if (k !== 'amp') return undefined;
    const spk = spkDe();
    const d = disposicionDe(e);
    const sala = salaDe(e);
    return (eq) => etiquetasAmplificador(spk, eq as AmplificadorCat, d, sala, e.lvl, idioma);
  }

  function lista(k: CategoriaEquipo, equipos: readonly EquipoCatalogo[], relevancia: boolean, noEsta = false): string {
    return modeloListaResultados(equipos, k, idioma, relevancia, noEsta, etiquetasDe(k));
  }

  function pintarResultados(k: CategoriaEquipo, html: string): void {
    const res = document.getElementById('res');
    if (!res || activa !== k) return;
    const nota = k === 'amp' && e.spk === null ? `<p class="note">${t.sala3d.ampSinParlantes}</p>` : '';
    res.innerHTML = nota + html;
  }

  function pintarManual(k: CategoriaEquipo, textoEstado: string, marca: string, modelo: string, locales: readonly EquipoCatalogo[]): void {
    manualPendiente = { k, marca, modelo };
    pintarResultados(k, lista(k, locales, true) + modeloEstadoBusqueda(textoEstado) + modeloPanelManual(k, idioma, false));
  }

  function textoBuscado(): string {
    return (document.getElementById('q') as HTMLInputElement | null)?.value.trim() ?? '';
  }

  async function buscar(k: CategoriaEquipo, forzarWeb: boolean): Promise<void> {
    const texto = textoBuscado();
    const paso = pasoLocal(k, texto);
    const locales = paso.explorando ? [] : paso.resultados;
    if (!forzarWeb) {
      if (!paso.buscarEnInternet) {
        pintarResultados(k, lista(k, paso.resultados, !paso.explorando, !paso.explorando));
        return;
      }
      // El catálogo no tiene lo tipeado: la búsqueda en internet sigue sola
      // a los 600 ms sin tecleo, sin elegir nada.
      pintarResultados(k, lista(k, locales, true) + modeloBuscando(idioma));
      temporizadorWeb = setTimeout(() => {
        temporizadorWeb = null;
        void buscar(k, true);
      }, ESPERA_BUSQUEDA_WEB_MS);
      return;
    }
    const prep = prepararBusquedaWeb(k, texto, location.protocol);
    if (prep.tipo === 'manual') {
      pintarManual(k, textoEstadoBusqueda(prep.motivo, idioma), prep.marca, prep.modelo, locales);
      return;
    }
    const clave = `${k}|${texto}`;
    if (busquedaEnCurso === clave) return;
    pintarResultados(k, lista(k, locales, true) + modeloBuscando(idioma));
    busquedaEnCurso = clave;
    const vigente = (): boolean => activa === k && textoBuscado() === texto;
    try {
      const res = await fetch(RUTA_BUSQUEDA_WEB, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(prep.cuerpo) });
      const datos: unknown = await res.json().catch(() => null); // un 404 viene sin cuerpo
      const respuesta = interpretarRespuestaWeb(datos, res.status);
      if (!vigente()) return;
      if (respuesta.tipo === 'encontrado') {
        registrarEquipo(respuesta.equipo);
        // Lista vacía: lo hallado se elige solo. Con sugerencias del catálogo
        // a la vista, entra primero en la lista y la persona elige.
        if (locales.length === 0) elegir(k, respuesta.equipo.id);
        else pintarResultados(k, lista(k, combinarResultados<EquipoCatalogo>(respuesta.equipo, locales), true));
      } else {
        pintarManual(k, textoEstadoBusqueda(respuesta.motivo, idioma), prep.marca, prep.modelo, locales);
      }
    } catch {
      if (vigente()) pintarManual(k, textoEstadoBusqueda('error', idioma), prep.marca, prep.modelo, locales);
    } finally {
      if (busquedaEnCurso === clave) busquedaEnCurso = null;
    }
  }

  // ---- eventos del panel (delegados: el contenido se repinta) ----

  chips.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-seccion]');
    const s = b?.dataset.seccion as Seccion | undefined;
    if (s) abrir(s, true);
  });

  cuerpo.addEventListener('input', (ev) => {
    const el = ev.target as HTMLInputElement;
    const seccion = activa;
    if (el.id === 'q' && esSeccionEquipo(seccion)) {
      cancelarBusquedaWeb(); // sigue escribiendo: la espera vuelve a empezar
      void buscar(seccion, false);
      return;
    }
    const campo = el.dataset.campo as CampoDeslizador | undefined;
    if (el.type !== 'range' || !campo || !(campo in LIMITES)) return;
    const valor = Number(el.value);
    if (!Number.isFinite(valor)) return;
    // Achicar la sala (o mover el giro) puede dejar un mueble movido encima
    // de otra cosa: se corre ya, no recién al soltar el deslizador.
    e = mobiliarioSinChoques(conMedida(e, campo, valor), visualDe);
    const salida = document.getElementById(`o-${campo}`);
    if (salida) salida.textContent = textoMedida(campo, valor, idioma);
    programarReconstruccion();
  });

  /** Escribir una medida en la tabla mueve el objeto (mismo recorte y misma
   * simetría que arrastrarlo): a lo escrito si ahí está libre; si no, al punto
   * libre más cercano camino de vuelta (ADR-018). Un valor que no es una
   * medida vuelve al de antes. */
  function aplicarMedida(input: HTMLInputElement): void {
    const objeto = input.dataset.objeto as ObjetoMovible | undefined;
    const eje = input.dataset.eje as EjeMedida | undefined;
    if (!objeto || !eje || !OBJETOS_MEDIDAS.includes(objeto) || !EJES.includes(eje)) return;
    const valor = leerMetros(input.value);
    elegido = objeto;
    if (valor !== null) {
      const nuevo = aMedidaSinAtravesar(e, objeto, eje, valor, libre, visualDe);
      if (nuevo !== e) {
        e = nuevo;
        guardar();
        refrescar();
      }
    }
    refrescarLineas();
    repintarConservando(true);
  }

  /** Escribir la distancia o la altura de un elemento del muro (Muros): va
   * al lugar libre más cercano a lo escrito; un valor que no es una medida
   * vuelve al de antes. */
  function aplicarMedidaElemento(input: HTMLInputElement): void {
    const id = input.dataset.el;
    const eje = input.dataset.elEje;
    if (!id || (eje !== 'desde' && eje !== 'altura')) return;
    const valor = leerMetros(input.value);
    elementoElegido = id;
    if (valor !== null) {
      const nuevo = conMedidaElemento(e, id, eje, valor);
      if (nuevo !== e) {
        e = nuevo;
        guardar();
        refrescar();
      }
    }
    refrescarLineas();
    repintarConservando(true);
  }

  cuerpo.addEventListener('change', (ev) => {
    const el = ev.target as HTMLInputElement;
    if (el.type === 'range') guardar();
    else if (el.dataset.objeto) aplicarMedida(el);
    else if (el.dataset.el) aplicarMedidaElemento(el);
  });

  cuerpo.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter') return;
    const el = ev.target as HTMLInputElement;
    if (el.dataset.objeto) {
      ev.preventDefault();
      aplicarMedida(el);
      return;
    }
    if (el.dataset.el) {
      ev.preventDefault();
      aplicarMedidaElemento(el);
      return;
    }
    const seccion = activa;
    if (el.id !== 'q' || !esSeccionEquipo(seccion)) return;
    ev.preventDefault();
    cancelarBusquedaWeb();
    void buscar(seccion, true);
  });

  /** Tras repintar la sección, el foco vuelve al botón que se tocó. */
  function enfocar(selector: string): void {
    cuerpo.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
  }

  /** Lleva `el` arriba del panel desplazando sólo el panel: en el teléfono la
   * página no se mueve y la sala sigue a la vista. */
  function desplazarPanelA(el: HTMLElement): void {
    const top = cuerpo.scrollTop + el.getBoundingClientRect().top - cuerpo.getBoundingClientRect().top - 8;
    cuerpo.scrollTo({ top: Math.max(0, top), behavior: movimientoReducido.matches ? 'auto' : 'smooth' });
  }

  /** Un cambio de material, de lo que hay en un muro o de la alfombra: la sala
   * se reconstruye y el panel se repinta con el foco en el mismo botón. */
  function aplicarSala(nuevo: EstadoConfigurador, selector: string): void {
    if (nuevo !== e) {
      e = nuevo;
      guardar();
      refrescar();
    }
    pintarCuerpo();
    enfocar(selector);
  }

  // Lo que no se ve pero se anuncia (un elemento quitado): región aparte de
  // la frase del resultado, que tiene su propio aviso.
  const anuncio = document.createElement('p');
  anuncio.className = 'oculto';
  anuncio.setAttribute('role', 'status');
  panel.append(anuncio);

  /** Quita un elemento de su muro (botón «Quitar» o tecla Supr / Borrar) y lo
   * anuncia. Desde el panel, el foco pasa al siguiente «Quitar» o, si no
   * queda ninguno, al primer «Agregar». */
  function quitarElementoDelMuro(id: string, desdePanel: boolean): void {
    const el = e.elementos.find((x) => x.id === id);
    if (!el) return;
    const nombre = nombresElementos(e, el.muro, idioma).get(id) ?? t.sala3d.tiposElemento[el.tipo];
    if (elementoElegido === id) elementoElegido = null;
    noCabe = null;
    e = sinElemento(e, id);
    guardar();
    refrescar();
    if (activa === 'muros') pintarCuerpo();
    if (desdePanel) (cuerpo.querySelector<HTMLElement>('[data-quitar-elemento]') ?? cuerpo.querySelector<HTMLElement>('[data-agregar]'))?.focus({ preventScroll: true });
    // Vaciar y volver a escribir: dos «Ventana» seguidas también se anuncian.
    const texto = t.sala3d.quitado({ objeto: nombre });
    anuncio.textContent = '';
    requestAnimationFrame(() => (anuncio.textContent = texto));
  }

  // Supr o Borrar quita el elemento elegido; Esc lo suelta. No mientras se
  // escribe en un campo, ni con Ctrl, Alt o Cmd (atajos del navegador).
  document.addEventListener('keydown', (ev) => {
    if (!elementoElegido || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.key !== 'Delete' && ev.key !== 'Backspace' && ev.key !== 'Escape') return;
    const destino = ev.target as HTMLElement | null;
    if (destino && (destino.isContentEditable || destino.closest('input, textarea, select'))) return;
    ev.preventDefault();
    if (ev.key === 'Escape') {
      elementoElegido = null;
      if (activa === 'muros') repintarConservando(true);
      refrescarLineas();
      return;
    }
    quitarElementoDelMuro(elementoElegido, false);
  });

  /** Los botones de Muros, Medidas, Ver el sonido y Mi sala. */
  function clicEnSeccion(b: HTMLButtonElement): void {
    const ds = b.dataset;
    if (ds.tog !== undefined) {
      // Ver el sonido: Reflexiones y Graves se encienden por separado.
      if (ds.tog === 'reflexiones') vistaSonido = { ...vistaSonido, reflexiones: !vistaSonido.reflexiones };
      else if (ds.tog === 'graves') vistaSonido = { ...vistaSonido, graves: !vistaSonido.graves };
      else return;
      pintarCuerpo();
      enfocar(`[data-tog="${ds.tog}"]`);
      refrescarLineas();
      return;
    }
    if (ds.superficie !== undefined) {
      const s = ds.superficie as SuperficieSala;
      if (!SUPERFICIES.includes(s)) return;
      if (s !== superficie) {
        elementoElegido = null;
        noCabe = null;
      }
      superficie = s;
      pintarCuerpo();
      enfocar(`[data-superficie="${s}"]`);
      refrescarLineas();
      // Un muro oculto (el que queda entre la cámara y la sala) no se vería: la cámara pasa al otro lado.
      if (esMuro(s)) controlador?.mostrarMuro(s);
      return;
    }
    if (ds.material !== undefined) {
      aplicarSala(conMaterial(e, superficie, ds.material), `[data-material="${ds.material}"]`);
      return;
    }
    if (ds.cubierta !== undefined) {
      if (esMuro(superficie)) aplicarSala(conCubierta(e, superficie, ds.cubierta), `[data-cubierta="${ds.cubierta}"]`);
      return;
    }
    if (ds.agregar !== undefined) {
      const tipo = ds.agregar as TipoElemento;
      if (!esMuro(superficie) || !TIPOS_ELEMENTO.includes(tipo)) return;
      const r = conElementoAgregado(e, superficie, tipo);
      // Sin lugar libre no se agrega nada: el aviso sale en el panel.
      noCabe = r ? null : { muro: superficie, tipo };
      if (r) elementoElegido = r.id;
      aplicarSala(r ? r.e : e, `[data-agregar="${tipo}"]`);
      return;
    }
    if (ds.elegirElemento !== undefined) {
      // Como en la sala (y en un programa de dibujo): tocar elige, nunca
      // suelta. Escribir una medida ya lo elige; si el clic lo soltara, el
      // Supr siguiente no borraría nada. Sueltan Esc, otro muro o la sala.
      const id = ds.elegirElemento;
      elementoElegido = id;
      pintarCuerpo();
      enfocar(`[data-elegir-elemento="${id}"]`);
      refrescarLineas();
      return;
    }
    if (ds.quitarElemento !== undefined) {
      quitarElementoDelMuro(ds.quitarElemento, true);
      return;
    }
    if (ds.alfombra !== undefined) {
      aplicarSala(conCambios(e, { alfombra: ds.alfombra === 'si' }), `[data-alfombra="${ds.alfombra}"]`);
      return;
    }
    if (ds.tratar !== undefined) {
      const s = ds.tratar as SuperficieSala;
      if (!SUPERFICIES.includes(s)) return;
      // El botón desaparece al tratar: el foco pasa al chip de esa superficie.
      aplicarSala(tratarSuperficie(e, s), `[data-superficie="${s}"]`);
      return;
    }
    if (ds.cotas !== undefined) {
      cotasTodas = ds.cotas === 'todas';
      cotasVisibles = true;
      pintarCuerpo();
      enfocar(`[data-cotas="${ds.cotas}"]`);
      pintarBotones();
      refrescarLineas();
      return;
    }
    if (ds.elegir !== undefined) {
      const objeto = ds.elegir as ObjetoMovible;
      if (!OBJETOS_MEDIDAS.includes(objeto)) return;
      elegido = objeto;
      cotasVisibles = true;
      pintarCuerpo();
      enfocar(`[data-elegir="${objeto}"]`);
      pintarBotones();
      refrescarLineas();
      return;
    }
    if (ds.accion !== undefined) {
      switch (ds.accion) {
        case 'usarVidrio':
          if (esMuro(superficie)) aplicarSala(conMaterial(e, superficie, 'vidrio'), `[data-material="vidrio"]`);
          return;
        case 'usarAbertura': {
          const lado = ladoAbierto(e);
          if (lado) aplicarSala(conMaterial(e, lado, 'vacio'), `[data-superficie="${superficie}"]`);
          return;
        }
        case 'materialEnTodos':
          if (esMuro(superficie)) aplicarSala(materialEnTodosLosMuros(e, materialDe(e, superficie)), '[data-accion="materialEnTodos"]');
          return;
        case 'ubicarTodo':
          // Vuelve a la disposición del motor, con los parlantes en simetría.
          libre = false;
          pintarBotones();
          aplicarSala(sinPosiciones(e), '[data-campo="abiertaHacia"][aria-pressed="true"]');
          return;
      }
      return;
    }
    const campo = ds.campo as CampoBotones | undefined;
    const valor = ds.valor;
    if (!campo || !valor || !(campo in CAMPOS_BOTONES) || !CAMPOS_BOTONES[campo].includes(valor)) return;
    if (CAMPOS_SUBWOOFER.includes(campo)) {
      cambiarSubwoofers(campo as CampoSubwoofer, valor);
      return;
    }
    let nuevo = conOpcion(e, campo, valor);
    if (campo === 'giroParlantes' && valor === 'fijo' && e.giroParlantes !== 'fijo') {
      // Al fijar el ángulo, los parlantes no saltan: parte del que tenían
      // mirando al asiento.
      const v = visual(disposicionDe(e));
      const grados = Math.round(anguloHaciaAsientoGrados(v.parlanteIzq.posicion, v.parlanteDer.posicion, v.asiento.posicion));
      const { min, max } = LIMITES.giroParlantesGrados;
      nuevo = conMedida(nuevo, 'giroParlantesGrados', Math.min(Math.max(grados, min), max));
    }
    // Repintar la sección pierde el foco: vuelve al mismo botón.
    aplicarSala(nuevo, `button[data-campo="${campo}"][data-valor="${valor}"]`);
  }

  cuerpo.addEventListener('click', (ev) => {
    const objetivo = ev.target as HTMLElement;
    const k = activa;
    if (!esSeccionEquipo(k)) {
      const b = objetivo.closest<HTMLButtonElement>('button');
      if (b && cuerpo.contains(b)) clicEnSeccion(b);
      return;
    }
    if (objetivo.closest('.buscar-no-esta')) {
      cancelarBusquedaWeb();
      void buscar(k, true);
      return;
    }
    const fila = objetivo.closest<HTMLElement>('.resultado-item');
    if (fila?.dataset.elegirId) {
      elegir(k, fila.dataset.elegirId);
      return;
    }
    if (objetivo.closest('[data-quitar]')) {
      quitar(k);
      return;
    }
    if (objetivo.closest('.manual-usar-sin-datos') && manualPendiente && manualPendiente.k === k && (k === 'dac' || k === 'streamer')) {
      // Streamer y DAC sin datos de salida: el motor no exige ninguno, y la
      // ficha lo declara (misma salida que la vista simple).
      const equipo = construirFuenteWeb(k, manualPendiente.marca, manualPendiente.modelo, { salidaV: null, impedanciaSalidaOhm: null }, null);
      registrarEquipo(equipo);
      elegir(k, equipo.id);
    }
  });

  // Tocar el panel después de elegir: la sección no cambia sola.
  panel.addEventListener('pointerdown', () => (autoSiguiente = false));
  panel.addEventListener('keydown', () => (autoSiguiente = false));
  document.addEventListener('pointerdown', interrumpir, true);

  // ---- botones sobre la sala ----

  function pintarBotones(): void {
    btnLibre.setAttribute('aria-pressed', String(libre));
    btnMedidas.setAttribute('aria-pressed', String(cotasVisibles));
    // El botón de modo dice a qué vista lleva (ficha `sala3d`).
    btnModo.textContent = controlador?.modo() === 'planta' ? t.sala3d.botonVer3d : t.sala3d.botonPlanta;
  }

  btnLibre.addEventListener('click', () => {
    libre = !libre;
    if (!libre) {
      const simetrico = simetrizar(e);
      if (simetrico !== e) {
        e = simetrico;
        guardar();
        refrescar();
      }
    }
    pintarBotones();
    // Lo que se puede mover (y escribir en Medidas) depende del modo.
    if (activa === 'sala' || activa === 'medidas') repintarConservando(true);
  });
  btnMedidas.addEventListener('click', () => {
    cotasVisibles = !cotasVisibles;
    pintarBotones();
    refrescarLineas();
  });
  btnEjemplo.addEventListener('click', iniciarEjemplo);
  btnModo.addEventListener('click', () => {
    controlador?.alternarPlanta();
    pintarBotones();
  });
  btnCentrar.addEventListener('click', () => controlador?.centrar());

  /** El otro idioma sin recargar: lo hallado en internet vive sólo en la
   * memoria de esta página y se perdería. */
  btnIdioma.addEventListener('click', () => {
    idioma = idioma === 'es' ? 'en' : 'es';
    t = textosDe(idioma);
    guardarIdioma(idioma);
    aplicarCromoEstatico(idioma);
    document.title = t.sala3d.titulo;
    btnIdioma.lang = idioma === 'es' ? 'en' : 'es';
    fraseActual = '';
    pintarBotones();
    pintarChips();
    pintarCuerpo();
    refrescar();
  });
  btnIdioma.lang = idioma === 'es' ? 'en' : 'es';

  // ---- arranque ----

  const d0 = disposicionDe(e);
  const s0 = snapshot(d0);
  const v0 = visual(d0);
  if (soportaWebgl()) {
    controlador = iniciarSala3d({ vista, canvas, etiquetaAngulo, etiquetasCotas }, v0, extrasDe(d0, v0, s0), {
      onArrastrar(objetivo: ObjetivoArrastre, punto: Punto) {
        // Hasta tocar lo que se cruce, y deslizándose por él (ADR-018).
        const nuevo = moverSinAtravesar(e, objetivo, punto, libre, visualDe);
        // Modo normal: el rack, la mesa y los subwoofers no se mueven.
        if (nuevo === e) return;
        e = nuevo;
        // Lo que se arrastra pasa a ser el objeto de las cotas de Medidas.
        elegido = objetivo;
        arrastrando = true;
        moverEnVivo();
      },
      onSoltar() {
        if (!arrastrando) return;
        arrastrando = false;
        guardar();
        refrescar();
        // La lista de amplificadores depende de la distancia de escucha.
        if (activa === 'amp') void buscar('amp', false);
      },
      onTocar(objetivo: ObjetivoArrastre) {
        elementoElegido = null;
        // En Medidas, tocar un objeto lo elige para las cotas y la tabla.
        if (activa === 'medidas') {
          elegido = objetivo;
          cotasVisibles = true;
          pintarBotones();
          repintarConservando(true);
          refrescarLineas();
          return;
        }
        abrir(SECCION_DE_OBJETO[objetivo]);
      },
      onTocarSuperficie(muro: MuroTocado) {
        tocarMuro(muro);
      },
      onArrastrarElemento(id: string, posM: number, alturaM: number) {
        const nuevo = conElementoMovido(e, id, posM, alturaM);
        if (nuevo === e) return;
        e = nuevo;
        // Lo que se arrastra queda elegido: Supr lo quita.
        elementoElegido = id;
        arrastrando = true;
        moverEnVivo();
      },
      onSoltarElemento() {
        if (!arrastrando) return;
        arrastrando = false;
        guardar();
        refrescar();
      },
      onTocarElemento(id: string, muro: MuroTocado) {
        // En Ver el sonido cuenta como tocar su muro (sus rebotes); si no, el
        // elemento queda elegido y Muros se abre en su muro, en su fila.
        if (activa === 'sonido') {
          tocarMuro(muro);
          return;
        }
        superficie = muro;
        elementoElegido = id;
        if (activa === 'muros') {
          noCabe = null;
          pintarCuerpo();
          refrescarLineas();
        } else abrir('muros');
        const fila = cuerpo.querySelector<HTMLElement>(`[data-elegir-elemento="${id}"]`);
        if (fila) desplazarPanelA(fila);
      },
      onInteraccion: interrumpir,
    });
  }
  if (!controlador) {
    sinWebgl.hidden = false;
    canvas.hidden = true;
  }
  controlador?.ponerEtiquetaAngulo(textoAngulo(d0));
  pintarFrase(s0);
  pintarBotones();
  abrir(activa);

  /** Tocar un muro en la sala (o algo que cuelga de él, fuera de un elemento
   * suelto): en Ver el sonido muestra sus rebotes; si no, abre Muros. */
  function tocarMuro(muro: MuroTocado): void {
    elementoElegido = null;
    superficie = muro;
    if (activa === 'sonido') {
      vistaSonido = { ...vistaSonido, reflexiones: true };
      pintarCuerpo();
      refrescarLineas();
      // Con «Graves» encendido, los rebotes quedan debajo del grave: el panel
      // baja hasta «Rebote en» (el toque fue en la sala, no en el panel).
      const rebotes = vistaSonido.graves ? cuerpo.querySelector<HTMLElement>('#lab-superficie') : null;
      if (rebotes) desplazarPanelA(rebotes);
      return;
    }
    abrir('muros');
  }
}
