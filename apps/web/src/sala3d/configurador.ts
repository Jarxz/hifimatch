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
import { evaluarAnguloEscucha } from '../../../../packages/engine/src/colocacion.ts';
import { peorSeveridad } from '../../../../packages/engine/src/tipos.ts';
import type { AmplificadorCat, FuenteCat, ParlanteCat } from '../../../../packages/data/src/tipos-catalogo.ts';
import {
  formaDeParlante,
  formaDeAmplificador,
  formaDeFuente,
  FORMA_PARLANTE_POR_DEFECTO,
  FORMA_AMPLIFICADOR_POR_DEFECTO,
  FORMA_FUENTE_POR_DEFECTO,
} from '../../../../packages/data/src/forma.ts';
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
import { construirDisposicionVisual } from './geometriaSala3d.ts';
import type { DisposicionVisualSala3d } from './geometriaSala3d.ts';
import { iniciarSala3d, soportaWebgl } from './iniciarSala3d.ts';
import type { CambioEquipos, ControladorSala3d, ExtrasEscena, ObjetivoArrastre, SlotEquipo } from './iniciarSala3d.ts';
import {
  CLAVE_CONFIGURADOR,
  OPCIONES,
  LIMITES,
  leerConfigurador,
  serializarConfigurador,
  conCambios,
  moverObjeto,
  simetrizar,
  requiereMoverLibre,
  salaDe,
  materialesDe,
  disposicionDe,
  siguienteTras,
} from './estadoConfigurador.ts';
import type { CategoriaEquipo, EstadoConfigurador } from './estadoConfigurador.ts';
import { modeloChips, modeloSeccionEquipo, modeloSeccionSala, etiquetasAmplificador, fraseResultado, resolverEquipo, textoMedida } from './panelConfigurador.ts';
import type { Seccion } from './panelConfigurador.ts';

/** Qué cae en la sala al elegir cada equipo. */
const SLOTS_DE: Record<CategoriaEquipo, readonly SlotEquipo[]> = {
  spk: ['parlanteIzq', 'parlanteDer'],
  amp: ['amplificador'],
  dac: ['dac'],
  streamer: ['streamer'],
};

/** Tocar un objeto en la sala abre su sección. */
const SECCION_DE_OBJETO: Record<ObjetivoArrastre, Seccion> = { parlanteIzq: 'spk', parlanteDer: 'spk', rack: 'amp', asiento: 'sala', mesa: 'sala' };

const CAMPOS_BOTONES = {
  abiertaHacia: OPCIONES.abiertaHacia,
  apoyoParlantes: OPCIONES.apoyoParlantes,
  asiento: OPCIONES.asiento,
  piso: OPCIONES.piso,
  lvl: OPCIONES.lvl,
  genero: OPCIONES.genero,
} as const;
type CampoBotones = keyof typeof CAMPOS_BOTONES;
type CampoDeslizador = 'W' | 'L' | 'H' | 'tamanoAperturaM';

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
  const btnModo = porId<HTMLButtonElement>('btn-modo');
  const btnCentrar = porId<HTMLButtonElement>('btn-centrar');
  const btnIdioma = porId<HTMLButtonElement>('otro-idioma');
  const sinWebgl = porId('sin-webgl');

  const movimientoReducido = window.matchMedia('(prefers-reduced-motion: reduce)');
  const punteroFino = window.matchMedia('(pointer: fine)');

  let e: EstadoConfigurador = leerConfigurador(leerGuardado(), (k, id) => resolverEquipo(k, id) !== null);
  let libre = requiereMoverLibre(e);
  let activa: Seccion = e.spk === null ? 'spk' : e.amp === null ? 'amp' : 'sala';
  let arrastrando = false;

  function guardar(): void {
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

  function visual(d: DisposicionSala): DisposicionVisualSala3d {
    const spk = spkDe();
    const amp = ampDe();
    const dac = dacDe();
    const streamer = streamerDe();
    const parlante = { presente: spk !== null, forma: spk ? formaDeParlante(spk) : FORMA_PARLANTE_POR_DEFECTO };
    return construirDisposicionVisual(
      salaDe(e),
      d,
      e,
      parlante,
      parlante,
      {
        amplificador: { presente: amp !== null, forma: amp ? formaDeAmplificador(amp) : FORMA_AMPLIFICADOR_POR_DEFECTO },
        streamer: { presente: streamer !== null, forma: streamer ? formaDeFuente(streamer) : FORMA_FUENTE_POR_DEFECTO },
        dac: { presente: dac !== null, forma: dac ? formaDeFuente(dac) : FORMA_FUENTE_POR_DEFECTO },
      },
      e.posiciones.rack,
      e.posiciones.mesa
    );
  }

  /** El cable de los parlantes toma el color del resultado: el peor entre
   * potencia y acople eléctrico del veredicto del motor. El triángulo, el de
   * la regla del ángulo de escucha, que sólo mira la geometría. */
  function extrasDe(d: DisposicionSala, s: SnapshotAnalisis | null): ExtrasEscena {
    const tonoTriangulo = evaluarAnguloEscucha(d).severidad;
    if (!s) return { tonoCable: null, tonoTriangulo };
    const v = s.veredicto;
    return { tonoCable: v.acopleElectrico === 'sin-datos' ? v.potencia : peorSeveridad(v.potencia, v.acopleElectrico), tonoTriangulo };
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
    controlador?.actualizar(visual(d), extrasDe(d, s), cambio);
    controlador?.ponerEtiquetaAngulo(textoAngulo(d));
    pintarFrase(s);
  }

  /** Mientras se arrastra: sólo posiciones (barato) y la frase en vivo. */
  function moverEnVivo(): void {
    const d = disposicionDe(e);
    const s = snapshot(d);
    controlador?.moverEnVivo(visual(d), extrasDe(d, s));
    controlador?.ponerEtiquetaAngulo(textoAngulo(d));
    pintarFrase(s);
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

  function programarSiguiente(k: CategoriaEquipo): void {
    if (temporizadorSiguiente) clearTimeout(temporizadorSiguiente);
    enfoqueVigente = true;
    autoSiguiente = true;
    const siguiente: Seccion = siguienteTras(e, k) ?? 'sala';
    temporizadorSiguiente = setTimeout(
      () => {
        temporizadorSiguiente = null;
        if (enfoqueVigente) controlador?.volverAVistaGeneral();
        enfoqueVigente = false;
        if (autoSiguiente && activa === k) abrir(siguiente, true);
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
    if (activa === 'sala') {
      cuerpo.innerHTML = modeloSeccionSala(e, libre, idioma);
      return;
    }
    cuerpo.innerHTML = modeloSeccionEquipo(activa, equipoDe(activa), idioma);
    void buscar(activa, false);
  }

  function abrir(s: Seccion, enfocarBuscador = false): void {
    activa = s;
    cancelarBusquedaWeb();
    pintarChips();
    pintarCuerpo();
    cuerpo.scrollTop = 0;
    chips.querySelector<HTMLElement>('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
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
    programarSiguiente(k);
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
    if (el.id === 'q' && activa !== 'sala') {
      cancelarBusquedaWeb(); // sigue escribiendo: la espera vuelve a empezar
      void buscar(activa, false);
      return;
    }
    const campo = el.dataset.campo as CampoDeslizador | undefined;
    if (el.type !== 'range' || !campo || !(campo in LIMITES)) return;
    const valor = Number(el.value);
    if (!Number.isFinite(valor)) return;
    e = conMedida(e, campo, valor);
    const salida = document.getElementById(`o-${campo}`);
    if (salida) salida.textContent = textoMedida(campo, valor, idioma);
    programarReconstruccion();
  });

  cuerpo.addEventListener('change', (ev) => {
    if ((ev.target as HTMLInputElement).type === 'range') guardar();
  });

  cuerpo.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter' || (ev.target as HTMLElement).id !== 'q' || activa === 'sala') return;
    ev.preventDefault();
    cancelarBusquedaWeb();
    void buscar(activa, true);
  });

  cuerpo.addEventListener('click', (ev) => {
    const objetivo = ev.target as HTMLElement;
    if (activa !== 'sala') {
      const k = activa;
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
      return;
    }
    const boton = objetivo.closest<HTMLButtonElement>('button[data-campo][data-valor]');
    const campo = boton?.dataset.campo as CampoBotones | undefined;
    const valor = boton?.dataset.valor;
    if (!boton || !campo || !valor || !(campo in CAMPOS_BOTONES)) return;
    if (!(CAMPOS_BOTONES[campo] as readonly string[]).includes(valor)) return;
    e = conOpcion(e, campo, valor);
    guardar();
    pintarCuerpo();
    // Repintar la sección pierde el foco: vuelve al mismo botón.
    cuerpo.querySelector<HTMLButtonElement>(`button[data-campo="${campo}"][data-valor="${valor}"]`)?.focus({ preventScroll: true });
    refrescar();
  });

  // Tocar el panel después de elegir: la sección no cambia sola.
  panel.addEventListener('pointerdown', () => (autoSiguiente = false));
  panel.addEventListener('keydown', () => (autoSiguiente = false));
  document.addEventListener('pointerdown', interrumpir, true);

  // ---- botones sobre la sala ----

  function pintarBotones(): void {
    btnLibre.setAttribute('aria-pressed', String(libre));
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
    if (activa === 'sala') pintarCuerpo();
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
  if (soportaWebgl()) {
    controlador = iniciarSala3d({ vista, canvas, etiquetaAngulo }, visual(d0), extrasDe(d0, s0), {
      onArrastrar(objetivo: ObjetivoArrastre, punto: Punto) {
        const nuevo = moverObjeto(e, objetivo, punto, libre);
        // Modo normal: el rack y la mesa no se mueven.
        if (nuevo === e) return;
        e = nuevo;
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
        abrir(SECCION_DE_OBJETO[objetivo]);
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
}
