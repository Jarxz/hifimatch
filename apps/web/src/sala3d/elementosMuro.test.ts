import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Sala } from '../../../../packages/engine/src/sala.ts';
import { limitesDeSala } from './geometriaSala3d.ts';
import {
  TIPOS_ELEMENTO,
  CUBIERTAS,
  MAX_ELEMENTOS,
  tamanoElemento,
  rangoCentro,
  enPiso,
  seSolapan,
  agregarElemento,
  moverElemento,
  escribirPosicion,
  quitarElemento,
  normalizarElementos,
  piezasDeElementos,
  desdeElementoAntiguo,
} from './elementosMuro.ts';
import type { ElementoEnMuro } from './elementosMuro.ts';

const SALA: Sala = { anchoM: 4, largoM: 5, altoM: 2.4 };
const LIM = limitesDeSala(SALA, 'cerrada', 2);

function sinSolapes(lista: readonly ElementoEnMuro[], alto = SALA.altoM): boolean {
  for (let i = 0; i < lista.length; i++) {
    for (let j = i + 1; j < lista.length; j++) {
      const a = lista[i]!;
      const b = lista[j]!;
      if (a.muro === b.muro && seSolapan(a, b, alto)) return false;
    }
  }
  return true;
}

function dentro(el: ElementoEnMuro, lim = LIM, alto = SALA.altoM): boolean {
  const r = rangoCentro(el.tipo, el.muro, lim, alto);
  return el.posM >= r.posMin - 1e-9 && el.posM <= r.posMax + 1e-9 && el.alturaM >= r.altMin - 1e-9 && el.alturaM <= r.altMax + 1e-9;
}

const de = (lista: readonly ElementoEnMuro[] | null, id: string): ElementoEnMuro => {
  const el = lista?.find((x) => x.id === id);
  assert.ok(el, `falta ${id}`);
  return el;
};

test('los tipos que se agregan y lo que cubre el muro entero', () => {
  assert.deepEqual([...TIPOS_ELEMENTO], ['ventana', 'puerta', 'panel', 'televisor', 'cuadro', 'librero']);
  assert.deepEqual([...CUBIERTAS], ['liso', 'ventanalCompleto', 'ventanalConCortina', 'cortina']);
});

test('cada tipo cabe en la sala más baja y la más angosta; la puerta y el librero apoyan en el piso', () => {
  for (const alto of [2.2, 2.4, 3.5]) {
    const sala: Sala = { anchoM: 2.5, largoM: 3, altoM: alto };
    const lim = limitesDeSala(sala, 'cerrada', 2);
    for (const tipo of TIPOS_ELEMENTO) {
      const t = tamanoElemento(tipo, alto);
      assert.ok(t.altoM <= alto - 0.1 + 1e-9, `${tipo} con ${alto} m de alto`);
      for (const muro of ['frontal', 'izquierdo'] as const) {
        const r = rangoCentro(tipo, muro, lim, alto);
        assert.ok(r.posMin <= r.posMax && r.altMin <= r.altMax, `${tipo} en ${muro}`);
        if (enPiso(tipo)) assert.ok(r.altMin === t.altoM / 2 && r.altMax === t.altoM / 2, `${tipo} apoyado en el piso`);
      }
    }
  }
});

test('agregar: el primero va al centro del tramo de la sala, a su altura de siempre, con un id nuevo', () => {
  const l1 = agregarElemento([], 'frontal', 'ventana', SALA, LIM);
  assert.ok(l1);
  assert.deepEqual(l1, [{ id: 'e1', muro: 'frontal', tipo: 'ventana', posM: 2, alturaM: 1.5 }]);
  const l2 = agregarElemento(l1, 'izquierdo', 'panel', SALA, LIM);
  assert.deepEqual(de(l2, 'e2'), { id: 'e2', muro: 'izquierdo', tipo: 'panel', posM: 2.5, alturaM: 1.2 });
});

test('agregar otro donde ya hay algo: al lugar libre más cercano al centro, sin montarse', () => {
  const l1 = agregarElemento([], 'frontal', 'ventana', SALA, LIM)!;
  const l2 = agregarElemento(l1, 'frontal', 'ventana', SALA, LIM);
  assert.ok(l2);
  assert.equal(l2.length, 2);
  assert.ok(sinSolapes(l2));
  const otra = de(l2, 'e2');
  // Ventanas de 1,2 m: la segunda queda pegada a la primera, a un lado.
  assert.ok(Math.abs(otra.posM - 2) >= 1.2 - 1e-9 && Math.abs(otra.posM - 2) <= 1.25, String(otra.posM));
  assert.ok(l2.every((x) => dentro(x)));
  // Un tercero que no se solapa a lo alto con nada (puerta contra ventana: sí se solapan).
  const l3 = agregarElemento(l2, 'frontal', 'puerta', SALA, LIM);
  assert.ok(l3 && sinSolapes(l3) && l3.every((x) => dentro(x)));
});

test('agregar otro cuando sólo cabe corriendo los que ya están: se corren lo justo, sin salirse ni montarse', () => {
  const sala: Sala = { anchoM: 3.6, largoM: 5, altoM: 2.4 };
  const lim = limitesDeSala(sala, 'cerrada', 2);
  const l1 = agregarElemento([], 'frontal', 'ventana', sala, lim)!;
  assert.equal(l1[0]!.posM, 1.8);
  // Al centro no queda hueco de 1,2 m a ningún lado, pero en 3,6 m caben dos.
  const l2 = agregarElemento(l1, 'frontal', 'ventana', sala, lim);
  assert.ok(l2);
  assert.deepEqual(
    l2.map((x) => x.posM),
    [1.75, 2.95]
  );
  assert.ok(sinSolapes(l2, sala.altoM) && l2.every((x) => dentro(x, lim, sala.altoM)));
  // Lo que está a otra altura y no estorba no se toca.
  const conCuadroAbajo: ElementoEnMuro[] = [...l1, { id: 'e9', muro: 'frontal', tipo: 'cuadro', posM: 0.6, alturaM: 0.4 }];
  const l3 = agregarElemento(conCuadroAbajo, 'frontal', 'ventana', sala, lim);
  assert.ok(l3 && sinSolapes(l3, sala.altoM));
  assert.equal(l3.find((x) => x.id === 'e9')!.posM, 0.6);
});

test('agregar en un muro sin lugar: no entra (null)', () => {
  const sala: Sala = { anchoM: 2.5, largoM: 3, altoM: 2.4 };
  const lim = limitesDeSala(sala, 'cerrada', 2);
  const l1 = agregarElemento([], 'frontal', 'librero', sala, lim);
  assert.ok(l1);
  assert.equal(agregarElemento(l1, 'frontal', 'librero', sala, lim), null);
  // En otro muro sí cabe.
  assert.ok(agregarElemento(l1, 'izquierdo', 'librero', sala, lim));
});

test(`no se agregan más de ${MAX_ELEMENTOS} elementos en la sala`, () => {
  let lista: ElementoEnMuro[] = [];
  for (let i = 0; i < MAX_ELEMENTOS; i++) lista.push({ id: `e${i + 1}`, muro: 'frontal', tipo: 'cuadro', posM: 2, alturaM: 1.5 });
  assert.equal(agregarElemento(lista, 'izquierdo', 'cuadro', SALA, LIM), null);
  lista = lista.slice(1);
  assert.ok(agregarElemento(lista, 'izquierdo', 'cuadro', SALA, LIM));
});

test('mover: se queda dentro del muro, lejos de las esquinas y del cielo; la puerta no se despega del piso', () => {
  const l = agregarElemento(agregarElemento([], 'frontal', 'puerta', SALA, LIM)!, 'izquierdo', 'ventana', SALA, LIM)!;
  const puerta = de(moverElemento(l, 'e1', 99, 5, SALA, LIM), 'e1');
  const rp = rangoCentro('puerta', 'frontal', LIM, SALA.altoM);
  assert.equal(puerta.posM, rp.posMax);
  assert.equal(puerta.alturaM, tamanoElemento('puerta', SALA.altoM).altoM / 2);
  const ventana = de(moverElemento(l, 'e2', -10, 10, SALA, LIM), 'e2');
  const rv = rangoCentro('ventana', 'izquierdo', LIM, SALA.altoM);
  assert.deepEqual([ventana.posM, ventana.alturaM], [rv.posMin, rv.altMax]);
});

test('mover contra otro: se detiene sin montarse; si choca sólo de un lado, se desliza por el otro', () => {
  let l = agregarElemento([], 'frontal', 'ventana', SALA, LIM)!;
  l = agregarElemento(l, 'frontal', 'ventana', SALA, LIM)!; // la segunda, pegada al lado
  const segunda = de(l, 'e2');
  const hacia = (segunda.posM + 2) / 2; // a mitad de camino: montada sobre la otra
  const detenida = moverElemento(l, 'e1', hacia, 1.5, SALA, LIM);
  assert.equal(de(detenida, 'e1').posM, 2);
  assert.ok(sinSolapes(detenida));

  // Dos paneles lado a lado: subir y acercar a la vez → sólo sube.
  let p = agregarElemento([], 'izquierdo', 'panel', SALA, LIM)!;
  p = agregarElemento(p, 'izquierdo', 'panel', SALA, LIM)!;
  p = moverElemento(p, 'e1', 1.0, 1.2, SALA, LIM);
  p = moverElemento(p, 'e2', 1.6, 1.2, SALA, LIM);
  assert.deepEqual([de(p, 'e1').posM, de(p, 'e2').posM], [1.0, 1.6]);
  const deslizado = moverElemento(p, 'e1', 1.2, 1.5, SALA, LIM);
  assert.deepEqual([de(deslizado, 'e1').posM, de(deslizado, 'e1').alturaM], [1.0, 1.5]);
  assert.ok(sinSolapes(deslizado));
});

test('mover un id que no existe devuelve la misma lista', () => {
  const l = agregarElemento([], 'frontal', 'cuadro', SALA, LIM)!;
  assert.equal(moverElemento(l, 'e9', 1, 1, SALA, LIM), l);
});

test('escribir una posición ocupada: va al lugar libre más cercano a lo escrito; una altura imposible, a la más alta posible', () => {
  let l = agregarElemento([], 'frontal', 'ventana', SALA, LIM)!;
  l = agregarElemento(l, 'frontal', 'ventana', SALA, LIM)!;
  const escrito = escribirPosicion(l, 'e2', 'pos', 2.3, SALA, LIM);
  assert.ok(sinSolapes(escrito));
  assert.ok(Math.abs(de(escrito, 'e2').posM - 3.2) < 0.011, String(de(escrito, 'e2').posM));
  const alta = escribirPosicion(l, 'e1', 'alt', 99, SALA, LIM);
  assert.equal(de(alta, 'e1').alturaM, rangoCentro('ventana', 'frontal', LIM, SALA.altoM).altMax);
});

test('quitar: saca sólo ese elemento', () => {
  let l = agregarElemento([], 'frontal', 'ventana', SALA, LIM)!;
  l = agregarElemento(l, 'derecho', 'puerta', SALA, LIM)!;
  assert.deepEqual(
    quitarElemento(l, 'e1').map((x) => x.id),
    ['e2']
  );
  assert.equal(quitarElemento(l, 'e9'), l);
  // El id siguiente no reusa uno borrado mientras quede uno mayor.
  assert.equal(agregarElemento(quitarElemento(l, 'e1'), 'frontal', 'cuadro', SALA, LIM)!.at(-1)!.id, 'e3');
});

test('achicar la sala: cada elemento vuelve a su muro y, si queda encima de otro, va al lugar libre más cercano', () => {
  const grande: Sala = { anchoM: 6, largoM: 5, altoM: 3 };
  const limG = limitesDeSala(grande, 'cerrada', 2);
  let l = agregarElemento([], 'frontal', 'ventana', grande, limG)!;
  l = moverElemento(l, 'e1', 2.5, 1.5, grande, limG);
  l = agregarElemento(l, 'frontal', 'ventana', grande, limG)!;
  l = moverElemento(l, 'e2', 5.0, 1.5, grande, limG);
  l = agregarElemento(l, 'izquierdo', 'cuadro', grande, limG)!;
  l = moverElemento(l, 'e3', 2.5, 2.5, grande, limG);
  assert.deepEqual(
    l.map((x) => [x.id, x.posM, x.alturaM]),
    [
      ['e1', 2.5, 1.5],
      ['e2', 5, 1.5],
      ['e3', 2.5, 2.5],
    ]
  );
  const media: Sala = { anchoM: 4, largoM: 5, altoM: 2.4 };
  const limM = limitesDeSala(media, 'cerrada', 2);
  const n = normalizarElementos(l, media, limM);
  assert.ok(n.every((x) => dentro(x, limM, media.altoM)), JSON.stringify(n));
  assert.ok(sinSolapes(n, media.altoM), JSON.stringify(n));
  assert.deepEqual([de(n, 'e1').posM, de(n, 'e2').posM], [2.5, 1.3]);
  assert.equal(de(n, 'e3').alturaM, rangoCentro('cuadro', 'izquierdo', limM, media.altoM).altMax);
  // Sin cambios que hacer, la misma lista.
  assert.equal(normalizarElementos(n, media, limM), n);
});

test('si en el muro achicado no hay lugar, el elemento queda dentro de su muro aunque se monte: no se borra nada', () => {
  const grande: Sala = { anchoM: 6, largoM: 5, altoM: 2.4 };
  const limG = limitesDeSala(grande, 'cerrada', 2);
  let l: ElementoEnMuro[] = [];
  for (let i = 0; i < 3; i++) l = agregarElemento(l, 'frontal', 'librero', grande, limG)!;
  assert.ok(sinSolapes(l));
  const chica: Sala = { anchoM: 2.5, largoM: 5, altoM: 2.4 };
  const limC = limitesDeSala(chica, 'cerrada', 2);
  const c = normalizarElementos(l, chica, limC);
  assert.equal(c.length, 3);
  assert.ok(c.every((x) => dentro(x, limC, chica.altoM)), JSON.stringify(c));
  assert.equal(normalizarElementos(c, chica, limC), c);
});

test('piezas: del marco de la sala al del muro (u desde el extremo a), también con el muro alargado por la zona abierta', () => {
  const abierta = limitesDeSala(SALA, 'izquierda', 2);
  assert.equal(abierta.x0, -2);
  const lista: ElementoEnMuro[] = [
    { id: 'e1', muro: 'posterior', tipo: 'ventana', posM: 1, alturaM: 1.5 },
    { id: 'e2', muro: 'derecho', tipo: 'panel', posM: 2.5, alturaM: 1.2 },
  ];
  const [p] = piezasDeElementos(lista, { nombre: 'posterior', a: { x: -2, y: 5 }, b: { x: 4, y: 5 } }, SALA.altoM);
  assert.deepEqual(p, { id: 'e1', tipo: 'ventana', u0: 2.4, u1: 3.6, v0: 0.9, v1: 2.1 });
  const [q] = piezasDeElementos(lista, { nombre: 'derecho', a: { x: 4, y: 0 }, b: { x: 4, y: 5 } }, SALA.altoM);
  assert.ok(q && q.id === 'e2' && Math.abs(q.u0 - 2.2) < 1e-9 && Math.abs(q.u1 - 2.8) < 1e-9 && Math.abs(q.v0 - 0.6) < 1e-9 && Math.abs(q.v1 - 1.8) < 1e-9);
  assert.deepEqual(piezasDeElementos(lista, { nombre: 'frontal', a: { x: -2, y: 0 }, b: { x: 4, y: 0 } }, SALA.altoM), []);
});

test('lo guardado antes (un solo elemento por muro): lo que cubre el muro queda; lo demás pasa a elementos movibles en el lugar de siempre', () => {
  assert.deepEqual(desdeElementoAntiguo('ventanalConCortina', 'derecho', SALA), { cubierta: 'ventanalConCortina', elementos: [] });
  assert.deepEqual(desdeElementoAntiguo('liso', 'frontal', SALA), { cubierta: 'liso', elementos: [] });
  assert.deepEqual(desdeElementoAntiguo('ventana', 'frontal', SALA), { cubierta: 'liso', elementos: [{ tipo: 'ventana', posM: 2, alturaM: 1.5 }] });
  const paneles = desdeElementoAntiguo('panelAcustico', 'izquierdo', SALA);
  assert.equal(paneles.cubierta, 'liso');
  assert.deepEqual(
    paneles.elementos.map((x) => [x.tipo, x.posM, x.alturaM]),
    [
      ['panel', 0.625, 1.2],
      ['panel', 1.875, 1.2],
      ['panel', 3.125, 1.2],
      ['panel', 4.375, 1.2],
    ]
  );
  assert.deepEqual(desdeElementoAntiguo('puerta', 'posterior', SALA).elementos, [{ tipo: 'puerta', posM: 3.25, alturaM: tamanoElemento('puerta', SALA.altoM).altoM / 2 }]);
  assert.equal(desdeElementoAntiguo('televisorOCuadro', 'frontal', SALA).elementos[0]?.tipo, 'televisor');
  assert.equal(desdeElementoAntiguo('televisorOCuadro', 'izquierdo', SALA).elementos[0]?.tipo, 'cuadro');
  assert.deepEqual(desdeElementoAntiguo('librero', 'derecho', SALA).elementos, [{ tipo: 'librero', posM: 2.5, alturaM: tamanoElemento('librero', SALA.altoM).altoM / 2 }]);
});
