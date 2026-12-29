/**
 * Arranque de `sala3d.html` — página aparte (ver `vite.ar.config.ts`) porque
 * `three` no puede entrar al grafo de `main.ts`: `vite-plugin-singlefile`
 * inlinea cualquier import, estático o dinámico, alcanzable desde
 * `index.html` (ADR-011, lección 012). Mismo motivo por el que AR vive en
 * `ar.html`.
 *
 * Siempre el configurador en 3D (`configurador.ts`), con el estado guardado
 * en el navegador. «Mover en 3D» de la vista simple también llega aquí: deja
 * su sistema en ese estado antes de abrir (ADR-021). Una dirección vieja del
 * modo anterior (`?W=…`, ADR-012) abre el configurador como cualquier otra.
 */
import { idiomaInicial, aplicarCromoEstatico } from '../idioma/idioma.ts';
import { iniciarConfigurador } from './configurador.ts';
import './configurador.css';

const idioma = idiomaInicial();
aplicarCromoEstatico(idioma);
iniciarConfigurador(idioma);
