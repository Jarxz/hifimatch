import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO } from '../../../../packages/data/src/catalogo.ts';
import { estadoPorDefecto, conCambios, disposicionDe, materialesDe, salaDe } from './estadoConfigurador.ts';
import type { EstadoConfigurador } from './estadoConfigurador.ts';
import { modeloSeccionNumeros } from './panelNumeros.ts';
import { analizarCompartido, analizarSala, construirSnapshot } from '../vista/analisis.ts';
import { num, numConSigno } from '../formato/numeros.ts';
import { textosDe } from '../idioma/idioma.ts';

const es = textosDe('es');
const en = textosDe('en');
const spk = CATALOGO.parlantes.find((p) => !p.id.startsWith('generico-'))!;
const amp = CATALOGO.amplificadores.find((a) => !a.id.startsWith('generico-'))!;
const BASE = conCambios(estadoPorDefecto(), { W: 3.6, L: 5, H: 2.4, lvl: 'alto' });

function entrada(e: EstadoConfigurador, conEquipos: boolean, dac: (typeof CATALOGO.dacs)[number] | null = null) {
  const sala = salaDe(e);
  const materiales = materialesDe(e);
  const d = disposicionDe(e);
  if (!conEquipos) return { sala, d, materiales, lvl: e.lvl, a: null, s: null };
  const a = analizarCompartido({ spk, amp, streamer: null, dac, sala, materiales, lvl: e.lvl }, 'es');
  const s = construirSnapshot(a, d, false, e.lvl, e.genero, 'es');
  return { sala, d, materiales, lvl: e.lvl, a, s };
}

test('con parlantes y amplificador: las cifras clave salen del motor, con los mismos decimales que la vista simple', () => {
  const x = entrada(BASE, true);
  const html = modeloSeccionNumeros(x, 'es');
  const p = x.s!.resPot;
  assert.ok(html.includes(`<dt>${es.sala3d.cifraSpl}</dt><dd>${num(p.splDisponibleDb, 1, 'es')} dB`));
  assert.ok(html.includes(`<dt>${es.sala3d.cifraPico}</dt><dd>${num(x.a!.picoObjetivo, 0, 'es')} dB</dd>`));
  assert.ok(html.includes(`<dt>${es.sala3d.cifraMargen}</dt><dd>${numConSigno(p.margenDb, 1, 'es')} dB`));
  const d = x.d;
  assert.ok(html.includes(`<dt>${es.sala3d.cifraDistancias}</dt><dd>${es.sala3d.izqDer({ izq: num(d.distanciaEscuchaIzqM, 2, 'es'), der: num(d.distanciaEscuchaDerM, 2, 'es') })}</dd>`));
  assert.ok(html.includes(`<dt>${es.sala3d.cifraAngulo}</dt><dd>${es.sala3d.etiquetaAngulo({ grados: num(x.s!.resAngulo.anguloGrados, 0, 'es') })}</dd>`));
  const sep = Math.hypot(d.parlanteDer.x - d.parlanteIzq.x, d.parlanteDer.y - d.parlanteIzq.y);
  assert.ok(html.includes(`<dt>${es.sala3d.cifraSeparacion}</dt><dd>${num(sep, 2, 'es')} m</dd>`));
  assert.ok(html.includes(`<dt>${es.sala3d.cifraMuroDetras}</dt><dd>${es.sala3d.izqDer({ izq: num(d.parlanteIzq.y, 2, 'es'), der: num(d.parlanteDer.y, 2, 'es') })}</dd>`));
  // Lo que el motor no calcula no se inventa: no hay «potencia necesaria».
  assert.doesNotMatch(html, /[0-9] W</);
  assert.ok(html.includes(es.sala3d.notaNumeros));
});

test('las cifras de la sala: superficie, volumen, reverberación como rango y los primeros modos de cada eje', () => {
  const x = entrada(BASE, true);
  const html = modeloSeccionNumeros(x, 'es');
  const { resReverb, resModos } = analizarSala(x.sala, x.materiales);
  assert.ok(html.includes(`<dt>${es.sala3d.cifraSuperficie}</dt><dd>${num(resReverb.superficiePisoM2, 1, 'es')} m²</dd>`));
  assert.ok(html.includes(`<dt>${es.sala3d.cifraVolumen}</dt><dd>${num(resReverb.volumenM3, 1, 'es')} m³</dd>`));
  const [amoblado, vacio] = resReverb.rt60RangoS;
  assert.ok(amoblado !== null && vacio !== null);
  assert.ok(html.includes(`<dt>${es.sala3d.cifraReverb}</dt><dd>${es.sala3d.rangoS({ min: num(amoblado, 2, 'es'), max: num(vacio, 2, 'es') })}`));
  const primero = (eje: 'largo' | 'ancho' | 'alto') => resModos.modos.find((m) => m.eje === eje && m.orden === 1)!;
  const modos = (['largo', 'ancho', 'alto'] as const).map((eje) => es.sala3d.modoValor({ eje: es.sala3d.modoEje[eje], hz: num(primero(eje).frecuenciaHz, 1, 'es') })).join(' · ');
  assert.ok(html.includes(`<dt>${es.sala3d.cifraModos}</dt><dd>${modos}</dd>`), modos);
});

test('el detalle de cada regla, con su capa: el veredicto como criterio editorial, la electrónica física, la sala geometría', () => {
  const html = modeloSeccionNumeros(entrada(BASE, true), 'es');
  assert.equal((html.match(/<details class="regla">/g) ?? []).length, 8);
  assert.equal((html.match(new RegExp(`<span class="capa">${es.resultado.capaCriterioEditorial}</span>`, 'g')) ?? []).length, 1);
  assert.equal((html.match(new RegExp(`<span class="capa">${es.resultado.capaFisica}</span>`, 'g')) ?? []).length, 3);
  assert.equal((html.match(new RegExp(`<span class="capa">${es.resultado.geometria}</span>`, 'g')) ?? []).length, 4);
  for (const titulo of [es.motor.potencia.titulo, es.motor.carga.titulo, es.motor.amortiguamiento.titulo, es.motor.modos.titulo, es.motor.filtroPeine.titulo, es.motor.triangulo.titulo, es.motor.reverberacion.titulo]) {
    assert.ok(html.includes(`<b>${titulo}</b>`), titulo);
  }
  assert.ok(html.includes(`<b>${es.sala3d.veredictoTitulo}</b>`));
});

test('una regla sin datos se muestra con su «sin datos», no se esconde; con DAC suman sus dos reglas', () => {
  const dac = CATALOGO.dacs[0]!;
  const html = modeloSeccionNumeros(entrada(BASE, true, dac), 'es');
  assert.equal((html.match(/<details class="regla">/g) ?? []).length, 10);
  assert.ok(html.includes(`<b>${es.motor.puente.tituloDac}</b>`));
  assert.ok(html.includes(`<b>${es.motor.recorrido.tituloDac}</b>`));
});

test('sin parlantes y amplificador: sólo las cifras de la sala, y dice cuándo aparece el resto', () => {
  const html = modeloSeccionNumeros(entrada(BASE, false), 'en');
  assert.ok(html.includes(`<dt>${en.sala3d.cifraSuperficie}</dt>`));
  assert.ok(html.includes(`<dt>${en.sala3d.cifraReverb}</dt>`));
  assert.ok(!html.includes(`<dt>${en.sala3d.cifraSpl}</dt>`));
  assert.ok(html.includes(en.sala3d.numerosSinEquipos));
  assert.doesNotMatch(html, /<details/);
});

test('la distancia del asiento al muro de atrás va entre las cifras, con o sin equipos y en los dos idiomas', () => {
  const e = conCambios(BASE, { W: 3.2, L: 3.2 }); // la ubicación automática deja el asiento a 0,6 m
  for (const conEquipos of [false, true]) {
    const html = modeloSeccionNumeros(entrada(e, conEquipos), 'es');
    assert.ok(html.includes(`<dt>${es.sala3d.cifraAsientoMuro}</dt><dd>0,60 m</dd>`), html);
  }
  assert.ok(modeloSeccionNumeros(entrada(e, false), 'en').includes(`<dt>${en.sala3d.cifraAsientoMuro}</dt><dd>0.60 m</dd>`));
});

test('con equipos y el asiento cerca del muro de atrás, la regla de reflexiones lo dice en su veredicto y en su aviso', () => {
  const x = entrada(conCambios(BASE, { W: 3.2, L: 3.2 }), true);
  assert.equal(x.s!.resMuroTrasero.severidad, 'warn');
  const html = modeloSeccionNumeros(x, 'es');
  assert.ok(html.includes(x.s!.mFiltroPeine.verdictoTexto));
  assert.ok(html.includes(x.s!.mFiltroPeine.avisoHtml!));
});
