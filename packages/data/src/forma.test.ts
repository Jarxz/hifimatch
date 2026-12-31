import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formaDeParlante,
  formaDeAmplificador,
  formaDeFuente,
  FORMA_PARLANTE_POR_DEFECTO,
  FORMA_AMPLIFICADOR_POR_DEFECTO,
  FORMA_FUENTE_POR_DEFECTO,
} from './forma.ts';
import { CATALOGO } from './catalogo.ts';

test('formaDeParlante: devuelve la forma explícita cuando existe', () => {
  assert.equal(formaDeParlante({ forma: 'columna' }), 'columna');
});

test('formaDeParlante: cae a la forma por defecto de la categoría cuando falta', () => {
  assert.equal(formaDeParlante({ forma: undefined }), FORMA_PARLANTE_POR_DEFECTO);
  assert.equal(formaDeParlante({}), FORMA_PARLANTE_POR_DEFECTO);
});

test('formaDeAmplificador: devuelve la forma explícita cuando existe', () => {
  assert.equal(formaDeAmplificador({ forma: 'tubos' }), 'tubos');
});

test('formaDeAmplificador: cae a la forma por defecto de la categoría cuando falta', () => {
  assert.equal(formaDeAmplificador({}), FORMA_AMPLIFICADOR_POR_DEFECTO);
});

test('formaDeFuente: devuelve la forma explícita cuando existe', () => {
  assert.equal(formaDeFuente({ forma: 'ancho' }), 'ancho');
});

test('formaDeFuente: cae a la forma por defecto de la categoría cuando falta', () => {
  assert.equal(formaDeFuente({}), FORMA_FUENTE_POR_DEFECTO);
});

/**
 * La forma de cada parlante sale de su `tipo`, que ya está curado desde la
 * ficha del fabricante: «floorstander/columna de piso» → columna; «monitor»
 * (estantería) → atril. Si el tipo no lo dice (un híbrido electrostático, una
 * caja compacta cargada por trompa, un arquetipo sin forma), la ficha queda
 * SIN forma — la sala 3D le pregunta a la persona cómo dibujarlo, nunca se
 * supone. Un parlante nuevo cuyo tipo diga una cosa sin la `forma` que le
 * corresponde hace fallar esta prueba.
 *
 * Excepción: dos parlantes cuyo tipo no lo dice, que el dueño confirmó que
 * van en el piso (2026-12-27); la ficha lo deja escrito junto al campo.
 */
const FORMA_CONFIRMADA_POR_EL_DUENO: Readonly<Record<string, 'columna'>> = {
  'klipsch-heresy-iv': 'columna',
  'martin-logan-electromotion-esl-x': 'columna',
};

test('catálogo: la forma de cada parlante coincide con su tipo curado, en los dos idiomas', () => {
  for (const p of CATALOGO.parlantes) {
    const confirmada = FORMA_CONFIRMADA_POR_EL_DUENO[p.id];
    if (confirmada) {
      assert.equal(p.forma, confirmada, p.id);
      continue;
    }
    const esperada = /floorstand/i.test(p.tipo.en) ? 'columna' : /\bmonitor\b/i.test(p.tipo.en) ? 'atril' : undefined;
    assert.equal(p.forma, esperada, `${p.id}: tipo «${p.tipo.en}» → forma ${esperada ?? 'sin dato'}`);
    if (esperada === 'columna') assert.match(p.tipo.es, /columna/i, `${p.id}: el tipo en español no dice columna`);
    if (esperada === 'atril') assert.match(p.tipo.es, /monitor/i, `${p.id}: el tipo en español no dice monitor`);
  }
});

/**
 * Igual que los parlantes: la forma de un amplificador sale de su `tipo`
 * curado. «A válvulas» / «tube integrated» → tubos (la sala 3D dibuja el
 * chasis con transformadores y tubos encendidos). Un híbrido con previo a
 * válvulas y salida de estado sólido NO: sus tubos pueden ir adentro, y eso
 * sería suponer cómo se ve. Sin `forma`, la sala 3D dibuja estado sólido.
 */
test('catálogo: la forma de cada amplificador coincide con su tipo curado (tubos sólo si es a válvulas, no híbrido)', () => {
  for (const a of CATALOGO.amplificadores) {
    const aValvulas = /\btubes?\b/i.test(a.tipo.en) && !/hybrid|preamp stage/i.test(a.tipo.en);
    assert.equal(a.forma, aValvulas ? 'tubos' : undefined, `${a.id}: tipo «${a.tipo.en}»`);
    if (aValvulas) assert.match(a.tipo.es, /válvulas/i, `${a.id}: el tipo en español no dice válvulas`);
  }
  // Hoy, tres a válvulas: Cayin (push-pull con EL34), Line Magnetic (SET con
  // 845) y el arquetipo valvular.
  const conTubos = CATALOGO.amplificadores.filter((a) => a.forma === 'tubos').map((a) => a.id).sort();
  assert.deepEqual(conTubos, ['cayin-la34-plus', 'generico-ampli-valvular-alta-zout', 'line-magnetic-lm-518ia']);
});

test('catálogo: hay parlantes de las dos formas y unos pocos sin dato (la persona elige)', () => {
  const conteo = { atril: 0, columna: 0, sinDato: 0 };
  for (const p of CATALOGO.parlantes) conteo[p.forma ?? 'sinDato'] += 1;
  assert.ok(conteo.columna >= 10, JSON.stringify(conteo));
  assert.ok(conteo.atril >= 25, JSON.stringify(conteo));
  assert.ok(conteo.sinDato <= 5, JSON.stringify(conteo));
});
