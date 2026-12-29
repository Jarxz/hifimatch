// PURO — sin DOM. Los equipos hallados en internet que acompañan a un sistema
// cuando pasa de la vista simple a la sala 3D o al revés (ADR-021).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO } from '../../../../packages/data/src/catalogo.ts';
import {
  CLAVE_EQUIPOS_EN_VIAJE,
  equiposEnViajeDe,
  leerEquiposEnViaje,
  mandarEquiposEnViaje,
  MAX_EQUIPOS_EN_VIAJE,
  recibirEquiposEnViaje,
  serializarEquiposEnViaje,
} from './equiposEnViaje.ts';
import type { EquipoRegistrado } from './registroEquipos.ts';

const parlanteWeb: EquipoRegistrado = { ...CATALOGO.parlantes[0]!, id: 'web:parlante:marca-x-modelo-1', nombre: 'Marca X Modelo 1' };
const ampWeb: EquipoRegistrado = { ...CATALOGO.amplificadores[0]!, id: 'web:amplificador:marca-y-a1', nombre: 'Marca Y A1' };

test('sin equipos de internet no hay nada que llevar', () => {
  assert.equal(serializarEquiposEnViaje([]), null);
});

test('ida y vuelta: los equipos llegan completos', () => {
  const texto = serializarEquiposEnViaje([parlanteWeb, ampWeb]);
  assert.ok(texto);
  assert.deepEqual(leerEquiposEnViaje(texto), [parlanteWeb, ampWeb]);
});

test('nada que leer: sin clave, texto roto, otra versión o sin lista', () => {
  for (const texto of [null, '', '{roto', '[]', '"texto"', '{"v":99,"equipos":[]}', '{"v":1,"equipos":{}}']) {
    assert.deepEqual(leerEquiposEnViaje(texto), [], String(texto));
  }
});

test('sólo entran ids de internet: uno del catálogo nunca se registra (el registro se consulta antes que el catálogo)', () => {
  const texto = JSON.stringify({ v: 1, equipos: [CATALOGO.parlantes[0], parlanteWeb] });
  assert.deepEqual(leerEquiposEnViaje(texto), [parlanteWeb]);
});

test('uno a medio armar se descarta: sin nombre, sin id, de una categoría desconocida o repetido', () => {
  const texto = JSON.stringify({
    v: 1,
    equipos: [{ id: 'web:parlante:sin-nombre' }, { nombre: 'Sin id' }, { ...parlanteWeb, id: 'web:tocadiscos:x' }, parlanteWeb, parlanteWeb, null, 7],
  });
  assert.deepEqual(leerEquiposEnViaje(texto), [parlanteWeb]);
});

test('a lo más uno por cada equipo del sistema', () => {
  const muchos = Array.from({ length: 9 }, (_, i) => ({ ...parlanteWeb, id: `web:parlante:m${i}` }));
  assert.equal(MAX_EQUIPOS_EN_VIAJE, 4);
  assert.equal(leerEquiposEnViaje(JSON.stringify({ v: 1, equipos: muchos })).length, MAX_EQUIPOS_EN_VIAJE);
});

test('de un sistema se llevan sólo los equipos de internet que esta página tiene registrados', () => {
  const registro = new Map<string, EquipoRegistrado>([[parlanteWeb.id, parlanteWeb]]);
  const r = equiposEnViajeDe([parlanteWeb.id, CATALOGO.amplificadores[0]!.id, null, 'web:dac:no-registrado'], (id) => registro.get(id) ?? null);
  assert.deepEqual(r, [parlanteWeb]);
});

/** Un `sessionStorage` de prueba. */
class Sesion {
  datos = new Map<string, string>();
  getItem(k: string): string | null {
    return this.datos.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.datos.set(k, v);
  }
  removeItem(k: string): void {
    this.datos.delete(k);
  }
}

const buscarEn = (lista: EquipoRegistrado[]) => (id: string): EquipoRegistrado | null => lista.find((x) => x.id === id) ?? null;

test('mandar y recibir: el equipo de internet llega una sola vez (la clave se borra al leerla)', () => {
  const sesion = new Sesion();
  mandarEquiposEnViaje(sesion, [parlanteWeb.id, CATALOGO.amplificadores[0]!.id, null, null], buscarEn([parlanteWeb]));
  assert.ok(sesion.getItem(CLAVE_EQUIPOS_EN_VIAJE));
  assert.deepEqual(recibirEquiposEnViaje(sesion), [parlanteWeb]);
  assert.equal(sesion.getItem(CLAVE_EQUIPOS_EN_VIAJE), null);
  assert.deepEqual(recibirEquiposEnViaje(sesion), []);
});

test('mandar un sistema sin equipos de internet borra lo que quedara de un viaje anterior', () => {
  const sesion = new Sesion();
  sesion.setItem(CLAVE_EQUIPOS_EN_VIAJE, serializarEquiposEnViaje([ampWeb])!);
  mandarEquiposEnViaje(sesion, [CATALOGO.parlantes[0]!.id, CATALOGO.amplificadores[0]!.id, null, null], buscarEn([ampWeb]));
  assert.equal(sesion.getItem(CLAVE_EQUIPOS_EN_VIAJE), null);
});

test('sin almacenamiento, o si falla, no pasa nada: la otra vista abre sin el equipo', () => {
  assert.doesNotThrow(() => mandarEquiposEnViaje(null, [parlanteWeb.id], buscarEn([parlanteWeb])));
  assert.deepEqual(recibirEquiposEnViaje(null), []);
  const rota = {
    getItem(): string | null {
      throw new Error('bloqueado');
    },
    setItem(): void {
      throw new Error('lleno');
    },
    removeItem(): void {
      throw new Error('bloqueado');
    },
  };
  assert.doesNotThrow(() => mandarEquiposEnViaje(rota, [parlanteWeb.id], buscarEn([parlanteWeb])));
  assert.deepEqual(recibirEquiposEnViaje(rota), []);
});
