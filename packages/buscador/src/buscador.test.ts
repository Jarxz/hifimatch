import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validarParlante,
  validarAmplificador,
  validarFuente,
  construirParlanteWeb,
  construirAmplificadorWeb,
  construirFuenteWeb,
  claveCache,
  manejarBusqueda,
  EQUIPO_WEB_PREFIJO,
  SENSIBILIDAD_MIN_DB,
  SENSIBILIDAD_MAX_DB,
  IMPEDANCIA_NOMINAL_MAX_OHM,
  POTENCIA_8OHM_MAX_W,
  IMPEDANCIA_ENTRADA_ESTANDAR_OHM,
  SENS_ENTRADA_ESTANDAR_MV,
  SALIDA_ESTANDAR_V,
  IMPEDANCIA_SALIDA_ESTANDAR_OHM,
  DF_ESTANDAR_ESTADO_SOLIDO,
  DF_ESTANDAR_VALVULAR,
  VERSION_FICHA,
  completarEquipoWeb,
} from './buscador.ts';
import type { SpecsCrudasParlante, SpecsCrudasAmplificador, SpecsCrudasFuente, EquipoWeb, ResultadoProveedor, SolicitudBusqueda } from './buscador.ts';

function parlanteOk(overrides: Partial<SpecsCrudasParlante> = {}): SpecsCrudasParlante {
  return { sensibilidadDb: 88, impedanciaNominalOhm: 8, impedanciaMinOhm: 6, potenciaRecMinW: 20, potenciaRecMaxW: 120, ...overrides };
}
function ampOk(overrides: Partial<SpecsCrudasAmplificador> = {}): SpecsCrudasAmplificador {
  return { potencia8OhmW: 80, potencia4OhmW: 120, cargaMinOhm: 4, sensEntradaMv: 200, impedanciaEntradaOhm: 47000, ...overrides };
}

// ── Validación de parlante ──────────────────────────────────────────────
test('validarParlante: ok con specs completas dentro de rango', () => {
  assert.equal(validarParlante(parlanteOk()), 'ok');
});
test('validarParlante: sensibilidad faltante', () => {
  assert.equal(validarParlante(parlanteOk({ sensibilidadDb: null })), 'sensibilidad-faltante');
});
test('validarParlante: sensibilidad justo en el borde inferior/superior es válida', () => {
  assert.equal(validarParlante(parlanteOk({ sensibilidadDb: SENSIBILIDAD_MIN_DB })), 'ok');
  assert.equal(validarParlante(parlanteOk({ sensibilidadDb: SENSIBILIDAD_MAX_DB })), 'ok');
});
test('validarParlante: sensibilidad fuera de rango (200 dB, la "prueba de veneno")', () => {
  assert.equal(validarParlante(parlanteOk({ sensibilidadDb: 200 })), 'sensibilidad-fuera-de-rango');
});
test('validarParlante: impedancia nominal faltante', () => {
  assert.equal(validarParlante(parlanteOk({ impedanciaNominalOhm: null })), 'impedancia-nominal-faltante');
});
test('validarParlante: impedancia nominal fuera de rango', () => {
  assert.equal(validarParlante(parlanteOk({ impedanciaNominalOhm: IMPEDANCIA_NOMINAL_MAX_OHM + 1 })), 'impedancia-nominal-fuera-de-rango');
});
test('validarParlante: impedancia mínima null es aceptable (campo opcional)', () => {
  assert.equal(validarParlante(parlanteOk({ impedanciaMinOhm: null })), 'ok');
});
test('validarParlante: impedancia mínima presente pero fuera de rango', () => {
  assert.equal(validarParlante(parlanteOk({ impedanciaMinOhm: 50 })), 'impedancia-minima-fuera-de-rango');
});
test('validarParlante: potencia recomendada fuera de rango', () => {
  assert.equal(validarParlante(parlanteOk({ potenciaRecMaxW: 9999 })), 'potencia-recomendada-fuera-de-rango');
});

// ── Validación de amplificador ──────────────────────────────────────────
test('validarAmplificador: ok con specs completas', () => {
  assert.equal(validarAmplificador(ampOk()), 'ok');
});
test('validarAmplificador: potencia 8 ohm faltante', () => {
  assert.equal(validarAmplificador(ampOk({ potencia8OhmW: null })), 'potencia-8ohm-faltante');
});
test('validarAmplificador: potencia 8 ohm en el borde superior es válida', () => {
  assert.equal(validarAmplificador(ampOk({ potencia8OhmW: POTENCIA_8OHM_MAX_W })), 'ok');
});
test('validarAmplificador: potencia 8 ohm fuera de rango', () => {
  assert.equal(validarAmplificador(ampOk({ potencia8OhmW: 5000 })), 'potencia-8ohm-fuera-de-rango');
});
test('validarAmplificador: sólo potencia8OhmW es obligatoria — el resto null es válido', () => {
  assert.equal(validarAmplificador({ potencia8OhmW: 80, potencia4OhmW: null, cargaMinOhm: null, sensEntradaMv: null, impedanciaEntradaOhm: null }), 'ok');
});
test('validarAmplificador: impedancia de entrada fuera de rango', () => {
  assert.equal(validarAmplificador(ampOk({ impedanciaEntradaOhm: 1_000_000 })), 'impedancia-entrada-fuera-de-rango');
});

// ── Validación de fuente ─────────────────────────────────────────────────
test('validarFuente: ambos null es válido (el motor oculta la tarjeta sola)', () => {
  assert.equal(validarFuente({ salidaV: null, impedanciaSalidaOhm: null }), 'ok');
});
test('validarFuente: salida fuera de rango', () => {
  assert.equal(validarFuente({ salidaV: 999, impedanciaSalidaOhm: null }), 'salida-fuera-de-rango');
});
test('validarFuente: impedancia de salida fuera de rango', () => {
  assert.equal(validarFuente({ salidaV: 2, impedanciaSalidaOhm: 0 }), 'impedancia-salida-fuera-de-rango');
});

// ── Clave de caché — normalización ──────────────────────────────────────
test('claveCache: estable ante mayúsculas, acentos y espacios de más', () => {
  const a = claveCache('parlante', 'Wharfedale', 'Linton Heritage');
  const b = claveCache('parlante', '  wharfedale  ', 'linton   heritage');
  assert.equal(a, b);
});
test('claveCache: "Wharfdale" (error de tipeo, sin acento) es una clave DISTINTA de "Wharfedale" — la normalización no corrige errores de tipeo, sólo may/min/acentos/espacios', () => {
  const a = claveCache('parlante', 'Wharfedale', 'Linton');
  const b = claveCache('parlante', 'Wharfdale', 'Linton');
  assert.notEqual(a, b);
});
test('claveCache: lleva la versión de ficha adelante — un cambio de formato deja inalcanzables las entradas viejas en vez de servirlas con la forma anterior (la caché real dura 180 días)', () => {
  const clave = claveCache('streamer', 'Silent Angel', 'SL1 Plus');
  assert.ok(clave.startsWith(`v${VERSION_FICHA}:`), clave);
  assert.equal(clave, `v${VERSION_FICHA}:streamer:silent-angel:sl1-plus`);
});
test('claveCache: distinta categoría, misma marca/modelo, no colisiona', () => {
  const a = claveCache('parlante', 'KEF', 'LS50');
  const b = claveCache('amplificador', 'KEF', 'LS50');
  assert.notEqual(a, b);
});

// ── Construcción de fichas ───────────────────────────────────────────────
test('construirParlanteWeb: id con prefijo reservado, confianza baja, nombre empieza con marca', () => {
  const p = construirParlanteWeb('Focal', 'Aria 906', parlanteOk(), 'https://focal.com/aria-906');
  assert.ok(p.id.startsWith(EQUIPO_WEB_PREFIJO), p.id);
  assert.equal(p.marca, 'Focal');
  assert.ok(p.nombre.startsWith('Focal'), p.nombre);
  assert.equal(p.sensibilidadDb.confianza, 'baja');
  assert.equal(p.sensibilidadConvencion, null, 'nunca se asume una convención que el proveedor no declaró');
  assert.deepEqual(p.fuentes, ['https://focal.com/aria-906']);
  assert.equal(p.tipo.es.includes('no curado'), true);
  assert.equal(p.tipo.en.includes('uncurated'), true);
});
test('construirParlanteWeb: lanza si se llama sin haber validado antes (contrato interno)', () => {
  assert.throws(() => construirParlanteWeb('X', 'Y', { sensibilidadDb: null, impedanciaNominalOhm: 8, impedanciaMinOhm: null, potenciaRecMinW: null, potenciaRecMaxW: null }, 'url'));
});
test('construirAmplificadorWeb: potencia4OhmW null cuando el proveedor no lo trajo', () => {
  const a = construirAmplificadorWeb('NAD', 'C 316BEE', ampOk({ potencia4OhmW: null }), 'https://example.com');
  assert.equal(a.potencia4OhmW, null);
  assert.equal(a.potencia8OhmW.confianza, 'baja');
});
test('construirFuenteWeb: streamer y dac usan textos distintos por categoría', () => {
  const streamer = construirFuenteWeb('streamer', 'WiiM', 'Pro Plus', { salidaV: 2, impedanciaSalidaOhm: 100 }, 'https://example.com');
  const dac = construirFuenteWeb('dac', 'Topping', 'D90', { salidaV: 2, impedanciaSalidaOhm: 50 }, 'https://example.com');
  assert.notEqual(streamer.tipo.es, dac.tipo.es);
  assert.equal(streamer.confianza, 'baja');
});

// ── Estándares de categoría para "Acople eléctrico" (SOLO equipos web) ──
test('construirAmplificadorWeb: impedanciaEntradaOhm/sensEntradaMv faltantes se sustituyen por el estándar, declarado en la descripción', () => {
  const a = construirAmplificadorWeb('X', 'Y', ampOk({ impedanciaEntradaOhm: null, sensEntradaMv: null }), 'https://example.com');
  assert.equal(a.impedanciaEntradaOhm, IMPEDANCIA_ENTRADA_ESTANDAR_OHM);
  assert.equal(a.sensEntradaMv, SENS_ENTRADA_ESTANDAR_MV);
  assert.ok(a.descripcion.es.includes('valor típico de la categoría'), a.descripcion.es);
  assert.ok(a.descripcion.es.includes('impedancia de entrada'), a.descripcion.es);
  assert.ok(a.descripcion.es.includes('sensibilidad de entrada'), a.descripcion.es);
});
test('construirAmplificadorWeb: con datos reales completos, NO se sustituye impedanciaEntradaOhm/sensEntradaMv ni se menciona en la descripción', () => {
  const a = construirAmplificadorWeb('X', 'Y', ampOk({ impedanciaEntradaOhm: 22000, sensEntradaMv: 350 }), 'https://example.com');
  assert.equal(a.impedanciaEntradaOhm, 22000);
  assert.equal(a.sensEntradaMv, 350);
  assert.ok(!a.descripcion.es.includes('impedancia de entrada'), a.descripcion.es);
  assert.ok(!a.descripcion.es.includes('sensibilidad de entrada'), a.descripcion.es);
});
test('construirAmplificadorWeb: factorAmortiguamiento SIEMPRE se sustituye (el proveedor nunca lo extrae) — estado sólido por defecto', () => {
  const a = construirAmplificadorWeb('X', 'Y', ampOk({ descripcionEs: 'Amplificador integrado de estado sólido en clase AB.' }), 'https://example.com');
  assert.equal(a.factorAmortiguamiento, DF_ESTANDAR_ESTADO_SOLIDO);
  assert.ok(a.descripcion.es.includes('factor de amortiguamiento'), a.descripcion.es);
});
test('construirAmplificadorWeb: descripción con "válvulas"/"tubo" usa el estándar valvular, no el de estado sólido', () => {
  const a = construirAmplificadorWeb('X', 'Y', ampOk({ descripcionEs: 'Amplificador integrado a válvulas 300B en configuración SET.' }), 'https://example.com');
  assert.equal(a.factorAmortiguamiento, DF_ESTANDAR_VALVULAR);
});
test('construirAmplificadorWeb: detección valvular también funciona sobre la descripción en inglés', () => {
  const a = construirAmplificadorWeb('X', 'Y', ampOk({ descripcionEs: null, descripcionEn: 'A single-ended triode (SET) tube amplifier.' }), 'https://example.com');
  assert.equal(a.factorAmortiguamiento, DF_ESTANDAR_VALVULAR);
});

test('construirFuenteWeb: salidaV/impedanciaSalidaOhm faltantes (sin declarar tieneSalidaAnalogica) se sustituyen por el estándar — la mayoría sí tiene salida analógica', () => {
  const f = construirFuenteWeb('dac', 'X', 'Y', { salidaV: null, impedanciaSalidaOhm: null }, 'https://example.com');
  assert.equal(f.salidaV, SALIDA_ESTANDAR_V);
  assert.equal(f.impedanciaSalidaOhm, IMPEDANCIA_SALIDA_ESTANDAR_OHM);
  assert.ok(f.descripcion.es.includes('tensión de salida'), f.descripcion.es);
  assert.ok(f.descripcion.es.includes('impedancia de salida'), f.descripcion.es);
});
test('construirFuenteWeb: tieneSalidaAnalogica=false (transporte puro confirmado) NUNCA sustituye — un dato inventado ahí sería falso, no una aproximación', () => {
  const f = construirFuenteWeb('streamer', 'HiFi Rose', 'RS130', { salidaV: null, impedanciaSalidaOhm: null, tieneSalidaAnalogica: false }, 'https://example.com');
  assert.equal(f.salidaV, null);
  assert.equal(f.impedanciaSalidaOhm, null);
  assert.ok(!f.descripcion.es.includes('tensión de salida'), f.descripcion.es);
  assert.ok(!f.descripcion.es.includes('valor típico de la categoría'), f.descripcion.es);
});
test('construirFuenteWeb: con datos reales completos, no se sustituye ni se menciona nada', () => {
  const f = construirFuenteWeb('dac', 'X', 'Y', { salidaV: 2.5, impedanciaSalidaOhm: 75 }, 'https://example.com');
  assert.equal(f.salidaV, 2.5);
  assert.equal(f.impedanciaSalidaOhm, 75);
  assert.ok(!f.descripcion.es.includes('valor típico de la categoría'), f.descripcion.es);
});

// ── Ficha manual: fuenteUrl=null, mismas funciones, cita distinta ───────
test('construirParlanteWeb con fuenteUrl=null (ficha manual): fuentes queda vacío y la cita declara "ingresado manualmente"', () => {
  const p = construirParlanteWeb('MiMarca', 'MiModelo', parlanteOk(), null);
  assert.deepEqual(p.fuentes, []);
  assert.ok(p.sensibilidadDb.fuente.es.includes('manualmente'), p.sensibilidadDb.fuente.es);
  assert.ok(p.sensibilidadDb.fuente.en.includes('Manually'), p.sensibilidadDb.fuente.en);
  assert.equal(p.sensibilidadDb.confianza, 'baja', 'una ficha manual sigue siendo confianza baja, igual que la web');
});
test('construirAmplificadorWeb con fuenteUrl=null: misma cita manual en potencia8OhmW', () => {
  const a = construirAmplificadorWeb('MiMarca', 'MiAmpli', ampOk(), null);
  assert.deepEqual(a.fuentes, []);
  assert.ok(a.potencia8OhmW.fuente.es.includes('manualmente'));
});
test('construirParlanteWeb: sanea caracteres de ruptura de HTML en marca/modelo (self-XSS reflejado vía el campo de búsqueda)', () => {
  const p = construirParlanteWeb('<img src=x onerror=alert(1)>', 'Modelo"</div>', parlanteOk(), null);
  assert.ok(!p.marca.includes('<'), p.marca);
  assert.ok(!p.marca.includes('>'), p.marca);
  assert.ok(!p.nombre.includes('"'), p.nombre);
  assert.ok(!p.descripcion.es.includes('<img'), p.descripcion.es);
});
test('construirParlanteWeb: con descripcionEs/En extraída, la usa en vez del texto genérico', () => {
  const p = construirParlanteWeb('KEF', 'Q150', parlanteOk(), 'https://kef.com');
  // sin descripción extraída (undefined): cae al texto genérico
  assert.ok(p.descripcion.es.includes('Datos obtenidos automáticamente'), p.descripcion.es);

  const specsConDescripcion = { ...parlanteOk(), descripcionEs: 'Monitor de 2 vías con tweeter de domo.', descripcionEn: '2-way monitor with a dome tweeter.' };
  const p2 = construirParlanteWeb('KEF', 'Q150', specsConDescripcion, 'https://kef.com');
  assert.ok(p2.descripcion.es.startsWith('Monitor de 2 vías con tweeter de domo.'), p2.descripcion.es);
  assert.ok(p2.descripcion.es.includes('No forma parte del catálogo curado'), p2.descripcion.es);
  assert.ok(p2.descripcion.en.startsWith('2-way monitor with a dome tweeter.'), p2.descripcion.en);
});
test('construirParlanteWeb: sanea caracteres de ruptura de HTML en la descripción extraída (mismo riesgo que marca/modelo, esta vez viene del proveedor, no del usuario)', () => {
  const specs = { ...parlanteOk(), descripcionEs: 'Texto <script>alert(1)</script> normal.', descripcionEn: null };
  const p = construirParlanteWeb('X', 'Y', specs, 'https://x.com');
  assert.ok(!p.descripcion.es.includes('<script>'), p.descripcion.es);
});
test('construirParlanteWeb: la cita cambia según haya o no URL, pero el resto de la ficha es idéntico', () => {
  const specs = parlanteOk();
  const conUrl = construirParlanteWeb('X', 'Y', specs, 'https://x.com');
  const sinUrl = construirParlanteWeb('X', 'Y', specs, null);
  assert.notEqual(conUrl.sensibilidadDb.fuente.es, sinUrl.sensibilidadDb.fuente.es);
  assert.equal(conUrl.sensibilidadDb.valor, sinUrl.sensibilidadDb.valor);
  assert.equal(conUrl.id, sinUrl.id, 'el id depende de marca/modelo, no del origen');
});

// ── Orquestación: manejarBusqueda con caché + proveedor inyectados ──────
function cacheFake() {
  const almacen = new Map<string, EquipoWeb>();
  return {
    cache: {
      get: async (clave: string) => almacen.get(clave) ?? null,
      set: async (clave: string, equipo: EquipoWeb) => {
        almacen.set(clave, equipo);
      },
    },
    almacen,
  };
}

test('manejarBusqueda: caso feliz — proveedor da specs válidas, se cachea, cacheado:false la primera vez', async () => {
  const { cache, almacen } = cacheFake();
  let llamadasProveedor = 0;
  const buscarEnProveedor = async (): Promise<ResultadoProveedor> => {
    llamadasProveedor++;
    return { ok: true, specs: parlanteOk(), fuenteUrl: 'https://focal.com/aria-906' };
  };
  const solicitud: SolicitudBusqueda = { categoria: 'parlante', marca: 'Focal', modelo: 'Aria 906' };
  const r = await manejarBusqueda(solicitud, { cache, buscarEnProveedor });
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.cacheado, false);
    assert.ok(r.equipo.id.startsWith(EQUIPO_WEB_PREFIJO));
  }
  assert.equal(llamadasProveedor, 1);
  assert.equal(almacen.size, 1);
});

test('manejarBusqueda: segunda consulta idéntica pega en caché, el proveedor NO se llama de nuevo', async () => {
  const { cache } = cacheFake();
  let llamadasProveedor = 0;
  const buscarEnProveedor = async (): Promise<ResultadoProveedor> => {
    llamadasProveedor++;
    return { ok: true, specs: parlanteOk(), fuenteUrl: 'https://focal.com/aria-906' };
  };
  const solicitud: SolicitudBusqueda = { categoria: 'parlante', marca: 'Focal', modelo: 'Aria 906' };
  await manejarBusqueda(solicitud, { cache, buscarEnProveedor });
  const r2 = await manejarBusqueda(solicitud, { cache, buscarEnProveedor });
  assert.equal(r2.ok, true);
  if (r2.ok) assert.equal(r2.cacheado, true);
  assert.equal(llamadasProveedor, 1, 'la segunda consulta no debería tocar al proveedor');
});

test('manejarBusqueda: el proveedor falla → codigo:"proveedor-error", nada se cachea', async () => {
  const { cache, almacen } = cacheFake();
  const buscarEnProveedor = async (): Promise<ResultadoProveedor> => ({ ok: false, codigo: 'proveedor-error' });
  const r = await manejarBusqueda({ categoria: 'parlante', marca: 'X', modelo: 'Y' }, { cache, buscarEnProveedor });
  assert.deepEqual(r, { ok: false, codigo: 'proveedor-error' });
  assert.equal(almacen.size, 0);
});

test('manejarBusqueda: el proveedor no encuentra nada → codigo:"sin-resultado"', async () => {
  const { cache } = cacheFake();
  const buscarEnProveedor = async (): Promise<ResultadoProveedor> => ({ ok: false, codigo: 'sin-resultado' });
  const r = await manejarBusqueda({ categoria: 'parlante', marca: 'X', modelo: 'Y' }, { cache, buscarEnProveedor });
  assert.deepEqual(r, { ok: false, codigo: 'sin-resultado' });
});

test('manejarBusqueda: el cupo (IP o global, decidido por el adaptador) está agotado → codigo:"cupo-agotado" pasa tal cual, sin cachear nada', async () => {
  const { cache, almacen } = cacheFake();
  const buscarEnProveedor = async (): Promise<ResultadoProveedor> => ({ ok: false, codigo: 'cupo-agotado' });
  const r = await manejarBusqueda({ categoria: 'parlante', marca: 'X', modelo: 'Y' }, { cache, buscarEnProveedor });
  assert.deepEqual(r, { ok: false, codigo: 'cupo-agotado' });
  assert.equal(almacen.size, 0);
});

test('manejarBusqueda: specs fuera de rango ("prueba de veneno" end-to-end) → codigo:"datos-insuficientes", NUNCA se cachea ni se construye la ficha', async () => {
  const { cache, almacen } = cacheFake();
  const buscarEnProveedor = async (): Promise<ResultadoProveedor> => ({
    ok: true,
    specs: parlanteOk({ sensibilidadDb: 200 }), // el veneno: imposible físicamente
    fuenteUrl: 'https://example.com',
  });
  const r = await manejarBusqueda({ categoria: 'parlante', marca: 'X', modelo: 'Y' }, { cache, buscarEnProveedor });
  assert.deepEqual(r, { ok: false, codigo: 'datos-insuficientes' });
  assert.equal(almacen.size, 0, 'un dato fuera de rango nunca debe llegar a la caché');
});

test('manejarBusqueda: amplificador sin el dato obligatorio (potencia8OhmW null) → datos-insuficientes', async () => {
  const { cache } = cacheFake();
  const buscarEnProveedor = async (): Promise<ResultadoProveedor> => ({
    ok: true,
    specs: ampOk({ potencia8OhmW: null }),
    fuenteUrl: 'https://example.com',
  });
  const r = await manejarBusqueda({ categoria: 'amplificador', marca: 'X', modelo: 'Y' }, { cache, buscarEnProveedor });
  assert.deepEqual(r, { ok: false, codigo: 'datos-insuficientes' });
});

test('manejarBusqueda: fuente (streamer) con ambos campos null y tieneSalidaAnalogica:false (transporte puro confirmado) — la ficha queda sin esos datos, el motor la oculta sola', async () => {
  const { cache } = cacheFake();
  const buscarEnProveedor = async (): Promise<ResultadoProveedor> => ({
    ok: true,
    specs: { salidaV: null, impedanciaSalidaOhm: null, tieneSalidaAnalogica: false } as SpecsCrudasFuente,
    fuenteUrl: 'https://example.com',
  });
  const r = await manejarBusqueda({ categoria: 'streamer', marca: 'HiFi Rose', modelo: 'RS130' }, { cache, buscarEnProveedor });
  assert.equal(r.ok, true);
  if (r.ok && 'salidaV' in r.equipo) assert.equal(r.equipo.salidaV, null);
});

test('manejarBusqueda: fuente (streamer) con ambos campos null SIN declarar tieneSalidaAnalogica — usa el estándar de categoría (la mayoría sí tiene salida)', async () => {
  const { cache } = cacheFake();
  const buscarEnProveedor = async (): Promise<ResultadoProveedor> => ({
    ok: true,
    specs: { salidaV: null, impedanciaSalidaOhm: null } as SpecsCrudasFuente,
    fuenteUrl: 'https://example.com',
  });
  const r = await manejarBusqueda({ categoria: 'streamer', marca: 'Sonos', modelo: 'Port' }, { cache, buscarEnProveedor });
  assert.equal(r.ok, true);
  if (r.ok && 'salidaV' in r.equipo) assert.notEqual(r.equipo.salidaV, null, 'sin dato explícito de "sin salida analógica", se asume el estándar');
});

test('manejarBusqueda: marca/modelo con espacios de más se recortan antes de construir la ficha', async () => {
  const { cache } = cacheFake();
  const buscarEnProveedor = async (): Promise<ResultadoProveedor> => ({ ok: true, specs: parlanteOk(), fuenteUrl: 'https://example.com' });
  const r = await manejarBusqueda({ categoria: 'parlante', marca: '  Focal  ', modelo: '  Aria 906  ' }, { cache, buscarEnProveedor });
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.equipo.nombre, 'Focal Aria 906');
});

// ── Forma del amplificador hallado en internet (la sala 3D) ─────────────
// La sala dibuja tubos sólo si la búsqueda lo trata como valvular: la misma
// decisión que su factor de amortiguamiento.
test('construirAmplificadorWeb: valvular → forma "tubos"; estado sólido → sin forma (la de la categoría)', () => {
  const tubos = construirAmplificadorWeb('X', 'Y', ampOk({ descripcionEs: 'Integrado a válvulas EL34 en push-pull.' }), 'https://example.com');
  assert.equal(tubos.forma, 'tubos');
  const solido = construirAmplificadorWeb('X', 'Y', ampOk({ descripcionEs: 'Integrado de estado sólido en clase AB.' }), 'https://example.com');
  assert.equal(solido.forma, undefined);
  assert.equal('forma' in solido, false, 'sin la clave: la ficha de estado sólido no cambia de formato');
});
test('construirAmplificadorWeb: "triode" (inglés) cuenta como valvular, igual que "triodo"', () => {
  const a = construirAmplificadorWeb('X', 'Y', ampOk({ descripcionEs: null, descripcionEn: 'A single-ended 300B triode integrated amplifier.' }), 'https://example.com');
  assert.equal(a.factorAmortiguamiento, DF_ESTANDAR_VALVULAR);
  assert.equal(a.forma, 'tubos');
});
test('construirAmplificadorWeb: un híbrido (válvulas en la entrada, salida de estado sólido) NO es valvular: DF de estado sólido y sin tubos, como en el catálogo', () => {
  for (const d of [
    { descripcionEs: 'Integrado híbrido: entrada a válvulas 6922 y salida MOSFET.', descripcionEn: null },
    { descripcionEs: null, descripcionEn: 'Hybrid integrated amplifier with a 12AX7 tube input stage.' },
  ]) {
    const a = construirAmplificadorWeb('X', 'Y', ampOk(d), 'https://example.com');
    assert.equal(a.factorAmortiguamiento, DF_ESTANDAR_ESTADO_SOLIDO, JSON.stringify(d));
    assert.equal(a.forma, undefined, JSON.stringify(d));
  }
});
test('construirAmplificadorWeb: Line Magnetic es valvular aunque la descripción no lo diga (sus amplificadores son a válvulas)', () => {
  const casos: [string, string, string | null][] = [
    ['Line Magnetic', '211ia', null],
    ['Line Magnetic', 'LM-211IA', 'Integrated amplifier with remote control.'],
    ['line magnetic audio', 'LM-34IA', null],
    ['', 'Line Magnetic LM-216IA', null],
  ];
  for (const [marca, modelo, d] of casos) {
    const a = construirAmplificadorWeb(marca, modelo, ampOk({ descripcionEs: null, descripcionEn: d }), 'https://example.com');
    assert.equal(a.factorAmortiguamiento, DF_ESTANDAR_VALVULAR, `${marca} ${modelo}`);
    assert.equal(a.forma, 'tubos', `${marca} ${modelo}`);
  }
  const otra = construirAmplificadorWeb('Lineal', 'Magnet 1', ampOk(), 'https://example.com');
  assert.equal(otra.forma, undefined, 'otra marca, sin palabra de válvulas: estado sólido');
});

// Las fichas en caché (VERSION_FICHA 2, hasta 180 días) no traen `forma`:
// se completan al leerlas, sin pagar otra búsqueda.
function enCacheV2(a: ReturnType<typeof construirAmplificadorWeb>, df: number) {
  const { forma: _forma, ...sinForma } = a;
  return { ...sinForma, factorAmortiguamiento: df };
}
test('completarEquipoWeb: lo que arma construirAmplificadorWeb ya está completo (mismo resultado)', () => {
  for (const d of [
    ampOk({ descripcionEs: 'Integrado a válvulas 300B.' }),
    ampOk({ descripcionEs: 'Integrado de estado sólido.' }),
    ampOk({ descripcionEn: 'Hybrid amplifier with a tube input stage.' }),
    ampOk(),
  ]) {
    const a = construirAmplificadorWeb('X', 'Y', d, 'https://example.com');
    assert.deepEqual(completarEquipoWeb(a), a);
  }
  const lm = construirAmplificadorWeb('Line Magnetic', '211ia', ampOk(), 'https://example.com');
  assert.deepEqual(completarEquipoWeb(lm), lm);
});
test('completarEquipoWeb: valvular guardado antes de `forma` (DF 8) → tubos', () => {
  const nuevo = construirAmplificadorWeb('X', 'Y', ampOk({ descripcionEs: 'Integrado a válvulas KT88.' }), 'https://example.com');
  const viejo = enCacheV2(nuevo, DF_ESTANDAR_VALVULAR);
  assert.equal((viejo as { forma?: string }).forma, undefined);
  assert.deepEqual(completarEquipoWeb(viejo), nuevo);
});
test('completarEquipoWeb: un Line Magnetic guardado como estado sólido (DF 60, descripción sin válvulas) pasa a valvular: DF 8 y tubos', () => {
  const nuevo = construirAmplificadorWeb('Line Magnetic', '211ia', ampOk({ descripcionEn: 'Integrated amplifier, 4 balanced inputs.' }), 'https://example.com');
  const viejo = enCacheV2(nuevo, DF_ESTANDAR_ESTADO_SOLIDO);
  const c = completarEquipoWeb(viejo);
  assert.equal(c.factorAmortiguamiento, DF_ESTANDAR_VALVULAR);
  assert.equal((c as { forma?: string }).forma, 'tubos');
  assert.deepEqual(c, nuevo);
});
test('completarEquipoWeb: un híbrido guardado como valvular (DF 8) pasa a estado sólido: DF 60, sin tubos', () => {
  const nuevo = construirAmplificadorWeb('X', 'Y', ampOk({ descripcionEs: 'Integrado híbrido con válvulas en la entrada.' }), 'https://example.com');
  const viejo = enCacheV2(nuevo, DF_ESTANDAR_VALVULAR);
  assert.deepEqual(completarEquipoWeb(viejo), nuevo);
});
test('completarEquipoWeb: estado sólido guardado (DF 60) queda igual', () => {
  const a = construirAmplificadorWeb('NAD', 'C 316BEE', ampOk({ descripcionEs: 'Integrado de estado sólido.' }), 'https://example.com');
  assert.deepEqual(completarEquipoWeb(enCacheV2(a, DF_ESTANDAR_ESTADO_SOLIDO)), a);
});
test('completarEquipoWeb: parlantes, fuentes y equipos del catálogo (sin el prefijo web:) no se tocan', () => {
  const p = construirParlanteWeb('Focal', 'Aria 906', parlanteOk(), 'https://example.com');
  assert.equal(completarEquipoWeb(p), p);
  const f = construirFuenteWeb('dac', 'Line Magnetic', 'LM-32DAC', { salidaV: 2, impedanciaSalidaOhm: 100 }, 'https://example.com');
  assert.equal(completarEquipoWeb(f), f, 'la regla de marca es sólo para amplificadores');
  const delCatalogo = { ...construirAmplificadorWeb('Line Magnetic', 'LM-518IA', ampOk(), null), id: 'line-magnetic-lm-518ia' };
  const { forma: _f, ...sinForma } = delCatalogo;
  assert.equal(completarEquipoWeb(sinForma), sinForma);
});
test('manejarBusqueda: una ficha vieja de la caché sale completa (forma y DF de hoy) sin llamar al proveedor', async () => {
  const { cache, almacen } = cacheFake();
  const nuevo = construirAmplificadorWeb('Line Magnetic', '211ia', ampOk(), 'https://example.com');
  almacen.set(claveCache('amplificador', 'Line Magnetic', '211ia'), enCacheV2(nuevo, DF_ESTANDAR_ESTADO_SOLIDO));
  let llamadas = 0;
  const buscarEnProveedor = async (): Promise<ResultadoProveedor> => {
    llamadas++;
    return { ok: false, codigo: 'sin-resultado' };
  };
  const r = await manejarBusqueda({ categoria: 'amplificador', marca: 'Line Magnetic', modelo: '211ia' }, { cache, buscarEnProveedor });
  assert.equal(llamadas, 0, 'la búsqueda pagada no se repite');
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.cacheado, true);
    assert.deepEqual(r.equipo, nuevo);
  }
});
