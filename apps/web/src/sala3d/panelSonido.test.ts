import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluarFiltroPeine, FILTRO_PEINE_RANGO_MIN_HZ, FILTRO_PEINE_RANGO_MAX_HZ } from '../../../../packages/engine/src/colocacion.ts';
import { fraccionAPorcentaje } from '../../../../packages/engine/src/unidades.ts';
import { estadoPorDefecto, conCambios, disposicionDe, materialesDe } from './estadoConfigurador.ts';
import type { EstadoConfigurador } from './estadoConfigurador.ts';
import { lineasReflexion } from './geometriaSala3d.ts';
import { superficieDeReflexion, reflexionesPorSuperficie, tratarResuelve, superficieInicial, modeloSeccionSonido } from './panelSonido.ts';
import { modeloFiltroPeine } from '../vista/resultado.ts';
import { num } from '../formato/numeros.ts';
import { textosDe } from '../idioma/idioma.ts';

const es = textosDe('es');
const en = textosDe('en');

// Datos del motor [verificado 2026-12-27 con evaluarFiltroPeine]: en esta sala
// de hormigón y porcelanato los dos rebotes laterales (≈215 Hz) y el del piso
// (≈218 Hz) caen en la zona de la regla contra superficies que casi no
// absorben; el frontal, el trasero y el del cielo caen fuera de ella.
const DURA = conCambios(estadoPorDefecto(), {
  W: 3.0,
  L: 5,
  H: 2.4,
  muroFrontal: 'hormigon',
  muroPosterior: 'hormigon',
  muroIzquierdo: 'hormigon',
  muroDerecho: 'hormigon',
  techo: 'hormigon',
  piso: 'porcelanato',
});
// La sala por defecto (yeso y alfombra): sólo el piso sale fuerte, porque a
// ≈250 Hz la alfombra absorbe 2 %.
const DEFECTO = conCambios(estadoPorDefecto(), { W: 3.6, L: 5, H: 2.4 });

const filtroDe = (e: EstadoConfigurador) => evaluarFiltroPeine(disposicionDe(e), materialesDe(e));

test('cada rebote del motor cae en su superficie', () => {
  assert.equal(superficieDeReflexion({ reflexion: 'lateral', canal: 'izq' }), 'izquierdo');
  assert.equal(superficieDeReflexion({ reflexion: 'lateral', canal: 'der' }), 'derecho');
  assert.equal(superficieDeReflexion({ reflexion: 'frontal', canal: 'der' }), 'frontal');
  assert.equal(superficieDeReflexion({ reflexion: 'trasera', canal: 'izq' }), 'posterior');
  assert.equal(superficieDeReflexion({ reflexion: 'piso', canal: 'der' }), 'piso');
  assert.equal(superficieDeReflexion({ reflexion: 'techo', canal: 'izq' }), 'techo');
});

test('por superficie: las seis, en orden, con el peor estado de sus rebotes', () => {
  const dura = reflexionesPorSuperficie(filtroDe(DURA));
  assert.deepEqual(
    dura.map((r) => [r.superficie, r.estado, r.reflexiones.length]),
    [
      ['izquierdo', 'fuerte', 1],
      ['derecho', 'fuerte', 1],
      ['frontal', 'fueraDeRango', 2],
      ['posterior', 'fueraDeRango', 2],
      ['piso', 'fuerte', 2],
      ['techo', 'fueraDeRango', 2],
    ]
  );
  const defecto = reflexionesPorSuperficie(filtroDe(DEFECTO));
  assert.deepEqual(
    defecto.map((r) => r.estado),
    ['absorbida', 'absorbida', 'absorbida', 'absorbida', 'fuerte', 'absorbida']
  );
});

test('«Tratar» sólo se ofrece si el motor deja de ver ese rebote fuerte', () => {
  assert.equal(tratarResuelve(DURA, disposicionDe(DURA), 'izquierdo'), true);
  // El piso de la sala por defecto ya es alfombra: tratarlo no cambia nada.
  assert.equal(tratarResuelve(DEFECTO, disposicionDe(DEFECTO), 'piso'), false);
});

test('al abrir, se elige la primera superficie con rebote fuerte si la actual no lo tiene', () => {
  assert.equal(superficieInicial(filtroDe(DURA), 'frontal'), 'izquierdo');
  assert.equal(superficieInicial(filtroDe(DURA), 'piso'), 'piso');
  assert.equal(superficieInicial(filtroDe(DEFECTO), 'izquierdo'), 'piso');
  // Sin ninguno fuerte, se queda donde estaba.
  const tratada = conCambios(DEFECTO, { piso: 'maderaLaminado' });
  if (!reflexionesPorSuperficie(filtroDe(tratada)).some((r) => r.estado === 'fuerte')) {
    assert.equal(superficieInicial(filtroDe(tratada), 'techo'), 'techo');
  }
});

test('Ver el sonido: superficies con su punto de estado, el dato del rebote elegido y «Tratar»', () => {
  const d = disposicionDe(DURA);
  const filtro = filtroDe(DURA);
  const html = modeloSeccionSonido(DURA, d, filtro, 'izquierdo', 'es');
  assert.match(html, /<p class="lab" id="lab-superficie">Rebote en<\/p><div class="seg tres" role="group" aria-labelledby="lab-superficie">/);
  assert.match(html, /data-superficie="izquierdo" aria-pressed="true" aria-label="Muro izquierdo"><i class="punto fuerte" aria-hidden="true"><\/i>Izquierdo<span class="oculto"> · rebote fuerte<\/span>/);
  assert.match(html, /data-superficie="frontal" aria-pressed="false" aria-label="Muro de los parlantes"><i class="punto fueraDeRango" aria-hidden="true"><\/i>/);
  // El dato: de dónde sale, dónde rebota y los números del motor.
  const i = filtro.findIndex((r) => r.reflexion === 'lateral' && r.canal === 'izq');
  const r = filtro[i]!;
  const linea = lineasReflexion(d, filtro, DURA.H)[i]!;
  const detalle =
    `${es.sala3d.reflexionCanal.izq}: ${es.sala3d.reflexionLugar.desdeParlantes({ m: num(linea.punto.y, 2, 'es') })} · ` +
    es.sala3d.reflexionDetalle({ delta: num(r.deltaM, 2, 'es'), nulo: num(r.primerNuloHz, 0, 'es'), absorbe: num(fraccionAPorcentaje(r.coeficienteAbsorcion), 0, 'es') });
  assert.ok(html.includes(`<li>${detalle}</li>`), detalle);
  assert.ok(html.includes(`<p><b>${es.sala3d.superficiesAria.izquierdo}</b>: ${es.sala3d.estadoReflexion.fuerte}</p>`));
  assert.match(html, /<button type="button" class="wide primario" data-tratar="izquierdo" aria-label="Poner panel acústico en el muro izquierdo">Tratar<\/button>/);
  assert.ok(html.includes(es.sala3d.notaTratar));
  // La capa, la fuente de la regla y lo que no es.
  assert.ok(html.includes(es.resultado.geometria));
  assert.ok(html.includes(modeloFiltroPeine(filtro, 'es').fuenteHtml));
  assert.ok(html.includes(es.sala3d.notaSonido));
  assert.ok(html.includes(es.sala3d.notaLineas({ min: num(FILTRO_PEINE_RANGO_MIN_HZ, 0, 'es'), max: num(FILTRO_PEINE_RANGO_MAX_HZ, 0, 'es') })));
});

test('un rebote del muro de los parlantes se ubica desde el muro izquierdo', () => {
  const d = disposicionDe(DURA);
  const filtro = filtroDe(DURA);
  const html = modeloSeccionSonido(DURA, d, filtro, 'frontal', 'en');
  const i = filtro.findIndex((r) => r.reflexion === 'frontal' && r.canal === 'der');
  const linea = lineasReflexion(d, filtro, DURA.H)[i]!;
  assert.ok(html.includes(`${en.sala3d.reflexionCanal.der}: ${en.sala3d.reflexionLugar.desdeIzquierdo({ m: num(linea.punto.x, 2, 'en') })}`));
  assert.ok(html.includes(`: ${en.sala3d.estadoReflexion.fueraDeRango}</p>`));
  assert.doesNotMatch(html, /data-tratar=/);
});

test('el piso con alfombra que sigue fuerte: no hay «Tratar» y se explica por qué', () => {
  const html = modeloSeccionSonido(DEFECTO, disposicionDe(DEFECTO), filtroDe(DEFECTO), 'piso', 'es');
  assert.ok(html.includes(`: ${es.sala3d.estadoReflexion.fuerte}</p>`));
  assert.doesNotMatch(html, /data-tratar=/);
  assert.ok(html.includes(es.sala3d.noResuelvePiso));
  // Un muro de yeso absorbe lo suficiente en esa zona: rebote absorbido.
  const yeso = modeloSeccionSonido(DEFECTO, disposicionDe(DEFECTO), filtroDe(DEFECTO), 'izquierdo', 'es');
  assert.ok(yeso.includes(`: ${es.sala3d.estadoReflexion.absorbida}</p>`));
});

test('el lado abierto: ofrece usar la abertura en el cálculo', () => {
  const e = conCambios(DURA, { abiertaHacia: 'derecha' });
  const html = modeloSeccionSonido(e, disposicionDe(e), filtroDe(e), 'derecho', 'es');
  assert.ok(html.includes(es.sala3d.pideAbertura({ material: es.config.materiales.hormigon })));
  assert.match(html, /data-accion="usarAbertura"/);
});
