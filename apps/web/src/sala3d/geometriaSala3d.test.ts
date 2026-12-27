import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularDisposicion, MARGEN_MURO_MIN_M } from '../../../../packages/engine/src/sala.ts';
import { construirDisposicionVisual, FORMA_PARLANTE_POR_DEFECTO, FORMA_AMPLIFICADOR_POR_DEFECTO, FORMA_FUENTE_POR_DEFECTO, ANCLA_RACK_SEPARACION_M } from './geometriaSala3d.ts';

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
