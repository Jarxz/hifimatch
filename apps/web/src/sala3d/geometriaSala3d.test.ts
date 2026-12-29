import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularDisposicion, MARGEN_MURO_MIN_M } from '../../../../packages/engine/src/sala.ts';
import {
  construirDisposicionVisual,
  FORMA_PARLANTE_POR_DEFECTO,
  FORMA_AMPLIFICADOR_POR_DEFECTO,
  FORMA_FUENTE_POR_DEFECTO,
  ANCLA_RACK_SEPARACION_M,
  giroParlantesRad,
  anguloHaciaAsientoGrados,
  cruceEjes,
  alfombraDe,
  piezasDeMuro,
  lineasReflexion,
  estadoReflexion,
  MARGEN_SUBWOOFER_M,
  colorMapaGraves,
  puntoEtiquetaAngulo,
  FRACCION_ETIQUETA_ANGULO,
  ALTURA_ETIQUETA_ANGULO_M,
} from './geometriaSala3d.ts';
import { evaluarFiltroPeine, FILTRO_PEINE_ALPHA_REFLECTANTE_MAX } from '../../../../packages/engine/src/colocacion.ts';
import { calcularDisposicionManual } from '../../../../packages/engine/src/sala.ts';
import { gradosARadianes } from '../../../../packages/engine/src/unidades.ts';

const SALA = { anchoM: 3.6, largoM: 5.0, altoM: 2.4 };
const DISP = calcularDisposicion(SALA);

const ESTADO_BASE = {
  abiertaHacia: 'cerrada' as const,
  tamanoAperturaM: 3.5,
  muroFrontal: 'yesoCarton' as const,
  muroPosterior: 'yesoCarton' as const,
  muroIzquierdo: 'yesoCarton' as const,
  muroDerecho: 'vidrio' as const,
  elementoMuroFrontal: 'liso' as const,
  elementoMuroPosterior: 'liso' as const,
  elementoMuroIzquierdo: 'liso' as const,
  elementoMuroDerecho: 'ventanalCompleto' as const,
  piso: 'alfombra' as const,
  techo: 'yesoCarton' as const,
  apoyoParlantes: 'atril' as const,
  asiento: 'sillon' as const,
};

const SIN_EQUIPOS = {
  amplificador: { presente: false, forma: FORMA_AMPLIFICADOR_POR_DEFECTO },
  streamer: { presente: false, forma: FORMA_FUENTE_POR_DEFECTO },
  dac: { presente: false, forma: FORMA_FUENTE_POR_DEFECTO },
};
const PARLANTE_AUSENTE = { presente: false, forma: FORMA_PARLANTE_POR_DEFECTO };

test('construirDisposicionVisual: sala cerrada — límites iguales a la sala, los 4 muros visibles', () => {
  const v = construirDisposicionVisual(SALA, DISP, ESTADO_BASE, PARLANTE_AUSENTE, PARLANTE_AUSENTE, SIN_EQUIPOS);
  assert.deepEqual(v.limites, { x0: 0, x1: 3.6, y0: 0, y1: 5.0, altoM: 2.4 });
  assert.ok(v.muros.every((m) => m.visible));
});

test('construirDisposicionVisual: abierta hacia atrás — y1 se extiende por tamanoAperturaM y sólo el muro posterior queda invisible', () => {
  const v = construirDisposicionVisual(SALA, DISP, { ...ESTADO_BASE, abiertaHacia: 'atras', tamanoAperturaM: 2 }, PARLANTE_AUSENTE, PARLANTE_AUSENTE, SIN_EQUIPOS);
  assert.equal(v.limites.y1, 5.0 + 2);
  assert.equal(v.limites.x0, 0);
  assert.equal(v.limites.x1, 3.6);
  const porNombre = Object.fromEntries(v.muros.map((m) => [m.nombre, m.visible]));
  assert.deepEqual(porNombre, { frontal: true, posterior: false, izquierdo: true, derecho: true });
});

test('construirDisposicionVisual: abierta hacia izquierda — x0 se extiende y el muro izquierdo queda invisible', () => {
  const v = construirDisposicionVisual(SALA, DISP, { ...ESTADO_BASE, abiertaHacia: 'izquierda', tamanoAperturaM: 1.5 }, PARLANTE_AUSENTE, PARLANTE_AUSENTE, SIN_EQUIPOS);
  assert.equal(v.limites.x0, -1.5);
  assert.equal(v.limites.y1, 5.0);
  const porNombre = Object.fromEntries(v.muros.map((m) => [m.nombre, m.visible]));
  assert.deepEqual(porNombre, { frontal: true, posterior: true, izquierdo: false, derecho: true });
});

test('construirDisposicionVisual: abierta hacia derecha — x1 se extiende y el muro derecho queda invisible', () => {
  const v = construirDisposicionVisual(SALA, DISP, { ...ESTADO_BASE, abiertaHacia: 'derecha', tamanoAperturaM: 1 }, PARLANTE_AUSENTE, PARLANTE_AUSENTE, SIN_EQUIPOS);
  assert.equal(v.limites.x1, 3.6 + 1);
  const porNombre = Object.fromEntries(v.muros.map((m) => [m.nombre, m.visible]));
  assert.deepEqual(porNombre, { frontal: true, posterior: true, izquierdo: true, derecho: false });
});

test('construirDisposicionVisual: el muro frontal nunca es invisible, sea cual sea abiertaHacia', () => {
  for (const abiertaHacia of ['cerrada', 'atras', 'izquierda', 'derecha'] as const) {
    const v = construirDisposicionVisual(SALA, DISP, { ...ESTADO_BASE, abiertaHacia }, PARLANTE_AUSENTE, PARLANTE_AUSENTE, SIN_EQUIPOS);
    assert.equal(v.muros.find((m) => m.nombre === 'frontal')!.visible, true);
  }
});

test('construirDisposicionVisual: cada muro lleva el material y elemento del campo de Estado correspondiente', () => {
  const v = construirDisposicionVisual(SALA, DISP, ESTADO_BASE, PARLANTE_AUSENTE, PARLANTE_AUSENTE, SIN_EQUIPOS);
  const porNombre = Object.fromEntries(v.muros.map((m) => [m.nombre, m]));
  assert.equal(porNombre.derecho!.material, 'vidrio');
  assert.equal(porNombre.derecho!.elemento, 'ventanalCompleto');
  assert.equal(porNombre.izquierdo!.material, 'yesoCarton');
  assert.equal(porNombre.izquierdo!.elemento, 'liso');
});

test('construirDisposicionVisual: parlante ausente usa la forma por defecto y presente=false', () => {
  const v = construirDisposicionVisual(SALA, DISP, ESTADO_BASE, PARLANTE_AUSENTE, PARLANTE_AUSENTE, SIN_EQUIPOS);
  assert.equal(v.parlanteIzq.presente, false);
  assert.equal(v.parlanteIzq.forma, FORMA_PARLANTE_POR_DEFECTO);
  assert.equal(v.parlanteDer.presente, false);
});

test('construirDisposicionVisual: parlante presente conserva su forma real, no la por defecto', () => {
  const v = construirDisposicionVisual(SALA, DISP, ESTADO_BASE, { presente: true, forma: 'columna' }, { presente: true, forma: 'columna' }, SIN_EQUIPOS);
  assert.equal(v.parlanteIzq.presente, true);
  assert.equal(v.parlanteIzq.forma, 'columna');
});

test('construirDisposicionVisual: las posiciones de los parlantes y el asiento son las que ya calcula sala.ts, sin modificar', () => {
  const v = construirDisposicionVisual(SALA, DISP, ESTADO_BASE, PARLANTE_AUSENTE, PARLANTE_AUSENTE, SIN_EQUIPOS);
  assert.deepEqual(v.parlanteIzq.posicion, DISP.parlanteIzq);
  assert.deepEqual(v.parlanteDer.posicion, DISP.parlanteDer);
  assert.deepEqual(v.asiento.posicion, DISP.puntoDulce);
  assert.equal(v.asiento.tipo, 'sillon');
  assert.equal(v.alturaEscuchaM, DISP.alturaM);
});

test('construirDisposicionVisual: amplificador/streamer/DAC se agrupan en el ancla del rack, separados en X y nunca coincidentes', () => {
  const v = construirDisposicionVisual(
    SALA,
    DISP,
    ESTADO_BASE,
    PARLANTE_AUSENTE,
    PARLANTE_AUSENTE,
    { amplificador: { presente: true, forma: 'tubos' }, streamer: { presente: true, forma: 'ancho' }, dac: { presente: true, forma: 'compacto' } }
  );
  assert.equal(v.amplificador.forma, 'tubos');
  assert.equal(v.streamer.forma, 'ancho');
  assert.equal(v.dac.forma, 'compacto');
  const xs = [v.amplificador.posicion.x, v.streamer.posicion.x, v.dac.posicion.x];
  assert.equal(new Set(xs).size, 3);
  // Mismo Y (mismo "mueble"), todos frente a la sala.
  assert.equal(v.amplificador.posicion.y, v.streamer.posicion.y);
  assert.equal(v.amplificador.posicion.y, v.dac.posicion.y);
});

test('construirDisposicionVisual: apoyoParlantes pasa tal cual desde Estado', () => {
  const v = construirDisposicionVisual(SALA, DISP, { ...ESTADO_BASE, apoyoParlantes: 'mueble' }, PARLANTE_AUSENTE, PARLANTE_AUSENTE, SIN_EQUIPOS);
  assert.equal(v.apoyoParlantes, 'mueble');
});

test('construirDisposicionVisual: sin rackPosicion/mesaPosicion, el rack y la mesa quedan en su ancla por defecto', () => {
  const v = construirDisposicionVisual(SALA, DISP, ESTADO_BASE, PARLANTE_AUSENTE, PARLANTE_AUSENTE, SIN_EQUIPOS);
  assert.deepEqual(v.amplificador.posicion, { x: SALA.anchoM / 2, y: 0.3 });
  assert.deepEqual(v.mesa.posicion, { x: SALA.anchoM - 0.6, y: SALA.largoM - 0.6 });
});

test('construirDisposicionVisual: con rackPosicion, el rack se mueve ahí y streamer/DAC conservan su offset relativo', () => {
  const v = construirDisposicionVisual(
    SALA,
    DISP,
    ESTADO_BASE,
    PARLANTE_AUSENTE,
    PARLANTE_AUSENTE,
    { amplificador: { presente: true, forma: 'tubos' }, streamer: { presente: true, forma: 'ancho' }, dac: { presente: true, forma: 'compacto' } },
    { x: 1.2, y: 2.5 }
  );
  assert.deepEqual(v.amplificador.posicion, { x: 1.2, y: 2.5 });
  assert.deepEqual(v.streamer.posicion, { x: 1.2 - 0.3, y: 2.5 });
  assert.deepEqual(v.dac.posicion, { x: 1.2 + 0.3, y: 2.5 });
});

test('construirDisposicionVisual: con mesaPosicion, la mesa se mueve ahí sin afectar al rack', () => {
  const v = construirDisposicionVisual(SALA, DISP, ESTADO_BASE, PARLANTE_AUSENTE, PARLANTE_AUSENTE, SIN_EQUIPOS, undefined, { x: 0.8, y: 1.1 });
  assert.deepEqual(v.mesa.posicion, { x: 0.8, y: 1.1 });
  assert.deepEqual(v.amplificador.posicion, { x: SALA.anchoM / 2, y: 0.3 });
});

test('construirDisposicionVisual: el rack no es un punto — con el centro apenas a MARGEN_MURO_MIN_M+ANCLA_RACK_SEPARACION_M de la pared (el margen ampliado que usa entrada.ts al arrastrar), streamer/DAC quedan justo dentro, nunca negativos', () => {
  const xCentroEnElLimite = MARGEN_MURO_MIN_M + ANCLA_RACK_SEPARACION_M;
  const v = construirDisposicionVisual(
    SALA,
    DISP,
    ESTADO_BASE,
    PARLANTE_AUSENTE,
    PARLANTE_AUSENTE,
    { amplificador: { presente: true, forma: 'tubos' }, streamer: { presente: true, forma: 'ancho' }, dac: { presente: true, forma: 'compacto' } },
    { x: xCentroEnElLimite, y: 0.3 }
  );
  assert.ok(v.streamer.posicion.x >= MARGEN_MURO_MIN_M - 1e-9, `streamer.posicion.x=${v.streamer.posicion.x} quedó antes del margen de pared`);
  assert.equal(Math.round(v.streamer.posicion.x * 1e6) / 1e6, MARGEN_MURO_MIN_M);
});

// ---- parlantes sobre el mueble: un solo mueble para parlantes y equipos ----

const CON_EQUIPOS = {
  amplificador: { presente: true, forma: FORMA_AMPLIFICADOR_POR_DEFECTO },
  streamer: { presente: true, forma: FORMA_FUENTE_POR_DEFECTO },
  dac: { presente: true, forma: FORMA_FUENTE_POR_DEFECTO },
};
const PARLANTE_ATRIL = { presente: true, forma: 'atril' as const };

test('mueble: con los parlantes sobre el mueble, los equipos van en ese mueble, entre los dos parlantes, e ignoran la posición del rack', () => {
  const v = construirDisposicionVisual(SALA, DISP, { ...ESTADO_BASE, apoyoParlantes: 'mueble' }, PARLANTE_ATRIL, PARLANTE_ATRIL, CON_EQUIPOS, { x: 0.9, y: 0.4 });
  const medio = { x: (DISP.parlanteIzq.x + DISP.parlanteDer.x) / 2, y: (DISP.parlanteIzq.y + DISP.parlanteDer.y) / 2 };
  assert.equal(v.mueble.visible, true);
  assert.deepEqual(v.mueble.centro, medio);
  assert.deepEqual(v.amplificador.posicion, medio);
  assert.ok(Math.abs(v.mueble.anchoM - (Math.hypot(DISP.parlanteDer.x - DISP.parlanteIzq.x, DISP.parlanteDer.y - DISP.parlanteIzq.y) + 0.5)) < 1e-12);
});

test('mueble: streamer y DAC siguen el giro del mueble cuando los parlantes no están a la misma profundidad', () => {
  const izq = { x: 1.0, y: 1.0 };
  const der = { x: 2.6, y: 1.6 };
  const disp = { ...DISP, parlanteIzq: izq, parlanteDer: der };
  const v = construirDisposicionVisual(SALA, disp, { ...ESTADO_BASE, apoyoParlantes: 'mueble' }, PARLANTE_ATRIL, PARLANTE_ATRIL, CON_EQUIPOS);
  const largo = Math.hypot(der.x - izq.x, der.y - izq.y);
  const ux = (der.x - izq.x) / largo;
  const uy = (der.y - izq.y) / largo;
  const c = v.mueble.centro;
  assert.ok(Math.abs(v.streamer.posicion.x - (c.x - ux * ANCLA_RACK_SEPARACION_M)) < 1e-12);
  assert.ok(Math.abs(v.streamer.posicion.y - (c.y - uy * ANCLA_RACK_SEPARACION_M)) < 1e-12);
  assert.ok(Math.abs(v.dac.posicion.x - (c.x + ux * ANCLA_RACK_SEPARACION_M)) < 1e-12);
  assert.ok(Math.abs(v.dac.posicion.y - (c.y + uy * ANCLA_RACK_SEPARACION_M)) < 1e-12);
  assert.ok(Math.abs(v.mueble.anguloRad - Math.atan2(der.y - izq.y, der.x - izq.x)) < 1e-12);
});

test('mueble: en atriles no hay mueble y los equipos vuelven al rack (su posición guardada se respeta)', () => {
  const rack = { x: 0.9, y: 0.4 };
  const v = construirDisposicionVisual(SALA, DISP, ESTADO_BASE, PARLANTE_ATRIL, PARLANTE_ATRIL, CON_EQUIPOS, rack);
  assert.equal(v.mueble.visible, false);
  assert.deepEqual(v.amplificador.posicion, rack);
});

test('mueble: un parlante de columna no se apoya en un mueble — sin mueble, los equipos quedan en el rack', () => {
  const columna = { presente: true, forma: 'columna' as const };
  const v = construirDisposicionVisual(SALA, DISP, { ...ESTADO_BASE, apoyoParlantes: 'mueble' }, columna, columna, CON_EQUIPOS);
  assert.equal(v.mueble.visible, false);
  assert.notDeepEqual(v.amplificador.posicion, v.mueble.centro);
});

// ---- giro de los parlantes ----

const IZQ = { x: 1, y: 1 };
const DER = { x: 3, y: 1 };
const ASIENTO = { x: 2, y: 3 };
const cerca = (a: number, b: number, tol = 1e-9) => Math.abs(a - b) <= tol;

test('giro hacia el asiento: cada parlante mira exactamente al asiento (frente = +Z local)', () => {
  const g = giroParlantesRad(IZQ, DER, ASIENTO, 'asiento', 0);
  assert.ok(cerca(g.izqRad, Math.atan2(1, 2)));
  assert.ok(cerca(g.derRad, Math.atan2(-1, 2)));
});

test('giro fijo: el izquierdo gira +θ hacia adentro y el derecho −θ; 0° = derechos hacia el fondo', () => {
  const g = giroParlantesRad(IZQ, DER, ASIENTO, 'fijo', 20);
  assert.ok(cerca(g.izqRad, gradosARadianes(20)));
  assert.ok(cerca(g.derRad, -gradosARadianes(20)));
  const recto = giroParlantesRad(IZQ, DER, ASIENTO, 'fijo', 0);
  assert.deepEqual([recto.izqRad, recto.derRad], [0, -0]);
});

test('el ángulo que apunta al asiento, en grados, para pasar a «ángulo fijo» sin salto', () => {
  assert.ok(cerca(anguloHaciaAsientoGrados(IZQ, DER, ASIENTO), (Math.atan2(1, 2) * 180) / Math.PI));
});

test('cruce de los ejes: en el asiento, delante, detrás o nunca', () => {
  const enAsiento = giroParlantesRad(IZQ, DER, ASIENTO, 'asiento', 0);
  assert.equal(cruceEjes(IZQ, DER, ASIENTO, enAsiento.izqRad, enAsiento.derRad).tipo, 'enElAsiento');
  // 45°: se cruzan en y = 2, un metro antes del asiento.
  const a45 = giroParlantesRad(IZQ, DER, ASIENTO, 'fijo', 45);
  const c45 = cruceEjes(IZQ, DER, ASIENTO, a45.izqRad, a45.derRad);
  assert.equal(c45.tipo, 'delante');
  assert.ok(cerca(c45.distanciaM, 1, 1e-9));
  // 20°: y = 1 + 1/tan(20°) ≈ 3,747, detrás del asiento.
  const a20 = giroParlantesRad(IZQ, DER, ASIENTO, 'fijo', 20);
  const c20 = cruceEjes(IZQ, DER, ASIENTO, a20.izqRad, a20.derRad);
  assert.equal(c20.tipo, 'detras');
  assert.ok(cerca(c20.distanciaM, 1 / Math.tan(gradosARadianes(20)) - 2, 1e-9));
  // 0°: paralelos, no se cruzan.
  assert.equal(cruceEjes(IZQ, DER, ASIENTO, 0, 0).tipo, 'noSeCruzan');
});

// ---- alfombra ----

test('la alfombra va entre los parlantes y el asiento, girada hacia ellos, sin salirse de la sala', () => {
  const a = alfombraDe(IZQ, DER, ASIENTO, 4, true, 'maderaLaminado');
  assert.equal(a.visible, true);
  assert.deepEqual(a.centro, { x: 2, y: 2 });
  assert.ok(cerca(a.anguloRad, Math.atan2(0, -2)));
  assert.ok(cerca(a.anchoM, Math.max(2 * 0.95, 1.2)));
  assert.ok(cerca(a.fondoM, 2 * 0.72));
  assert.ok(alfombraDe({ x: 0.3, y: 1 }, { x: 6.7, y: 1 }, { x: 3.5, y: 4 }, 7, true, 'hormigon').anchoM <= 7 - 0.4);
});

test('sin alfombra: apagada, o el piso ya es de alfombra', () => {
  assert.equal(alfombraDe(IZQ, DER, ASIENTO, 4, false, 'maderaLaminado').visible, false);
  assert.equal(alfombraDe(IZQ, DER, ASIENTO, 4, true, 'alfombra').visible, false);
});

test('construirDisposicionVisual: trae el giro y la alfombra; sin esos campos, al asiento y con alfombra', () => {
  const v = construirDisposicionVisual(SALA, DISP, { ...ESTADO_BASE, piso: 'maderaLaminado' }, PARLANTE_AUSENTE, PARLANTE_AUSENTE, SIN_EQUIPOS);
  const g = giroParlantesRad(DISP.parlanteIzq, DISP.parlanteDer, DISP.puntoDulce, 'asiento', 0);
  assert.deepEqual(v.giro, g);
  assert.equal(v.alfombra.visible, true);
  const fijo = construirDisposicionVisual(SALA, DISP, { ...ESTADO_BASE, giroParlantes: 'fijo', giroParlantesGrados: 10, alfombra: false }, PARLANTE_AUSENTE, PARLANTE_AUSENTE, SIN_EQUIPOS);
  assert.ok(cerca(fijo.giro.izqRad, gradosARadianes(10)));
  assert.equal(fijo.alfombra.visible, false);
});

// ---- elementos de cada muro ----

function dentro(piezas: ReturnType<typeof piezasDeMuro>, largo: number, alto: number): boolean {
  return piezas.every((p) => p.u0 >= 0 && p.u1 <= largo + 1e-9 && p.u0 < p.u1 && p.v0 >= 0 && p.v1 <= alto + 1e-9 && p.v0 < p.v1);
}

test('elementos del muro: liso no agrega nada; cada elemento queda dentro del muro', () => {
  const v = construirDisposicionVisual(SALA, DISP, ESTADO_BASE, PARLANTE_AUSENTE, PARLANTE_AUSENTE, SIN_EQUIPOS);
  const izq = v.muros.find((m) => m.nombre === 'izquierdo')!;
  assert.deepEqual(izq.piezas, []);
  for (const elemento of ['ventana', 'ventanalCompleto', 'ventanalConCortina', 'cortina', 'librero', 'panelAcustico', 'puerta', 'televisorOCuadro'] as const) {
    for (const nombre of ['frontal', 'izquierdo'] as const) {
      const m = { ...v.muros.find((x) => x.nombre === nombre)!, elemento };
      const largo = Math.hypot(m.b.x - m.a.x, m.b.y - m.a.y);
      const piezas = piezasDeMuro(m, SALA, v.limites);
      assert.ok(piezas.length > 0, elemento + ' en ' + nombre);
      assert.ok(dentro(piezas, largo, SALA.altoM), elemento + ' en ' + nombre);
    }
  }
});

test('el ventanal de muro a muro cubre el muro entero; el televisor va en el de los parlantes y el cuadro en los otros', () => {
  const v = construirDisposicionVisual(SALA, DISP, ESTADO_BASE, PARLANTE_AUSENTE, PARLANTE_AUSENTE, SIN_EQUIPOS);
  const der = v.muros.find((m) => m.nombre === 'derecho')!;
  assert.deepEqual(der.piezas.map((p) => [p.tipo, p.u0, p.u1, p.v0, p.v1]), [['vidrioCompleto', 0, 5, 0, 2.4]]);
  const frontal = { ...v.muros.find((m) => m.nombre === 'frontal')!, elemento: 'televisorOCuadro' as const };
  assert.deepEqual(piezasDeMuro(frontal, SALA, v.limites).map((p) => p.tipo), ['televisor']);
  const fondo = { ...v.muros.find((m) => m.nombre === 'posterior')!, elemento: 'televisorOCuadro' as const };
  assert.deepEqual(piezasDeMuro(fondo, SALA, v.limites).map((p) => p.tipo), ['cuadro']);
});

test('sala 3D: cada muro dibuja lo que lo cubre y, encima, sus elementos sueltos, cada uno con su id', () => {
  const elementos = [
    { id: 'e1', muro: 'derecho' as const, tipo: 'cuadro' as const, posM: 2, alturaM: 1.5 },
    { id: 'e2', muro: 'frontal' as const, tipo: 'televisor' as const, posM: 1.8, alturaM: 1.15 },
    { id: 'e3', muro: 'frontal' as const, tipo: 'puerta' as const, posM: 3, alturaM: 1.025 },
  ];
  const v = construirDisposicionVisual(SALA, DISP, { ...ESTADO_BASE, elementos }, PARLANTE_AUSENTE, PARLANTE_AUSENTE, SIN_EQUIPOS);
  const der = v.muros.find((m) => m.nombre === 'derecho')!;
  assert.deepEqual(
    der.piezas.map((p) => [p.tipo, p.id]),
    [
      ['vidrioCompleto', undefined],
      ['cuadro', 'e1'],
    ]
  );
  const frontal = v.muros.find((m) => m.nombre === 'frontal')!;
  assert.deepEqual(
    frontal.piezas.map((p) => p.id),
    ['e2', 'e3']
  );
  assert.ok(dentro(frontal.piezas, SALA.anchoM, SALA.altoM));
  // Un valor viejo que no cubre el muro (sólo en la vista simple) no se dibuja dos veces.
  const viejo = construirDisposicionVisual(SALA, DISP, { ...ESTADO_BASE, elementoMuroFrontal: 'ventana', elementos }, PARLANTE_AUSENTE, PARLANTE_AUSENTE, SIN_EQUIPOS);
  assert.deepEqual(
    viejo.muros.find((m) => m.nombre === 'frontal')!.piezas.map((p) => p.id),
    ['e2', 'e3']
  );
  // Sin la lista (la vista simple, «Mover en 3D»): un valor por muro, como siempre.
  const simple = construirDisposicionVisual(SALA, DISP, { ...ESTADO_BASE, elementoMuroFrontal: 'ventana' }, PARLANTE_AUSENTE, PARLANTE_AUSENTE, SIN_EQUIPOS);
  assert.deepEqual(
    simple.muros.find((m) => m.nombre === 'frontal')!.piezas.map((p) => p.tipo),
    ['ventana']
  );
});

test('con la sala abierta a un lado, la ventana se centra en la sala y no en la zona abierta', () => {
  const v = construirDisposicionVisual(SALA, DISP, { ...ESTADO_BASE, abiertaHacia: 'izquierda', tamanoAperturaM: 2, elementoMuroFrontal: 'ventana' }, PARLANTE_AUSENTE, PARLANTE_AUSENTE, SIN_EQUIPOS);
  const frontal = v.muros.find((m) => m.nombre === 'frontal')!;
  const [p] = frontal.piezas;
  // El muro empieza en x = -2: el centro de la sala (x = 1,8) está en u = 3,8.
  assert.ok(cerca((p!.u0 + p!.u1) / 2, 3.8));
});

// ---- líneas de reflexión ----

test('líneas de reflexión: las 10 del motor, y cada camino mide lo mismo que en el motor', () => {
  const materiales = { muroFrontal: 'yesoCarton', muroPosterior: 'panelAcustico', muroIzquierdo: 'hormigon', muroDerecho: 'vidrio', piso: 'maderaLaminado', techo: 'yesoCarton' } as const;
  const filtro = evaluarFiltroPeine(DISP, materiales);
  const lineas = lineasReflexion(DISP, filtro, SALA.altoM);
  assert.equal(lineas.length, 10);
  const d3 = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  const esperado: Record<string, number> = {
    'frontal-izq': DISP.distanciaFrontalIzqM,
    'frontal-der': DISP.distanciaFrontalDerM,
    'lateral-izq': DISP.distanciaLateralIzqM,
    'lateral-der': DISP.distanciaLateralDerM,
    'trasera-izq': DISP.distanciaTraseraIzqM,
    'trasera-der': DISP.distanciaTraseraDerM,
    'piso-izq': DISP.distanciaPisoIzqM,
    'piso-der': DISP.distanciaPisoDerM,
    'techo-izq': DISP.distanciaTechoIzqM,
    'techo-der': DISP.distanciaTechoDerM,
  };
  for (const l of lineas) {
    const largo = d3(l.desde, l.punto) + d3(l.punto, l.hasta);
    assert.ok(cerca(largo, esperado[l.reflexion + '-' + l.canal]!, 1e-9), l.reflexion + ' ' + l.canal);
    assert.equal(l.desde.z, DISP.alturaM);
    assert.equal(l.hasta.z, DISP.alturaM);
  }
  assert.equal(lineas.find((l) => l.reflexion === 'piso')!.punto.z, 0);
  assert.equal(lineas.find((l) => l.reflexion === 'techo')!.punto.z, SALA.altoM);
  assert.equal(lineas.find((l) => l.reflexion === 'lateral' && l.canal === 'izq')!.punto.x, 0);
  assert.equal(lineas.find((l) => l.reflexion === 'lateral' && l.canal === 'der')!.punto.x, SALA.anchoM);
});

test('el estado de cada línea sale del motor: fuerte = aviso; absorbida = α sobre el umbral; si no, fuera del rango', () => {
  const materiales = { muroFrontal: 'yesoCarton', muroPosterior: 'panelAcustico', muroIzquierdo: 'hormigon', muroDerecho: 'vidrio', piso: 'maderaLaminado', techo: 'yesoCarton' } as const;
  const filtro = evaluarFiltroPeine(DISP, materiales);
  const lineas = lineasReflexion(DISP, filtro, SALA.altoM);
  filtro.forEach((r, i) => {
    const esperado = r.severidad === 'warn' ? 'fuerte' : r.coeficienteAbsorcion >= FILTRO_PEINE_ALPHA_REFLECTANTE_MAX ? 'absorbida' : 'fueraDeRango';
    assert.equal(lineas[i]!.estado, esperado, r.reflexion + ' ' + r.canal);
  });
  // Con panel acústico, ningún muro ni el cielo quedan fuertes. El piso de
  // alfombra sí: su primer nulo (≈250 Hz) cae en la banda de 125 Hz, donde la
  // alfombra absorbe 0,02 (reverberacion.ts). Es un dato del motor, no un error.
  const tratado = { muroFrontal: 'panelAcustico', muroPosterior: 'panelAcustico', muroIzquierdo: 'panelAcustico', muroDerecho: 'panelAcustico', piso: 'alfombra', techo: 'panelAcustico' } as const;
  const conTodoTratado = lineasReflexion(DISP, evaluarFiltroPeine(DISP, tratado), SALA.altoM);
  assert.ok(conTodoTratado.filter((l) => l.reflexion !== 'piso').every((l) => l.estado === 'absorbida'));
  assert.deepEqual(conTodoTratado.filter((l) => l.reflexion === 'piso').map((l) => l.estado), ['fuerte', 'fuerte']);
});

test('con los parlantes movidos a mano, las líneas siguen los puntos nuevos del motor', () => {
  const d = calcularDisposicionManual(SALA, { x: 0.9, y: 1.1 }, { x: 2.5, y: 0.8 });
  const lineas = lineasReflexion(d, evaluarFiltroPeine(d, { muroFrontal: 'hormigon', muroPosterior: 'hormigon', muroIzquierdo: 'hormigon', muroDerecho: 'hormigon', piso: 'hormigon', techo: 'hormigon' }), SALA.altoM);
  const lat = lineas.find((l) => l.reflexion === 'lateral' && l.canal === 'izq')!;
  assert.deepEqual([lat.punto.x, lat.punto.y], [d.reflexionIzq.x, d.reflexionIzq.y]);
  assert.deepEqual([lat.desde.x, lat.desde.y], [0.9, 1.1]);
});

test("estadoReflexion: el aviso del motor es fuerte; sin aviso, absorbida si la superficie absorbe lo que pide la regla, si no, fuera de la zona", () => {
  const base = { reflexion: "lateral", canal: "izq", deltaM: 0.6, primerNuloHz: 285, primerRefuerzoHz: 570 } as const;
  assert.equal(estadoReflexion({ ...base, coeficienteAbsorcion: 0.1, severidad: "warn" }), "fuerte");
  assert.equal(estadoReflexion({ ...base, coeficienteAbsorcion: FILTRO_PEINE_ALPHA_REFLECTANTE_MAX, severidad: "ok" }), "absorbida");
  assert.equal(estadoReflexion({ ...base, primerNuloHz: 150, coeficienteAbsorcion: 0.1, severidad: "ok" }), "fueraDeRango");
});

// ---- subwoofer: sólo dibujo (fuera del catálogo; sin regla de graves todavía) ----

const PARLANTE_PRESENTE = { presente: true, forma: FORMA_PARLANTE_POR_DEFECTO };
const cercaP = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9;
// Como en la maqueta: junto al muro de los parlantes, cerca del lado derecho.
const SUB_X = SALA.anchoM / 2 + 0.9 * (SALA.anchoM / 2 - 0.28);

test('subwoofer: sin datos de subwoofer (la vista simple), no se dibuja ninguno', () => {
  const v = construirDisposicionVisual(SALA, DISP, ESTADO_BASE, PARLANTE_PRESENTE, PARLANTE_PRESENTE, SIN_EQUIPOS);
  assert.equal(v.subwoofers.sub1.visible, false);
  assert.equal(v.subwoofers.sub2.visible, false);
});

test('subwoofer: con «Ninguno», la silueta de uno junto al muro de los parlantes; con uno, cae ahí mismo', () => {
  const ninguno = construirDisposicionVisual(SALA, DISP, { ...ESTADO_BASE, subwoofers: 'ninguno' }, PARLANTE_PRESENTE, PARLANTE_PRESENTE, SIN_EQUIPOS);
  assert.equal(ninguno.subwoofers.sub1.visible, true);
  assert.equal(ninguno.subwoofers.sub1.presente, false);
  assert.ok(cercaP(ninguno.subwoofers.sub1.posicion, { x: SUB_X, y: 0.33 }));
  assert.equal(ninguno.subwoofers.sub1.anguloRad, 0, 'el frente mira hacia el fondo de la sala');
  assert.equal(ninguno.subwoofers.sub2.visible, false);
  const uno = construirDisposicionVisual(SALA, DISP, { ...ESTADO_BASE, subwoofers: 'uno' }, PARLANTE_PRESENTE, PARLANTE_PRESENTE, SIN_EQUIPOS);
  assert.equal(uno.subwoofers.sub1.presente, true);
  assert.ok(cercaP(uno.subwoofers.sub1.posicion, { x: SUB_X, y: 0.33 }));
  assert.equal(uno.subwoofers.sub2.visible, false);
  assert.equal(uno.subwoofers.tamano, 'chico');
});

test('subwoofer: dos «uno a cada lado» van en espejo junto al muro de los parlantes; en «esquinas opuestas», el segundo junto al fondo, mirando a la sala', () => {
  const lados = construirDisposicionVisual(SALA, DISP, { ...ESTADO_BASE, subwoofers: 'dos', ubicacionSubwoofers: 'lados' }, PARLANTE_PRESENTE, PARLANTE_PRESENTE, SIN_EQUIPOS);
  assert.equal(lados.subwoofers.sub2.visible, true);
  assert.equal(lados.subwoofers.sub2.presente, true);
  assert.ok(cercaP(lados.subwoofers.sub2.posicion, { x: SALA.anchoM - SUB_X, y: 0.33 }));
  assert.equal(lados.subwoofers.sub2.anguloRad, 0);
  const opuestos = construirDisposicionVisual(SALA, DISP, { ...ESTADO_BASE, subwoofers: 'dos', ubicacionSubwoofers: 'opuestos' }, PARLANTE_PRESENTE, PARLANTE_PRESENTE, SIN_EQUIPOS);
  assert.ok(cercaP(opuestos.subwoofers.sub1.posicion, { x: SUB_X, y: 0.33 }));
  assert.ok(cercaP(opuestos.subwoofers.sub2.posicion, { x: SALA.anchoM - SUB_X, y: SALA.largoM - 0.33 }));
  assert.equal(opuestos.subwoofers.sub2.anguloRad, Math.PI);
});

test('subwoofer: la posición movida manda, recortada a su margen de pared; el tamaño pasa tal cual', () => {
  const v = construirDisposicionVisual(
    SALA,
    DISP,
    { ...ESTADO_BASE, subwoofers: 'dos', tamanoSubwoofer: 'grande', ubicacionSubwoofers: 'lados' },
    PARLANTE_PRESENTE,
    PARLANTE_PRESENTE,
    SIN_EQUIPOS,
    undefined,
    undefined,
    { sub1: { x: 9, y: 4.5 }, sub2: { x: 1, y: 2 } }
  );
  assert.ok(cercaP(v.subwoofers.sub1.posicion, { x: SALA.anchoM - MARGEN_SUBWOOFER_M, y: 4.5 }));
  assert.equal(v.subwoofers.sub1.anguloRad, Math.PI, 'en el fondo de la sala mira hacia adelante');
  assert.ok(cercaP(v.subwoofers.sub2.posicion, { x: 1, y: 2 }));
  assert.equal(v.subwoofers.tamano, 'grande');
});

test('mapa de graves: naranja si hay más grave, azul si hay menos; la opacidad crece hasta ±5 dB (la maqueta)', () => {
  assert.deepEqual(colorMapaGraves(5), [236, 84, 36, 245]);
  assert.deepEqual(colorMapaGraves(9), [236, 84, 36, 245]);
  assert.deepEqual(colorMapaGraves(-5), [40, 112, 214, 245]);
  assert.deepEqual(colorMapaGraves(2.5), [236, 84, 36, 158]);
  assert.deepEqual(colorMapaGraves(0), [40, 112, 214, 70]);
});

test('etiqueta del ángulo: en el piso, sobre la línea del asiento al centro de los parlantes, a 0,65 del asiento', () => {
  const izq = { x: 1.0, y: 0.8 };
  const der = { x: 2.6, y: 0.8 };
  const asiento = { x: 1.8, y: 3.0 };
  const p = puntoEtiquetaAngulo(izq, der, asiento);
  assert.equal(FRACCION_ETIQUETA_ANGULO, 0.65);
  // Sobre la alfombra (0,006 m) y el mapa de graves (0,016 m), para que no los atraviese.
  assert.equal(p.z, ALTURA_ETIQUETA_ANGULO_M);
  assert.ok(ALTURA_ETIQUETA_ANGULO_M > 0.016 && ALTURA_ETIQUETA_ANGULO_M <= 0.03);
  assert.ok(Math.abs(p.x - 1.8) < 1e-9);
  assert.ok(Math.abs(p.y - (3.0 + 0.65 * (0.8 - 3.0))) < 1e-9);
});

test('etiqueta del ángulo: siempre dentro del triángulo de escucha en planta, en salas de todos los tamaños y con el asiento movido', () => {
  // Coordenadas baricéntricas: dentro si las tres son positivas.
  const dentro = (p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }) => {
    const d = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y);
    const l1 = ((b.y - c.y) * (p.x - c.x) + (c.x - b.x) * (p.y - c.y)) / d;
    const l2 = ((c.y - a.y) * (p.x - c.x) + (a.x - c.x) * (p.y - c.y)) / d;
    return l1 > 0 && l2 > 0 && 1 - l1 - l2 > 0;
  };
  let casos = 0;
  for (const anchoM of [2.5, 3.2, 4, 5.5, 7])
    for (const largoM of [3, 3.2, 5, 7, 9]) {
      const d = calcularDisposicion({ anchoM, largoM, altoM: 2.4 });
      const izq = d.parlanteIzq;
      const der = d.parlanteDer;
      for (const corrimiento of [0, -0.6, 0.6]) {
        const asiento = { x: d.puntoDulce.x + corrimiento, y: d.puntoDulce.y };
        const p = puntoEtiquetaAngulo(izq, der, asiento);
        assert.ok(dentro(p, izq, der, asiento), `sala ${anchoM} × ${largoM}, asiento corrido ${corrimiento} m`);
        casos++;
      }
    }
  assert.equal(casos, 75);
});
