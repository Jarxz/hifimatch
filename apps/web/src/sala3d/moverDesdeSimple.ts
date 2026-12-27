/**
 * «Mover en 3D» desde la vista simple: `sala3d.html` con la consulta que arma
 * `main.ts` (`irAMoverEn3d`, siempre trae `W`). Sólo se arrastra: parlante
 * izquierdo y derecho, asiento, rack y mesa, cada uno por separado, y «Listo»
 * devuelve lo arrastrado por `localStorage` y vuelve con `history.back()`
 * (ADR-012, ficha `sala3d`). Queda así hasta que la vista simple abra el
 * configurador con el mismo sistema (etapa 4 del plan).
 *
 * Impuro: DOM, `history`, `localStorage` y la escena. Importa `three` por
 * `iniciarSala3d.ts`: NUNCA desde `main.ts` (ADR-011).
 */
import type { Idioma } from '../idioma/idioma.ts';
import { textosDe } from '../idioma/idioma.ts';
import { decodificarEstadoSala3d, codificarEstadoSala3d } from './estadoUrl.ts';
import { construirDisposicionVisual, MARGEN_RACK_M, MARGEN_MESA_M } from './geometriaSala3d.ts';
import { iniciarSala3d, soportaWebgl } from './iniciarSala3d.ts';
import type { ObjetivoArrastre, ControladorSala3d, ExtrasEscena } from './iniciarSala3d.ts';
import { CLAVE_RETORNO_SALA3D, serializarRetornoSala3d } from './retorno.ts';
import { calcularDisposicion, calcularDisposicionManual, calcularDisposicionAsientoManual, clampPosicionParlante } from '../../../../packages/engine/src/sala.ts';
import type { DisposicionSala, Punto } from '../../../../packages/engine/src/sala.ts';
import { evaluarAnguloEscucha } from '../../../../packages/engine/src/colocacion.ts';
import { num } from '../formato/numeros.ts';

function porId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`sala3d.html: falta #${id}`);
  return el as T;
}

export function iniciarMoverDesdeSimple(idioma: Idioma): void {
  const t = textosDe(idioma).sala3d;
  document.title = t.tituloMover;
  document.body.classList.add('modo-mover');

  const estado = decodificarEstadoSala3d(location.search.replace(/^\?/, ''));

  /** Las posiciones pueden venir YA puestas desde la URL (`main.ts` manda las
   * del plano a la vista), así que «hay un punto» no significa «se movió»: la
   * vuelta sólo lleva lo de `movidos`. Sin esto, mover sólo el rack devolvería
   * también los parlantes y `main.ts` abriría una pestaña «Modificado»
   * idéntica a la original. Un clic sin mover no suma. */
  const pos: Partial<Record<ObjetivoArrastre, Punto>> = {
    parlanteIzq: estado.posicionParlanteIzq,
    parlanteDer: estado.posicionParlanteDer,
    asiento: estado.posicionAsiento,
    rack: estado.posicionRack,
    mesa: estado.posicionMesa,
  };
  const movidos = new Set<ObjetivoArrastre>();

  function disposicion(): DisposicionSala {
    const auto = calcularDisposicion(estado.sala);
    if (!pos.parlanteIzq && !pos.parlanteDer && !pos.asiento) return auto;
    const izq = pos.parlanteIzq ?? auto.parlanteIzq;
    const der = pos.parlanteDer ?? auto.parlanteDer;
    return pos.asiento ? calcularDisposicionAsientoManual(estado.sala, izq, der, pos.asiento) : calcularDisposicionManual(estado.sala, izq, der);
  }

  function visual(d: DisposicionSala) {
    return construirDisposicionVisual(
      estado.sala,
      d,
      estado,
      estado.parlanteIzq,
      estado.parlanteDer,
      { amplificador: estado.amplificador, streamer: estado.streamer, dac: estado.dac },
      pos.rack,
      pos.mesa
    );
  }

  /** Aquí no hay análisis (vive en la memoria de `main.ts`): el cable va sin
   * color de resultado; el triángulo, con la regla del ángulo de escucha. */
  function extras(d: DisposicionSala): ExtrasEscena {
    return { tonoCable: null, tonoTriangulo: evaluarAnguloEscucha(d).severidad };
  }

  const fraseTitulo = porId('frase-titulo');
  fraseTitulo.textContent = t.encabezado;
  porId('frase-sub').textContent = '';
  const cuerpo = porId('cuerpo');
  cuerpo.innerHTML = `<p class="note">${t.aviso}</p><button type="button" class="wide primario" id="btn-listo">${t.botonListo}</button>`;

  const btnModo = porId<HTMLButtonElement>('btn-modo');
  let controlador: ControladorSala3d | null = null;
  const d0 = disposicion();
  if (soportaWebgl()) {
    controlador = iniciarSala3d({ vista: porId('vista'), canvas: porId<HTMLCanvasElement>('sala3d-canvas'), etiquetaAngulo: porId('etiqueta-angulo') }, visual(d0), extras(d0), {
      onArrastrar(objetivo, punto) {
        // Recortado AQUÍ y no sólo al dibujar: lo guardado viaja por la URL y
        // de vuelta a `main.ts` (ficha `sala3d`, «recortar en el origen»).
        const margen = objetivo === 'rack' ? MARGEN_RACK_M : objetivo === 'mesa' ? MARGEN_MESA_M : undefined;
        pos[objetivo] = clampPosicionParlante(punto, estado.sala, margen);
        movidos.add(objetivo);
        const d = disposicion();
        controlador?.moverEnVivo(visual(d), extras(d));
        controlador?.ponerEtiquetaAngulo(t.etiquetaAngulo({ grados: num(d.anguloEscuchaGrados, 0, idioma) }));
      },
      onSoltar() {
        const d = disposicion();
        controlador?.actualizar(visual(d), extras(d));
        // Recargar o compartir el enlace conserva lo arrastrado.
        history.replaceState(
          null,
          '',
          '?' +
            codificarEstadoSala3d({
              ...estado,
              posicionParlanteIzq: pos.parlanteIzq,
              posicionParlanteDer: pos.parlanteDer,
              posicionAsiento: pos.asiento,
              posicionRack: pos.rack,
              posicionMesa: pos.mesa,
            })
        );
      },
      onTocar() {},
      onInteraccion() {},
    });
  }
  if (!controlador) {
    porId('sin-webgl').hidden = false;
    porId('sala3d-canvas').hidden = true;
  }
  controlador?.ponerEtiquetaAngulo(t.etiquetaAngulo({ grados: num(d0.anguloEscuchaGrados, 0, idioma) }));

  btnModo.addEventListener('click', () => {
    const modo = controlador?.alternarPlanta();
    btnModo.textContent = modo === 'planta' ? t.botonVer3d : t.botonPlanta;
  });
  porId('btn-centrar').addEventListener('click', () => controlador?.centrar());

  /** «Listo»: lo arrastrado —sólo eso— en una clave de un solo uso
   * (`retorno.ts`) y de vuelta. Sin nada arrastrado BORRA la clave: una vieja
   * de un viaje abandonado no puede aplicarse como si fuera de éste. Vuelve
   * con `history.back()` sólo si se llegó desde este sitio; si la página se
   * abrió suelta, a la portada. */
  porId('btn-listo').addEventListener('click', () => {
    const texto = serializarRetornoSala3d({
      parlanteIzq: movidos.has('parlanteIzq') ? pos.parlanteIzq : undefined,
      parlanteDer: movidos.has('parlanteDer') ? pos.parlanteDer : undefined,
      asiento: movidos.has('asiento') ? pos.asiento : undefined,
      rack: movidos.has('rack') ? pos.rack : undefined,
      mesa: movidos.has('mesa') ? pos.mesa : undefined,
    });
    try {
      if (texto === null) localStorage.removeItem(CLAVE_RETORNO_SALA3D);
      else localStorage.setItem(CLAVE_RETORNO_SALA3D, texto);
    } catch {
      // Sin almacenamiento, `main.ts` simplemente no aplica ningún cambio.
    }
    let mismoOrigen = false;
    try {
      mismoOrigen = document.referrer !== '' && new URL(document.referrer).origin === location.origin;
    } catch {
      mismoOrigen = false;
    }
    if (mismoOrigen && history.length > 1) history.back();
    else location.href = '/';
  });
}
