import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodificarEstadoPrueba, codificarEstadoPrueba } from './estadoUrlPrueba.ts';

test('query string vacía: todo por defecto, sala nueva sin tocar nada', () => {
  const e = decodificarEstadoPrueba('');
  assert.deepEqual(e.sala, { anchoM: 3.2, largoM: 3.2, altoM: 2.4 });
  assert.equal(e.abiertaHacia, 'cerrada');
  assert.equal(e.muroFrontal, 'yesoCarton');
  assert.equal(e.piso, 'alfombra');
  assert.equal(e.techo, 'yesoCarton');
  assert.equal(e.apoyoParlantes, 'atril');
  assert.equal(e.asiento, 'sillon');
});

test('spk/amp presentes por defecto; streamer/dac ausentes por defecto', () => {
  const e = decodificarEstadoPrueba('');
  assert.equal(e.parlanteIzq.presente, true);
  assert.equal(e.parlanteDer.presente, true);
  assert.equal(e.amplificador.presente, true);
  assert.equal(e.streamer.presente, false);
  assert.equal(e.dac.presente, false);
});

test('dimensiones de sala se leen de W/L/H', () => {
  const e = decodificarEstadoPrueba('W=4&L=6&H=2.6');
  assert.deepEqual(e.sala, { anchoM: 4, largoM: 6, altoM: 2.6 });
});

test('dimensión inválida (negativa o no numérica) cae al valor por defecto, no invalida el resto', () => {
  const e = decodificarEstadoPrueba('W=-5&L=nope&H=3');
  assert.equal(e.sala.anchoM, 3.2);
  assert.equal(e.sala.largoM, 3.2);
  assert.equal(e.sala.altoM, 3);
});

test('abiertaHacia y material de muro se leen por clave corta', () => {
  const e = decodificarEstadoPrueba('ab=atras&mf=vidrio&mp=madera');
  assert.equal(e.abiertaHacia, 'atras');
  assert.equal(e.muroFrontal, 'vidrio');
  assert.equal(e.muroPosterior, 'madera');
});

test('valor de enum inválido cae al valor por defecto de ese campo', () => {
  const e = decodificarEstadoPrueba('mf=inventado&ab=quiensabe');
  assert.equal(e.muroFrontal, 'yesoCarton');
  assert.equal(e.abiertaHacia, 'cerrada');
});

test('spk=0 saca los dos parlantes (izq y der comparten el mismo flag)', () => {
  const e = decodificarEstadoPrueba('spk=0');
  assert.equal(e.parlanteIzq.presente, false);
  assert.equal(e.parlanteDer.presente, false);
});

test('forma de equipo se puede forzar por query, incluso con el equipo ausente', () => {
  const e = decodificarEstadoPrueba('spk=0&spkForma=columna&ampForma=tubos&dac=1&dacForma=ancho');
  assert.equal(e.parlanteIzq.forma, 'columna');
  assert.equal(e.parlanteDer.forma, 'columna');
  assert.equal(e.amplificador.forma, 'tubos');
  assert.equal(e.dac.presente, true);
  assert.equal(e.dac.forma, 'ancho');
});

test('sin parámetros de posición: las cinco posiciones manuales quedan ausentes (disposición/ancla por defecto)', () => {
  const e = decodificarEstadoPrueba('');
  assert.equal(e.posicionParlanteIzq, undefined);
  assert.equal(e.posicionParlanteDer, undefined);
  assert.equal(e.posicionAsiento, undefined);
  assert.equal(e.posicionRack, undefined);
  assert.equal(e.posicionMesa, undefined);
});

test('posición manual de rack/mesa: ausente a menos que estén las dos claves (x e y) de ese punto', () => {
  assert.equal(decodificarEstadoPrueba('rkx=1.5').posicionRack, undefined, 'sólo x, sin y');
  assert.equal(decodificarEstadoPrueba('msy=1.5').posicionMesa, undefined, 'sólo y, sin x');
  assert.deepEqual(decodificarEstadoPrueba('rkx=1.2&rky=0.3').posicionRack, { x: 1.2, y: 0.3 });
  assert.deepEqual(decodificarEstadoPrueba('msx=2.7&msy=4.5').posicionMesa, { x: 2.7, y: 4.5 });
});

test('posición manual: ausente a menos que estén las dos claves (x e y) de ese punto', () => {
  assert.equal(decodificarEstadoPrueba('pix=1.5').posicionParlanteIzq, undefined, 'sólo x, sin y');
  assert.equal(decodificarEstadoPrueba('piy=1.5').posicionParlanteIzq, undefined, 'sólo y, sin x');
  assert.equal(decodificarEstadoPrueba('pix=nope&piy=1').posicionParlanteIzq, undefined, 'x no numérico');
  assert.deepEqual(decodificarEstadoPrueba('pix=1.5&piy=0.95').posicionParlanteIzq, { x: 1.5, y: 0.95 });
});

test('codificarEstadoPrueba · decodificarEstadoPrueba: round-trip con las cinco posiciones manuales puestas', () => {
  const original = decodificarEstadoPrueba('W=4&L=5&ab=atras&mf=vidrio');
  const conPosiciones = {
    ...original,
    posicionParlanteIzq: { x: 1.111, y: 0.5 },
    posicionParlanteDer: { x: 2.9, y: 0.555 },
    posicionAsiento: { x: 2, y: 3.333 },
    posicionRack: { x: 1.8, y: 0.2 },
    posicionMesa: { x: 3.5, y: 4.2 },
  };
  const vueltaYvuelta = decodificarEstadoPrueba(codificarEstadoPrueba(conPosiciones));
  assert.deepEqual(vueltaYvuelta.sala, original.sala);
  assert.equal(vueltaYvuelta.abiertaHacia, 'atras');
  assert.equal(vueltaYvuelta.muroFrontal, 'vidrio');
  assert.deepEqual(vueltaYvuelta.posicionParlanteIzq, { x: 1.111, y: 0.5 });
  assert.deepEqual(vueltaYvuelta.posicionParlanteDer, { x: 2.9, y: 0.555 });
  assert.deepEqual(vueltaYvuelta.posicionAsiento, { x: 2, y: 3.333 });
  assert.deepEqual(vueltaYvuelta.posicionRack, { x: 1.8, y: 0.2 });
  assert.deepEqual(vueltaYvuelta.posicionMesa, { x: 3.5, y: 4.2 });
});

test('codificarEstadoPrueba: sin posiciones manuales, el round-trip las deja ausentes (no escribe pix/piy ni rkx/rky a medias)', () => {
  const original = decodificarEstadoPrueba('spk=0&dac=1');
  const vueltaYvuelta = decodificarEstadoPrueba(codificarEstadoPrueba(original));
  assert.equal(vueltaYvuelta.posicionParlanteIzq, undefined);
  assert.equal(vueltaYvuelta.posicionParlanteDer, undefined);
  assert.equal(vueltaYvuelta.posicionAsiento, undefined);
  assert.equal(vueltaYvuelta.posicionRack, undefined);
  assert.equal(vueltaYvuelta.posicionMesa, undefined);
  assert.equal(vueltaYvuelta.parlanteIzq.presente, false);
  assert.equal(vueltaYvuelta.dac.presente, true);
});
