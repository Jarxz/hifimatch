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
