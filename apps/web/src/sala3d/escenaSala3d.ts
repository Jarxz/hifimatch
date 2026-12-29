/**
 * Construye la escena Three.js de la sala a partir de una
 * `DisposicionVisualSala3d` (geometriaSala3d.ts, puro). Junto con
 * `iniciarSala3d.ts`, es el único archivo de `sala3d/` que importa `three`
 * (ADR-011: nunca alcanzable desde `main.ts`).
 *
 * Aspecto: «una maqueta de arquitectura fotografiada de noche, cálida y
 * realista» (sala3d-especificacion.md, «Estilo gráfico»), con
 * `sala3d-prototipo.html` como piso de calidad: texturas dibujadas a escala
 * real (una tabla o un listón miden lo mismo en un muro de 3 m que en uno de
 * 6 m), bordes redondeados, sombra de contacto bajo cada objeto, muros que se
 * ocultan solos cuando quedan entre la cámara y la sala.
 *
 * Formas genéricas por tipo, nunca réplicas de un modelo ni logos: tamaños y
 * colores son ilustrativos, no datos de producto (ficha `sala3d`).
 *
 * Reconstrucción completa en cada cambio de sala o equipo
 * (`construirEscenaSala3d` + `dispose()` de la anterior). Durante un
 * arrastre, `moverEquipos` sólo cambia posiciones y rehace las líneas
 * (triángulo y cables), sin texturas nuevas.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { DisposicionVisualSala3d, EstadoReflexion, LimitesSala, LineaReflexion, PiezaMuro, Punto3, TamanoSubwoofer } from './geometriaSala3d.ts';
import { ANCLA_RACK_SEPARACION_M, colorMapaGraves, puntoEtiquetaAngulo } from './geometriaSala3d.ts';
import { PARLANTE_ATRIL, PARLANTE_COLUMNA, BASE_ATRIL, ZOCALO_COLUMNA, ALTO_ATRIL_M, RACK, SOFA, SILLON, MESA_LADO_M, FONDO_SILLA_M, LADO_SUBWOOFER_M, FONDO_LIBRERO_M } from './tamanos.ts';
import { giroAsiento } from './huellas.ts';
import type { MaterialMuro, MaterialPiso } from '../../../../packages/engine/src/reverberacion.ts';
import type { Punto } from '../../../../packages/engine/src/sala.ts';
import type { FormaParlante, FormaAmplificador, FormaFuente } from '../../../../packages/data/src/forma.ts';
import type { ApoyoParlantes, AsientoTipo } from '../estado.ts';

export type SlotEquipo = 'parlanteIzq' | 'parlanteDer' | 'amplificador' | 'streamer' | 'dac' | 'sub1' | 'sub2';
export const SLOTS: readonly SlotEquipo[] = ['parlanteIzq', 'parlanteDer', 'amplificador', 'streamer', 'dac', 'sub1', 'sub2'];
export type ObjetivoArrastre = 'parlanteIzq' | 'parlanteDer' | 'asiento' | 'rack' | 'mesa' | 'sub1' | 'sub2';
/** Una superficie que se toca en la sala: sólo los muros (el piso se toca al
 * girar la cámara y el cielo no se dibuja). */
export type MuroTocado = 'frontal' | 'posterior' | 'izquierdo' | 'derecho';
/** Severidad del resultado para colorear el cable ampli→parlantes (verde,
 * ámbar o rojo suave); `null` = todavía no hay resultado (gris). */
export type TonoResultado = 'ok' | 'warn' | 'alert' | null;

/** Una cota de «Medidas»: del centro de un objeto a un muro, sobre el piso,
 * con su texto ya redactado por quien llama (el número va con el idioma). */
export interface CotaEscena {
  a: Punto;
  b: Punto;
  texto: string;
}

export interface ExtrasEscena {
  /** Peor de potencia y acople eléctrico del veredicto del motor. */
  tonoCable: TonoResultado;
  /** Severidad de `evaluarAnguloEscucha` (motor) para el triángulo. */
  tonoTriangulo: 'ok' | 'warn';
  /** Rebotes de «Ver el sonido» (`lineasReflexion`); vacío o ausente, nada. */
  reflexiones?: readonly LineaReflexion[];
  /** Cotas de «Medidas» (`cotasDe`); vacío o ausente, nada. */
  cotas?: readonly CotaEscena[];
  /** Mapa de graves de «Ver el sonido» (`graves.ts` del motor); `null` o
   * ausente, nada. */
  mapaGraves?: MapaGravesEscena | null;
  /** El elemento de muro elegido (su `id`): lleva un marco arena alrededor;
   * `null` o ausente, ninguno. */
  elementoElegido?: string | null;
}

/** El mapa de graves sobre el piso de la sala cerrada (el modelo no cubre la
 * zona abierta): dB respecto del promedio, fila a fila desde el muro de los
 * parlantes, como lo entrega el motor. Si `nivelesDb` es el mismo arreglo,
 * no se vuelve a pintar. */
export interface MapaGravesEscena {
  anchoM: number;
  largoM: number;
  puntosX: number;
  puntosY: number;
  nivelesDb: readonly number[];
}

/** Arena de la interfaz (sala3d-especificacion.md, «Reglas que no cambian»):
 * siluetas de los lugares vacíos. */
const ARENA = 0xc9a26d;
const TONO: Record<'ok' | 'warn' | 'alert' | 'nulo', number> = { ok: 0x9fcfae, warn: 0xe6c07a, alert: 0xec9a86, nulo: 0x8d8f8d };
/** El rebote fuerte es un aviso del motor (`warn`, ámbar): ninguna regla de
 * sala llega a error, así que nunca va en rojo. */
const COLOR_REFLEXION: Record<EstadoReflexion, number> = { fuerte: TONO.warn, absorbida: TONO.ok, fueraDeRango: TONO.nulo };
/** Cotas de «Medidas», del color de su etiqueta (la de la maqueta). */
const COLOR_COTA = 0xf0c07a;
/** Cable del subwoofer: gris claro, el de la maqueta. No toma el color del
 * resultado porque ninguna regla del motor evalúa el subwoofer todavía. */
const COLOR_CABLE_SUB = 0xb9b9b4;

// ---- medidas ilustrativas (m) ----
// Lo que ocupa piso vive en `tamanos.ts`: las huellas que impiden que los
// objetos se atraviesen (`huellas.ts`, ADR-018) miden lo mismo que se dibuja.
const GROSOR_MURO_M = 0.08;
/** Cubierta del mueble de los parlantes: mismas repisas que el rack, así los
 * parlantes y el amplificador se apoyan a la misma altura. */
const ALTO_MUEBLE_M = RACK.repisas[2] + RACK.grosor / 2;
const RACK_ALTO_SUPERIOR_M = RACK.repisas[2] + RACK.grosor / 2;
const RACK_ALTO_MEDIO_M = RACK.repisas[1] + RACK.grosor / 2;
/** Alto de los pies del subwoofer. */
const PIES_SUBWOOFER_M = 0.03;
/** Altura desde la que cae un equipo al elegirlo (spec, «Cómo entran»). */
export const ALTURA_CAIDA_M = 0.8;

// ---- texturas (cache del módulo: se comparten entre reconstrucciones) ----
const cacheTexturas = new Map<string, THREE.CanvasTexture>();

function texturaCanvas(clave: string, lado: number, pintar: (ctx: CanvasRenderingContext2D, lado: number, azar: () => number) => void): THREE.CanvasTexture {
  const previa = cacheTexturas.get(clave);
  if (previa) return previa;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = lado;
  const ctx = canvas.getContext('2d')!;
  // Azar con semilla fija: la misma textura en cada carga (capturas comparables).
  let s = 1234567;
  const azar = () => (s = (s * 16807) % 2147483647) / 2147483647;
  pintar(ctx, lado, azar);
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  cacheTexturas.set(clave, t);
  return t;
}

function moteado(ctx: CanvasRenderingContext2D, lado: number, azar: () => number, n: number, alfa: number, tam: [number, number]): void {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = i % 2 ? `rgba(255,255,255,${alfa})` : `rgba(0,0,0,${alfa})`;
    const z = tam[0] + azar() * (tam[1] - tam[0]);
    ctx.fillRect(azar() * lado, azar() * lado, z, z);
  }
}

/** Una textura y el tamaño real (m) que cubre: de ahí sale la repetición. */
interface TexturaEscalada {
  tex: THREE.CanvasTexture;
  ladoM: number;
}

function texturaPiso(m: MaterialPiso): TexturaEscalada {
  switch (m) {
    case 'maderaLaminado':
      // Tablas de 15 cm × 1,2 m, tonos variados y veta suave.
      return {
        ladoM: 2.4,
        tex: texturaCanvas('piso-madera', 1024, (c, L, azar) => {
          c.fillStyle = '#4a3220';
          c.fillRect(0, 0, L, L);
          const anchoTabla = L / 16;
          for (let i = 0; i < 16; i++) {
            const desfase = (i % 3) * (L / 6) + azar() * 40;
            for (let j = -1; j < 2; j++) {
              const y0 = j * (L / 2) + desfase;
              c.fillStyle = `hsl(${25 + azar() * 7} ${30 + azar() * 10}% ${29 + azar() * 11}%)`;
              c.fillRect(i * anchoTabla + 1, y0 + 1, anchoTabla - 2, L / 2 - 2);
              c.strokeStyle = 'rgba(30,18,10,0.16)';
              c.lineWidth = 1;
              for (let k = 0; k < 7; k++) {
                const x = i * anchoTabla + 5 + azar() * (anchoTabla - 10);
                c.beginPath();
                c.moveTo(x, y0 + 4);
                c.bezierCurveTo(x + 3, y0 + L / 6, x - 3, y0 + L / 3, x + 1, y0 + L / 2 - 4);
                c.stroke();
              }
            }
          }
          moteado(c, L, azar, 3000, 0.025, [1, 2]);
        }),
      };
    case 'alfombra':
      return {
        ladoM: 1,
        tex: texturaCanvas('piso-alfombra', 512, (c, L, azar) => {
          c.fillStyle = '#8a837a';
          c.fillRect(0, 0, L, L);
          moteado(c, L, azar, 26000, 0.07, [1, 2.5]);
        }),
      };
    case 'porcelanato':
      // Baldosas de 60 cm con junta de 3 mm.
      return {
        ladoM: 1.2,
        tex: texturaCanvas('piso-ceramica', 512, (c, L, azar) => {
          c.fillStyle = '#6f6b64';
          c.fillRect(0, 0, L, L);
          for (let i = 0; i < 2; i++) {
            for (let j = 0; j < 2; j++) {
              c.fillStyle = `hsl(36 7% ${62 + azar() * 4}%)`;
              c.fillRect(i * (L / 2) + 1.5, j * (L / 2) + 1.5, L / 2 - 3, L / 2 - 3);
            }
          }
          moteado(c, L, azar, 4000, 0.03, [1, 2]);
        }),
      };
    case 'hormigon':
    default:
      return {
        ladoM: 2,
        tex: texturaCanvas('piso-hormigon', 512, (c, L, azar) => {
          c.fillStyle = '#7a7b7d';
          c.fillRect(0, 0, L, L);
          moteado(c, L, azar, 5000, 0.04, [2, 6]);
        }),
      };
  }
}

function texturaMuro(m: Exclude<MaterialMuro, 'vacio' | 'vidrio'>): TexturaEscalada {
  switch (m) {
    case 'madera':
      // Listones de 7,8 cm con separación oscura.
      return {
        ladoM: 1.25,
        tex: texturaCanvas('muro-madera', 512, (c, L, azar) => {
          for (let i = 0; i < 16; i++) {
            c.fillStyle = '#1d1510';
            c.fillRect(i * 32, 0, 32, L);
            c.fillStyle = `hsl(26 36% ${31 + azar() * 7}%)`;
            c.fillRect(i * 32 + 3, 0, 26, L);
          }
          moteado(c, L, azar, 2000, 0.03, [1, 2]);
        }),
      };
    case 'hormigon':
      // Paños de encofrado de 1,2 m con sus cuatro pasadores.
      return {
        ladoM: 1.2,
        tex: texturaCanvas('muro-hormigon', 512, (c, L, azar) => {
          c.fillStyle = '#86878a';
          c.fillRect(0, 0, L, L);
          moteado(c, L, azar, 3200, 0.035, [2, 6]);
          c.strokeStyle = 'rgba(0,0,0,0.22)';
          c.lineWidth = 3;
          c.strokeRect(0, 0, L, L);
          for (const a of [64, 448]) {
            for (const b of [64, 448]) {
              c.beginPath();
              c.arc(a, b, 7, 0, Math.PI * 2);
              c.fillStyle = 'rgba(0,0,0,0.32)';
              c.fill();
            }
          }
        }),
      };
    case 'panelAcustico':
      return {
        ladoM: 1.2,
        tex: texturaCanvas('muro-panel', 512, (c, L, azar) => {
          c.fillStyle = '#4f575b';
          c.fillRect(0, 0, L, L);
          moteado(c, L, azar, 20000, 0.05, [1, 2]);
          c.fillStyle = 'rgba(0,0,0,0.35)';
          c.fillRect(0, 0, 4, L);
          c.fillRect(L / 2 - 2, 0, 4, L);
        }),
      };
    case 'yesoCarton':
    default:
      return {
        ladoM: 2,
        tex: texturaCanvas('muro-yeso', 512, (c, L, azar) => {
          c.fillStyle = '#ece8e1';
          c.fillRect(0, 0, L, L);
          moteado(c, L, azar, 2600, 0.018, [2, 5]);
        }),
      };
  }
}

function texturaVeta(): THREE.CanvasTexture {
  return texturaCanvas('veta', 256, (c, L, azar) => {
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, L, L);
    c.strokeStyle = 'rgba(60,35,20,0.18)';
    for (let k = 0; k < 40; k++) {
      const y = azar() * L;
      c.lineWidth = 0.5 + azar() * 1.5;
      c.beginPath();
      c.moveTo(0, y);
      c.bezierCurveTo(L / 3, y + (azar() - 0.5) * 10, (2 * L) / 3, y + (azar() - 0.5) * 10, L, y);
      c.stroke();
    }
  });
}

function texturaSombra(): THREE.CanvasTexture {
  return texturaCanvas('sombra', 128, (c, L) => {
    const g = c.createRadialGradient(L / 2, L / 2, 0, L / 2, L / 2, L / 2);
    g.addColorStop(0, 'rgba(0,0,0,0.62)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.3)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, L, L);
  });
}

/** Libera las texturas compartidas. Sólo al cerrar la escena entera. */
export function liberarTexturasSala3d(): void {
  for (const t of cacheTexturas.values()) t.dispose();
  cacheTexturas.clear();
}

// ---- primitivas ----

function mat(color: number, o: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...o });
}

function sombreada<T extends THREE.Mesh>(m: T, proyecta = true): T {
  m.castShadow = proyecta;
  m.receiveShadow = true;
  return m;
}

function cajaR(ancho: number, alto: number, fondo: number, material: THREE.Material, radio = 0.008): THREE.Mesh {
  const r = Math.min(radio, ancho / 2 - 0.0005, alto / 2 - 0.0005, fondo / 2 - 0.0005);
  return sombreada(new THREE.Mesh(r > 0.001 ? new RoundedBoxGeometry(ancho, alto, fondo, 3, r) : new THREE.BoxGeometry(ancho, alto, fondo), material));
}

function cilindro(radio: number, alto: number, material: THREE.Material, radioArriba = radio, segmentos = 32): THREE.Mesh {
  return sombreada(new THREE.Mesh(new THREE.CylinderGeometry(radioArriba, radio, alto, segmentos), material));
}

function en<T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T {
  o.position.set(x, y, z);
  return o;
}

/** Silueta de un lugar vacío: líneas arena y un relleno apenas visible. */
function silueta(ancho: number, alto: number, fondo: number): THREE.Group {
  const g = new THREE.Group();
  const caja = new THREE.BoxGeometry(ancho, alto, fondo);
  const lineas = new THREE.LineSegments(new THREE.EdgesGeometry(caja), new THREE.LineBasicMaterial({ color: ARENA, transparent: true, opacity: 0.8 }));
  const relleno = new THREE.Mesh(caja, new THREE.MeshBasicMaterial({ color: ARENA, transparent: true, opacity: 0.07, depthWrite: false }));
  // La animación de entrada desvanece la silueta desde su opacidad de reposo.
  (lineas.material as THREE.Material).userData.opacidadBase = 0.8;
  (relleno.material as THREE.Material).userData.opacidadBase = 0.07;
  g.add(en(lineas, 0, alto / 2, 0), en(relleno, 0, alto / 2, 0));
  return g;
}

/** Holgura total (mitad por lado) del volumen de toque de un parlante. */
const HOLGURA_TOQUE_M = 0.16;

/** Elementos del muro (ventana, cuadro…): holgura por lado del volumen de
 * toque, cuánto entra ese volumen en la sala desde la cara del muro (en
 * planta el elemento se ve de canto) y el ancho del marco del elegido. */
const HOLGURA_TOQUE_ELEMENTO_M = 0.04;
const FONDO_TOQUE_ELEMENTO_M = 0.16;
const MARCO_ELEGIDO_M = 0.06;

/** Caja que no se dibuja (`material.visible = false`) pero que el Raycaster sí
 * toca: el gabinete y el atril son finos en pantalla — en un teléfono, unos
 * pocos píxeles — y así el parlante se toma también por su contorno. */
function volumenToque(ancho: number, alto: number, fondo: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(ancho, alto, fondo), new THREE.MeshBasicMaterial({ visible: false }));
  m.position.y = alto / 2;
  return m;
}

function sombraContacto(ancho: number, fondo: number): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(ancho * 1.6, fondo * 1.6),
    new THREE.MeshBasicMaterial({ map: texturaSombra(), transparent: true, depthWrite: false, opacity: 1, polygonOffset: true, polygonOffsetFactor: -2 })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.003;
  m.renderOrder = 1;
  return m;
}

// ---- parlantes ----

/** Cono cóncavo con suspensión, aro metálico y tapa: mira hacia +Z. Todo va
 * por delante de z = 0 (la cara del gabinete): el gabinete es una caja sin
 * hueco, y un cono hundido quedaba detrás de su cara — por dentro se veía la
 * madera. El cono es poco hondo (el aro sobresale apenas, como en un parlante
 * real) y un canasto negro cierra el costado hasta el gabinete. */
function woofer(radio: number): THREE.Group {
  const g = new THREE.Group();
  const prof = radio * 0.12;
  // Fondo negro entre la cara del gabinete (z = −0,001) y el cono (z ≥ 0):
  // cierra cualquier rendija por la que se vería la madera de atrás.
  const fondoNegro = new THREE.Mesh(new THREE.CircleGeometry(radio * 1.12, 40), mat(0x0e0f10, { roughness: 0.9 }));
  fondoNegro.position.z = -0.0005;
  g.add(fondoNegro);
  const perfil: THREE.Vector2[] = [];
  for (let i = 0; i <= 10; i++) {
    const k = i / 10;
    perfil.push(new THREE.Vector2(radio * (0.3 + 0.58 * k), prof * (1 - Math.pow(1 - k, 1.6))));
  }
  const cono = new THREE.Mesh(new THREE.LatheGeometry(perfil, 40), mat(0x161719, { roughness: 0.7, side: THREE.DoubleSide }));
  cono.rotation.x = Math.PI / 2;
  g.add(cono);
  const suspension = new THREE.Mesh(new THREE.TorusGeometry(radio * 0.93, radio * 0.06, 10, 40), mat(0x121314, { roughness: 0.85 }));
  suspension.position.z = prof;
  g.add(suspension);
  const canasto = new THREE.Mesh(new THREE.CylinderGeometry(radio * 1.12, radio * 1.12, prof + 0.002, 40, 1, true), mat(0x1b1c1e, { roughness: 0.6, side: THREE.DoubleSide }));
  canasto.rotation.x = Math.PI / 2;
  canasto.position.z = (prof + 0.002) / 2;
  g.add(canasto);
  const aro = new THREE.Mesh(new THREE.RingGeometry(radio, radio * 1.15, 40), mat(0x5a5d60, { metalness: 0.75, roughness: 0.35 }));
  aro.position.z = prof + 0.002;
  g.add(aro);
  const tapa = new THREE.Mesh(new THREE.SphereGeometry(radio * 0.3, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x1a1b1d, { roughness: 0.45, metalness: 0.15 }));
  tapa.rotation.x = Math.PI / 2;
  tapa.scale.y = 0.45;
  g.add(tapa);
  return g;
}

/** Tweeter de domo: la placa es un disco negro entero (con hueco se veía la
 * madera del gabinete alrededor del domo), con un aro metálico fino, y el domo
 * oscuro. */
function tweeter(radio: number): THREE.Group {
  const g = new THREE.Group();
  const placa = new THREE.Mesh(new THREE.CircleGeometry(radio * 2.1, 36), mat(0x141517, { roughness: 0.55 }));
  placa.position.z = 0.002;
  g.add(placa);
  const aro = new THREE.Mesh(new THREE.RingGeometry(radio * 1.85, radio * 2.1, 36), mat(0x5a5d60, { metalness: 0.75, roughness: 0.35 }));
  aro.position.z = 0.0035;
  g.add(aro);
  const domo = new THREE.Mesh(new THREE.SphereGeometry(radio, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x1e1f21, { roughness: 0.35, metalness: 0.15 }));
  domo.rotation.x = Math.PI / 2;
  domo.scale.y = 0.75;
  domo.position.z = 0.002;
  g.add(domo);
  return g;
}

function madera(color: number, rugosidad = 0.48): THREE.MeshStandardMaterial {
  return mat(color, { map: texturaVeta(), roughness: rugosidad });
}

/** El parlante entero (gabinete, conos y atril o tacos), apoyado en y=0,
 * con el frente hacia +Z. */
function construirParlante(forma: FormaParlante, apoyo: ApoyoParlantes): THREE.Group {
  const g = new THREE.Group();
  const metal = mat(0x2b2d2f, { metalness: 0.55, roughness: 0.42 });
  const gabinete = madera(0x7a5236);
  if (forma === 'columna') {
    const { ancho, alto, fondo } = PARLANTE_COLUMNA;
    g.add(en(cajaR(ZOCALO_COLUMNA.ancho, 0.03, ZOCALO_COLUMNA.fondo, metal, 0.006), 0, 0.015, 0));
    g.add(en(cajaR(ancho, alto, fondo, gabinete, 0.014), 0, 0.03 + alto / 2, 0));
    const frente = fondo / 2 + 0.001;
    g.add(en(tweeter(0.014), 0, 0.96, frente));
    g.add(en(woofer(0.055), 0, 0.83, frente));
    g.add(en(woofer(0.075), 0, 0.63, frente));
    g.add(en(woofer(0.075), 0, 0.43, frente));
    return g;
  }
  const { ancho, alto, fondo } = PARLANTE_ATRIL;
  let base: number;
  if (apoyo === 'mueble') {
    base = ALTO_MUEBLE_M + 0.02;
    for (const [x, z] of [[-0.07, -0.09], [0.07, -0.09], [-0.07, 0.09], [0.07, 0.09]] as const) {
      g.add(en(cilindro(0.018, 0.02, metal), x, ALTO_MUEBLE_M + 0.01, z));
    }
  } else {
    base = ALTO_ATRIL_M;
    g.add(en(cajaR(BASE_ATRIL.ancho, 0.025, BASE_ATRIL.fondo, metal, 0.006), 0, 0.0125, 0));
    g.add(en(cajaR(0.07, 0.6, 0.09, metal, 0.01), 0, 0.325, 0));
    g.add(en(cajaR(0.2, 0.02, 0.24, metal, 0.005), 0, 0.635, 0));
  }
  g.add(en(cajaR(ancho, alto, fondo, gabinete, 0.012), 0, base + alto / 2, 0));
  const frente = fondo / 2 + 0.001;
  g.add(en(tweeter(0.013), 0, base + alto - 0.075, frente));
  g.add(en(woofer(0.068), 0, base + alto * 0.38, frente));
  return g;
}

function alturaParlante(forma: FormaParlante, apoyo: ApoyoParlantes): number {
  if (forma === 'columna') return PARLANTE_COLUMNA.alto + 0.03;
  return (apoyo === 'mueble' ? ALTO_MUEBLE_M + 0.02 : ALTO_ATRIL_M) + PARLANTE_ATRIL.alto;
}

// ---- electrónica (apoyada en y=0, frente hacia +Z) ----

interface Electronica {
  g: THREE.Group;
  emisivos: THREE.MeshStandardMaterial[];
  luz: THREE.PointLight | null;
  medidas: [number, number, number];
}

/** Material que se «enciende»: `userData.intensidadObjetivo` es su brillo
 * final (la animación de encendido parte de cero y llega ahí). */
function emisivo(color: number, emision: number, objetivo: number, o: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const m = mat(color, { emissive: emision, emissiveIntensity: objetivo, ...o });
  m.userData.intensidadObjetivo = objetivo;
  return m;
}

function construirAmplificador(forma: FormaAmplificador): Electronica {
  const g = new THREE.Group();
  if (forma === 'tubos') {
    g.add(en(cajaR(0.42, 0.09, 0.32, mat(0x26282a, { metalness: 0.6, roughness: 0.38 }), 0.008), 0, 0.045, 0));
    const negro = mat(0x1b1d1e, { metalness: 0.35, roughness: 0.45 });
    g.add(en(cajaR(0.11, 0.11, 0.1, negro, 0.01), -0.12, 0.145, -0.09));
    g.add(en(cajaR(0.11, 0.11, 0.1, negro, 0.01), 0.12, 0.145, -0.09));
    const vidrio = new THREE.MeshStandardMaterial({ color: 0xdfe8ec, transparent: true, opacity: 0.32, roughness: 0.05, metalness: 0.1, depthWrite: false });
    const brasa = emisivo(0x3a2412, 0xff8a2b, 1.6, { roughness: 0.4 });
    for (const x of [-0.15, -0.05, 0.05, 0.15]) {
      g.add(en(cilindro(0.008, 0.06, brasa, 0.008, 12), x, 0.13, 0.05));
      const tubo = cilindro(0.021, 0.1, vidrio, 0.021, 24);
      tubo.castShadow = false;
      g.add(en(tubo, x, 0.14, 0.05));
      g.add(en(new THREE.Mesh(new THREE.SphereGeometry(0.021, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), vidrio), x, 0.19, 0.05));
    }
    const laton = mat(0xc9a26d, { metalness: 0.85, roughness: 0.3 });
    for (const x of [-0.13, 0.13]) {
      const perilla = cilindro(0.018, 0.022, laton);
      perilla.rotation.x = Math.PI / 2;
      g.add(en(perilla, x, 0.045, 0.171));
    }
    // El ámbar de los tubos ilumina apenas el rack (spec, «Equipos»).
    const luz = new THREE.PointLight(0xff9a45, 0.9, 1.6, 2);
    luz.userData.intensidadObjetivo = 0.9;
    g.add(en(luz, 0, 0.22, 0.08));
    return { g, emisivos: [brasa], luz, medidas: [0.43, 0.2, 0.33] };
  }
  g.add(en(cajaR(0.43, 0.12, 0.33, mat(0x2d2f31, { metalness: 0.6, roughness: 0.4 }), 0.008), 0, 0.06, -0.006));
  const aluminio = mat(0xb7babd, { metalness: 0.9, roughness: 0.3 });
  g.add(en(cajaR(0.43, 0.12, 0.012, aluminio, 0.004), 0, 0.06, 0.165));
  for (const x of [-0.15, 0.15]) {
    const perilla = cilindro(0.026, 0.022, mat(0x9a9da0, { metalness: 0.9, roughness: 0.28 }));
    perilla.rotation.x = Math.PI / 2;
    g.add(en(perilla, x, 0.06, 0.181));
  }
  const pantalla = emisivo(0x0d1418, 0x9fd4ff, 1.3, { roughness: 0.2 });
  g.add(en(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.028, 0.003), pantalla), 0, 0.066, 0.172));
  return { g, emisivos: [pantalla], luz: null, medidas: [0.43, 0.13, 0.34] };
}

function construirFuente(forma: FormaFuente): Electronica {
  const g = new THREE.Group();
  const ancho = forma === 'compacto' ? 0.17 : 0.42;
  const alto = forma === 'compacto' ? 0.055 : 0.065;
  const fondo = forma === 'compacto' ? 0.13 : 0.28;
  g.add(en(cajaR(ancho, alto, fondo, mat(0x9ea1a4, { metalness: 0.75, roughness: 0.34 }), 0.006), 0, alto / 2 + 0.006, 0));
  for (const lado of [-1, 1]) g.add(en(cilindro(0.012, 0.006, mat(0x1b1c1d)), (ancho / 2 - 0.03) * lado, 0.003, 0));
  const leds = [emisivo(0x0f2418, 0x70d0a0, 2.2), emisivo(0x0d1a2a, 0x7fb8ff, 2.2)];
  [0, 1, 2].forEach((i) => {
    g.add(en(new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.006, 0.003), leds[i === 0 ? 1 : 0]!), -ancho * 0.3 + i * 0.022, alto / 2 + 0.006, fondo / 2 + 0.002));
  });
  return { g, emisivos: leds, luz: null, medidas: [ancho, alto + 0.006, fondo] };
}

/** Subwoofer: cubo lacado con reflejo suave, cuatro pies metálicos, el cono
 * al frente y una luz diminuta de encendido (spec, «Equipos»). Grafito el
 * compacto y nogal el grande: nunca casi negros, como pide la spec (la
 * maqueta usa 0x101112 para el compacto). */
function construirSubwoofer(tamano: TamanoSubwoofer): Electronica {
  const g = new THREE.Group();
  const s = LADO_SUBWOOFER_M[tamano];
  const laca = mat(tamano === 'chico' ? 0x3a3d40 : 0x5a3826, { roughness: 0.22, metalness: 0.2 });
  g.add(en(cajaR(s, s, s, laca, 0.012), 0, PIES_SUBWOOFER_M + s / 2, 0));
  const metal = mat(0x9a9c9a, { metalness: 0.8, roughness: 0.32 });
  const d = s / 2 - 0.045;
  for (const [x, z] of [[-d, -d], [d, -d], [-d, d], [d, d]] as const) g.add(en(cilindro(0.016, PIES_SUBWOOFER_M, metal), x, PIES_SUBWOOFER_M / 2, z));
  g.add(en(woofer(s * 0.34), 0, PIES_SUBWOOFER_M + s / 2, s / 2 + 0.001));
  const led = emisivo(0x0d1a2a, 0x7fb8ff, 2.2);
  g.add(en(new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.008, 0.003), led), s / 2 - 0.035, PIES_SUBWOOFER_M + 0.035, s / 2 + 0.002));
  return { g, emisivos: [led], luz: null, medidas: [s, s + PIES_SUBWOOFER_M, s] };
}

// ---- muebles ----

function construirRack(): THREE.Group {
  const g = new THREE.Group();
  const m = madera(0x4a2e1c, 0.55);
  for (const y of RACK.repisas) g.add(en(cajaR(RACK.ancho, RACK.grosor, RACK.fondo, m, 0.005), 0, y, 0));
  for (const x of [-(RACK.ancho / 2 - 0.015), RACK.ancho / 2 - 0.015]) g.add(en(cajaR(0.03, 0.44, RACK.fondo, m, 0.005), x, 0.22, 0));
  return g;
}

/** Mueble abierto de los parlantes, con las repisas del rack: los parlantes
 * encima, en los extremos, y el amplificador, el streamer y el DAC en él
 * (como en la maqueta: un solo mueble, nunca dos que se atraviesen). */
function construirMueble(anchoM: number): THREE.Group {
  const g = new THREE.Group();
  const m = madera(0x5a3a24, 0.55);
  for (const y of RACK.repisas) g.add(en(cajaR(anchoM, RACK.grosor, RACK.fondo, m, 0.005), 0, y, 0));
  for (const x of [-(anchoM / 2 - 0.015), anchoM / 2 - 0.015]) g.add(en(cajaR(0.03, 0.44, RACK.fondo, m, 0.005), x, 0.22, 0));
  g.add(en(cajaR(anchoM - 0.03, 0.42, 0.012, m, 0.003), 0, 0.22, -RACK.fondo / 2 + 0.006));
  return g;
}

/** Asiento con el frente hacia +Z (el respaldo atrás, en -Z). */
function construirAsiento(tipo: AsientoTipo): THREE.Group {
  const g = new THREE.Group();
  const patas = mat(0x3a2416, { roughness: 0.6 });
  if (tipo === 'sofa') {
    const tela = mat(0x5f5b55, { roughness: 1 });
    const cojin = mat(0x6a665f, { roughness: 1 });
    g.add(en(cajaR(SOFA.ancho, 0.24, SOFA.fondo, tela, 0.05), 0, 0.2, 0));
    g.add(en(cajaR(SOFA.ancho, 0.46, 0.2, tela, 0.07), 0, 0.53, -0.34));
    for (const x of [-0.91, 0.91]) g.add(en(cajaR(0.18, 0.42, SOFA.fondo, tela, 0.07), x, 0.33, 0));
    for (const x of [-0.55, 0, 0.55]) {
      g.add(en(cajaR(0.53, 0.12, 0.62, cojin, 0.05), x, 0.38, 0.06));
      g.add(en(cajaR(0.51, 0.34, 0.14, cojin, 0.06), x, 0.62, -0.19));
    }
    for (const [x, z] of [[-0.9, -0.36], [0.9, -0.36], [-0.9, 0.36], [0.9, 0.36]] as const) g.add(en(cilindro(0.02, 0.08, patas), x, 0.04, z));
    return g;
  }
  const tela = mat(0x7a756c, { roughness: 0.95 });
  g.add(en(cajaR(SILLON.ancho, 0.22, 0.72, tela, 0.05), 0, 0.25, 0));
  g.add(en(cajaR(0.54, 0.1, 0.56, mat(0x837e74, { roughness: 0.95 }), 0.04), 0, 0.4, 0.04));
  g.add(en(cajaR(SILLON.ancho, 0.5, 0.16, tela, 0.06), 0, 0.58, -0.3));
  for (const x of [-0.32, 0.32]) g.add(en(cajaR(0.12, 0.34, 0.72, tela, 0.05), x, 0.4, 0));
  for (const [x, z] of [[-0.32, -0.28], [0.32, -0.28], [-0.32, 0.3], [0.32, 0.3]] as const) g.add(en(cilindro(0.02, 0.14, patas), x, 0.07, z));
  return g;
}

function construirMesa(): THREE.Group {
  const g = new THREE.Group();
  const m = madera(0x5b3a25, 0.5);
  const lado = MESA_LADO_M;
  g.add(en(cajaR(lado, 0.04, lado, m, 0.008), 0, 0.74, 0));
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) g.add(en(cajaR(0.05, 0.72, 0.05, m, 0.006), x * (lado / 2 - 0.06), 0.36, z * (lado / 2 - 0.06)));
  const silla = mat(0x4e4a45, { roughness: 0.8 });
  for (const angulo of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const s = new THREE.Group();
    s.add(en(cajaR(FONDO_SILLA_M, 0.04, FONDO_SILLA_M, silla, 0.01), 0, 0.45, 0));
    s.add(en(cajaR(0.4, 0.42, 0.04, silla, 0.01), 0, 0.68, 0.18));
    for (const [x, z] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]] as const) s.add(en(cajaR(0.03, 0.44, 0.03, silla, 0.004), x, 0.22, z));
    // Metidas hasta la mitad bajo la tabla: el conjunto mide LADO_COMEDOR_M
    // (antes asomaban 12 cm por el muro con el comedor contra él).
    s.position.set(Math.sin(angulo) * (lado / 2), 0, Math.cos(angulo) * (lado / 2));
    s.rotation.y = angulo;
    g.add(s);
  }
  return g;
}

// ---- lo que hay en cada muro (sólo dibujo: `piezasDeMuro`) ----

const COLORES_LIBROS = [0x7c3b2c, 0xc9b48f, 0x35505a, 0x23272a, 0x8f8a7e, 0x5d6b4c] as const;

/** Cuadro abstracto, sin figuras ni marcas. */
function texturaCuadro(): THREE.CanvasTexture {
  return texturaCanvas('cuadro', 256, (c, L, azar) => {
    c.fillStyle = '#d8cdb8';
    c.fillRect(0, 0, L, L);
    c.fillStyle = '#3f4a4c';
    c.fillRect(0, L * 0.6, L, L * 0.4);
    c.fillStyle = '#b8864f';
    c.beginPath();
    c.arc(L * 0.64, L * 0.38, L * 0.16, 0, Math.PI * 2);
    c.fill();
    moteado(c, L, azar, 1400, 0.05, [1, 3]);
  });
}

/** Copias de una caja unitaria (un pliegue, un libro) en una sola malla. */
function repetidas(geometria: THREE.BufferGeometry, material: THREE.Material, matrices: readonly THREE.Matrix4[], colores?: readonly number[]): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geometria, material, matrices.length);
  matrices.forEach((x, i) => m.setMatrixAt(i, x));
  if (colores) colores.forEach((c, i) => m.setColorAt(i, new THREE.Color(c)));
  return sombreada(m);
}

/** Una pieza con el frente hacia +Z, el respaldo en z = 0 y centrada en x; la
 * altura `y` se mide desde el piso (igual que la maqueta). El ventanal de muro
 * a muro no es pieza: reemplaza al muro entero. */
function construirPieza(p: PiezaMuro): THREE.Group {
  const g = new THREE.Group();
  const w = p.u1 - p.u0;
  const h = p.v1 - p.v0;
  const yc = (p.v0 + p.v1) / 2;
  switch (p.tipo) {
    case 'ventana': {
      // Marco claro, dos hojas con la noche detrás y el alféizar.
      const marco = mat(0xe9e6df, { roughness: 0.6 });
      const noche = new THREE.MeshStandardMaterial({ color: 0x2f4a66, emissive: 0x14263a, emissiveIntensity: 0.7, roughness: 0.08, metalness: 0.35 });
      g.add(en(cajaR(w, h, 0.03, marco, 0.004), 0, yc, 0.015));
      const hoja = (w - 0.18) / 2;
      for (const x of [-(hoja / 2 + 0.03), hoja / 2 + 0.03]) g.add(en(new THREE.Mesh(new THREE.BoxGeometry(hoja, h - 0.12, 0.012), noche), x, yc, 0.036));
      g.add(en(cajaR(w + 0.1, 0.04, 0.14, marco, 0.006), 0, p.v0 - 0.02, 0.07));
      break;
    }
    case 'cortina': {
      // Pliegues con volumen: cilindros que se montan, de a uno adelante y atrás.
      const n = Math.max(3, Math.round(w / 0.11));
      const paso = w / n;
      const matrices = Array.from({ length: n }, (_, i) => new THREE.Matrix4().makeTranslation(-w / 2 + (i + 0.5) * paso, yc, 0.07 + (i % 2) * 0.025));
      g.add(repetidas(new THREE.CylinderGeometry(0.062, 0.062, h, 12), mat(0x8b8072, { roughness: 1 }), matrices));
      g.add(en(cajaR(w + 0.06, 0.04, 0.05, mat(0x2a2c2d, { metalness: 0.4, roughness: 0.5 }), 0.008), 0, p.v1 + 0.02, 0.08));
      break;
    }
    case 'librero': {
      const m = madera(0x4a2f1e, 0.6);
      const fondo = FONDO_LIBRERO_M;
      g.add(en(cajaR(w, h, 0.02, m, 0.003), 0, yc, 0.01));
      for (const x of [-(w / 2 - 0.015), w / 2 - 0.015]) g.add(en(cajaR(0.03, h, fondo, m, 0.004), x, yc, fondo / 2));
      const niveles = 6;
      const paso = (h - 0.03) / (niveles - 1);
      const matrices: THREE.Matrix4[] = [];
      const colores: number[] = [];
      for (let i = 0; i < niveles; i++) {
        const y = p.v0 + 0.015 + i * paso;
        g.add(en(cajaR(w - 0.06, 0.03, fondo, m, 0.003), 0, y, fondo / 2));
        if (i === niveles - 1) continue;
        // Lomos de anchos y altos variados, con una secuencia fija (la de la maqueta).
        let x = -w / 2 + 0.05;
        let k = i * 5;
        while (x < w / 2 - 0.08) {
          const ancho = 0.03 + ((k * 7) % 5) * 0.011;
          const alto = Math.min(0.2 + ((k * 11) % 6) * 0.017, paso - 0.05);
          matrices.push(new THREE.Matrix4().makeScale(ancho - 0.004, alto, 0.17).setPosition(x + ancho / 2, y + 0.015 + alto / 2, 0.13));
          colores.push(COLORES_LIBROS[k % COLORES_LIBROS.length]!);
          x += ancho;
          k++;
        }
      }
      if (matrices.length > 0) g.add(repetidas(new THREE.BoxGeometry(1, 1, 1), mat(0xffffff, { roughness: 0.85 }), matrices, colores));
      break;
    }
    case 'panel':
      g.add(en(cajaR(w, h, 0.07, mat(0x3d4346, { roughness: 1 }), 0.012), 0, yc, 0.035));
      break;
    case 'puerta': {
      g.add(en(cajaR(w + 0.1, h + 0.05, 0.04, mat(0xe4e0d6, { roughness: 0.6 }), 0.004), 0, p.v0 + (h + 0.05) / 2, 0.02));
      g.add(en(cajaR(w - 0.04, h - 0.03, 0.03, madera(0x6b4630, 0.5), 0.004), 0, p.v0 + (h - 0.03) / 2, 0.045));
      g.add(en(sombreada(new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), mat(ARENA, { metalness: 0.8, roughness: 0.3 }))), w / 2 - 0.1, p.v0 + 1, 0.08));
      break;
    }
    case 'televisor':
      g.add(en(cajaR(w, h, 0.04, mat(0x15181b, { roughness: 0.35, metalness: 0.4 }), 0.006), 0, yc, 0.025));
      g.add(en(new THREE.Mesh(new THREE.PlaneGeometry(w - 0.03, h - 0.03), new THREE.MeshStandardMaterial({ color: 0x0c1013, roughness: 0.12, metalness: 0.3 })), 0, yc, 0.0455));
      break;
    case 'cuadro':
      g.add(en(cajaR(w, h, 0.035, madera(0x2b211a, 0.55), 0.004), 0, yc, 0.0175));
      g.add(en(new THREE.Mesh(new THREE.PlaneGeometry(w - 0.09, h - 0.09), mat(0xffffff, { map: texturaCuadro(), roughness: 0.9 })), 0, yc, 0.0355));
      break;
    case 'vidrioCompleto':
      break;
  }
  return g;
}

/** Del marco de la sala (x = ancho, y = fondo, z = alto) al de three. */
function v3(p: Punto3): THREE.Vector3 {
  return new THREE.Vector3(p.x, p.z, p.y);
}

/** Líneas y marcas que no se tocan: ni se arrastran ni seleccionan un muro. */
function sinToque<T extends THREE.Object3D>(o: T): T {
  o.userData.sinToque = true;
  return o;
}

// ---- la escena ----

export interface SlotEscena {
  /** En el punto de apoyo del equipo; los parlantes rotan hacia el asiento. */
  raiz: THREE.Group;
  /** El equipo real: lo que se anima al entrar (cae) o salir (sube). */
  contenido: THREE.Group;
  fantasma: THREE.Group;
  sombra: THREE.Mesh;
  emisivos: THREE.MeshStandardMaterial[];
  luz: THREE.PointLight | null;
  presente: boolean;
  /** Altura del centro del equipo sobre su apoyo (para la cámara). */
  altoM: number;
}

interface MuroEscena {
  nombre: MuroTocado;
  objeto: THREE.Object3D;
  /** La cámara está del lado de afuera de este muro. */
  afuera: (camara: THREE.Vector3) => boolean;
}

export interface PuntosEtiqueta {
  ancho: THREE.Vector3;
  fondo: THREE.Vector3;
  alto: THREE.Vector3;
  angulo: THREE.Vector3;
  /** El texto de cada cota, en su punto medio. */
  cotas: { punto: THREE.Vector3; texto: string }[];
}

export interface EscenaSala3d {
  grupo: THREE.Group;
  limites: LimitesSala;
  slots: Record<SlotEquipo, SlotEscena>;
  cables: THREE.Mesh[];
  etiquetas: PuntosEtiqueta;
  /** Punto del mundo al que mira la cámara al enfocar un equipo. */
  focoDe(slot: SlotEquipo): THREE.Vector3;
  moverEquipos(v: DisposicionVisualSala3d, extras: ExtrasEscena): void;
  /** Oculta los muros que quedan entre la cámara y la sala (spec, «Cámara»). */
  ocultarMurosCercanos(camara: THREE.Vector3, planta: boolean): void;
  /** El muro existe y la cámara, en esa posición, lo tapa (queda oculto). */
  muroOcultoDesde(muro: MuroTocado, camara: THREE.Vector3): boolean;
  /** Saca el contenido de un slot del grafo (para animar su salida) sin
   * liberarlo: quien lo pide lo libera después con `liberarObjeto`. */
  extraerContenido(slot: SlotEquipo): THREE.Group | null;
  dispose(): void;
}

/** Libera geometrías y materiales de un objeto (no las texturas del cache). */
export function liberarObjeto(o: THREE.Object3D): void {
  const materiales = new Set<THREE.Material>();
  o.traverse((n) => {
    const m = n as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mm = m.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mm)) mm.forEach((x) => materiales.add(x));
    else if (mm) materiales.add(mm);
  });
  materiales.forEach((m) => m.dispose());
}

function etiquetar(o: THREE.Object3D, objetivo: ObjetivoArrastre): void {
  o.traverse((n) => (n.userData.arrastrable = objetivo));
}

export function construirEscenaSala3d(v: DisposicionVisualSala3d, extras: ExtrasEscena): EscenaSala3d {
  const grupo = new THREE.Group();
  const { limites } = v;
  const anchoTotal = limites.x1 - limites.x0;
  const fondoTotal = limites.y1 - limites.y0;
  const cx = (limites.x0 + limites.x1) / 2;
  const cz = (limites.y0 + limites.y1) / 2;
  const t = GROSOR_MURO_M;
  const texturasPropias: THREE.Texture[] = [];

  // Piso: losa con la cara de arriba texturada a escala real.
  const piso = texturaPiso(v.piso);
  const texPiso = piso.tex.clone();
  texPiso.repeat.set((anchoTotal + 2 * t) / piso.ladoM, (fondoTotal + 2 * t) / piso.ladoM);
  texturasPropias.push(texPiso);
  const caraPiso = mat(0xffffff, { map: texPiso, roughness: v.piso === 'maderaLaminado' ? 0.55 : v.piso === 'porcelanato' ? 0.35 : 0.9 });
  const bordePiso = mat(0x1d1a17, { roughness: 0.9 });
  const losa = new THREE.Mesh(new THREE.BoxGeometry(anchoTotal + 2 * t, 0.08, fondoTotal + 2 * t), [bordePiso, bordePiso, caraPiso, bordePiso, bordePiso, bordePiso]);
  losa.receiveShadow = true;
  losa.position.set(cx, -0.04, cz);
  grupo.add(losa);

  // Muros.
  const muros: MuroEscena[] = [];
  /** Los elementos sueltos de los muros, por `id`: su grupo, de qué lado mira
   * la cara del muro, el largo del muro, la altura del centro al construir y
   * la caja de lo dibujado (en el marco del grupo, para el marco del elegido). */
  const sueltos = new Map<string, { grupo: THREE.Group; haciaAdentro: number; largo: number; vBase: number; dibujo: { ancho: number; alto: number; x: number; y: number } }>();
  for (const m of v.muros) {
    if (!m.visible || m.material === 'vacio') continue;
    const dx = m.b.x - m.a.x;
    const dz = m.b.y - m.a.y;
    const largo = Math.hypot(dx, dz);
    const esFrontalPosterior = m.nombre === 'frontal' || m.nombre === 'posterior';
    const largoCaja = largo + (esFrontalPosterior ? 2 * t : 0);
    const sentido = m.nombre === 'frontal' ? { x: 0, z: -1 } : m.nombre === 'posterior' ? { x: 0, z: 1 } : m.nombre === 'izquierdo' ? { x: -1, z: 0 } : { x: 1, z: 0 };
    const objeto = new THREE.Group();
    objeto.position.set((m.a.x + m.b.x) / 2 + (sentido.x * t) / 2, limites.altoM / 2, (m.a.y + m.b.y) / 2 + (sentido.z * t) / 2);
    // rotation.y lleva +X hacia -Z: atan2(-dz, dx) alinea el largo con el muro (ficha `sala3d`).
    objeto.rotation.y = Math.atan2(-dz, dx);
    // Un ventanal de muro a muro se dibuja como el muro de vidrio, aunque el
    // cálculo siga con el material del muro (el panel lo avisa).
    if (m.material === 'vidrio' || m.piezas.some((p) => p.tipo === 'vidrioCompleto')) {
      const marco = mat(0x24272a, { metalness: 0.5, roughness: 0.45 });
      const vidrio = new THREE.MeshStandardMaterial({ color: 0x86b4d2, transparent: true, opacity: 0.38, emissive: 0x1b3a52, emissiveIntensity: 0.5, roughness: 0.08, metalness: 0.2, depthWrite: false });
      const h = limites.altoM;
      for (const y of [-h / 2 + 0.035, h / 2 - 0.035]) objeto.add(en(cajaR(largoCaja, 0.07, 0.07, marco, 0.004), 0, y, 0));
      const n = Math.max(2, Math.round(largo / 1.25));
      for (let i = 0; i <= n; i++) objeto.add(en(cajaR(0.05, h, 0.07, marco, 0.004), -largo / 2 + (i * largo) / n, 0, 0));
      objeto.add(new THREE.Mesh(new THREE.BoxGeometry(largo, h - 0.14, 0.012), vidrio));
    } else {
      const tex = texturaMuro(m.material);
      const texMuro = tex.tex.clone();
      texMuro.repeat.set(largoCaja / tex.ladoM, limites.altoM / tex.ladoM);
      texturasPropias.push(texMuro);
      const malla = new THREE.Mesh(new THREE.BoxGeometry(largoCaja, limites.altoM, t), mat(m.nombre === 'frontal' ? 0xe9e6e1 : 0xffffff, { map: texMuro, roughness: 0.92 }));
      malla.receiveShadow = true;
      objeto.add(malla);
    }
    // Lo que hay en el muro, apoyado en su cara interior. Las piezas miran a
    // +Z: del lado en que el +Z local del muro apunta afuera, se giran media
    // vuelta (y su x cambia de signo).
    const haciaAdentro = m.nombre === 'frontal' || m.nombre === 'derecho' ? 1 : -1;
    const cara = new THREE.Group();
    cara.position.set(0, -limites.altoM / 2, (haciaAdentro * t) / 2);
    cara.rotation.y = haciaAdentro > 0 ? 0 : Math.PI;
    for (const p of m.piezas) {
      if (p.tipo === 'vidrioCompleto') continue;
      const pieza = construirPieza(p);
      const x = haciaAdentro * ((p.u0 + p.u1) / 2 - largo / 2);
      if (!p.id) {
        pieza.position.x = x;
        cara.add(pieza);
        continue;
      }
      // Un elemento suelto: va en su propio grupo, que el arrastre mueve
      // entero (`aplicarPosiciones`), con un volumen invisible algo mayor
      // para tomarlo con facilidad.
      // Lo que ocupa la pieza dibujada (el marco de la puerta y el alféizar de
      // la ventana asoman de su medida): de ahí salen el volumen y el marco.
      const caja = new THREE.Box3().setFromObject(pieza);
      const dibujo = { ancho: caja.max.x - caja.min.x, alto: caja.max.y - caja.min.y, x: (caja.min.x + caja.max.x) / 2, y: (caja.min.y + caja.max.y) / 2 };
      const fondoToque = Math.max(FONDO_TOQUE_ELEMENTO_M, caja.max.z + 0.02);
      const suelto = new THREE.Group();
      suelto.add(pieza);
      const toque = volumenToque(dibujo.ancho + 2 * HOLGURA_TOQUE_ELEMENTO_M, dibujo.alto + 2 * HOLGURA_TOQUE_ELEMENTO_M, fondoToque);
      toque.position.set(dibujo.x, dibujo.y, fondoToque / 2);
      suelto.add(toque);
      suelto.position.x = x;
      const id = p.id;
      suelto.traverse((n) => (n.userData.elementoMuro = id));
      sueltos.set(id, { grupo: suelto, haciaAdentro, largo, vBase: (p.v0 + p.v1) / 2, dibujo });
      cara.add(suelto);
    }
    objeto.add(cara);
    // Tocar el muro (o lo que cuelga de él) lo selecciona en el panel.
    objeto.traverse((n) => (n.userData.superficie = m.nombre));
    grupo.add(objeto);
    const borde = m.nombre === 'frontal' || m.nombre === 'posterior' ? m.a.y : m.a.x;
    const afuera =
      m.nombre === 'frontal'
        ? (c: THREE.Vector3) => c.z < borde
        : m.nombre === 'posterior'
          ? (c: THREE.Vector3) => c.z > borde
          : m.nombre === 'izquierdo'
            ? (c: THREE.Vector3) => c.x < borde
            : (c: THREE.Vector3) => c.x > borde;
    muros.push({ nombre: m.nombre, objeto, afuera });
  }

  // El marco del elemento elegido: un rectángulo arena detrás de la pieza
  // que asoma alrededor. Sólo dibujo: no se toca.
  const marcoElegido = sinToque(
    new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color: ARENA, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 })
    )
  );
  marcoElegido.visible = false;
  grupo.add(marcoElegido);

  // Alfombra sobre el piso (`alfombraDe`): sólo dibujo, con su grano a escala
  // real aunque cambie de tamaño al mover los parlantes o el asiento.
  const telaAlfombra = texturaPiso('alfombra');
  const texAlfombra = telaAlfombra.tex.clone();
  texturasPropias.push(texAlfombra);
  const alfombra = sombreada(new THREE.Mesh(new THREE.BoxGeometry(1, 0.012, 1), mat(0xb9b0a3, { map: texAlfombra, roughness: 1 })), false);
  grupo.add(alfombra);

  // Mueble bajo los parlantes, si van sobre mueble: también lleva los equipos.
  let mueble: THREE.Group | null = null;
  if (v.mueble.visible) {
    mueble = construirMueble(v.mueble.anchoM);
    mueble.add(sombraContacto(v.mueble.anchoM, RACK.fondo));
    grupo.add(mueble);
  }

  // Asiento.
  const asiento = new THREE.Group();
  asiento.add(construirAsiento(v.asiento.tipo));
  asiento.add(sombraContacto(v.asiento.tipo === 'sofa' ? 2.0 : 0.8, 0.8));
  etiquetar(asiento, 'asiento');
  grupo.add(asiento);

  // Rack con sus tres repisas: ampli arriba, streamer y DAC en la del medio.
  // Con los parlantes sobre el mueble, el grupo sólo lleva los equipos, que
  // van en ese mueble (mismas alturas de repisa).
  const rack = new THREE.Group();
  if (!v.mueble.visible) {
    rack.add(construirRack());
    rack.add(sombraContacto(RACK.ancho, RACK.fondo));
  }
  grupo.add(rack);

  // Mesa (comedor), sólo con zona abierta donde quepa.
  const mesa = new THREE.Group();
  mesa.add(construirMesa());
  mesa.add(sombraContacto(1.2, 1.2));
  mesa.visible = v.mesa.visible;
  etiquetar(mesa, 'mesa');
  grupo.add(mesa);

  function slotVacio(padre: THREE.Object3D, x: number, y: number, z: number): SlotEscena {
    const raiz = new THREE.Group();
    raiz.position.set(x, y, z);
    padre.add(raiz);
    const contenido = new THREE.Group();
    raiz.add(contenido);
    return { raiz, contenido, fantasma: new THREE.Group(), sombra: new THREE.Mesh(), emisivos: [], luz: null, presente: false, altoM: 0.2 };
  }

  function llenarParlante(s: SlotEscena, forma: FormaParlante, presente: boolean): void {
    const ancho = forma === 'columna' ? PARLANTE_COLUMNA.ancho : PARLANTE_ATRIL.ancho;
    const fondo = forma === 'columna' ? PARLANTE_COLUMNA.fondo : PARLANTE_ATRIL.fondo;
    const alto = alturaParlante(forma, v.apoyoParlantes);
    s.altoM = alto * 0.75;
    s.sombra = sombraContacto(forma === 'columna' ? 0.4 : 0.34, forma === 'columna' ? 0.44 : 0.38);
    s.raiz.add(s.sombra);
    s.fantasma = silueta(ancho + 0.02, alto, fondo + 0.02);
    s.raiz.add(s.fantasma);
    s.raiz.add(volumenToque(ancho + HOLGURA_TOQUE_M, alto, fondo + HOLGURA_TOQUE_M));
    s.presente = presente;
    if (presente) s.contenido.add(construirParlante(forma, v.apoyoParlantes));
    s.fantasma.visible = !presente;
    s.sombra.visible = presente;
  }

  function llenarElectronica(s: SlotEscena, e: Electronica, presente: boolean): void {
    const [ancho, alto, fondo] = e.medidas;
    s.altoM = alto / 2;
    s.sombra = sombraContacto(ancho * 0.9, fondo * 0.9);
    s.raiz.add(s.sombra);
    s.fantasma = silueta(ancho, alto, fondo);
    s.raiz.add(s.fantasma);
    s.presente = presente;
    if (presente) {
      s.contenido.add(e.g);
      s.emisivos = e.emisivos;
      s.luz = e.luz;
    } else {
      liberarObjeto(e.g);
    }
    s.fantasma.visible = !presente;
    s.sombra.visible = presente;
  }

  const slots = {} as Record<SlotEquipo, SlotEscena>;
  slots.parlanteIzq = slotVacio(grupo, 0, 0, 0);
  slots.parlanteDer = slotVacio(grupo, 0, 0, 0);
  llenarParlante(slots.parlanteIzq, v.parlanteIzq.forma, v.parlanteIzq.presente);
  llenarParlante(slots.parlanteDer, v.parlanteDer.forma, v.parlanteDer.presente);
  etiquetar(slots.parlanteIzq.raiz, 'parlanteIzq');
  etiquetar(slots.parlanteDer.raiz, 'parlanteDer');

  slots.amplificador = slotVacio(rack, 0, RACK_ALTO_SUPERIOR_M, 0);
  slots.streamer = slotVacio(rack, -ANCLA_RACK_SEPARACION_M, RACK_ALTO_MEDIO_M, 0.02);
  slots.dac = slotVacio(rack, ANCLA_RACK_SEPARACION_M, RACK_ALTO_MEDIO_M, 0.02);
  llenarElectronica(slots.amplificador, construirAmplificador(v.amplificador.forma), v.amplificador.presente);
  llenarElectronica(slots.streamer, construirFuente(v.streamer.forma), v.streamer.presente);
  llenarElectronica(slots.dac, construirFuente(v.dac.forma), v.dac.presente);
  // Sobre el mueble, los equipos siguen a los parlantes: no se arrastran solos.
  if (!v.mueble.visible) etiquetar(rack, 'rack');

  // Subwoofers, en el piso: el segundo sólo existe con «Dos iguales»; sin
  // subwoofer, la silueta arena del primero muestra dónde iría. Sólo un
  // subwoofer elegido se toma: su silueta queda junto al parlante derecho en
  // la vista general y le quitaba el toque (prueba en Chrome, bloque 8). Sin
  // volumen de toque: el cubo ya es grande en pantalla.
  for (const k of ['sub1', 'sub2'] as const) {
    const sv = v.subwoofers[k];
    const s = slotVacio(grupo, 0, 0, 0);
    llenarElectronica(s, construirSubwoofer(v.subwoofers.tamano), sv.presente);
    s.raiz.visible = sv.visible;
    if (sv.presente) etiquetar(s.raiz, k);
    slots[k] = s;
  }

  // Mapa de graves: una textura de puntosX × puntosY (un píxel por punto del
  // motor, suavizado por la GPU) en un plano sobre el piso y la alfombra, como
  // en la maqueta. Transparente y sin escribir profundidad: los muebles lo tapan.
  const lienzoGraves = document.createElement('canvas');
  let texGraves: THREE.CanvasTexture | null = null;
  const materialGraves = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false });
  const planoGraves = sinToque(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), materialGraves));
  planoGraves.rotation.x = -Math.PI / 2;
  planoGraves.renderOrder = 1;
  planoGraves.visible = false;
  grupo.add(planoGraves);
  let nivelesPintados: readonly number[] | null = null;

  function ponerMapaGraves(m: MapaGravesEscena | null | undefined): void {
    if (!m) {
      planoGraves.visible = false;
      return;
    }
    planoGraves.scale.set(m.anchoM, m.largoM, 1);
    planoGraves.position.set(m.anchoM / 2, 0.016, m.largoM / 2);
    planoGraves.visible = true;
    if (m.nivelesDb === nivelesPintados && texGraves) return;
    const nuevoTamano = lienzoGraves.width !== m.puntosX || lienzoGraves.height !== m.puntosY;
    if (nuevoTamano) {
      lienzoGraves.width = m.puntosX;
      lienzoGraves.height = m.puntosY;
    }
    const ctx = lienzoGraves.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(m.puntosX, m.puntosY);
    // La fila 0 del lienzo queda junto al muro de los parlantes: con el plano
    // tendido (rotation.x = −π/2) el borde de arriba de la textura mira a −Z.
    m.nivelesDb.forEach((db, k) => img.data.set(colorMapaGraves(db), k * 4));
    ctx.putImageData(img, 0, 0);
    if (!texGraves || nuevoTamano) {
      texGraves?.dispose();
      texGraves = new THREE.CanvasTexture(lienzoGraves);
      texGraves.colorSpace = THREE.SRGBColorSpace;
      texGraves.magFilter = THREE.LinearFilter;
      texGraves.minFilter = THREE.LinearFilter;
      texGraves.generateMipmaps = false;
      materialGraves.map = texGraves;
      materialGraves.needsUpdate = true;
    } else {
      texGraves.needsUpdate = true;
    }
    nivelesPintados = m.nivelesDb;
  }

  // Líneas que se rehacen en cada movimiento: triángulo y cables.
  const lineas = new THREE.Group();
  grupo.add(lineas);
  const cables: THREE.Mesh[] = [];
  const etiquetas: PuntosEtiqueta = { ancho: new THREE.Vector3(), fondo: new THREE.Vector3(), alto: new THREE.Vector3(), angulo: new THREE.Vector3(), cotas: [] };

  function rehacerLineas(vv: DisposicionVisualSala3d, ex: ExtrasEscena): void {
    lineas.children.forEach((c) => liberarObjeto(c));
    lineas.clear();
    cables.length = 0;
    const y = vv.alturaEscuchaM;
    const izq = vv.parlanteIzq.posicion;
    const der = vv.parlanteDer.posicion;
    const asientoP = vv.asiento.posicion;
    const P = [new THREE.Vector3(izq.x, y, izq.y), new THREE.Vector3(asientoP.x, y, asientoP.y), new THREE.Vector3(der.x, y, der.y)];
    for (const [a, b] of [[0, 1], [2, 1], [0, 2]] as const) {
      const material = new THREE.LineDashedMaterial({ color: ex.tonoTriangulo === 'ok' ? TONO.ok : TONO.warn, dashSize: 0.09, gapSize: 0.06, transparent: true, opacity: 0.85 });
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([P[a]!, P[b]!]), material);
      l.computeLineDistances();
      lineas.add(sinToque(l));
    }
    // En el piso, dentro del triángulo: a la altura de escucha tapaba el atril
    // del parlante izquierdo (`puntoEtiquetaAngulo`).
    const pe = puntoEtiquetaAngulo(izq, der, asientoP);
    etiquetas.angulo.set(pe.x, pe.z, pe.y);

    // Cables por el piso, del rack a cada parlante, con el color del resultado.
    if (vv.amplificador.presente) {
      const r = vv.amplificador.posicion;
      const c = ex.tonoCable ? TONO[ex.tonoCable] : TONO.nulo;
      for (const [k, lado] of [['parlanteIzq', -1], ['parlanteDer', 1]] as const) {
        if (!vv[k].presente) continue;
        const p = vv[k].posicion;
        const a = new THREE.Vector3(r.x + lado * 0.12, RACK_ALTO_SUPERIOR_M + 0.03, r.y - 0.15);
        const b = new THREE.Vector3(p.x, 0.25, p.y - 0.1);
        const q = (k2: number) => new THREE.Vector3(a.x + (b.x - a.x) * k2, 0.012, a.z + (b.z - a.z) * k2);
        const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, q(0.12), q(0.5), q(0.88), b]), 48, 0.008, 6), mat(c, { roughness: 0.45 }));
        // Qué parlante alimenta: la animación de entrada lo dibuja de a poco.
        m.userData.slot = k;
        lineas.add(sinToque(m));
        cables.push(m);
      }
      // Del rack a la entrada de atrás de cada subwoofer, también por el piso.
      for (const k of ['sub1', 'sub2'] as const) {
        const sv = vv.subwoofers[k];
        if (!sv.presente || !sv.visible) continue;
        const atras = -Math.cos(sv.anguloRad) * (LADO_SUBWOOFER_M[vv.subwoofers.tamano] / 2 + 0.01);
        const a = new THREE.Vector3(r.x, RACK_ALTO_SUPERIOR_M + 0.03, r.y - 0.15);
        const b = new THREE.Vector3(sv.posicion.x, PIES_SUBWOOFER_M + 0.08, sv.posicion.y + atras);
        const q = (k2: number) => new THREE.Vector3(a.x + (b.x - a.x) * k2, 0.012, a.z + (b.z - a.z) * k2);
        const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, q(0.12), q(0.5), q(0.88), b]), 48, 0.006, 6), mat(COLOR_CABLE_SUB, { roughness: 0.5 }));
        m.userData.slot = k;
        lineas.add(sinToque(m));
        cables.push(m);
      }
    }

    // «Ver el sonido»: parlante → punto de rebote → oído, con una marca donde
    // rebota, del color de cómo sale en la regla de reflexiones del motor.
    for (const r of ex.reflexiones ?? []) {
      const material = new THREE.MeshBasicMaterial({ color: COLOR_REFLEXION[r.estado], transparent: true, opacity: 0.92 });
      const desde = v3(r.desde);
      const punto = v3(r.punto);
      const hasta = v3(r.hasta);
      for (const [a, b] of [[desde, punto], [punto, hasta]] as const) {
        if (a.distanceTo(b) < 1e-3) continue;
        lineas.add(sinToque(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, 0.007, 6), material)));
      }
      lineas.add(sinToque(en(new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), material), punto.x, punto.y, punto.z)));
    }

    // «Medidas»: del centro del objeto al muro, sobre el piso, con topes en
    // las dos puntas; se dibujan encima de todo para leerse en cualquier vista.
    etiquetas.cotas.length = 0;
    const cotas = ex.cotas ?? [];
    if (cotas.length > 0) {
      const puntos: THREE.Vector3[] = [];
      const ALTO_COTA_M = 0.025;
      const TOPE_M = 0.06;
      for (const c of cotas) {
        const a = new THREE.Vector3(c.a.x, ALTO_COTA_M, c.a.y);
        const b = new THREE.Vector3(c.b.x, ALTO_COTA_M, c.b.y);
        const largo = a.distanceTo(b);
        if (largo < 1e-3) continue;
        // Perpendicular a la cota, en el piso.
        const n = new THREE.Vector3(-(b.z - a.z) / largo, 0, (b.x - a.x) / largo).multiplyScalar(TOPE_M);
        puntos.push(a, b, a.clone().add(n), a.clone().sub(n), b.clone().add(n), b.clone().sub(n));
        etiquetas.cotas.push({ punto: a.clone().add(b).multiplyScalar(0.5), texto: c.texto });
      }
      if (puntos.length > 0) {
        const trazo = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(puntos), new THREE.LineBasicMaterial({ color: COLOR_COTA, depthTest: false, transparent: true }));
        trazo.renderOrder = 10;
        lineas.add(sinToque(trazo));
      }
    }
  }

  function aplicarPosiciones(vv: DisposicionVisualSala3d, ex: ExtrasEscena): void {
    const asientoP = vv.asiento.posicion;
    for (const k of ['parlanteIzq', 'parlanteDer'] as const) {
      const p = vv[k].posicion;
      slots[k].raiz.position.set(p.x, 0, p.y);
      // Hacia el asiento o con el ángulo fijo de Mi sala (sólo dibujo).
      slots[k].raiz.rotation.y = k === 'parlanteIzq' ? vv.giro.izqRad : vv.giro.derRad;
    }
    const izq = vv.parlanteIzq.posicion;
    const der = vv.parlanteDer.posicion;
    if (mueble) {
      mueble.position.set(vv.mueble.centro.x, 0, vv.mueble.centro.y);
      mueble.rotation.y = -vv.mueble.anguloRad;
    }
    asiento.position.set(asientoP.x, 0, asientoP.y);
    // Frente del asiento (+Z local) hacia el punto medio de los parlantes: el
    // mismo giro que usa su huella para no atravesar nada (`huellas.ts`).
    asiento.rotation.y = giroAsiento(asientoP, izq, der);
    const a = vv.alfombra;
    alfombra.visible = a.visible;
    alfombra.scale.set(a.anchoM, 1, a.fondoM);
    alfombra.position.set(a.centro.x, 0.006, a.centro.y);
    alfombra.rotation.y = a.anguloRad;
    texAlfombra.repeat.set(a.anchoM / telaAlfombra.ladoM, a.fondoM / telaAlfombra.ladoM);
    rack.position.set(vv.amplificador.posicion.x, 0, vv.amplificador.posicion.y);
    // `rotation.y = -θ` lleva el +X local a la dirección izquierdo → derecho.
    rack.rotation.y = vv.mueble.visible ? -vv.mueble.anguloRad : 0;
    mesa.position.set(vv.mesa.posicion.x, 0, vv.mesa.posicion.y);
    for (const k of ['sub1', 'sub2'] as const) {
      const sv = vv.subwoofers[k];
      slots[k].raiz.position.set(sv.posicion.x, 0, sv.posicion.y);
      // El frente (+Z local) hacia adentro de la sala.
      slots[k].raiz.rotation.y = sv.anguloRad;
    }
    // Los elementos sueltos de cada muro, a lo largo de su muro y a su
    // altura; el elegido, con el marco detrás.
    const elegido = ex.elementoElegido ? sueltos.get(ex.elementoElegido) : undefined;
    for (const m of vv.muros) {
      for (const p of m.piezas) {
        const s = p.id ? sueltos.get(p.id) : undefined;
        if (!s) continue;
        s.grupo.position.x = s.haciaAdentro * ((p.u0 + p.u1) / 2 - s.largo / 2);
        s.grupo.position.y = (p.v0 + p.v1) / 2 - s.vBase;
      }
    }
    if (elegido) {
      if (marcoElegido.parent !== elegido.grupo) elegido.grupo.add(marcoElegido);
      marcoElegido.scale.set(elegido.dibujo.ancho + 2 * MARCO_ELEGIDO_M, elegido.dibujo.alto + 2 * MARCO_ELEGIDO_M, 1);
      marcoElegido.position.set(elegido.dibujo.x, elegido.dibujo.y, 0.004);
      marcoElegido.visible = true;
    } else {
      if (marcoElegido.parent !== grupo) grupo.add(marcoElegido);
      marcoElegido.visible = false;
    }
    rehacerLineas(vv, ex);
    ponerMapaGraves(ex.mapaGraves);
  }

  aplicarPosiciones(v, extras);
  etiquetas.ancho.set(cx, 0.02, limites.y1 + 0.18);
  etiquetas.fondo.set(limites.x1 + 0.18, 0.02, cz);
  etiquetas.alto.set(limites.x0, limites.altoM * 0.6, limites.y0);

  return {
    grupo,
    limites,
    slots,
    cables,
    etiquetas,
    focoDe(slot: SlotEquipo): THREE.Vector3 {
      const s = slots[slot];
      const p = new THREE.Vector3();
      s.raiz.getWorldPosition(p);
      p.y += s.altoM;
      return p;
    },
    moverEquipos: aplicarPosiciones,
    ocultarMurosCercanos(camara: THREE.Vector3, planta: boolean): void {
      for (const m of muros) m.objeto.visible = planta || !m.afuera(camara);
    },
    muroOcultoDesde(muro: MuroTocado, camara: THREE.Vector3): boolean {
      return muros.some((m) => m.nombre === muro && m.afuera(camara));
    },
    extraerContenido(slot: SlotEquipo): THREE.Group | null {
      const s = slots[slot];
      if (!s.presente || s.contenido.children.length === 0) return null;
      const viejo = s.contenido;
      const mundo = new THREE.Vector3();
      const giro = new THREE.Quaternion();
      viejo.getWorldPosition(mundo);
      viejo.getWorldQuaternion(giro);
      s.raiz.remove(viejo);
      viejo.position.copy(mundo);
      viejo.quaternion.copy(giro);
      s.contenido = new THREE.Group();
      s.raiz.add(s.contenido);
      s.presente = false;
      return viejo;
    },
    dispose(): void {
      texturasPropias.forEach((x) => x.dispose());
      texGraves?.dispose();
      liberarObjeto(grupo);
    },
  };
}

// ---- cámaras ----

export interface CamarasSala3d {
  perspectiva: THREE.PerspectiveCamera;
  ortografica: THREE.OrthographicCamera;
}

/** Lente de unos 36° de campo vertical, para no deformar los muros (spec,
 * «Cámara»); la planta, sin perspectiva. */
export function crearCamaras(): CamarasSala3d {
  return { perspectiva: new THREE.PerspectiveCamera(36, 1, 0.1, 80), ortografica: new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 80) };
}

// ---- luz ----

export interface Iluminacion {
  ajustar(limites: LimitesSala): void;
  /** Las sombras suaves de la luz principal (ADR-023). Apagadas, no se dibuja
   * el mapa de sombras y se libera; los materiales se vuelven a compilar sin
   * él (three lo nota por el cambio de `castShadow`). Las sombras de contacto
   * bajo cada objeto (`sombra` de cada equipo) son otra cosa y no cambian.
   * `true` si cambió algo. */
  ponerSombras(encendidas: boolean): boolean;
  dispose(): void;
}

/**
 * Luz de maqueta de noche (spec, «Luz»): una principal cálida (#ffe2bd)
 * desde arriba con sombras suaves, una ambiente pareja para que ninguna cara
 * quede negra, un relleno frío muy tenue y un entorno de reflejos discreto
 * para metal, vidrio y laca. Intensidades en las unidades físicas de esta
 * versión de three.js (no las del r128 del prototipo): ajustadas mirando el
 * resultado, como pide la especificación.
 */
export function crearIluminacion(escena: THREE.Scene, renderer: THREE.WebGLRenderer, entorno: THREE.Texture | null): Iluminacion {
  escena.background = new THREE.Color(0x0b0c0c);
  if (entorno) {
    escena.environment = entorno;
    escena.environmentIntensity = 0.32;
  }
  const ambiente = new THREE.HemisphereLight(0xfff1de, 0x2a2622, 1.9);
  const principal = new THREE.SpotLight(0xffe2bd, 5.2, 0, 0.95, 0.75, 0);
  principal.castShadow = true;
  principal.shadow.mapSize.set(2048, 2048);
  principal.shadow.bias = -0.0005;
  principal.shadow.normalBias = 0.02;
  principal.shadow.radius = 6;
  const relleno = new THREE.DirectionalLight(0xbfd2e6, 0.55);
  escena.add(ambiente, principal, principal.target, relleno, relleno.target);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  return {
    ajustar(limites: LimitesSala): void {
      const cx = (limites.x0 + limites.x1) / 2;
      const cz = (limites.y0 + limites.y1) / 2;
      const lado = Math.max(limites.x1 - limites.x0, limites.y1 - limites.y0);
      principal.position.set(cx + lado * 0.08, limites.altoM + 2.6 + lado * 0.25, cz + lado * 0.15);
      principal.target.position.set(cx, 0, cz - lado * 0.05);
      principal.angle = Math.min(1.1, Math.atan((lado * 0.85) / (limites.altoM + 2.6)) + 0.2);
      principal.shadow.camera.near = 0.5;
      principal.shadow.camera.far = limites.altoM + 8 + lado;
      principal.shadow.camera.updateProjectionMatrix();
      relleno.position.set(cx + lado, limites.altoM + 1.5, cz + lado * 1.4);
      relleno.target.position.set(cx, 0, cz);
    },
    ponerSombras(encendidas: boolean): boolean {
      if (principal.castShadow === encendidas) return false;
      principal.castShadow = encendidas;
      renderer.shadowMap.enabled = encendidas;
      if (!encendidas) {
        principal.shadow.map?.dispose();
        principal.shadow.map = null;
      }
      return true;
    },
    dispose(): void {
      principal.shadow.map?.dispose();
      escena.remove(ambiente, principal, principal.target, relleno, relleno.target);
    },
  };
}
