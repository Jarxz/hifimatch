import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluarFiltroPeine, evaluarAsientoMuroTrasero, FILTRO_PEINE_RANGO_MIN_HZ, FILTRO_PEINE_RANGO_MAX_HZ } from '../../../../packages/engine/src/colocacion.ts';
import { fraccionAPorcentaje } from '../../../../packages/engine/src/unidades.ts';
import { estadoPorDefecto, conCambios, disposicionDe, materialesDe, salaDe } from './estadoConfigurador.ts';
import type { EstadoConfigurador } from './estadoConfigurador.ts';
import { lineasReflexion } from './geometriaSala3d.ts';
import { superficieDeReflexion, reflexionesPorSuperficie, tratarResuelve, superficieInicial, modeloSeccionSonido, fuentesDeGraves, resolucionMapaGraves, gravesDe } from './panelSonido.ts';
import { calcularMapaGraves, compararSegundoSubwoofer } from '../../../../packages/engine/src/graves.ts';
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

test('Ver el sonido: con el asiento a menos de 0,8 m del muro de atrás, el aviso va arriba de todo, con la distancia, el criterio del sitio, el ideal y su fuente', () => {
  const e = conCambios(DURA, { W: 3.2, L: 3.2 }); // la ubicación automática deja el asiento a 0,6 m
  const d = disposicionDe(e);
  const filtro = filtroDe(e);
  const muro = evaluarAsientoMuroTrasero(salaDe(e), d.puntoDulce.y, materialesDe(e).muroPosterior);
  assert.equal(muro.severidad, 'warn');
  const html = modeloSeccionSonido(e, d, filtro, 'izquierdo', 'es');
  const aviso = html.match(/<p class="aviso" data-aviso="muro-trasero">(.*?)<\/p>/)?.[1];
  assert.ok(aviso, html);
  assert.ok(aviso!.includes('0,60 m') && aviso!.includes('criterio del sitio') && aviso!.includes('1,5 m'), aviso);
  assert.ok(!/CEDIA|RP22/.test(aviso!), aviso);
  assert.ok(html.indexOf('data-aviso="muro-trasero"') < html.indexOf('data-superficie='));
  assert.ok(html.includes(modeloFiltroPeine(filtro, 'es', muro).fuenteHtml));
  // En inglés, el mismo aviso en inglés.
  const avisoEn = modeloSeccionSonido(e, d, filtro, 'izquierdo', 'en').match(/<p class="aviso" data-aviso="muro-trasero">(.*?)<\/p>/)?.[1];
  assert.ok(avisoEn && avisoEn.includes('0.60 m') && !/muro|asiento/.test(avisoEn), String(avisoEn));
});

test('Ver el sonido: con el asiento lejos del muro de atrás, o con ese muro abierto en el cálculo, no hay aviso', () => {
  assert.doesNotMatch(modeloSeccionSonido(DURA, disposicionDe(DURA), filtroDe(DURA), 'izquierdo', 'es'), /data-aviso="muro-trasero"/);
  const abierto = conCambios(DURA, { W: 3.2, L: 3.2, abiertaHacia: 'atras', muroPosterior: 'vacio' });
  assert.doesNotMatch(modeloSeccionSonido(abierto, disposicionDe(abierto), filtroDe(abierto), 'izquierdo', 'es'), /data-aviso="muro-trasero"/);
});

test('el lado abierto: ofrece usar la abertura en el cálculo', () => {
  const e = conCambios(DURA, { abiertaHacia: 'derecha' });
  const html = modeloSeccionSonido(e, disposicionDe(e), filtroDe(e), 'derecho', 'es');
  assert.ok(html.includes(es.sala3d.pideAbertura({ material: es.config.materiales.hormigon })));
  assert.match(html, /data-accion="usarAbertura"/);
});

// ---- Graves (graves.ts del motor) ----

const SUBS_NINGUNO = { sub1: { presente: false, posicion: { x: 3.3, y: 0.33 } }, sub2: { presente: false, posicion: { x: 0.3, y: 4.67 } } };
const SUBS_UNO = { sub1: { presente: true, posicion: { x: 3.3, y: 0.33 } }, sub2: { presente: false, posicion: { x: 0.3, y: 4.67 } } };
const SUBS_DOS = { sub1: { presente: true, posicion: { x: 3.3, y: 0.33 } }, sub2: { presente: true, posicion: { x: 0.3, y: 4.67 } } };

test('graves: sin subwoofer el grave sale de los parlantes; con uno o dos, de los subwoofers', () => {
  const d = disposicionDe(DEFECTO);
  const ninguno = fuentesDeGraves(d, SUBS_NINGUNO);
  assert.equal(ninguno.origen, 'parlantes');
  assert.deepEqual(ninguno.fuentes, [{ x: d.parlanteIzq.x, y: d.parlanteIzq.y }, { x: d.parlanteDer.x, y: d.parlanteDer.y }]);
  assert.deepEqual(fuentesDeGraves(d, SUBS_UNO), { origen: 'subwoofer', fuentes: [{ x: 3.3, y: 0.33 }] });
  assert.deepEqual(fuentesDeGraves(d, SUBS_DOS), { origen: 'subwoofers', fuentes: [{ x: 3.3, y: 0.33 }, { x: 0.3, y: 4.67 }] });
});

test('graves: 48 puntos a lo ancho y celdas casi cuadradas, entre 24 y 72 a lo largo', () => {
  assert.deepEqual(resolucionMapaGraves({ anchoM: 3.2, largoM: 3.2, altoM: 2.4 }), { puntosX: 48, puntosY: 48 });
  assert.deepEqual(resolucionMapaGraves({ anchoM: 4.2, largoM: 3.0, altoM: 2.4 }), { puntosX: 48, puntosY: 34 });
  assert.deepEqual(resolucionMapaGraves({ anchoM: 3.0, largoM: 6.0, altoM: 2.4 }), { puntosX: 48, puntosY: 72 });
  assert.deepEqual(resolucionMapaGraves({ anchoM: 6.0, largoM: 2.0, altoM: 2.4 }), { puntosX: 48, puntosY: 24 });
});

test('graves: el mismo cálculo del motor, con el asiento de la disposición y los materiales de la sala', () => {
  const d = disposicionDe(DEFECTO);
  const g = gravesDe(DEFECTO, d, SUBS_DOS);
  const res = resolucionMapaGraves(salaDe(DEFECTO));
  assert.deepEqual(g.mapa, calcularMapaGraves({ sala: salaDe(DEFECTO), materiales: materialesDe(DEFECTO), fuentes: [{ x: 3.3, y: 0.33 }, { x: 0.3, y: 4.67 }], asiento: d.puntoDulce, ...res }));
  assert.deepEqual(g.segundo, compararSegundoSubwoofer({ sala: salaDe(DEFECTO), materiales: materialesDe(DEFECTO), sub1: { x: 3.3, y: 0.33 }, sub2: { x: 0.3, y: 4.67 }, asiento: d.puntoDulce }));
  assert.equal(gravesDe(DEFECTO, d, SUBS_UNO).segundo, null, 'con uno no hay comparación');
});

test('Ver el sonido: los botones Reflexiones y Graves, con su estado', () => {
  const d = disposicionDe(DEFECTO);
  const solo = modeloSeccionSonido(DEFECTO, d, filtroDe(DEFECTO), 'piso', 'es');
  assert.match(solo, /data-tog="reflexiones" aria-pressed="true"/);
  assert.match(solo, /data-tog="graves" aria-pressed="false"/);
  const g = gravesDe(DEFECTO, d, SUBS_NINGUNO);
  const html = modeloSeccionSonido(DEFECTO, d, filtroDe(DEFECTO), 'piso', 'es', { reflexiones: false, graves: true }, g);
  assert.match(html, /data-tog="reflexiones" aria-pressed="false"/);
  assert.match(html, /data-tog="graves" aria-pressed="true"/);
  assert.ok(!html.includes('data-superficie='), 'sin reflexiones no van los botones de superficie');
  assert.ok(!html.includes(es.sala3d.notaSonido));
  // Con los dos encendidos, el grave va justo debajo de los botones: se lee sin desplazar el panel.
  const ambos = modeloSeccionSonido(DEFECTO, d, filtroDe(DEFECTO), 'piso', 'es', { reflexiones: true, graves: true }, g);
  assert.ok(ambos.indexOf('data-tog="graves"') < ambos.indexOf('data-graves='), 'los botones, antes que el grave');
  assert.ok(ambos.indexOf('data-graves=') < ambos.indexOf('data-superficie='), 'el grave, antes que la lista de rebotes');
});

test('Graves: el asiento, de dónde sale el grave, la variación, los supuestos y la fuente', () => {
  const d = disposicionDe(DEFECTO);
  const g = gravesDe(DEFECTO, d, SUBS_NINGUNO);
  const codigo = g.mapa.asiento!.codigo;
  const html = modeloSeccionSonido(DEFECTO, d, filtroDe(DEFECTO), 'piso', 'es', { reflexiones: false, graves: true }, g);
  assert.ok(html.includes(es.sala3d.gravesAsiento[codigo]));
  assert.ok(html.includes(`data-graves="`));
  assert.ok(html.includes(es.sala3d.gravesOrigen.parlantes));
  assert.ok(html.includes(es.sala3d.gravesVariacion({ db: num(g.mapa.variacionDb!, 1, 'es'), radio: num(0.7, 1, 'es') })));
  assert.ok(html.includes(es.sala3d.notaGraves({ min: '20', max: '95', rt60: num(g.mapa.rt60S!, 2, 'es') })));
  assert.ok(html.includes(es.sala3d.fuenteGraves));
  assert.ok(html.includes(es.resultado.capaFisica) && html.includes(es.resultado.capaCriterioEditorial));
  assert.ok(!html.includes(es.sala3d.gravesSegundoCifras({ uno: 'x', dos: 'y' }).slice(0, 20)), 'sin dos subwoofers no hay comparación');
});

test('Graves con dos subwoofers: la comparación con uno, en los dos idiomas', () => {
  const d = disposicionDe(DEFECTO);
  const g = gravesDe(DEFECTO, d, SUBS_DOS);
  const codigo = g.segundo!.codigo as Exclude<NonNullable<typeof g.segundo>['codigo'], 'segundo-sin-datos'>;
  for (const [idioma, t] of [['es', es], ['en', en]] as const) {
    const html = modeloSeccionSonido(DEFECTO, d, filtroDe(DEFECTO), 'piso', idioma, { reflexiones: true, graves: true }, g);
    assert.ok(html.includes(t.sala3d.gravesSegundo[codigo].titulo));
    assert.ok(html.includes(t.sala3d.gravesSegundoCifras({ uno: num(g.segundo!.variacionUnoDb!, 1, idioma), dos: num(g.segundo!.variacionDosDb!, 1, idioma) })));
    assert.ok(html.includes(t.sala3d.gravesOrigen.subwoofers));
    assert.ok(html.includes('data-superficie='), 'con las dos encendidas van también las reflexiones');
  }
});

test('Graves con un muro abierto en el cálculo: sin mapa, y lo dice', () => {
  const e = conCambios(DEFECTO, { muroPosterior: 'vacio' });
  const d = disposicionDe(e);
  const g = gravesDe(e, d, SUBS_DOS);
  assert.equal(g.mapa.nivelesDb, null);
  const html = modeloSeccionSonido(e, d, filtroDe(e), 'piso', 'es', { reflexiones: false, graves: true }, g);
  assert.ok(html.includes(es.sala3d.gravesSinDatos['graves-muro-abierto']));
  assert.ok(!html.includes(`data-graves="`));
});

test('Graves con la sala abierta pero calculada cerrada: lo advierte', () => {
  const e = conCambios(DEFECTO, { abiertaHacia: 'atras' });
  const d = disposicionDe(e);
  const html = modeloSeccionSonido(e, d, filtroDe(e), 'piso', 'es', { reflexiones: false, graves: true }, gravesDe(e, d, SUBS_NINGUNO));
  assert.ok(html.includes(es.sala3d.gravesSalaAbierta({ lado: es.sala3d.gravesLadoAbierto.atras })));
});
