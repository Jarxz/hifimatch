// PURO — sin DOM ni red. Las decisiones del buscador de equipos que comparten
// la vista simple y la sala 3D: qué hacer con lo tipeado, cuándo y qué pedirle
// a la búsqueda web, y cómo leer su respuesta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO } from '../../../../packages/data/src/catalogo.ts';
import { construirAmplificadorWeb, DF_ESTANDAR_ESTADO_SOLIDO } from '../../../../packages/buscador/src/buscador.ts';
import {
  pasoLocal,
  hayCoincidenciaClara,
  combinarResultados,
  prepararBusquedaWeb,
  interpretarRespuestaWeb,
  textoEstadoBusqueda,
  ESPERA_BUSQUEDA_WEB_MS,
  CATEGORIA_BUSQUEDA,
} from './busquedaEquipos.ts';
import type { MotivoManual } from './busquedaEquipos.ts';
import { es } from '../idioma/es.ts';
import { en } from '../idioma/en.ts';

const parlanteReal = CATALOGO.parlantes.find((p) => !p.marca.startsWith('Genérico'))!;

test('campo vacío: lista la categoría completa y no busca en internet', () => {
  const paso = pasoLocal('spk', '   ');
  assert.equal(paso.explorando, true);
  assert.equal(paso.buscarEnInternet, false);
  assert.ok(paso.resultados.length > 0);
});

test('un modelo del catálogo aparece en la lista y no hace falta buscar en internet', () => {
  const paso = pasoLocal('spk', parlanteReal.nombre);
  assert.equal(paso.explorando, false);
  assert.equal(paso.buscarEnInternet, false);
  assert.ok(paso.resultados.some((e) => e.id === parlanteReal.id), `${parlanteReal.nombre} debería estar en la lista`);
});

test('un parecido que no es el equipo tipeado queda en la lista, y la búsqueda sigue sola en internet', () => {
  // Caso real: el catálogo sólo tiene el A-S1200; la persona tiene un A-S3200.
  const paso = pasoLocal('amp', 'Yamaha A-S3200');
  assert.ok(paso.resultados.length > 0, 'el parecido del catálogo sigue a la vista');
  assert.equal(paso.buscarEnInternet, true);
});

test('sólo la marca no busca en internet: la lista ya muestra sus modelos', () => {
  const paso = pasoLocal('amp', 'yamaha');
  assert.ok(paso.resultados.length > 0);
  assert.equal(paso.buscarEnInternet, false);
});

test('sin nada en el catálogo: lista vacía y búsqueda en internet a los 600 ms', () => {
  assert.deepEqual(pasoLocal('spk', 'zzqqxx'), { resultados: [], explorando: false, buscarEnInternet: true });
  assert.equal(ESPERA_BUSQUEDA_WEB_MS, 600);
});

test('coincidencia clara: sin importar mayúsculas, tildes ni espacios', () => {
  const kef = [{ marca: 'KEF', nombre: 'KEF LS50 Meta' }];
  assert.equal(hayCoincidenciaClara('  ls 50 ', kef), true);
  assert.equal(hayCoincidenciaClara('LS50-Meta', kef), true);
  assert.equal(hayCoincidenciaClara('LS60', kef), false);
  assert.equal(hayCoincidenciaClara('generico', [{ marca: 'Genérico (Arquetipo)', nombre: 'Genérico (Arquetipo) — Monitor' }]), true);
  assert.equal(hayCoincidenciaClara('', kef), false);
});

test('coincidencia clara: la marca al principio y el resto dentro del nombre, saltando la serie del medio («ProAc DB3» → «ProAc Response DB3»)', () => {
  const db3 = [{ marca: 'ProAc', nombre: 'ProAc Response DB3' }];
  assert.equal(hayCoincidenciaClara('ProAc DB3', db3), true);
  assert.equal(hayCoincidenciaClara('proac  db 3', db3), true);
  assert.equal(hayCoincidenciaClara('ProAc D18', db3), false);
  assert.equal(hayCoincidenciaClara('KEF DB3', db3), false);
  // sigue distinguiendo un modelo parecido de la misma marca
  assert.equal(hayCoincidenciaClara('Yamaha A-S3200', [{ marca: 'Yamaha', nombre: 'Yamaha A-S1200' }]), false);
});

test('«db3», «ProAc DB3» y «proac db3» encuentran la ProAc Response DB3, primera de la lista, sin buscar en internet (ejemplo de la especificación)', () => {
  for (const texto of ['db3', 'DB3', 'ProAc DB3', 'proac db3', 'Response DB3', 'ProAc Response DB3']) {
    const paso = pasoLocal('spk', texto);
    assert.equal(paso.resultados[0]?.id, 'proac-response-db3', `${texto}: ${JSON.stringify(paso.resultados.map((e) => e.id))}`);
    assert.equal(paso.buscarEnInternet, false, texto);
  }
});

test('«cayin la34» encuentra la Cayin LA-34 Plus sin buscar en internet (el guion no cuenta)', () => {
  const paso = pasoLocal('amp', 'cayin la34');
  assert.equal(paso.resultados[0]?.id, 'cayin-la34-plus');
  assert.equal(paso.buscarEnInternet, false);
});

test('un modelo de ProAc que no está en el catálogo sigue solo a internet (la Response D18, descontinuada)', () => {
  assert.equal(pasoLocal('spk', 'ProAc D18').buscarEnInternet, true);
});

test('lo hallado en internet entra primero en la misma lista, sin repetirse', () => {
  const web = { id: 'web:amplificador:yamaha-a-s3200', nombre: 'Yamaha A-S3200' };
  const locales = [{ id: 'yamaha-a-s1200', nombre: 'Yamaha A-S1200' }, { id: 'web:amplificador:yamaha-a-s3200', nombre: 'Yamaha A-S3200' }];
  assert.deepEqual(combinarResultados(web, locales).map((e) => e.id), ['web:amplificador:yamaha-a-s3200', 'yamaha-a-s1200']);
});

test('búsqueda web: marca no reconocida viaja vacía y el texto entero es el modelo', () => {
  const prep = prepararBusquedaWeb('spk', ' Harbeth P3ESR ', 'https:');
  assert.deepEqual(prep, {
    tipo: 'llamar',
    marca: '',
    modelo: 'Harbeth P3ESR',
    cuerpo: { categoria: 'parlante', marca: '', modelo: 'Harbeth P3ESR' },
  });
});

test('búsqueda web: una marca del catálogo viaja aparte («proac D18» → ProAc + D18)', () => {
  assert.deepEqual(prepararBusquedaWeb('spk', 'proac D18', 'https:'), {
    tipo: 'llamar',
    marca: 'ProAc',
    modelo: 'D18',
    cuerpo: { categoria: 'parlante', marca: 'ProAc', modelo: 'D18' },
  });
});

test('búsqueda web: sin modelo va a la ficha manual; por file:// no se llama a la red', () => {
  assert.equal(prepararBusquedaWeb('amp', '', 'https:').tipo, 'manual');
  const offline = prepararBusquedaWeb('amp', 'Line Magnetic LM-211IA', 'file:');
  assert.equal(offline.tipo, 'manual');
  if (offline.tipo === 'manual') assert.equal(offline.motivo, 'sin-red');
});

test('cada categoría de la pantalla tiene su categoría de búsqueda web', () => {
  assert.deepEqual(CATEGORIA_BUSQUEDA, { spk: 'parlante', amp: 'amplificador', streamer: 'streamer', dac: 'dac' });
});

test('respuesta web: equipo completo entra; a medio armar o con código desconocido, error', () => {
  const equipo = { id: 'web:parlante:proac-db3', nombre: 'ProAc Response DB3' };
  const ok = interpretarRespuestaWeb({ ok: true, equipo });
  assert.equal(ok.tipo, 'encontrado');
  assert.deepEqual(interpretarRespuestaWeb({ ok: true, equipo: { nombre: 'sin id' } }), { tipo: 'manual', motivo: 'error' });
  assert.deepEqual(interpretarRespuestaWeb({ ok: false, codigo: 'error-servidor' }), { tipo: 'manual', motivo: 'error' });
  assert.deepEqual(interpretarRespuestaWeb(null), { tipo: 'manual', motivo: 'error' });
  assert.deepEqual(interpretarRespuestaWeb('texto'), { tipo: 'manual', motivo: 'error' });
});

test('respuesta web: cada código conocido tiene su motivo', () => {
  assert.deepEqual(interpretarRespuestaWeb({ ok: false, codigo: 'region-restringida' }), { tipo: 'manual', motivo: 'region-restringida' });
  assert.deepEqual(interpretarRespuestaWeb({ ok: false, codigo: 'cupo-agotado' }), { tipo: 'manual', motivo: 'cupo-agotado' });
  assert.deepEqual(interpretarRespuestaWeb({ ok: false, codigo: 'sin-resultado' }), { tipo: 'manual', motivo: 'sin-resultado' });
  assert.deepEqual(interpretarRespuestaWeb({ ok: false, codigo: 'datos-insuficientes' }), { tipo: 'manual', motivo: 'sin-resultado' });
});

test('cada motivo tiene su aviso en los dos idiomas', () => {
  const motivos: MotivoManual[] = ['sin-modelo', 'sin-red', 'region-restringida', 'cupo-agotado', 'sin-resultado', 'error'];
  for (const m of motivos) {
    assert.ok(textoEstadoBusqueda(m, 'es').length > 0, `falta el aviso en español: ${m}`);
    assert.ok(textoEstadoBusqueda(m, 'en').length > 0, `falta el aviso en inglés: ${m}`);
  }
  assert.notEqual(textoEstadoBusqueda('error', 'es'), textoEstadoBusqueda('error', 'en'));
});

test('interpretarRespuestaWeb: sin la función de búsqueda (404, una copia local) o sin sus claves (`no-disponible`), lo dice: no es un error', () => {
  assert.deepEqual(interpretarRespuestaWeb(null, 404), { tipo: 'manual', motivo: 'no-disponible' });
  assert.deepEqual(interpretarRespuestaWeb({ ok: false, codigo: 'no-disponible' }, 503), { tipo: 'manual', motivo: 'no-disponible' });
  assert.deepEqual(interpretarRespuestaWeb({ ok: false, codigo: 'error-servidor' }, 500), { tipo: 'manual', motivo: 'error' });
});

test('textoEstadoBusqueda: «no disponible» tiene su propio aviso, en los dos idiomas', () => {
  assert.equal(textoEstadoBusqueda('no-disponible', 'es'), es.config.buscarEstadoNoDisponible);
  assert.equal(textoEstadoBusqueda('no-disponible', 'en'), en.config.buscarEstadoNoDisponible);
  assert.notEqual(textoEstadoBusqueda('no-disponible', 'es'), textoEstadoBusqueda('error', 'es'));
});

test('respuesta web: un amplificador valvular guardado antes de `forma` llega completo (tubos y DF del arquetipo valvular)', () => {
  const nuevo = construirAmplificadorWeb('Line Magnetic', '211ia', { potencia8OhmW: 32, potencia4OhmW: null, cargaMinOhm: 4, sensEntradaMv: null, impedanciaEntradaOhm: null }, 'https://example.com');
  const { forma: _forma, ...sinForma } = nuevo;
  const r = interpretarRespuestaWeb({ ok: true, equipo: { ...sinForma, factorAmortiguamiento: DF_ESTANDAR_ESTADO_SOLIDO } });
  assert.equal(r.tipo, 'encontrado');
  if (r.tipo === 'encontrado') assert.deepEqual(r.equipo, nuevo);
  // Un amplificador a medio armar (sin descripción) no rompe nada.
  const parcial = interpretarRespuestaWeb({ ok: true, equipo: { id: 'web:amplificador:x-y', nombre: 'X Y' } });
  assert.equal(parcial.tipo, 'encontrado');
});
