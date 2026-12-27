/**
 * Arranque de `sala3d.html` — página aparte (ver `vite.ar.config.ts`) porque
 * `three` no puede entrar al grafo de `main.ts`: `vite-plugin-singlefile`
 * inlinea cualquier import, estático o dinámico, alcanzable desde
 * `index.html` (ADR-011, lección 012). Mismo motivo por el que AR vive en
 * `ar.html`.
 *
 * Dos modos según la URL:
 * - sin consulta: el configurador en 3D (`configurador.ts`), con el estado
 *   guardado en el navegador;
 * - con la consulta de «Mover en 3D» de la vista simple (siempre trae `W`):
 *   arrastrar y volver con «Listo» (`moverDesdeSimple.ts`, ADR-012).
 */
import { idiomaInicial, aplicarCromoEstatico } from '../idioma/idioma.ts';
import { iniciarConfigurador } from './configurador.ts';
import { iniciarMoverDesdeSimple } from './moverDesdeSimple.ts';
import './configurador.css';

const idioma = idiomaInicial();
aplicarCromoEstatico(idioma);

if (new URLSearchParams(location.search).has('W')) iniciarMoverDesdeSimple(idioma);
else iniciarConfigurador(idioma);
