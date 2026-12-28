import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  estadoPorDefecto,
  serializarConfigurador,
  leerConfigurador,
  moverObjeto,
  simetrizar,
  requiereMoverLibre,
  conCambios,
  siguienteTras,
  salaDe,
  materialesDe,
  disposicionDe,
  LIMITES,
  OPCIONES,
  CLAVE_CONFIGURADOR,
  SUPERFICIES,
  MUROS,
  materialDe,
  cubiertaDe,
  conMaterial,
  conCubierta,
  elementosDe,
  conElementoAgregado,
  conElementoMovido,
  medidaElemento,
  conMedidaElemento,
  sinElemento,
  materialEnTodosLosMuros,
  tratarSuperficie,
  ladoAbierto,
  pideVidrio,
  pideAbertura,
  formaParlanteEfectiva,
  conSubwoofers,
  subwoofersQueCambian,
  sinPosiciones,
} from './estadoConfigurador.ts';
import { calcularDisposicion, calcularDisposicionManual, calcularDisposicionAsientoManual, MARGEN_MURO_MIN_M } from '../../../../packages/engine/src/sala.ts';
import { MARGEN_RACK_M, MARGEN_SUBWOOFER_M } from './geometriaSala3d.ts';
import { MAX_ELEMENTOS, seSolapan } from './elementosMuro.ts';

const existeTodo = () => true;
const existeNada = () => false;

test('formaParlanteEfectiva: manda la ficha; si no lo dice, lo que eligió la persona; sin parlante, de estante', () => {
  const columna = conCambios(estadoPorDefecto(), { formaParlante: 'columna' });
  assert.equal(estadoPorDefecto().formaParlante, 'atril');
  assert.equal(formaParlanteEfectiva(null, columna), 'atril', 'sin parlante: la silueta por defecto');
  assert.equal(formaParlanteEfectiva({ forma: 'atril' }, columna), 'atril', 'la ficha manda sobre lo elegido');
  assert.equal(formaParlanteEfectiva({ forma: 'columna' }, estadoPorDefecto()), 'columna');
  assert.equal(formaParlanteEfectiva({}, columna), 'columna', 'sin dato en la ficha: lo elegido');
  assert.equal(formaParlanteEfectiva({}, estadoPorDefecto()), 'atril');
});

test('la forma elegida se guarda y se relee; un valor desconocido vuelve a «de estante»', () => {
  const e = conCambios(estadoPorDefecto(), { formaParlante: 'columna' });
  assert.equal(leerConfigurador(serializarConfigurador(e), existeTodo).formaParlante, 'columna');
  const raro = serializarConfigurador(e).replace('"formaParlante":"columna"', '"formaParlante":"torre"');
  assert.equal(leerConfigurador(raro, existeTodo).formaParlante, 'atril');
  assert.deepEqual(OPCIONES.formaParlante, ['atril', 'columna']);
});

test('el estado por defecto es el mismo sistema vacío que la vista simple', () => {
  const e = estadoPorDefecto();
  assert.deepEqual([e.spk, e.amp, e.dac, e.streamer], [null, null, null, null]);
  assert.deepEqual([e.W, e.L, e.H], [3.2, 3.2, 2.4]);
  assert.equal(e.lvl, 'mod');
  assert.equal(e.genero, 'jazzvocal');
  assert.equal(e.muroFrontal, 'yesoCarton');
  assert.equal(e.piso, 'alfombra');
  assert.equal(e.abiertaHacia, 'cerrada');
  assert.equal(e.asiento, 'sillon');
  assert.deepEqual(e.posiciones, {});
  assert.ok(CLAVE_CONFIGURADOR.startsWith('cadena.'), 'las claves del sitio llevan el prefijo cadena.');
});

test('los límites de la sala son los mismos de los deslizadores de la vista simple', () => {
  assert.deepEqual(LIMITES.W, { min: 2.5, max: 7, paso: 0.1 });
  assert.deepEqual(LIMITES.L, { min: 3, max: 9, paso: 0.1 });
  assert.deepEqual(LIMITES.H, { min: 2.2, max: 3.5, paso: 0.05 });
});

test('guardar y leer conserva todo, posiciones incluidas', () => {
  const e = {
    ...estadoPorDefecto(),
    spk: 'kef-ls50-meta',
    amp: 'yamaha-as1200',
    dac: null,
    streamer: 'x',
    W: 4.1,
    L: 5.3,
    H: 2.7,
    lvl: 'ref' as const,
    genero: 'clasica' as const,
    piso: 'maderaLaminado' as const,
    abiertaHacia: 'atras' as const,
    tamanoAperturaM: 2.5,
    apoyoParlantes: 'mueble' as const,
    asiento: 'sofa' as const,
    posiciones: { parlanteIzq: { x: 1.2, y: 1.0 }, asiento: { x: 2, y: 3.5 }, rack: { x: 2, y: 0.5 } },
  };
  assert.deepEqual(leerConfigurador(serializarConfigurador(e), existeTodo), e);
});

test('leer algo roto o de otra versión devuelve el estado por defecto, sin inventar nada', () => {
  assert.deepEqual(leerConfigurador(null, existeTodo), estadoPorDefecto());
  assert.deepEqual(leerConfigurador('no es json', existeTodo), estadoPorDefecto());
  assert.deepEqual(leerConfigurador(JSON.stringify({ v: 99, W: 5 }), existeTodo), estadoPorDefecto());
});

test('al leer, cada campo se revalida por separado: lo desconocido vuelve a su valor por defecto', () => {
  const texto = JSON.stringify({ v: 1, W: 99, L: 4, H: 'alto', lvl: 'maximo', piso: 'ladrillo', asiento: 'sofa', posiciones: { asiento: { x: 'a', y: 2 } } });
  const e = leerConfigurador(texto, existeTodo);
  const d = estadoPorDefecto();
  assert.equal(e.W, d.W, 'fuera del rango de la vista simple');
  assert.equal(e.L, 4);
  assert.equal(e.H, d.H);
  assert.equal(e.lvl, d.lvl);
  assert.equal(e.piso, d.piso, 'el motor no tiene ladrillo');
  assert.equal(e.asiento, 'sofa');
  assert.deepEqual(e.posiciones, {});
});

test('un equipo que ya no existe se descarta: nunca se reemplaza por otro', () => {
  const texto = serializarConfigurador({ ...estadoPorDefecto(), spk: 'ya-no-existe', amp: 'web:amplificador:x' });
  const e = leerConfigurador(texto, existeNada);
  assert.equal(e.spk, null);
  assert.equal(e.amp, null);
});

test('al leer, una posición fuera de la sala se recorta al margen de muro', () => {
  const texto = JSON.stringify({ v: 1, W: 3.2, L: 3.2, posiciones: { parlanteIzq: { x: -2, y: 1 }, rack: { x: 9, y: 0 } } });
  const e = leerConfigurador(texto, existeTodo);
  assert.deepEqual(e.posiciones.parlanteIzq, { x: MARGEN_MURO_MIN_M, y: 1 });
  assert.deepEqual(e.posiciones.rack, { x: 3.2 - MARGEN_RACK_M, y: MARGEN_RACK_M }, 'el rack usa su margen ampliado');
});

test('modo normal: mover un parlante mueve al otro en espejo; libre: sólo ese', () => {
  const e = estadoPorDefecto();
  const normal = moverObjeto(e, 'parlanteIzq', { x: 0.9, y: 1.1 }, false);
  assert.deepEqual(normal.posiciones.parlanteIzq, { x: 0.9, y: 1.1 });
  assert.ok(Math.abs(normal.posiciones.parlanteDer!.x - (3.2 - 0.9)) < 1e-9);
  assert.equal(normal.posiciones.parlanteDer!.y, 1.1);
  const libre = moverObjeto(e, 'parlanteDer', { x: 2.5, y: 0.8 }, true);
  assert.deepEqual(libre.posiciones.parlanteDer, { x: 2.5, y: 0.8 });
  assert.equal(libre.posiciones.parlanteIzq, undefined);
  assert.equal(e.posiciones.parlanteIzq, undefined, 'no muta el estado recibido');
});

test('modo normal: el asiento sólo se mueve en profundidad, sobre el eje de la sala', () => {
  const e = moverObjeto(estadoPorDefecto(), 'asiento', { x: 0.7, y: 2.4 }, false);
  assert.deepEqual(e.posiciones.asiento, { x: 3.2 / 2, y: 2.4 });
  const libre = moverObjeto(estadoPorDefecto(), 'asiento', { x: 0.7, y: 2.4 }, true);
  assert.deepEqual(libre.posiciones.asiento, { x: 0.7, y: 2.4 });
});

test('modo normal: el rack y la mesa no se mueven; sólo con «Mover libre»', () => {
  const d = estadoPorDefecto();
  assert.equal(moverObjeto(d, 'rack', { x: 1, y: 1 }, false), d);
  assert.equal(moverObjeto(d, 'mesa', { x: 1, y: 1 }, false), d);
  assert.deepEqual(moverObjeto(d, 'rack', { x: 1.6, y: 1 }, true).posiciones.rack, { x: 1.6, y: 1 });
});

test('volver al modo normal deja los parlantes en espejo y el asiento en el eje', () => {
  let e = moverObjeto(estadoPorDefecto(), 'parlanteIzq', { x: 0.6, y: 0.5 }, true);
  e = moverObjeto(e, 'parlanteDer', { x: 2.8, y: 0.9 }, true);
  e = moverObjeto(e, 'asiento', { x: 1.2, y: 2.5 }, true);
  const s = simetrizar(e);
  const izq = s.posiciones.parlanteIzq!;
  const der = s.posiciones.parlanteDer!;
  assert.ok(Math.abs(izq.x + der.x - 3.2) < 1e-9, 'en espejo respecto del centro');
  assert.ok(Math.abs(der.x - izq.x - 2.2) < 1e-9, 'conserva la separación');
  assert.ok(Math.abs(izq.y - 0.7) < 1e-9 && Math.abs(der.y - 0.7) < 1e-9, 'a la profundidad media');
  assert.deepEqual(s.posiciones.asiento, { x: 1.6, y: 2.5 });
  assert.deepEqual(simetrizar(estadoPorDefecto()), estadoPorDefecto(), 'sin nada movido no inventa posiciones');
});

test('mover recorta al margen de muro antes de guardar', () => {
  const e = moverObjeto(estadoPorDefecto(), 'asiento', { x: 10, y: -3 }, true);
  assert.deepEqual(e.posiciones.asiento, { x: 3.2 - MARGEN_MURO_MIN_M, y: MARGEN_MURO_MIN_M });
});

test('achicar la sala vuelve a recortar lo que había quedado afuera', () => {
  const e = moverObjeto({ ...estadoPorDefecto(), W: 6 }, 'asiento', { x: 5.5, y: 2 }, true);
  const chica = conCambios(e, { W: 3 });
  assert.deepEqual(chica.posiciones.asiento, { x: 3 - MARGEN_MURO_MIN_M, y: 2 });
});

test('siguiente equipo: primero los obligatorios, después los opcionales en orden', () => {
  const d = estadoPorDefecto();
  assert.equal(siguienteTras({ ...d, spk: 'a' }, 'spk'), 'amp');
  assert.equal(siguienteTras({ ...d, amp: 'b' }, 'amp'), 'spk', 'sin parlantes no hay resultado');
  assert.equal(siguienteTras({ ...d, spk: 'a', amp: 'b' }, 'amp'), 'dac');
  assert.equal(siguienteTras({ ...d, spk: 'a', amp: 'b', dac: 'c' }, 'dac'), 'streamer');
  assert.equal(siguienteTras({ ...d, spk: 'a', amp: 'b', streamer: 'c' }, 'streamer'), null, 'después del último no vuelve al DAC salteado');
  assert.equal(siguienteTras({ ...d, spk: 'a', amp: 'b', dac: 'c', streamer: 'e' }, 'streamer'), null);
});

test('la sala, los materiales y la disposición salen del estado sin cálculo nuevo', () => {
  const e = { ...estadoPorDefecto(), W: 4, L: 5, H: 2.6, muroDerecho: 'vidrio' as const };
  assert.deepEqual(salaDe(e), { anchoM: 4, largoM: 5, altoM: 2.6 });
  assert.equal(materialesDe(e).muroDerecho, 'vidrio');
  assert.equal(materialesDe(e).piso, 'alfombra');
  const sala = salaDe(e);
  assert.deepEqual(disposicionDe(e), calcularDisposicion(sala));
  const conParlantes = moverObjeto(e, 'parlanteIzq', { x: 1, y: 1 }, false);
  assert.deepEqual(disposicionDe(conParlantes), calcularDisposicionManual(sala, conParlantes.posiciones.parlanteIzq!, conParlantes.posiciones.parlanteDer!));
  const conAsiento = moverObjeto(conParlantes, 'asiento', { x: 2, y: 3.5 }, true);
  assert.deepEqual(
    disposicionDe(conAsiento),
    calcularDisposicionAsientoManual(sala, conAsiento.posiciones.parlanteIzq!, conAsiento.posiciones.parlanteDer!, conAsiento.posiciones.asiento!)
  );
});

test('al recargar, «Mover libre» vuelve encendido sólo si lo guardado no cabe en el modo normal', () => {
  const base = estadoPorDefecto();
  // Nada movido, o movido en el modo normal (espejo y asiento en el eje): modo normal.
  assert.equal(requiereMoverLibre(base), false);
  assert.equal(requiereMoverLibre(moverObjeto(base, 'parlanteIzq', { x: 0.6, y: 0.9 }, false)), false);
  assert.equal(requiereMoverLibre(moverObjeto(base, 'asiento', { x: 0.4, y: 2.2 }, false)), false);
  // Un parlante sin su espejo, el asiento fuera del eje, el rack o la mesa movidos: sólo con «Mover libre».
  assert.equal(requiereMoverLibre(moverObjeto(base, 'parlanteIzq', { x: 0.6, y: 0.9 }, true)), true);
  assert.equal(requiereMoverLibre(moverObjeto(base, 'asiento', { x: 1.2, y: 2.2 }, true)), true);
  assert.equal(requiereMoverLibre(moverObjeto(base, 'rack', { x: 1, y: 0.5 }, true)), true);
  assert.equal(requiereMoverLibre(moverObjeto(base, 'mesa', { x: 2, y: 2 }, true)), true);
  // Después de simetrizar vuelve a caber en el modo normal.
  assert.equal(requiereMoverLibre(simetrizar(moverObjeto(base, 'parlanteIzq', { x: 0.6, y: 0.9 }, true))), false);
});

// ---- muros, piso, cielo, alfombra y giro de los parlantes ----

test('por defecto: alfombra sobre el piso y parlantes apuntando al asiento', () => {
  const e = estadoPorDefecto();
  assert.equal(e.alfombra, true);
  assert.equal(e.giroParlantes, 'asiento');
  assert.equal(e.giroParlantesGrados, 0);
  assert.deepEqual(LIMITES.giroParlantesGrados, { min: 0, max: 45, paso: 1 });
  assert.deepEqual(OPCIONES.giroParlantes, ['asiento', 'fijo']);
});

test('lo guardado antes de la alfombra y el giro se lee con sus valores por defecto', () => {
  const viejo = JSON.parse(serializarConfigurador(estadoPorDefecto()));
  delete viejo.alfombra;
  delete viejo.giroParlantes;
  delete viejo.giroParlantesGrados;
  const e = leerConfigurador(JSON.stringify(viejo), existeTodo);
  assert.equal(e.alfombra, true);
  assert.equal(e.giroParlantes, 'asiento');
  assert.equal(e.giroParlantesGrados, 0);
});

test('la alfombra y el giro se guardan y vuelven iguales; un valor desconocido vuelve al de defecto', () => {
  const e = conCambios(estadoPorDefecto(), { alfombra: false, giroParlantes: 'fijo', giroParlantesGrados: 12 });
  const leido = leerConfigurador(serializarConfigurador(e), existeTodo);
  assert.deepEqual([leido.alfombra, leido.giroParlantes, leido.giroParlantesGrados], [false, 'fijo', 12]);
  const malo = JSON.parse(serializarConfigurador(e));
  malo.alfombra = 'sí';
  malo.giroParlantes = 'loco';
  malo.giroParlantesGrados = 99;
  const corregido = leerConfigurador(JSON.stringify(malo), existeTodo);
  assert.deepEqual([corregido.alfombra, corregido.giroParlantes, corregido.giroParlantesGrados], [true, 'asiento', 0]);
});

test('las seis superficies: cuatro muros, piso y cielo, cada una con su material', () => {
  assert.deepEqual(SUPERFICIES, ['izquierdo', 'derecho', 'frontal', 'posterior', 'piso', 'techo']);
  assert.deepEqual(MUROS, ['izquierdo', 'derecho', 'frontal', 'posterior']);
  const e = estadoPorDefecto();
  assert.equal(materialDe(e, 'frontal'), e.muroFrontal);
  assert.equal(materialDe(e, 'izquierdo'), e.muroIzquierdo);
  assert.equal(materialDe(e, 'piso'), e.piso);
  assert.equal(materialDe(e, 'techo'), e.techo);
  assert.equal(cubiertaDe(e, 'posterior'), e.elementoMuroPosterior);
});

test('conMaterial cambia sólo esa superficie y sólo con un material que el motor conoce', () => {
  const e = estadoPorDefecto();
  const izq = conMaterial(e, 'izquierdo', 'vidrio');
  assert.equal(izq.muroIzquierdo, 'vidrio');
  assert.equal(izq.muroDerecho, e.muroDerecho);
  assert.equal(conMaterial(e, 'piso', 'maderaLaminado').piso, 'maderaLaminado');
  assert.equal(conMaterial(e, 'techo', 'madera').techo, 'madera');
  // Sin coeficiente con fuente (ladrillo) o de otra superficie: no cambia nada.
  assert.equal(conMaterial(e, 'izquierdo', 'ladrillo'), e);
  assert.equal(conMaterial(e, 'piso', 'vidrio'), e);
  assert.equal(conMaterial(e, 'techo', 'vacio'), e);
});

test('lo que cubre el muro entero: sólo liso, ventanal de muro a muro, ventanal con cortina o cortina', () => {
  const e = estadoPorDefecto();
  const v = conCubierta(e, 'derecho', 'ventanalCompleto');
  assert.equal(v.elementoMuroDerecho, 'ventanalCompleto');
  assert.equal(cubiertaDe(v, 'derecho'), 'ventanalCompleto');
  assert.equal(v.elementoMuroIzquierdo, e.elementoMuroIzquierdo);
  // Lo que se cuelga o se apoya ya no cubre el muro: se agrega aparte.
  assert.equal(conCubierta(e, 'derecho', 'ventana'), e);
  assert.equal(conCubierta(e, 'derecho', 'chimenea'), e);
});

test('elementos del muro: varios por muro; se agregan, se mueven, se escriben y se quitan; recargar los conserva', () => {
  const e = estadoPorDefecto();
  assert.deepEqual(e.elementos, []);
  const a = conElementoAgregado(e, 'frontal', 'ventana');
  assert.ok(a);
  assert.equal(a.id, 'e1');
  assert.deepEqual(medidaElemento(a.e, 'e1'), { desdeM: e.W / 2, alturaM: 1.5 });
  const b = conElementoAgregado(a.e, 'frontal', 'panel');
  assert.ok(b);
  assert.equal(b.id, 'e2');
  assert.deepEqual(
    elementosDe(b.e, 'frontal').map((x) => x.tipo),
    ['ventana', 'panel']
  );
  assert.deepEqual(elementosDe(b.e, 'izquierdo'), []);
  assert.ok(!seSolapan(b.e.elementos[0]!, b.e.elementos[1]!, b.e.H), 'el segundo no se monta sobre el primero');
  // Arrastrar fuera del muro: queda a 5 cm de la esquina (más media ventana).
  assert.equal(conElementoMovido(b.e, 'e1', -5, 1.5).elementos[0]!.posM, 0.65);
  // Escribir la distancia al muro izquierdo mueve la ventana.
  const escrito = conMedidaElemento(b.e, 'e1', 'desde', 0.9);
  assert.equal(medidaElemento(escrito, 'e1')!.desdeM, 0.9);
  assert.deepEqual(
    sinElemento(b.e, 'e1').elementos.map((x) => x.id),
    ['e2']
  );
  assert.equal(sinElemento(b.e, 'e9'), b.e);
  assert.deepEqual(leerConfigurador(serializarConfigurador(escrito), existeTodo), escrito);
});

test('un elemento que no cabe no entra (null), y la sala no pasa de MAX_ELEMENTOS', () => {
  let e = conCambios(estadoPorDefecto(), { W: 2.5 });
  e = conElementoAgregado(e, 'frontal', 'librero')!.e;
  assert.equal(conElementoAgregado(e, 'frontal', 'librero'), null);
  const lleno = { ...e, elementos: Array.from({ length: MAX_ELEMENTOS }, (_, i) => ({ id: `e${i + 1}`, muro: 'posterior' as const, tipo: 'cuadro' as const, posM: 1, alturaM: 1.5 })) };
  assert.equal(conElementoAgregado(lleno, 'izquierdo', 'cuadro'), null);
});

test('achicar la sala vuelve a meter cada elemento en su muro', () => {
  let e = conCambios(estadoPorDefecto(), { W: 6 });
  e = conElementoAgregado(e, 'frontal', 'ventana')!.e;
  e = conElementoMovido(e, 'e1', 5.3, 1.5);
  assert.equal(e.elementos[0]!.posM, 5.3);
  assert.equal(conCambios(e, { W: 3 }).elementos[0]!.posM, 2.35);
});

test('la medida de un elemento va a su centro: desde el muro izquierdo (en los laterales, desde el de los parlantes), con la zona abierta como en Medidas', () => {
  let e = conCambios(estadoPorDefecto(), { W: 4, L: 5, abiertaHacia: 'izquierda', tamanoAperturaM: 2 });
  e = conElementoAgregado(e, 'posterior', 'cuadro')!.e;
  assert.deepEqual(medidaElemento(e, 'e1'), { desdeM: 4, alturaM: 1.5 });
  e = conMedidaElemento(e, 'e1', 'desde', 1);
  assert.equal(e.elementos[0]!.posM, -1);
  e = conElementoAgregado(e, 'derecho', 'puerta')!.e;
  assert.deepEqual(medidaElemento(e, 'e2'), { desdeM: 2.5, alturaM: 1.025 });
  assert.equal(conMedidaElemento(e, 'e2', 'altura', 2), e, 'una puerta no se despega del piso');
  assert.equal(medidaElemento(e, 'e9'), null);
});

test('lo guardado con un solo elemento por muro se lee con elementos movibles en el lugar donde se dibujaban', () => {
  const texto = JSON.stringify({ v: 1, W: 4, L: 5, H: 2.4, elementoMuroFrontal: 'televisorOCuadro', elementoMuroIzquierdo: 'panelAcustico', elementoMuroDerecho: 'ventanalConCortina', elementoMuroPosterior: 'puerta' });
  const e = leerConfigurador(texto, existeTodo);
  assert.deepEqual([e.elementoMuroFrontal, e.elementoMuroIzquierdo, e.elementoMuroDerecho, e.elementoMuroPosterior], ['liso', 'liso', 'ventanalConCortina', 'liso']);
  assert.deepEqual(
    elementosDe(e, 'frontal').map((x) => x.tipo),
    ['televisor']
  );
  assert.deepEqual(
    elementosDe(e, 'izquierdo').map((x) => [x.tipo, x.posM]),
    [
      ['panel', 0.625],
      ['panel', 1.875],
      ['panel', 3.125],
      ['panel', 4.375],
    ]
  );
  assert.deepEqual(
    elementosDe(e, 'posterior').map((x) => [x.tipo, x.posM]),
    [['puerta', 3.25]]
  );
  assert.deepEqual(elementosDe(e, 'derecho'), []);
  assert.equal(new Set(e.elementos.map((x) => x.id)).size, e.elementos.length, 'ids únicos');
});

test('al leer, un elemento roto se descarta y uno fuera de su muro vuelve adentro; nunca más de MAX_ELEMENTOS', () => {
  const texto = JSON.stringify({
    v: 1,
    W: 4,
    L: 5,
    H: 2.4,
    elementoMuroDerecho: 'librero',
    elementos: [
      { id: 'e1', muro: 'frontal', tipo: 'ventana', posM: 99, alturaM: 1.5 },
      { id: 'e2', muro: 'techo', tipo: 'ventana', posM: 1, alturaM: 1.5 },
      { id: 'e3', muro: 'izquierdo', tipo: 'chimenea', posM: 1, alturaM: 1.5 },
      { id: 'e4', muro: 'izquierdo', tipo: 'cuadro', posM: 'x', alturaM: 1.5 },
      { id: 'e1', muro: 'izquierdo', tipo: 'cuadro', posM: 1, alturaM: 1.5 },
      { id: 'zz', muro: 'izquierdo', tipo: 'cuadro', posM: 1, alturaM: 1.5 },
      null,
      7,
    ],
  });
  const e = leerConfigurador(texto, existeTodo);
  assert.deepEqual(
    e.elementos.map((x) => x.id),
    ['e1']
  );
  assert.equal(e.elementos[0]!.posM, 3.35);
  assert.equal(e.elementoMuroDerecho, 'liso', 'con la lista nueva, el librero ya no es lo que cubre el muro');
  const muchos = JSON.stringify({ v: 1, elementos: Array.from({ length: 60 }, (_, i) => ({ id: `e${i + 1}`, muro: 'frontal', tipo: 'cuadro', posM: 1, alturaM: 1.5 })) });
  assert.equal(leerConfigurador(muchos, existeTodo).elementos.length, MAX_ELEMENTOS);
});

test('«Usar este material en todos» cambia los cuatro muros y no el piso ni el cielo', () => {
  const e = estadoPorDefecto();
  const m = materialEnTodosLosMuros(e, 'madera');
  assert.deepEqual([m.muroFrontal, m.muroPosterior, m.muroIzquierdo, m.muroDerecho], ['madera', 'madera', 'madera', 'madera']);
  assert.deepEqual([m.piso, m.techo], [e.piso, e.techo]);
  assert.equal(materialEnTodosLosMuros(e, 'alfombra'), e);
});

test('«Tratar»: un muro pasa a panel acústico (el material, lo que usa el motor) y se cuelgan paneles donde hay lugar; el cielo a panel y el piso a alfombra', () => {
  let e = conCambios(estadoPorDefecto(), { piso: 'maderaLaminado', techo: 'hormigon' });
  e = conCubierta(e, 'izquierdo', 'cortina');
  e = conElementoAgregado(e, 'izquierdo', 'puerta')!.e;
  const muro = tratarSuperficie(e, 'izquierdo');
  assert.equal(muro.muroIzquierdo, 'panelAcustico');
  assert.equal(muro.elementoMuroIzquierdo, 'liso', 'la cortina sale');
  const enElMuro = elementosDe(muro, 'izquierdo');
  assert.ok(enElMuro.filter((x) => x.tipo === 'panel').length >= 1);
  assert.ok(enElMuro.some((x) => x.tipo === 'puerta'), 'lo que ya había queda');
  for (let i = 0; i < enElMuro.length; i++) for (let j = i + 1; j < enElMuro.length; j++) assert.ok(!seSolapan(enElMuro[i]!, enElMuro[j]!, muro.H));
  assert.equal(elementosDe(tratarSuperficie(muro, 'izquierdo'), 'izquierdo').length, enElMuro.length, 'tratar dos veces no suma paneles');
  assert.equal(muro.muroDerecho, e.muroDerecho);
  assert.equal(tratarSuperficie(e, 'techo').techo, 'panelAcustico');
  assert.equal(tratarSuperficie(e, 'piso').piso, 'alfombra');
});

test('el lado abierto de la sala es un muro: atrás = posterior', () => {
  const e = estadoPorDefecto();
  assert.equal(ladoAbierto(e), null);
  assert.equal(ladoAbierto(conCambios(e, { abiertaHacia: 'atras' })), 'posterior');
  assert.equal(ladoAbierto(conCambios(e, { abiertaHacia: 'izquierda' })), 'izquierdo');
  assert.equal(ladoAbierto(conCambios(e, { abiertaHacia: 'derecha' })), 'derecho');
});

test('avisos de dibujo y cálculo distintos: ventanal sin vidrio y lado abierto con material', () => {
  const e = estadoPorDefecto();
  const ventanal = conCubierta(e, 'derecho', 'ventanalCompleto');
  assert.equal(pideVidrio(ventanal, 'derecho'), true);
  assert.equal(pideVidrio(conMaterial(ventanal, 'derecho', 'vidrio'), 'derecho'), false);
  assert.equal(pideVidrio(conElementoAgregado(e, 'derecho', 'ventana')!.e, 'derecho'), false);
  const abierta = conCambios(e, { abiertaHacia: 'izquierda' });
  assert.equal(pideAbertura(abierta, 'izquierdo'), true);
  assert.equal(pideAbertura(abierta, 'derecho'), false);
  assert.equal(pideAbertura(conMaterial(abierta, 'izquierdo', 'vacio'), 'izquierdo'), false);
});

// ---- subwoofer (uno o dos, fuera del catálogo: sólo se dibuja) ----

test('subwoofer: por defecto ninguno, compacto y uno a cada lado; recargar conserva todo, también dónde se movió', () => {
  const d = estadoPorDefecto();
  assert.equal(d.subwoofers, 'ninguno');
  assert.equal(d.tamanoSubwoofer, 'chico');
  assert.equal(d.ubicacionSubwoofers, 'lados');
  assert.deepEqual(OPCIONES.subwoofers, ['ninguno', 'uno', 'dos']);
  assert.deepEqual(OPCIONES.tamanoSubwoofer, ['chico', 'grande']);
  assert.deepEqual(OPCIONES.ubicacionSubwoofers, ['lados', 'opuestos']);
  let e = conCambios(d, { W: 4, L: 5, subwoofers: 'dos', tamanoSubwoofer: 'grande', ubicacionSubwoofers: 'opuestos' });
  e = moverObjeto(moverObjeto(e, 'sub1', { x: 1, y: 1 }, true), 'sub2', { x: 2, y: 3 }, true);
  const leido = leerConfigurador(serializarConfigurador(e), existeTodo);
  assert.equal(leido.subwoofers, 'dos');
  assert.equal(leido.tamanoSubwoofer, 'grande');
  assert.equal(leido.ubicacionSubwoofers, 'opuestos');
  assert.deepEqual(leido.posiciones.sub1, { x: 1, y: 1 });
  assert.deepEqual(leido.posiciones.sub2, { x: 2, y: 3 });
});

test('subwoofer: un valor guardado que no existe vuelve al de por defecto', () => {
  const crudo = JSON.parse(serializarConfigurador(estadoPorDefecto())) as Record<string, unknown>;
  const leido = leerConfigurador(JSON.stringify({ ...crudo, subwoofers: 'tres', tamanoSubwoofer: 'enorme', ubicacionSubwoofers: 'techo' }), existeTodo);
  assert.equal(leido.subwoofers, 'ninguno');
  assert.equal(leido.tamanoSubwoofer, 'chico');
  assert.equal(leido.ubicacionSubwoofers, 'lados');
});

test('subwoofer: se mueve sólo con «Mover libre», como el rack, y nunca más cerca del muro que su margen', () => {
  const e = conCambios(estadoPorDefecto(), { subwoofers: 'uno' });
  assert.equal(moverObjeto(e, 'sub1', { x: 1, y: 1 }, false), e, 'modo normal: quieto');
  const libre = moverObjeto(e, 'sub1', { x: -5, y: 99 }, true);
  assert.deepEqual(libre.posiciones.sub1, { x: MARGEN_SUBWOOFER_M, y: e.L - MARGEN_SUBWOOFER_M });
  assert.equal(requiereMoverLibre(libre), true, 'al recargar vuelve en «Mover libre»');
  assert.equal(requiereMoverLibre(e), false);
  // Achicar la sala no deja un subwoofer afuera.
  const grande = conCambios(e, { W: 6, L: 8 });
  const chica = conCambios(moverObjeto(grande, 'sub1', { x: 6, y: 8 }, true), { W: 3, L: 4 });
  assert.deepEqual(chica.posiciones.sub1, { x: 3 - MARGEN_SUBWOOFER_M, y: 4 - MARGEN_SUBWOOFER_M });
  // «Ubicar todo por mí» los devuelve a su lugar inicial.
  assert.equal(sinPosiciones(libre).posiciones.sub1, undefined);
});

test('conSubwoofers: con uno o ninguno, el segundo olvida dónde estaba; elegir una ubicación vuelve a poner los dos en ella', () => {
  let e = conCambios(estadoPorDefecto(), { subwoofers: 'dos' });
  e = moverObjeto(moverObjeto(e, 'sub1', { x: 1, y: 1 }, true), 'sub2', { x: 2, y: 2 }, true);
  const uno = conSubwoofers(e, 'subwoofers', 'uno');
  assert.equal(uno.subwoofers, 'uno');
  assert.equal(uno.posiciones.sub2, undefined);
  assert.deepEqual(uno.posiciones.sub1, { x: 1, y: 1 });
  assert.equal(conSubwoofers(e, 'subwoofers', 'ninguno').posiciones.sub2, undefined);
  const opuestos = conSubwoofers(e, 'ubicacionSubwoofers', 'opuestos');
  assert.equal(opuestos.ubicacionSubwoofers, 'opuestos');
  assert.equal(opuestos.posiciones.sub1, undefined);
  assert.equal(opuestos.posiciones.sub2, undefined);
  const grande = conSubwoofers(e, 'tamanoSubwoofer', 'grande');
  assert.equal(grande.tamanoSubwoofer, 'grande');
  assert.deepEqual(grande.posiciones.sub2, { x: 2, y: 2 }, 'cambiar el tamaño no los mueve');
  assert.equal(conSubwoofers(e, 'subwoofers', 'tres'), e, 'un valor desconocido no cambia nada');
  assert.equal(conSubwoofers(e, 'tamanoSubwoofer', 'enorme'), e);
});

test('subwoofersQueCambian: qué cae y qué sale al cambiar la cantidad o el tamaño', () => {
  const ninguno = estadoPorDefecto();
  const uno = conCambios(ninguno, { subwoofers: 'uno' });
  const dos = conCambios(ninguno, { subwoofers: 'dos' });
  assert.deepEqual(subwoofersQueCambian(ninguno, uno), { entran: ['sub1'], salen: [] });
  assert.deepEqual(subwoofersQueCambian(uno, dos), { entran: ['sub2'], salen: [] });
  assert.deepEqual(subwoofersQueCambian(ninguno, dos), { entran: ['sub1', 'sub2'], salen: [] });
  assert.deepEqual(subwoofersQueCambian(dos, uno), { entran: [], salen: ['sub2'] });
  assert.deepEqual(subwoofersQueCambian(dos, ninguno), { entran: [], salen: ['sub1', 'sub2'] });
  // Otro tamaño: los que había se reemplazan (salen y vuelven a entrar).
  assert.deepEqual(subwoofersQueCambian(dos, conCambios(dos, { tamanoSubwoofer: 'grande' })), { entran: ['sub1', 'sub2'], salen: ['sub1', 'sub2'] });
  assert.deepEqual(subwoofersQueCambian(ninguno, conCambios(ninguno, { tamanoSubwoofer: 'grande' })), { entran: [], salen: [] });
  assert.deepEqual(subwoofersQueCambian(dos, conCambios(dos, { ubicacionSubwoofers: 'opuestos' })), { entran: [], salen: [] });
});
