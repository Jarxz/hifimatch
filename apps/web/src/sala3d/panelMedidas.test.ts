import { test } from 'node:test';
import assert from 'node:assert/strict';
import { construirDisposicionVisual, FORMA_PARLANTE_POR_DEFECTO, FORMA_AMPLIFICADOR_POR_DEFECTO, FORMA_FUENTE_POR_DEFECTO } from './geometriaSala3d.ts';
import { estadoPorDefecto, conCambios, disposicionDe, salaDe } from './estadoConfigurador.ts';
import type { EstadoConfigurador } from './estadoConfigurador.ts';
import { filasMedidas, resumenMedidas } from './medidas.ts';
import { modeloSeccionMedidas } from './panelMedidas.ts';
import { num } from '../formato/numeros.ts';
import { textosDe } from '../idioma/idioma.ts';

const es = textosDe('es');
const en = textosDe('en');
const PARLANTE = { presente: true, forma: FORMA_PARLANTE_POR_DEFECTO };
const EQUIPOS = {
  amplificador: { presente: true, forma: FORMA_AMPLIFICADOR_POR_DEFECTO },
  streamer: { presente: false, forma: FORMA_FUENTE_POR_DEFECTO },
  dac: { presente: false, forma: FORMA_FUENTE_POR_DEFECTO },
};
const BASE = conCambios(estadoPorDefecto(), { W: 3.6, L: 5, H: 2.4 });

function partes(e: EstadoConfigurador) {
  const d = disposicionDe(e);
  return { v: construirDisposicionVisual(salaDe(e), d, e, PARLANTE, PARLANTE, EQUIPOS, e.posiciones.rack, e.posiciones.mesa), d };
}

test('Medidas: elegir qué cotas se ven en la sala', () => {
  const { v, d } = partes(BASE);
  const html = modeloSeccionMedidas(v, d, false, 'parlanteIzq', false, 'es');
  assert.match(html, /<p class="lab" id="lab-cotas">Cotas en la sala<\/p><div class="seg dos" role="group" aria-labelledby="lab-cotas">/);
  assert.match(html, /data-cotas="elegido" aria-pressed="true">Sólo el elegido</);
  assert.match(html, /data-cotas="todas" aria-pressed="false">Todas</);
  assert.match(modeloSeccionMedidas(v, d, false, 'parlanteIzq', true, 'es'), /data-cotas="todas" aria-pressed="true"/);
});

test('la tabla: una fila por objeto, con el elegido marcado y las distancias al centro, en el idioma de la página', () => {
  const { v, d } = partes(BASE);
  const html = modeloSeccionMedidas(v, d, true, 'asiento', false, 'es');
  assert.match(html, /<table class="mt"><caption class="oculto">Distancia de cada objeto a los muros, en metros<\/caption>/);
  assert.match(html, /<th scope="col">Metros al muro<\/th><th scope="col">Izq\.<\/th><th scope="col">Der\.<\/th><th scope="col">Parlantes<\/th>/);
  assert.match(html, /<button type="button" data-elegir="asiento" aria-pressed="true" aria-label="Mostrar las cotas de: Asiento">Asiento<\/button>/);
  assert.match(html, /data-elegir="parlanteIzq" aria-pressed="false"/);
  const filas = filasMedidas(v, true);
  assert.equal((html.match(/data-elegir=/g) ?? []).length, filas.length);
  // Mover libre: todo se escribe; cada campo dice qué mide.
  const izq = filas[0]!;
  assert.ok(
    html.includes(
      `<input type="text" inputmode="decimal" id="m-parlanteIzq-izq" data-objeto="parlanteIzq" data-eje="izq" value="${num(izq.izqM, 2, 'es')}" aria-label="Parlante izquierdo: distancia al muro izquierdo, en metros">`
    )
  );
  assert.match(html, /id="m-parlanteIzq-frente" data-objeto="parlanteIzq" data-eje="frente"/);
});

test('en modo normal, lo que no se puede mover queda escrito pero no editable', () => {
  const { v, d } = partes(BASE);
  const html = modeloSeccionMedidas(v, d, false, 'parlanteIzq', false, 'es');
  // El asiento sólo va hacia adelante o atrás; el rack, sólo con Mover libre.
  assert.match(html, /id="m-asiento-frente"/);
  assert.doesNotMatch(html, /id="m-asiento-izq"|id="m-rack-/);
  const fila = filasMedidas(v, false).find((f) => f.objeto === 'asiento')!;
  assert.ok(html.includes(`<span class="mt-v">${num(fila.izqM, 2, 'es')}</span>`));
  assert.ok(html.includes(es.sala3d.notaMedidasNormal));
  assert.doesNotMatch(modeloSeccionMedidas(v, d, true, 'parlanteIzq', false, 'es'), new RegExp(es.sala3d.notaMedidasNormal.slice(0, 20)));
});

test('el resumen: entre parlantes y del asiento a cada parlante, más la nota de cómo se mide', () => {
  const { v, d } = partes(BASE);
  const r = resumenMedidas(d);
  const html = modeloSeccionMedidas(v, d, false, 'parlanteIzq', false, 'en');
  assert.ok(html.includes(`<dt>${en.sala3d.entreParlantes}</dt><dd>${num(r.entreParlantesM, 2, 'en')} m</dd>`));
  assert.ok(html.includes(`<dt>${en.sala3d.asientoIzq}</dt><dd>${num(r.asientoIzqM, 2, 'en')} m</dd>`));
  assert.ok(html.includes(`<dt>${en.sala3d.asientoDer}</dt><dd>${num(r.asientoDerM, 2, 'en')} m</dd>`));
  assert.ok(html.includes(en.sala3d.notaMedidas));
  assert.doesNotMatch(html, new RegExp(en.sala3d.notaMedidasAbierta.slice(0, 20)));
});

test('con la sala abierta, avisa que el lado abierto se mide hasta el borde de la zona abierta', () => {
  const { v, d } = partes(conCambios(BASE, { abiertaHacia: 'atras', tamanoAperturaM: 2 }));
  assert.ok(modeloSeccionMedidas(v, d, false, 'parlanteIzq', false, 'es').includes(es.sala3d.notaMedidasAbierta));
});
