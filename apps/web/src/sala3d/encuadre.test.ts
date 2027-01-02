import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encuadrarSala, proyectarSala } from './encuadre.ts';
import type { AreaLibre } from './encuadre.ts';
import type { LimitesSala } from './geometriaSala3d.ts';

const TN = Math.tan(Math.PI / 10);
const sala = (ancho: number, largo: number, altoM = 2.4): LimitesSala => ({ x0: 0, x1: ancho, y0: 0, y1: largo, altoM });
const AREAS: Record<string, AreaLibre> = {
  'teléfono bajo': { anchoPx: 412, altoPx: 360, arribaPx: 93, abajoPx: 66, ladoPx: 12, marcaPx: 36 },
  'teléfono alto': { anchoPx: 390, altoPx: 474, arribaPx: 93, abajoPx: 66, ladoPx: 12, marcaPx: 36 },
  tableta: { anchoPx: 768, altoPx: 654, arribaPx: 58, abajoPx: 66, ladoPx: 12, marcaPx: 36 },
};
const SALAS = { cuadrada: sala(3.2, 3.2), larga: sala(3.6, 8), ancha: sala(9, 4, 3.2), chica: sala(2, 2) };

for (const [nombreArea, area] of Object.entries(AREAS)) {
  for (const [nombreSala, limites] of Object.entries(SALAS)) {
    test(`${nombreArea}, sala ${nombreSala}: piso y equipos en el área libre, desde cualquier giro`, () => {
      for (const giro of [0.62, 0, -0.9, 2.5]) {
        const c = encuadrarSala(limites, giro, 0.62, TN, area, 2, 40);
        const caja = proyectarSala(limites, c, giro, 0.62, TN, area);
        assert.ok(caja.arribaEquipos >= area.arribaPx - 1, `arriba ${caja.arribaEquipos}`);
        assert.ok(caja.abajo <= area.altoPx - area.abajoPx + 1, `abajo ${caja.abajo}`);
        assert.ok(caja.izq >= area.ladoPx - 1 && caja.der <= area.anchoPx - area.ladoPx + 1, `lados ${caja.izq} ${caja.der}`);
        assert.ok(caja.arribaMuros >= area.marcaPx - 1, `muros ${caja.arribaMuros}`);
        // Y no queda innecesariamente lejos: toca el ancho, el alto o la marca.
        const ocupa = Math.max((caja.der - caja.izq) / (area.anchoPx - 2 * area.ladoPx), (caja.abajo - caja.arribaEquipos) / (area.altoPx - area.arribaPx - area.abajoPx), caja.arribaMuros <= area.marcaPx + 1 ? 1 : 0);
        assert.ok(ocupa > 0.98, `ocupa ${ocupa}`);
      }
    });
  }
}

test('con lugar de sobra, los muros enteros quedan centrados en el área libre', () => {
  const area: AreaLibre = { anchoPx: 390, altoPx: 800, arribaPx: 93, abajoPx: 66, ladoPx: 12, marcaPx: 36 };
  const c = encuadrarSala(SALAS.cuadrada, 0.62, 0.62, TN, area, 2, 40);
  const caja = proyectarSala(SALAS.cuadrada, c, 0.62, 0.62, TN, area);
  assert.ok(caja.arribaMuros > area.arribaPx);
  assert.ok(Math.abs(caja.arribaMuros - area.arribaPx - (area.altoPx - area.abajoPx - caja.abajo)) < 2);
});
