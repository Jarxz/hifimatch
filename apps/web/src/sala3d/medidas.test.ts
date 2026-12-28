import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularDisposicion, MARGEN_MURO_MIN_M } from '../../../../packages/engine/src/sala.ts';
import { construirDisposicionVisual, FORMA_PARLANTE_POR_DEFECTO, FORMA_AMPLIFICADOR_POR_DEFECTO, FORMA_FUENTE_POR_DEFECTO } from './geometriaSala3d.ts';
import { estadoPorDefecto, conCambios, disposicionDe, salaDe } from './estadoConfigurador.ts';
import type { EstadoConfigurador } from './estadoConfigurador.ts';
import { filasMedidas, moverAMedida, resumenMedidas, cotasDe, leerMetros } from './medidas.ts';

const PARLANTE = { presente: true, forma: FORMA_PARLANTE_POR_DEFECTO };
const EQUIPOS = {
  amplificador: { presente: true, forma: FORMA_AMPLIFICADOR_POR_DEFECTO },
  streamer: { presente: false, forma: FORMA_FUENTE_POR_DEFECTO },
  dac: { presente: false, forma: FORMA_FUENTE_POR_DEFECTO },
};

function visualDe(e: EstadoConfigurador) {
  return construirDisposicionVisual(salaDe(e), disposicionDe(e), e, PARLANTE, PARLANTE, EQUIPOS, e.posiciones.rack, e.posiciones.mesa, e.posiciones);
}

const cerca = (a: number, b: number) => Math.abs(a - b) < 1e-9;
const BASE = conCambios(estadoPorDefecto(), { W: 3.6, L: 5, H: 2.4 });

test('cada fila mide del centro del objeto a los dos bordes y al muro de los parlantes', () => {
  const v = visualDe(BASE);
  const filas = filasMedidas(v, false);
  assert.deepEqual(filas.map((f) => f.objeto), ['parlanteIzq', 'parlanteDer', 'asiento', 'rack']);
  const izq = filas[0]!;
  const p = calcularDisposicion(salaDe(BASE)).parlanteIzq;
  assert.ok(cerca(izq.izqM, p.x) && cerca(izq.derM, 3.6 - p.x) && cerca(izq.frenteM, p.y));
});

test('con la sala abierta a un lado, se mide hasta el final de la zona abierta (lo que se dibuja)', () => {
  const e = conCambios(BASE, { abiertaHacia: 'izquierda', tamanoAperturaM: 2 });
  const v = visualDe(e);
  const [izq] = filasMedidas(v, false);
  assert.ok(cerca(izq!.izqM, v.parlanteIzq.posicion.x + 2));
});

test('el rack no tiene fila con los parlantes sobre el mueble; el comedor sólo si se ve', () => {
  const mueble = visualDe(conCambios(BASE, { apoyoParlantes: 'mueble' }));
  assert.ok(!filasMedidas(mueble, true).some((f) => f.objeto === 'rack'));
  const abierta = visualDe(conCambios(BASE, { abiertaHacia: 'atras', tamanoAperturaM: 3 }));
  assert.ok(filasMedidas(abierta, true).some((f) => f.objeto === 'mesa'));
  assert.ok(!filasMedidas(visualDe(BASE), true).some((f) => f.objeto === 'mesa'));
});

test('qué se puede escribir: modo normal = parlantes y fondo del asiento; Mover libre = todo', () => {
  const normal = Object.fromEntries(filasMedidas(visualDe(BASE), false).map((f) => [f.objeto, f.editable]));
  assert.deepEqual(normal.parlanteIzq, { izq: true, der: true, frente: true });
  assert.deepEqual(normal.asiento, { izq: false, der: false, frente: true });
  assert.deepEqual(normal.rack, { izq: false, der: false, frente: false });
  const libre = Object.fromEntries(filasMedidas(visualDe(BASE), true).map((f) => [f.objeto, f.editable]));
  assert.deepEqual(libre.asiento, { izq: true, der: true, frente: true });
  assert.deepEqual(libre.rack, { izq: true, der: true, frente: true });
});

test('escribir una medida mueve el objeto; en modo normal, el otro parlante en espejo', () => {
  const v = visualDe(BASE);
  const e = moverAMedida(BASE, v, 'parlanteIzq', 'izq', 0.6, false);
  assert.ok(cerca(e.posiciones.parlanteIzq!.x, 0.6));
  assert.ok(cerca(e.posiciones.parlanteDer!.x, 3.6 - 0.6));
  const fondo = moverAMedida(BASE, v, 'parlanteDer', 'frente', 1.2, false);
  assert.ok(cerca(fondo.posiciones.parlanteDer!.y, 1.2) && cerca(fondo.posiciones.parlanteIzq!.y, 1.2));
  const derecha = moverAMedida(BASE, v, 'parlanteDer', 'der', 0.8, false);
  assert.ok(cerca(derecha.posiciones.parlanteDer!.x, 3.6 - 0.8));
  const asiento = moverAMedida(BASE, v, 'asiento', 'frente', 3.5, false);
  assert.deepEqual(asiento.posiciones.asiento, { x: 1.8, y: 3.5 });
});

test('una medida que no se puede escribir en ese modo no cambia nada', () => {
  const v = visualDe(BASE);
  assert.equal(moverAMedida(BASE, v, 'asiento', 'izq', 1, false), BASE);
  assert.equal(moverAMedida(BASE, v, 'rack', 'frente', 1, false), BASE);
  const libre = moverAMedida(BASE, v, 'rack', 'frente', 1, true);
  assert.ok(cerca(libre.posiciones.rack!.y, 1));
});

test('un valor fuera de la sala se recorta al margen de pared, como el arrastre', () => {
  const v = visualDe(BASE);
  const e = moverAMedida(BASE, v, 'parlanteIzq', 'izq', 0.01, true);
  assert.ok(cerca(e.posiciones.parlanteIzq!.x, MARGEN_MURO_MIN_M));
});

test('el resumen: entre parlantes y del asiento a cada parlante, del motor', () => {
  const d = disposicionDe(BASE);
  const r = resumenMedidas(d);
  assert.ok(cerca(r.entreParlantesM, Math.hypot(d.parlanteDer.x - d.parlanteIzq.x, d.parlanteDer.y - d.parlanteIzq.y)));
  assert.equal(r.asientoIzqM, d.distanciaEscuchaIzqM);
  assert.equal(r.asientoDerM, d.distanciaEscuchaDerM);
});

test('las cotas del objeto, como en la maqueta: al muro lateral más cercano y al muro de los parlantes', () => {
  const v = visualDe(BASE);
  // El asiento está al centro: empate, gana el izquierdo.
  const asiento = v.asiento.posicion;
  assert.deepEqual(cotasDe(v, ['asiento']), [
    { a: asiento, b: { x: 0, y: asiento.y }, valorM: asiento.x },
    { a: asiento, b: { x: asiento.x, y: 0 }, valorM: asiento.y },
  ]);
  // El parlante derecho, al muro derecho.
  const der = v.parlanteDer.posicion;
  const [lateral, frente] = cotasDe(v, ['parlanteDer']);
  assert.deepEqual(lateral!.b, { x: 3.6, y: der.y });
  assert.ok(cerca(lateral!.valorM, 3.6 - der.x) && cerca(frente!.valorM, der.y));
  assert.equal(cotasDe(v, ['parlanteIzq', 'parlanteDer', 'asiento', 'rack']).length, 8);
  // Lo que no se dibuja no lleva cotas.
  assert.deepEqual(cotasDe(v, ['mesa']), []);
});

test('leerMetros acepta coma o punto y la «m»; rechaza lo que no es una medida', () => {
  assert.equal(leerMetros('1,25'), 1.25);
  assert.equal(leerMetros(' 1.25 m '), 1.25);
  assert.equal(leerMetros('2m'), 2);
  assert.equal(leerMetros(',5'), 0.5);
  for (const malo of ['', 'abc', '-1', '1,2,3', 'Infinity']) assert.equal(leerMetros(malo), null, malo);
});

test('subwoofer: una fila por cada uno que hay (la silueta no) y, como el rack, sólo se escribe con «Mover libre»', () => {
  assert.ok(!filasMedidas(visualDe(BASE), false).some((f) => f.objeto === 'sub1'), 'con «Ninguno» no hay fila');
  const dos = conCambios(BASE, { subwoofers: 'dos' });
  const filas = filasMedidas(visualDe(dos), false);
  assert.deepEqual(filas.map((f) => f.objeto), ['parlanteIzq', 'parlanteDer', 'asiento', 'rack', 'sub1', 'sub2']);
  assert.deepEqual(filas.find((f) => f.objeto === 'sub1')!.editable, { izq: false, der: false, frente: false });
  assert.deepEqual(filasMedidas(visualDe(dos), true).find((f) => f.objeto === 'sub2')!.editable, { izq: true, der: true, frente: true });
  // Escribir una medida lo mueve, sólo con «Mover libre».
  assert.equal(moverAMedida(dos, visualDe(dos), 'sub1', 'frente', 1.5, false), dos);
  const movido = moverAMedida(dos, visualDe(dos), 'sub1', 'frente', 1.5, true);
  assert.ok(cerca(movido.posiciones.sub1!.y, 1.5));
  assert.ok(cerca(visualDe(movido).subwoofers.sub1.posicion.y, 1.5));
  assert.equal(cotasDe(visualDe(dos), ['sub1', 'sub2']).length, 4);
});
