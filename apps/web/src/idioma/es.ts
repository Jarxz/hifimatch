/**
 * Español — la fuente de verdad del esquema de textos. `Textos` (en.ts) se
 * infiere de `typeof es` sin `as const`: los valores se ensanchan a
 * `string`, así que `en` puede tener otro texto pero no otra forma. Una
 * clave faltante o una función con otra firma en en.ts es error de `tsc`,
 * no un texto vacío en pantalla.
 *
 * Los parámetros de las funciones son siempre `string` ya formateado (por
 * `formato/numeros.ts`, según el idioma activo) — el diccionario nunca
 * formatea números, sólo redacta. Evita el bug clásico de "traduje el
 * texto pero se me quedó la coma decimal del otro idioma".
 */
import type { CodigoPotencia } from '../../../../packages/engine/src/potencia.ts';
import type { CodigoCarga } from '../../../../packages/engine/src/carga.ts';
import type { CodigoAmortiguamiento } from '../../../../packages/engine/src/amortiguamiento.ts';
import type { CodigoPuenteImpedancias, CodigoRecorridoVolumen } from '../../../../packages/engine/src/ganancia.ts';
import type { CodigoModos, EjeSala } from '../../../../packages/engine/src/modos.ts';
import type { CodigoReverberacion } from '../../../../packages/engine/src/reverberacion.ts';
import type { NombreReflexion, CodigoAnguloEscucha } from '../../../../packages/engine/src/colocacion.ts';
import type { Confianza } from '../../../../packages/engine/src/tipos.ts';
import type { CodigoContacto } from '../../../../packages/contact/src/contacto.ts';
import type { CodigoMensaje } from '../../../../packages/mensajes/src/mensajes.ts';
import type { CodigoGuardado } from '../datos/sistemasGuardados.ts';

/** Códigos que puede devolver `/api/contact.ts` — superset de
 * `CodigoContacto` (que sólo cubre lo que valida `validarContacto`, del
 * lado del formulario) con los 2 códigos que sólo puede producir el
 * propio borde HTTP (método no-POST, o un fallo real de `manejarContacto`
 * al llamar a Resend). */
type CodigoRespuestaContacto = CodigoContacto | 'metodo-invalido' | 'error-servidor';

/** Mismo criterio que `CodigoRespuestaContacto`, para `/api/mensajes.ts`
 * — suma `limite-alcanzado` (cooldown o cupo diario superado), que
 * Contacto no tiene porque nunca limitó el envío por volumen. */
type CodigoRespuestaMensajes = CodigoMensaje | 'limite-alcanzado' | 'metodo-invalido' | 'error-servidor';

/** Componentes con nombre de pantalla propio en `motor.componentes.nombre`
 * (los que no tienen un `nombreCorto` directo en su propia tarjeta, ver
 * `motor.amortiguamiento.nombreCorto`) — usados por "Qué conviene hacer" y
 * el resumen del informe (main.ts, `construirSnapshot`). No es un tipo del
 * motor: es puramente de qué componentes necesitan una etiqueta aquí.
 * Reverberación no está: desde que el RT60 estimado dejó de emitir
 * veredicto (siempre "sin-datos"/dim), ya no entra a `componentesResumen`
 * — mostrarlo ahí con el texto genérico de "falta el dato del fabricante"
 * sería falso (nada falta: es una estimación declarada, no un hueco de
 * catálogo). Su propia tarjeta ya lo explica en su propio texto. */
type NombreComponenteEvaluacion =
  | 'potencia'
  | 'carga'
  | 'modos'
  | 'filtroPeine'
  | 'trianguloEscucha'
  | 'puenteStreamer'
  | 'recorridoStreamer'
  | 'puenteDac'
  | 'recorridoDac';

export const es = {
  meta: {
    lang: 'es-CL',
    titulo: 'The Hifi Match · compatibilidad hi-fi',
    descripcion: 'Analiza si un sistema hi-fi es compatible entre sí y qué entrega en tu sala.',
  },

  comun: {
    idiomaAria: 'Cambiar idioma',
    infoAria: 'Ver información',
    cerrarAria: 'Cerrar',
    acercaDe: 'Acerca de',
    privacidad: 'Privacidad',
    novedades: 'Novedades',
    // Pie de página real (Configurar/Resultado/Guía) — mismo lugar que
    // ocupa el footer de la referencia de Stitch, con texto real en vez
    // de "LAB INSTRUMENT PLATFORM"/"CALIBRATED SPECS: IEC-60268-5".
    pieDescripcion: 'Diagnóstico de acople eléctrico, reserva de potencia y acústica de sala — cada regla con su fórmula y su fuente.',
    pieNota: 'Se calcula en tu navegador, sin servidor',
  },

  // Barra de navegación fija (las 6 secciones, siempre visibles — ver
  // estilos.css .head-nav y wireNavHead() en main.ts). Etiquetas cortas a
  // propósito, distintas de los *.hs más largos que cada pantalla ya usa
  // como título de sección.
  nav: {
    portada: 'Portada',
    configurar: 'Configurar',
    resultado: 'Resultado',
    guia: 'Guía',
    documento: 'Documento',
    sistemas: 'Mis sistemas',
    mensajes: 'Mensajes',
    ar: 'AR',
    arAria: 'Ver en realidad aumentada — Chrome/Android con un análisis ya calculado',
    deshabilitadaAria: 'Disponible después de analizar un sistema',
  },

  contacto: {
    boton: 'Contacto',
    titulo: 'Contacto',
    intro: 'Agradecemos tus sugerencias y solicitudes de nuevos componentes.',
    campoNombre: 'Nombre (opcional)',
    campoEmail: 'Tu email',
    campoMensaje: 'Mensaje',
    enviar: 'Enviar',
    enviando: 'Enviando…',
    exito: 'Mensaje enviado. Gracias — lo vamos a leer.',
    error: {
      'honeypot': 'No se pudo enviar el mensaje. Vuelve a intentarlo.',
      'muy-rapido': 'Vuelve a intentarlo en un momento.',
      'email-invalido': 'Revisa el formato del email.',
      'mensaje-vacio': 'El mensaje no puede quedar vacío.',
      'mensaje-largo': 'El mensaje es demasiado largo — intenta acortarlo.',
      'metodo-invalido': 'No se pudo enviar el mensaje. Vuelve a intentarlo.',
      'error-servidor': 'No se pudo enviar el mensaje. Vuelve a intentarlo en un momento.',
    } satisfies Record<CodigoRespuestaContacto, string>,
    fallbackMailtoHtml: (p: { mailto: string }): string =>
      `Esta página está abierta como archivo local, así que no se puede enviar directo desde aquí. <a href="${p.mailto}">Abre tu cliente de correo</a> con el mensaje ya cargado.`,
  },

  // Muro de mensajes públicos (packages/mensajes, api/mensajes.ts) —
  // forma calcada de `contacto` (mismos nombres de campo donde el
  // concepto se superpone), con las claves propias del listado público.
  // Nombre y mensaje se muestran a cualquier visitante; el email nunca
  // se muestra (viaja al servidor, se guarda, no más que eso).
  sistemas: {
    eyebrow: 'Biblioteca de configuraciones / En este navegador',
    titulo: 'Tus sistemas. Tu punto de partida.',
    lead: 'Guarda escenarios para volver a explorarlos. Se guardan sólo en este navegador: sin cuenta y sin sincronización.',
    nuevo: 'Nuevo sistema +',
    vacioEtiqueta: 'Tu primera configuración',
    vacioTitulo: 'Haz espacio para tu sistema.',
    vacioTexto: 'Aún no has guardado ninguno. Empieza con tus equipos o explora un sistema de ejemplo.',
    configurar: 'Configurar ↗',
    ejemplo: 'Explorar ejemplo',
    abrir: 'Abrir ↗',
    // «Abrir» lleva a la sala 3D; esto abre el mismo sistema en la vista simple.
    abrirSimple: 'Vista simple',
    eliminar: 'Eliminar',
    pie: 'Almacenamiento local del navegador · sin sincronización.',
    pieBloqueado: 'El navegador no permite guardar en este momento (almacenamiento bloqueado): los sistemas guardados no se conservarán.',
    guardarTitulo: 'Guardar este sistema',
    guardarNombre: 'Nombre del sistema',
    guardarNota: 'Se guarda sólo en este navegador: sin cuenta y sin sincronización, y no viaja a otro dispositivo.',
    guardar: 'Guardar',
    cancelar: 'Cancelar',
    guardadoTitulo: 'Sistema guardado',
    guardadoTexto: (p: { nombre: string }): string => `«${p.nombre}» quedó en «Mis sistemas», en este navegador.`,
    verSistemas: 'Ver mis sistemas',
    cerrar: 'Cerrar',
    eliminarTitulo: 'Eliminar este sistema',
    eliminarTexto: (p: { nombre: string }): string => `Se quitará «${p.nombre}» de los sistemas guardados en este navegador.`,
    conservar: 'Conservar',
    error: {
      'nombre-vacio': 'Escribe un nombre para el sistema.',
      'sin-equipos': 'Falta elegir parlantes y amplificador.',
      'equipo-fuera-de-catalogo':
        'Este sistema incluye un equipo hallado en la web o ingresado a mano, que todavía no se puede guardar. Con equipos del catálogo sí.',
      'almacen-bloqueado': 'El navegador no permitió guardar (almacenamiento bloqueado o lleno).',
      'limite-alcanzado': 'Ya hay 30 sistemas guardados: elimina alguno para guardar otro.',
    } satisfies Record<CodigoGuardado, string>,
  },

  mensajes: {
    pcEyebrow: 'Mensajes / Muro público',
    pcTitulo: 'Deja tu mensaje.',
    intro: 'Deja un mensaje público para otros visitantes del sitio — se publica de inmediato, sin revisión previa.',
    campoNombre: 'Nombre (opcional)',
    campoEmail: 'Tu email (no se muestra — sólo para responder si hiciera falta)',
    campoMensaje: 'Mensaje',
    enviar: 'Publicar',
    enviando: 'Publicando…',
    exito: 'Mensaje publicado. Gracias.',
    error: {
      'honeypot': 'No se pudo publicar el mensaje. Vuelve a intentarlo.',
      'muy-rapido': 'Vuelve a intentarlo en un momento.',
      'email-invalido': 'Revisa el formato del email.',
      'mensaje-vacio': 'El mensaje no puede quedar vacío.',
      'mensaje-largo': 'El mensaje es demasiado largo — conviene acortarlo.',
      'limite-alcanzado': 'Se alcanzó el límite de mensajes de hoy. Vuelve a intentarlo mañana.',
      'metodo-invalido': 'No se pudo publicar el mensaje. Vuelve a intentarlo.',
      'error-servidor': 'No se pudo publicar el mensaje. Vuelve a intentarlo en un momento.',
    } satisfies Record<CodigoRespuestaMensajes, string>,
    listaTitulo: 'Mensajes recientes',
    cargando: 'Cargando mensajes…',
    vacio: 'Todavía no hay mensajes — el primero puede ser el tuyo.',
    errorCarga: 'No se pudieron cargar los mensajes. Vuelve a intentarlo en un momento.',
    anonimo: 'Anónimo',
    fileProtocolAviso: 'Esta página está abierta como archivo local, así que no se pueden ver ni publicar mensajes desde aquí. Conviene abrir el sitio en línea para usar esta sección.',
  },

  splash: {
    subtitulo: 'análisis de compatibilidad hi-fi · basado en física',
    remate: 'tú escuchas y decides',
    ctaSecundaria: 'Explorar la guía',
    proofReglas: 'reglas físicas, cada una con fórmula y umbral declarado',
    // Chips de marca bajo el conteo de equipos — 4 marcas reales del
    // catálogo (packages/data/src/catalogo.ts), no inventadas.
    proofEquiposChips: 'KEF · Bowers & Wilkins · Hegel · McIntosh',
    proofEquipos: 'equipos curados, con fuente y confianza por dato',
    // Fórmula real bajo el conteo de reglas — el modo axial que
    // frecuenciaModoAxialHz() calcula de verdad (packages/engine/src/
    // unidades.ts): órdenes superiores/tangenciales/oblicuos NO están
    // implementados, así que no se muestra la fórmula general de Rayleigh.
    proofReglasFormula: 'f = n · 343 / (2·L) — modo axial',
    proofAnalisis: 'análisis de equipos comprobados',
    // Complementa proofAnalisis: el catálogo curado no es la única fuente
    // — un equipo fuera de catálogo se busca en la web (packages/buscador).
    proofBusquedaOnlineDetalle: 'y por búsqueda online',
    proofAr: 'Simulación con AR',
    proofArDetalle: 'Realidad aumentada de reflexiones en tu sala',
    // Popup pequeño de "nuevas funciones" en la portada — anuncia las 3
    // piezas más recientes: la sala en 3D (diciembre de 2026), la búsqueda
    // online de equipos y la simulación AR de reflexiones. Se cierra con un
    // click en la "×" y no vuelve a aparecer hasta que traiga algo nuevo
    // (`VERSION_NOVEDADES` en main.ts; localStorage, misma discreción que
    // cualquier otra conveniencia de UI del sitio — nunca un dato que el
    // motor necesite).
    novedadesTitulo: 'Nuevas funciones',
    novedadesSala3d: 'Tu sala en 3D',
    novedadesBusqueda: 'Búsqueda online de equipos',
    novedadesAr: 'Simulación con AR de reflexiones',
    novedadesCerrarAria: 'Cerrar',
    // Marca de versión, no texto de producto traducible — mismo valor en
    // es/en a propósito. V{n}.{mes}.{año}: n cuenta las actualizaciones
    // desplegadas dentro del mismo mes (vuelve a 1 al cambiar de mes),
    // mes/año son los del deploy. Se actualiza a mano en cada push.
    version: 'V20.08.26',
    // Nombre propio de la sección — igual en los dos idiomas, mismo
    // criterio que splash.version.
    recomendadoTitulo: 'The Match Recomendado',
    recomendadoIntro: 'Elegido por el propio motor entre todo el catálogo — cambia cada mes.',
    // Titular deliberadamente positivo: el match recomendado siempre pasa
    // el filtro de Potencia y Acople eléctrico (ver el comentario de
    // ModeloMatchDelMes en vista/matchDelMes.ts), así que el titular nunca
    // necesita matizar por severidad.
    recomendadoPositivoTitulo: 'Potencia y acople eléctrico verificados',
    // Sección "Dos capas" de la portada (rediseño a
    // partir del sistema de Google Stitch, corregido: reusa capaFisica/
    // capaCriterioEditorial de motor.veredicto en vez de duplicar el
    // rótulo, y cita criterios editoriales REALES del motor — nunca los
    // inventados del mockup original (AES20, "instrumental Audio
    // Precision/Klippel", un reparto de presupuesto 85/15 que no existe).
    capasEyebrow: 'Regla estructural del proyecto',
    capasTitulo: 'Dos capas de información. Cero confusión.',
    capasIntro:
      'Todo lo que este sitio afirma pertenece a una de dos capas, y la capa se declara siempre — nunca mezcladas.',
    capasFisicaDesc:
      'Fórmula, umbral y fuente declarados. Cada dato viene de la ficha del fabricante o de una medición independiente ya publicada (Stereophile, Audio Science Review, Hi-Fi News), con su nivel de confianza junto al número.',
    capasFisicaNota: 'Se calcula en tu navegador — sin servidor, sin intervención humana en el resultado.',
    capasCriterioDesc:
      'Decisiones de diseño del propio sitio, rotuladas como tales, nunca mezcladas con un veredicto físico.',
    capasCriterioEj1:
      'SPL de pico objetivo por nivel de escucha: 90 dB (moderado) · 100 dB (alto) · 105 dB (referencia).',
    capasCriterioEj2:
      'Ángulo de referencia propio de 45°, declarado aparte de la convención de 60° del triángulo estéreo.',
    capasCriterioEj3:
      'Un par de modos coincide si difiere menos de 1% exacto, o si hay 2 o más pares bajo 2% — umbral propio, no una norma publicada.',
    // Portada editorial (estructura de la propuesta de Codex, adaptada al sitio
    // real). Los titulares van en minúscula: la mayúscula la pone el CSS.
    pcTitulo1: 'Tu sistema.',
    pcTitulo2: 'En',
    pcTitulo3: 'equilibrio.',
    pcLead: 'Entiende la relación entre tus equipos, tu sala y tu forma de escuchar.',
    pcCta: 'Configurar mi sistema',
    pcImagenNota: 'Ilustración conceptual, no es una medición de tu sala.',
    pcCarril1Titulo: 'Acople eléctrico',
    pcCarril1Sub: 'amplificador ↔ parlantes',
    pcCarril2Titulo: 'Reserva de potencia',
    pcCarril2Sub: 'tu nivel de escucha',
    pcCarril3Titulo: 'Acústica de sala',
    pcCarril3Sub: 'el espacio también suena',
    pcCarril4Titulo: 'Información visible',
    pcCarril4Sub: 'fórmula / fuente / alcance',
    pcNotaTitulo: 'Cálculo en tu navegador',
    pcNotaTexto: 'sin servidor y sin intervención humana en el resultado.',
    pcBanda1Eyebrow: '01 — del equipo a la experiencia',
    pcBanda1Titulo: 'El conjunto importa.',
    pcBanda1Texto: 'Empieza con tus parlantes y amplificador. Añade tu sala. Explora qué cambia al modificar la disposición.',
    pcBanda1Cta: 'Construye tu cadena',
    pcPaso1Etiqueta: '01 / Elige',
    pcPaso1Nombre: 'Equipos',
    pcPaso2Etiqueta: '02 / Sitúa',
    pcPaso2Nombre: 'Sala',
    pcPaso3Etiqueta: '03 / Entiende',
    pcPaso3Nombre: 'Resultado',
    pcSeccion2Eyebrow: '02 — una lectura honesta del sistema',
    pcFisicaTitulo: 'La física, explicada.',
    pcCriterioTitulo: 'Los criterios, a la vista.',
    pcDatosEtiqueta: 'Fuente y confianza',
    pcDatosTitulo: 'Datos con fuente y confianza.',
    pcDatosDesc:
      'Cada especificación lleva su fuente y su nivel de confianza. Si un dato falta, el análisis lo declara como «sin datos»: nunca se rellena en silencio ni cuenta como aprobado.',
    pcDatosNota:
      'Si tu equipo no está en el catálogo, el buscador lo busca solo en internet: entra siempre con confianza baja y su fuente a la vista.',
    pcProbarEjemplo: 'Probar un ejemplo',
    /** Junto a «Configurar mi sistema», que abre la sala 3D: los formularios
     * de siempre, para equipos sin 3D o lectores de pantalla (ADR-020). */
    pcVistaSimple: 'Vista simple, sin 3D',
    pcMasGuia: 'Más en la guía',
  },

  info: {
    hs: 'Guía del análisis',
    boton: 'Info',
    volver: '← Volver al análisis',
    pcEyebrow: 'Guía / Escucha informada',
    pcTitulo: 'Entiende lo que ves.',
    pcTemasAria: 'Temas de la guía',
    temas: {
      leer: {
        nombre: 'Leer el resultado',
        titulo: 'Leer el resultado, con criterio.',
        intro:
          'Cada conclusión necesita contexto. El sitio distingue lo que calcula, lo que decide como criterio propio y lo que todavía falta: así se agrupan las reglas en un veredicto y qué significa la reserva de potencia.',
      },
      equipos: {
        nombre: 'Equipos y señal',
        titulo: 'Los equipos, más allá de la ficha.',
        intro:
          'Potencia, carga, impedancia de salida y ganancia describen partes distintas de la cadena. Compararlas exige saber cómo se midió cada dato y qué ocurre entre una etapa y la siguiente.',
      },
      sala: {
        nombre: 'Sala y disposición',
        titulo: 'El espacio participa en la escucha.',
        intro:
          'La geometría ofrece un punto de partida. Los materiales, las aberturas y la ubicación determinan cuánto se parece la sala real al modelo, por eso cada predicción se verifica midiendo.',
      },
      fuentes: {
        nombre: 'Fuentes y confianza',
        titulo: 'El origen es parte del dato.',
        intro:
          'Un análisis transparente muestra qué se conoce, de dónde viene y qué límites tiene. Aquí se explica cómo se rotula cada afirmación y qué ocurre cuando falta un dato.',
      },
    },
    intro:
      'Esta página explica qué significa cada tarjeta del resultado y de dónde sale cada número — para que el análisis se pueda leer con criterio propio, no sólo confiando en el veredicto final.',
    capas: {
      titulo: 'Dos tipos de afirmación: física y criterio editorial',
      cuerpoHtml:
        'Todo lo que este sitio afirma pertenece a una de dos categorías, y siempre se declara cuál. <b>Capa física:</b> tiene fórmula, umbral, fuente del dato y nivel de confianza — es refutable, alguien puede discutir un umbral con argumentos. Es casi todo lo que ves (potencia, carga, puente de impedancias, modos de sala, reverberación). <b>Capa criterio editorial:</b> preferencias que este sitio declara desde su propio criterio, no una medición — hoy es el veredicto general (ver más abajo), que agrupa las severidades de arriba en tres estados con un criterio que este sitio declara (el peor eslabón de cada grupo, no un promedio). Otro sitio razonable agruparía distinto, y eso no lo haría "menos correcto": es una opinión declarada, no un dato. Las dos capas nunca se mezclan visualmente — cada tarjeta dice de cuál se trata.',
    },
    confianza: {
      titulo: 'Fuente y confianza de cada dato',
      cuerpoHtml:
        'Los fabricantes publican mal algunos datos — la impedancia de salida de streamers/DACs casi nunca está en la ficha, la sensibilidad de parlantes a veces se mide en condiciones optimistas. Por eso cada dato del catálogo lleva de dónde salió y una confianza (<b>alta/media/baja</b>): alta cuando viene de la ficha oficial o de una medición independiente que la confirma; media o baja cuando hay que inferirlo o sólo hay una fuente. <b>Un dato faltante nunca se muestra como si el equipo estuviera "bien"</b> — si falta el dato que una regla necesita, esa tarjeta se oculta del análisis principal y aparece declarada en "Sin datos suficientes", al final. Nunca se rellena un hueco con un "estándar de mercado" inventado: la dispersión real de specs entre equipos (por ejemplo, impedancia de salida de fuentes entre 10 Ω y 500 Ω) hace que cualquier valor único sea, en la práctica, un dato inventado.',
    },
    generico: {
      titulo: 'Perfiles genéricos (arquetipos): cuando el equipo real no está en el catálogo',
      cuerpoHtml:
        'Modificación agregada como <b>extra al criterio original</b> de arriba, no un reemplazo: cuando el equipo real de un usuario no está en el catálogo, elegir uno de estos 6 perfiles bajo la marca <b>Genérico (Arquetipo)</b> (3 parlantes, 3 amplificadores) permite seguir corriendo el análisis por aproximación física en vez de quedar sin evaluar. Justificación del cálculo: cada perfil declara directamente los datos que EPDR (carga) y la interacción de amortiguamiento necesitan — impedancia mínima, impedancia de pico y ángulo de fase en parlantes; factor de amortiguamiento en amplificadores — así que esas dos tarjetas calculan con la misma fórmula y el mismo umbral que usarían con un equipo real, nunca una fórmula distinta. Sensibilidad y potencia (campos que el motor exige siempre) se completan con un valor de referencia razonable para cada arquetipo, no medido: por eso todo dato sintético lleva <b>confianza baja</b> declarada, y nunca se muestra como si fuera una ficha de fabricante. No es lo mismo que "rellenar un hueco con un estándar de mercado" (la práctica que la tarjeta de arriba dice que este sitio evita): un perfil genérico es una categoría propia que el usuario elige a propósito por su nombre — nunca se sustituye en silencio dentro de los datos de un producto real.',
    },
    potencia: {
      titulo: 'Potencia frente a los picos de la sala',
      cuerpoHtml:
        'La pregunta que responde esta tarjeta: ¿el amplificador entrega el nivel de pico (SPL) que la sala pide, a la distancia real de escucha? Se calcula desde la sensibilidad del parlante (normalizada a 1 W/1 m cuando la ficha la cita a 2,83 V), la potencia del amplificador a la carga real (8 Ω o 4 Ω, según el parlante) y la distancia de cada parlante al punto de escucha. Los dos canales se suman como fuentes descorrelacionadas (+3 dB a igual distancia) y la ganancia de sala <b>no</b> se suma al nivel de banda ancha: aparece aparte, como información, bajo la frecuencia del modo axial de la dimensión mayor. Cuando la ficha no declara con qué convención se midió la sensibilidad y la impedancia es menor de 8 Ω, la tarjeta muestra un rango en vez de un solo número. Son supuestos declarados, no datos del equipo, y se verifican midiendo. El resultado es un <b>margen en dB</b> sobre el pico objetivo del nivel de escucha elegido (moderado/alto/referencia). La frase simple de la tarjeta reexpresa ese margen como <b>% de la capacidad del amplificador</b> que exige ese pico — más intuitivo que un número en dB: si el margen es de +6 dB, el amplificador está usando apenas una fracción de lo que tiene; si el margen es negativo, exigiría más del 100% de su capacidad, es decir, recortaría la señal (clipping) en los picos.',
    },
    carga: {
      titulo: 'La carga que ve el amplificador',
      cuerpoHtml:
        'La impedancia de un parlante no es un número fijo — baja en ciertas frecuencias, y esa caída (impedancia mínima) es la que realmente exige corriente al amplificador, no la impedancia nominal de la ficha. Esta tarjeta compara esa impedancia mínima contra lo que el amplificador puede sostener: si la carga es exigente (impedancia mínima baja), el resultado depende de si el amplificador tiene <b>reserva de corriente</b> (duplica su potencia al bajar a la mitad la impedancia, señal de una fuente de alimentación robusta) o simplemente <b>potencia bruta</b> de sobra. Además, cuando el catálogo tiene (o se puede asumir de forma conservadora) el <b>ángulo de fase</b> más exigente en graves, se calcula la EPDR (resistencia equivalente de disipación de pico): un parlante reactivo exige más corriente de la que su impedancia mínima sola sugiere, y la EPDR puede marcar un problema que la sola magnitud no muestra. Cuando el fabricante no publica la impedancia mínima del parlante, la tarjeta no se muestra en el análisis principal — aparece declarada en "Sin datos suficientes".',
    },
    amortiguamiento: {
      titulo: '¿La impedancia de salida del amplificador colorea el sonido?',
      cuerpoHtml:
        'La impedancia de salida del amplificador (derivada del factor de amortiguamiento publicado, Z_out = 8/DF) forma un <b>divisor de tensión</b> con la curva de impedancia del parlante: en el pico de resonancia de graves, donde la impedancia es más alta, ese divisor deja pasar relativamente más tensión que en el mínimo — una coloración tonal real y calculable, no una intuición. Esta tarjeta no penaliza un factor de amortiguamiento bajo en sí mismo (eso descartaría sin motivo electrónica valvular, que puede sonar perfectamente bien con el parlante correcto): lo que importa es la interacción con la curva de ESE parlante, expresada en decibeles de desviación entre el pico y el mínimo de impedancia. Necesita el factor de amortiguamiento del amplificador y la impedancia mínima del parlante — si el fabricante no publica el pico de impedancia (resonancia de graves), se asume un valor típico de referencia (25 Ω), declarado como tal en la tarjeta.',
    },
    ganancia: {
      titulo: 'Puente de impedancias y recorrido de volumen',
      cuerpoHtml:
        'Cuando eliges un streamer o un DAC, hay dos preguntas de "cadena de ganancia" que la fuente y el amplificador tienen que resolver entre sí. <b>Puente de impedancias:</b> la convención de la industria pide que la impedancia de entrada del amplificador sea al menos 10 veces la impedancia de salida de la fuente (ratioZ ≥ 10:1) — si no se cumple, se pierden graves y se satura el estéreo separación de canales. <b>Recorrido de volumen:</b> compara el voltaje de salida de la fuente contra lo que el amplificador necesita para llegar a máxima potencia — si la fuente entrega mucho más voltaje del necesario, el control de volumen del amplificador queda "corto", usable en un rango muy chico antes de llegar al tope. Streamer y DAC se evalúan cada uno por separado, en su propio par de tarjetas.',
    },
    modos: {
      titulo: 'Modos de sala (resonancias de graves)',
      cuerpoHtml:
        'Toda sala rectangular refuerza ciertas frecuencias graves según sus tres dimensiones — son los <b>modos axiales</b>, resonancias que aparecen porque el ancho, el largo y el alto de la sala "encajan" con ciertas longitudes de onda. La tarjeta marca "agrupados" cuando al menos un par de modos de ejes distintos cae a menos de 1% de diferencia entre sí (un solapamiento casi exacto, el peor caso, alcanza solo), o cuando hay dos o más pares a menos de 2% — ambos umbrales, por debajo de 150 Hz, declarados por este sitio, no una convención publicada. Un barrido de miles de salas mostró que un umbral único de 5% marcaba el 86% de ellas, un semáforo que casi nunca cambia; esta regla de dos condiciones marca un 37% mucho más informativo. Esta regla nunca da severidad "error" — es una predicción desde geometría de sala rígida, que se equivoca fácil y siempre se verifica midiendo o escuchando en el espacio real. La misma tarjeta muestra además los <b>modos tangenciales</b> (resonancias entre 2 ejes a la vez) y <b>oblicuos</b> (los 3 ejes a la vez) calculados con la misma geometría — pero a diferencia de los axiales, estos no tienen severidad propia: reflejan contra más superficies por ciclo (4 y 6, contra las 2 de un axial) y por eso suelen llevar menos energía, pero cuánta menos en una sala real es algo que este motor no mide, así que se muestran como dato calculado, nunca como un "warn" nuevo.',
    },
    filtroPeine: {
      titulo: 'Filtro peine por reflexión',
      cuerpoHtml:
        'Cada reflexión temprana (frontal —detrás del parlante—, lateral, trasera, techo y piso) llega al oído un poco después que el sonido directo, y esa diferencia de camino (Δ) hace que directo y reflejado se cancelen y refuercen en un patrón de "peine" en frecuencia: el primer nulo cae en c/(2Δ), el primer refuerzo en c/Δ. Esta tarjeta calcula las 10 combinaciones posibles (5 reflexiones × 2 canales) y avisa sólo cuando el primer nulo cae en la zona más audible para el timbre (200-2000 Hz, presencia/definición de voces e instrumentos) <b>y</b> la superficie que produce esa reflexión refleja más de lo que absorbe ahí — sin esa ponderación por absorción, la regla marcaría aviso en casi cualquier sala, porque siempre hay reflexiones. Igual que el resto del bloque de sala: geometría rígida, primer orden, se verifica escuchando y, si hace falta, tratando esa superficie.',
    },
    triangulo: {
      titulo: 'Triángulo de escucha',
      cuerpoHtml:
        'Dos preguntas sobre la FORMA del triángulo que forman los parlantes y el punto de escucha, más allá de la distancia. <b>Asimetría:</b> compara el camino de cada reflexión —y el directo— entre ambos canales; con los parlantes en posiciones distintas (o el asiento desbloqueado con el candado, ver la tarjeta del plano) puede que un lado quede más cerca que el otro, y esa diferencia de tiempo corre la imagen estéreo hacia el parlante más próximo. <b>Ángulo:</b> el que subtienden los dos parlantes visto desde la escucha, comparado contra dos referencias — la convención de triángulo equilátero estéreo (60°, no inventada por el sitio) y el propio criterio de este sitio (~45°, lo que da su disposición automática por diseño, declarado como tal en vez de forzado a coincidir con la convención) — un ángulo distinto de cualquiera de las dos no es un error (hay quien prefiere un escenario más angosto o más amplio a propósito), pero esta tarjeta lo declara cuando cae fuera de un rango razonable que contempla ambas referencias, para que sea una decisión consciente. Misma salvedad de siempre: geometría de sala rígida, se verifica escuchando.',
    },
    reverberacion: {
      titulo: 'Tiempo de reverberación estimado (RT60)',
      cuerpoHtml:
        'El RT60 es cuánto tarda el sonido en apagarse 60 dB después de que la fuente se corta — una sala con mucha reverberación suena "viva", con eco; una con muy poca suena "seca", apagada. Se calcula con la ecuación de Sabine a partir del volumen de la sala y la absorción de cada superficie (los 4 muros por separado, piso y techo), cada una con el material que elijas — hormigón y vidrio reflejan mucho, panel acústico y alfombra absorben mucho, y un muro declarado "vacío" (una abertura real) absorbe como una ventana abierta: nada de lo que llega ahí vuelve a la sala. Esta tarjeta ya <b>no da un veredicto</b> ok/con-reparos: con sólo las seis superficies desnudas, el modelo sobreestimaba la reverberación en prácticamente cualquier sala; sumando un mobiliario supuesto, el resultado se da vuelta por completo. En vez de elegir un punto intermedio arbitrario, se muestran los dos extremos — sala vacía y sala amoblada — como un rango declarado, ninguno de los dos una medición real. Sabine y Eyring asumen los dos un campo sonoro difuso (muchos rebotes, no uno o dos); en una sala muy absorbente o muy abierta esa condición deja de cumplirse mucho antes de que la absorción llegue al máximo matemático, así que por encima de ese punto la tarjeta directamente no muestra ningún número — seguir calculando ahí produciría una cifra que ya no describe la sala, no una estimación conservadora. Del análisis completo, el RT60 es lo único que se puede verificar uno mismo con una app de teléfono en pocos minutos.',
    },
    plano: {
      titulo: 'Vista isométrica y reflexiones tempranas',
      cuerpoHtml:
        'El diagrama dibuja la sala a escala, con la disposición de referencia de los parlantes (triángulo simétrico) y el <b>punto dulce</b> — el vértice de ese triángulo, la posición de escucha que ese cálculo asume. Cada punto marcado sobre una pared, el techo o el piso es una <b>primera reflexión</b>: el camino que recorre el sonido desde el parlante, rebotando en esa superficie, hasta llegar al punto dulce — calculado con el método de imagen especular (el mismo que usan los estudios de acústica para ubicar puntos de tratamiento). Cada reflexión muestra su distancia total en metros. Un muro declarado "vacío" no dibuja su reflexión, porque no hay pared de la que rebotar. El botón "Vista" cambia el ángulo de cámara (isométrica/frontal/lateral/superior) sin recalcular nada — es la misma geometría, mirada desde otro lado.',
    },
    veredicto: {
      titulo: 'El veredicto y los tres estados',
      cuerpoHtml:
        'El titular del resultado (Potencia / Acople eléctrico / Sala) resume las tarjetas físicas de abajo sin promediarlas: cada uno de los tres estados toma la <b>peor</b> severidad entre los componentes que agrupa — Potencia es directa; Acople eléctrico es el peor entre carga, y puente de impedancias + recorrido de volumen de streamer y/o DAC; Sala es el peor entre modos y reverberación. Promediar disolvería un problema real entre varias cosas que están bien (un amplificador que se queda corto en los picos podría promediar "aceptable" junto a una carga fácil); el peor eslabón es más honesto. Un componente sin dato suficiente no cuenta como reparo — si un estado entero queda sin ningún componente evaluable, se declara "sin datos suficientes" en gris, nunca en amarillo o rojo. El titular general es el peor de los tres estados; sigue siendo <b>capa criterio-editorial</b> (cómo se agrupa y se prioriza es una decisión de este sitio), apoyada en severidades que sí son física.',
    },
  },

  config: {
    hs: 'Configurar',
    volver: '← Volver',
    parlantes: 'Parlantes',
    amplificador: 'Amplificador',
    streamer: 'Streamer',
    dac: 'DAC',
    requerido: 'requerido',
    opcionalFuente: 'opcional',
    verFicha: 'Distribuidor próximamente',
    verDescripcion: 'Ver descripción',
    notaGenerico:
      'Perfil genérico (arquetipo): una aproximación física de referencia, no un producto real ni una medición. Conviene elegirlo sólo cuando el equipo real no aparece en el catálogo.',
    // Buscador de equipos (marca+modelo → Fuse.js local sobre el catálogo
    // curado; si no hay coincidencia, búsqueda web con /api/buscar-equipo
    // o ficha manual — ver apps/web/src/main.ts y packages/buscador).
    notaNoCurado:
      'Hallado por búsqueda automática o ingresado a mano — no forma parte del catálogo curado del sitio: nadie lo revisó, y los datos pueden tener errores.',
    // Un solo buscador (datos/busquedaEquipos.ts): marca y modelo en un solo
    // campo y una sola lista; si el catálogo no tiene lo tipeado, la búsqueda
    // en internet sigue sola al dejar de escribir y lo hallado se suma a la
    // misma lista. Ningún texto separa «catálogo» de «web» como dos lugares.
    buscarPlaceholder: 'Marca y modelo',
    buscarEstadoBuscando: 'Buscando tu equipo…',
    buscarEstadoOffline: 'Sin conexión (archivo local): la búsqueda automática no está disponible.',
    // Sin promesa de «ingresar los datos a mano»: un parlante o un amplificador
    // nunca piden números a mano (vista/resultadosBusqueda.ts).
    buscarEstadoNoDisponible: 'La búsqueda en internet no está disponible en esta versión del sitio.',
    buscarEstadoRegionRestringida: 'La búsqueda automática no está disponible en tu región.',
    buscarEstadoCupoAgotado: 'Se alcanzó el límite de búsquedas de hoy — vuelve mañana.',
    buscarEstadoSinResultado: 'No se encontró información confiable para ese equipo.',
    buscarEstadoError: 'Ocurrió un error al buscar.',
    buscarNoEstaEnLaLista: 'Mi equipo no está en la lista',
    // Marca de una fila hallada en internet, dentro de la misma lista: su
    // ficha dice de dónde salió y que nadie la revisó (confianza baja).
    buscarOrigenWeb: 'Hallado en internet · sin revisar',
    // Sin campos numéricos para parlante/amplificador a propósito: la
    // sensibilidad, la impedancia y la potencia las entrega el buscador
    // (catálogo o web), nunca el usuario a mano.
    buscarSinResultadoIntro: 'No se pudieron obtener las especificaciones de este equipo de forma automática. Puedes avisarle al sitio para que lo agregue al catálogo, o volver a intentar con otro nombre.',
    // La sala 3D no tiene el botón «Avisar al sitio»: este texto no lo promete
    // ni repite la línea de estado (que ya dice qué pasó); dice qué hacer.
    buscarSinResultadoSinAvisar: 'Sin la ficha de este equipo no se puede calcular el resultado. Prueba con otro nombre: la marca y el modelo completos, como los escribe el fabricante.',
    buscarManualIntroFuente: 'Un streamer o DAC no necesita ningún dato numérico obligatorio — puedes usarlo así, sin voltaje ni impedancia de salida.',
    buscarManualUsarSinDatos: 'Usar sin datos de salida',
    buscarSolicitarAlta: 'Avisar al sitio sobre este equipo',
    ancho: 'Ancho (frente)',
    largo: 'Largo (fondo)',
    alto: 'Alto',
    muroFrontal: 'Muro frontal',
    muroPosterior: 'Muro posterior',
    muroIzquierdo: 'Muro izquierdo',
    muroDerecho: 'Muro derecho',
    piso: 'Material del piso',
    techo: 'Material del cielo',
    materiales: {
      hormigon: 'Hormigón',
      vidrio: 'Vidrio / ventanal',
      madera: 'Madera',
      yesoCarton: 'Placa yeso cartón',
      panelAcustico: 'Panel acústico',
      vacio: 'Vacío (abertura)',
      maderaLaminado: 'Madera laminado',
      porcelanato: 'Porcelanato',
      alfombra: 'Alfombra',
    },
    nivelEscucha: 'Nivel de escucha',
    nivelModerado: 'Moderado',
    nivelAlto: 'Alto',
    nivelReferencia: 'Referencia',
    // Badge mono debajo de cada botón de nivel: el pico objetivo real que
    // PICO_OBJETIVO_DB (potencia.ts) usa para ese nivel — nunca un valor
    // aparte a mantener sincronizado a mano, main.ts lo calcula en vivo.
    nivelPico: (p: { db: string }): string => `${p.db} dB pico`,
    genero: 'Género musical',
    generoRockPop: 'Rock/Pop',
    generoJazzVocal: 'Jazz/Vocal',
    generoClasica: 'Clásica',
    // Badge mono debajo de cada botón de género: el crest factor real de
    // CREST_FACTOR_DB (genero.ts) para ese género.
    generoCresta: (p: { db: string }): string => `≈${p.db} dB`,
    distanciaResultante: 'Distancia de escucha resultante',
    volumenPrefix: 'volumen',
    proximamente: 'Próximamente',
    subwoofer: 'Subwoofer',
    cables: 'Cables',
    analizar: 'Analizar',
    // Configurar en 3 pasos (estructura de la propuesta de Codex, adaptada a la
    // pantalla real). Los titulares van en minúscula: la mayúscula la pone el CSS.
    pcEyebrow: 'Configuración / tu sistema',
    pcLead: 'Da forma a tu escucha.',
    pcLeadNote: 'Tres pasos para relacionar tus equipos, tu espacio y tus preferencias. El análisis se calcula en tu navegador.',
    pcPasosAria: 'Pasos de la configuración',
    pcPaso1: 'Equipos',
    pcPaso2: 'Sala y escucha',
    pcPaso3: 'Revisión',
    pcOpcionales: 'Agrega Streamer y DAC · opcional',
    pcCadenaEyebrow: 'Tu cadena de escucha',
    pcCadenaTitulo: 'Mi sistema de escucha',
    pcSinSeleccionar: 'Por seleccionar',
    pcFilaSala: 'Sala',
    pcFilaEscucha: 'Escucha',
    pcCadenaNota: 'Los datos de cada equipo traen su fuente y su nivel de confianza.',
    pcRevisionTitulo: 'Antes de comenzar.',
    pcRevisionNota:
      'Puedes volver a cualquier paso sin perder tu selección. El análisis se calcula en tu navegador; cada dato conserva su fuente y su nivel de confianza.',
    pcCargarEjemplo: 'Cargar ejemplo',
    pcSeleccionarEquipo: 'Seleccionar equipo +',
    pcCambiarEquipo: 'Cambiar equipo ↗',
    pcQuitar: 'Quitar',
    pcSlotVacio: 'Encuentra un perfil para tu sistema.',
    // Rótulo de los diálogos de equipo: el buscador es uno solo (catálogo e
    // internet en la misma lista), así que no dice «Catálogo».
    pcDialogoEyebrow: 'Tu sistema',
    pcDialogoSpk: 'Selecciona parlantes',
    pcDialogoAmp: 'Selecciona amplificador',
    pcDialogoStreamer: 'Selecciona streamer',
    pcDialogoDac: 'Selecciona DAC',
    pcCerrar: 'Cerrar',
    pcOpcionalesNota:
      'Se incluyen en el análisis y en el documento: cada uno evalúa su propio puente de impedancias y recorrido de volumen contra el amplificador.',
    pcContador: (p: { hechos: string; total: string }): string => `${p.hechos} de ${p.total} equipos seleccionados`,
    pcDefinirSala: 'Definir mi sala',
    pcSalaTitulo: 'El espacio también es parte del sistema.',
    pcAnchoEtiqueta: 'Ancho / metros',
    pcLargoEtiqueta: 'Largo / metros',
    pcAltoEtiqueta: 'Alto / metros',
    pcDimError: (p: { anchoMin: string; anchoMax: string; largoMin: string; largoMax: string; altoMin: string; altoMax: string }): string =>
      `Revisa las dimensiones: ancho de ${p.anchoMin} a ${p.anchoMax} m, largo de ${p.largoMin} a ${p.largoMax} m y alto de ${p.altoMin} a ${p.altoMax} m.`,
    pcFranjaVolumen: 'Volumen',
    pcFranjaModo: 'Primer modo / eje mayor',
    pcFranjaRt60: 'RT60 estimado',
    pcMateriales: 'Materiales del recinto',
    pcNivelEditorial: 'Nivel de escucha · criterio editorial',
    pcRevisarSistema: 'Revisar sistema',
    pcVolverEquipos: '← Equipos',
    pcVolverSala: '← Sala y escucha',
    pcExplorarResultado: 'Explorar resultado',
    pcComoLeer: 'Cómo leer los datos',
  },

  resultado: {
    hs: 'Resultado',
    volver: '← Cambiar sistema',
    guardarBoton: 'Guardar',
    guardarPopupTitulo: 'Debe iniciar sesión',
    guardarPopupCuerpo: 'Pronto disponible. Esta función permitirá guardar tus análisis, compararlos entre sí y descargarlos como archivos PDF.',
    cadena: 'La cadena',
    itemParlantes: 'Parlantes',
    itemAmplificador: 'Amplificador',
    itemStreamer: 'Streamer',
    itemDac: 'DAC',
    sala: 'Sala',
    anchoLargo: 'Ancho × largo',
    alto: 'Alto',
    distanciaEscucha: 'Distancia escucha',
    nivel: 'Nivel',
    picoObjetivo: 'Pico objetivo',
    evaluacion: 'Evaluación',
    capaFisica: 'Capa física',
    capaCriterioEditorial: 'Criterio editorial, no física',
    geometria: 'Geometría',
    disposicionReferencia: 'Disposición de referencia',
    verDetalle: 'Ver detalle técnico',
    recomendacionesTitulo: 'Qué conviene hacer',
    evidenciaTitulo: 'Ver evidencia técnica completa',
    fichaTitulo: 'La cadena y los datos de sala',
    fichaSubtitulo: 'Supuestos, fuentes y nivel de confianza · guardar e informe',
    // Banda de resumen, cifras y pestañas de Resultado (Fase 3, estructura de
    // la maqueta de Codex). Todo texto de UI; las cifras las calcula el motor.
    pcEyebrow: 'Resultado / tu análisis',
    pcTitulo: 'Tu sistema. En perspectiva.',
    pcEditar: 'Editar configuración',
    pcGuardar: 'Guardar sistema',
    pcSumAria: 'Resumen del sistema analizado',
    pcSumCadena: 'Cadena',
    pcSumEspacio: 'Espacio',
    pcSumEscucha: 'Escucha',
    pcSumConfianza: 'Confianza más baja',
    pcConfianza: { alta: 'Alta', media: 'Media', baja: 'Baja' },
    pcMetricasAria: 'Cifras principales del análisis',
    pcMetricaNivelEtiqueta: 'Nivel máximo disponible',
    pcMetricaNivelTexto: (p: { distancia: string }): string =>
      `Pico de los dos parlantes a ${p.distancia} m, con la potencia declarada del amplificador.`,
    pcMetricaMargenEtiqueta: 'Margen sobre el pico',
    pcMetricaMargenTexto: (p: { pico: string }): string =>
      `Respecto al pico de ${p.pico} dB que pide el nivel de escucha elegido.`,
    pcMetricaModoEtiqueta: 'Primer modo axial',
    pcMetricaModoTexto: 'De la dimensión mayor, en una sala rectangular rígida. Se verifica midiendo.',
    pcRango: (p: { min: string; max: string }): string =>
      `Rango de ${p.min} a ${p.max} dB: la sensibilidad citada no declara su convención de medición.`,
    pcTabsAria: 'Detalle del análisis',
    pcTabLectura: 'Lectura general',
    pcTabFisica: 'Física y fórmulas',
    pcTabDatos: 'Datos y fuentes',
    pcFisicaIntro: 'Cada regla con su fórmula, su umbral y su fuente. Ábrela para ver el cálculo completo.',
    pcDatosTitulo: 'Todo dato tiene un origen.',
    pcDatosNota:
      'Cada número que entra al cálculo muestra de dónde viene y qué confianza tiene. «Sin cita propia» significa que el catálogo lo respalda con las referencias del equipo, sin un nivel de confianza por campo.',
    pcExplorarSala: 'Explorar mi sala',
    pcAbrirDocumento: 'Abrir documento ↗',
    pcModificadoAviso:
      'Estás viendo el análisis modificado: los parlantes o el punto de escucha están en otra posición que la disposición de referencia.',
    pcVerOriginal: 'Ver el original',
    pcLecturaEtiqueta: 'Lectura del sistema',
    pcModosEtiqueta: 'Tu sala en frecuencia',
    pcModosTitulo: 'Resonancias que conviene conocer.',
    pcModosCaption:
      'Frecuencias axiales teóricas de una sala rectangular rígida: los tres primeros modos de cada eje, entre 20 y 200 Hz. La altura de las marcas no representa amplitud sonora.',
    pcModosAria: 'Frecuencias de los primeros modos axiales por ancho, largo y alto',
    pcModosCoinciden: 'Frecuencias que coinciden',
    pcVerSala: 'Ver la disposición de sala ↗',
    pcFisicaTitulo: 'Los números, con contexto.',
    pcSalaEyebrow: 'Disposición / modelo geométrico',
    pcSalaTitulo: 'El espacio también suena.',
    pcSalaLead:
      'Explora posiciones y distancia de escucha. El dibujo ayuda a visualizar la geometría; no sustituye una simulación acústica ni una medición en tu sala.',
    pcVolverResultado: '← Resultado',
    pcVolverResultadoEnlace: 'Volver al resultado ↗',
    pcVerDocumento: 'Ver documento',
    datos: {
      colDato: 'Dato',
      colValor: 'Valor',
      colOrigen: 'Origen',
      colEstado: 'Estado',
      grupoSala: 'Sala y escucha',
      sensibilidad: 'Sensibilidad',
      impedancia: 'Impedancia nominal / mínima',
      impedanciaExtra: 'Impedancia de pico / fase en graves',
      potencia8: 'Potencia a 8 Ω',
      potencia4: 'Potencia a 4 Ω',
      cargaMinima: 'Carga mínima soportada',
      factorAmortiguamiento: 'Factor de amortiguamiento',
      salida: 'Salida analógica / impedancia de salida',
      dimensiones: 'Dimensiones',
      materiales: 'Materiales de las superficies',
      picoObjetivo: 'Objetivo de pico',
      noPublicado: 'No publicado',
      convencion2v83: '2,83 V / 1 m',
      convencion1w: '1 W / 1 m',
      convencionSinDeclarar: 'convención sin declarar',
      referenciasEquipo: 'Referencias del equipo',
      sinReferencias: '—',
      estadoAlta: 'Confianza alta',
      estadoMedia: 'Confianza media',
      estadoBaja: 'Confianza baja',
      estadoSinCita: 'Sin cita propia',
      estadoSinDato: 'Sin dato',
      origenUsuario: 'Configuración del usuario',
      estadoSinMedicion: 'Sin medición independiente',
      valorMateriales: 'Según los materiales elegidos',
      origenMateriales: 'Coeficientes típicos de la literatura de acústica arquitectónica (criterio del sitio)',
      estadoEstimacion: 'Estimación, no medición',
      origenNivel: (p: { nivel: string }): string => `Nivel de escucha elegido: ${p.nivel}`,
      estadoCriterio: 'Criterio editorial',
    },
    notaSinDatos: (p: { items: string }): string =>
      `<b>Datos que el fabricante no publica:</b> ${p.items}. No es un problema de tu sistema — es información que el catálogo todavía no tiene.`,
    plano: {
      titulo: 'Vista isométrica, escucha y reflexiones',
      texto:
        'Disposición simétrica calculada desde las medidas de la sala, en un cubo de alambre a escala. El punto dulce es el vértice del triángulo con los parlantes; cada punto marcado sobre una superficie es una primera reflexión (lateral, trasera, techo o piso), con la distancia total del camino parlante→superficie→escucha. Un muro declarado "vacío" no dibuja su reflexión — el sonido no vuelve, se escapa.',
      leyendaTriangulo: 'triángulo de escucha',
      leyendaReflexion: 'reflexión (con distancia)',
      leyendaParlante: 'parlante / escucha',
      muroFrontalCorto: 'FRONTAL',
      muroPosteriorCorto: 'POSTERIOR',
      muroIzquierdoCorto: 'IZQUIERDO',
      muroDerechoCorto: 'DERECHO',
      aberturaSufijo: ' (abierto)',
      puntoDulce: 'punto dulce',
      fuente:
        'Predicción desde geometría de sala rígida y rectangular, método de imagen especular. Las reflexiones de techo y piso asumen parlante y oído a la misma altura (1,0 m, criterio del sitio) — no una medición de tu instalación real. Se afina escuchando y midiendo en el espacio real; no reemplaza esa verificación.',
      vista: 'Vista',
      vistaIsometrica: 'Isométrica',
      vistaFrontal: 'Frontal',
      vistaLateral: 'Lateral',
      vistaSuperior: 'Superior',
      pestanaOriginal: 'Análisis original',
      pestanaModificado: 'Modificado',
      moverEn3dBoton: 'Mover en 3D',
      candadoAria: 'Candado del punto de escucha',
      candadoCerrado: 'Candado cerrado',
      candadoAbierto: 'Candado abierto',
      candadoComparadorAviso:
        'Análisis original y Modificado usan un método distinto para el punto de escucha (candado cerrado/abierto) — una diferencia entre ambos puede deberse a eso, no sólo a la posición.',
      referenciaSimetrica: 'posición simétrica de referencia',
      verLasDiez: 'Ver las diez',
      verEnArBoton: 'Ver en AR',
      ubicacionTitulo: 'Ubicación de referencia de los parlantes',
      ubicacion: (p: { frontalIzq: string; lateralIzq: string; frontalDer: string; lateralDer: string; separacion: string }): string =>
        `Parlante izquierdo: <b>${p.frontalIzq} m</b> de la pared frontal, <b>${p.lateralIzq} m</b> de su pared lateral. Parlante derecho: <b>${p.frontalDer} m</b> de la pared frontal, <b>${p.lateralDer} m</b> de su pared lateral. Separación entre ambos: <b>${p.separacion} m</b>. Es la disposición de referencia que usa el resto del análisis (potencia, modos, reflexiones) — se afina moviendo los parlantes y escuchando en el espacio real.`,
    },
    footer: {
      html:
        '<b>Análisis basado en física publicada.</b> Cada dato lleva su fuente y su nivel de confianza. ' +
        'El cálculo de potencia suma los dos parlantes como fuentes descorrelacionadas (+3&nbsp;dB a igual ' +
        'distancia) y no suma ganancia de sala al nivel de banda ancha; se verifica midiendo. No se emiten juicios de timbre, escena ni sinergia sonora: eso no se calcula.<br>' +
        'Si se agrega una fuente digital (streamer o DAC), el puente de impedancias usa la convención de 10:1 ' +
        'de la industria; el umbral de recorrido de volumen (10×) es un criterio del sitio, pensado para ' +
        'verificarse escuchando.<br>' +
        'Base de datos inicial de equipos populares y bien medidos. Cuando la sensibilidad de fábrica se mide ' +
        'en media-espacio y sobreestima, se usa la medición anecoica independiente.',
    },
  },

  documento: {
    hs: 'Informe (vista previa)',
    pestana1: 'Análisis 1',
    pestana2: 'Análisis 2',
    comparar: 'Comparar',
    descargarPdf: 'Descargar PDF',
    titulo: 'Informe de análisis',
    pcEyebrow: 'Documento / resumen del análisis',
    pcTitulo: 'Una referencia para volver.',
    pcLateralEtiqueta: 'Exportar y comparar',
    pcLateralNota:
      'Guardar análisis, compararlos y descargarlos como PDF estará disponible con una cuenta. Mientras tanto, este informe muestra siempre el análisis vigente, con la fuente y la confianza de cada dato.',
    equipoTitulo: 'Equipo',
    planoTitulo: 'Plano, escucha y reflexiones (vista superior)',
    veredictoTitulo: 'Veredicto general',
    disclaimerHtml:
      'Vista previa interna de un informe exportable — reformatea los datos ya calculados de <b>Análisis 1</b>, ' +
      'sin generar un PDF real todavía. <b>Análisis 2</b>, <b>Comparar</b> y <b>Descargar PDF</b> quedan detrás ' +
      'del inicio de sesión, igual que «Guardar».',
  },

  ar: {
    titulo: 'The Hifi Match · AR',
    pasosTitulo: 'Cómo calibrar',
    paso1: 'Se apunta el teléfono al piso de la sala y se toca la esquina real donde se juntan la pared frontal y la pared izquierda.',
    paso2: 'Sin moverse de dentro de la sala, se toca la esquina real frontal-derecha (donde esa misma pared llega a la pared derecha) — la distancia entre los dos toques mide el ancho real de la sala.',
    paso3: 'Una vez anclado, un tercer toque OPCIONAL en la parte de arriba de esa misma esquina (donde la pared llega al techo) mide también la altura real.',
    avisoSoloAndroidChrome: 'Esta función sólo funciona en Chrome para Android, con soporte de ARCore. No está disponible en iPhone, en computadoras, ni en otros navegadores de Android.',
    botonEntrar: 'Entrar en AR',
    calibrandoPaso1: 'Apuntar al piso y tocar la esquina real frontal-izquierda de la sala.',
    calibrandoPaso2: 'Sin moverse de la sala, tocar la esquina real frontal-derecha, sobre el piso.',
    calibrandoAltura: 'Tocar la parte de arriba de esa misma esquina, donde la pared llega al techo.',
    anclado: 'Anclado. La geometría calculada queda fija en este punto — es posible recorrer la sala para verla desde otros ángulos.',
    medirAlturaBoton: 'Medir altura real',
    medicionAnchoHtml: (p: { ancho: string }): string => `Ancho medido en tu sala: <b>${p.ancho} m</b>.`,
    medicionAlturaHtml: (p: { alto: string }): string => `Alto medido en tu sala: <b>${p.alto} m</b>.`,
    medicionFueraDeRango: 'La medición no dio un valor creíble — se mantiene la medida ingresada en la web.',
    avisoAlturaSupuesta: 'La altura de parlante y oído se asume en 1,0 m (criterio del sitio) — no es una medición de la instalación real.',
    avisoWireframeAproximado:
      'La profundidad de la sala usa la medida ingresada en la web, no una medición real — si no coincide, el wireframe no calza exacto con la pared del fondo; no es un error de cálculo. El ancho (y el alto, si se mide) sí pueden ser reales — ver arriba.',
    reiniciarCalibracion: 'Volver a calibrar',
    noSoportadoTitulo: 'AR no disponible en este navegador',
    noSoportadoCuerpo:
      'Esta función usa WebXR con detección de superficies (hit-test), soportado hoy sólo por Chrome en Android con ARCore. No está disponible en iPhone/Safari, en computadoras de escritorio, ni en otros navegadores de Android.',
    // Pedido explícito del usuario: desde una computadora, en vez de sólo
    // declarar que no hay soporte, se ofrece un código QR real (con el
    // estado de la sala ya codificado en la URL, ver ar/estadoUrl.ts) para
    // continuar en un teléfono — mismo destino exacto que "Entrar en AR"
    // hubiera abierto en el propio dispositivo si tuviera soporte.
    arQrTitulo: 'Ver en tu teléfono',
    arQrCuerpo:
      'Esta computadora no tiene cámara con soporte de AR. Se puede escanear este código con un teléfono Android (Chrome, con ARCore) para abrir la misma simulación ahí, con la sala ya cargada.',
    estadoInvalido: 'No se pudieron leer los datos de la sala. Conviene volver al análisis e intentarlo de nuevo desde el botón «Ver en AR».',
    volverAlAnalisis: '← Volver al análisis',
    // Quick Look (iPhone): sin calibración ni medición real — Apple no
    // expone ninguna API que devuelva al sitio dónde/cómo el usuario
    // ancló el modelo, así que esta limitación se declara siempre, no
    // sólo una vez. Ver anclaje.ts (ANCLAJE_CANONICO) y escenaMalla.ts.
    quickLookAviso:
      'En iPhone, "Ver en AR" coloca un modelo de la sala calculada con las medidas ya ingresadas en la web — no mide la sala real como sí hace la versión de Android. La posición y la escala se ajustan con los gestos propios de AR Quick Look (arrastrar, pellizcar), sin calibración adicional de este sitio.',
    quickLookPreparando: 'Preparando el modelo…',
    quickLookError: 'No se pudo preparar el modelo para AR. Conviene volver al análisis e intentarlo de nuevo.',
  },

  // sala3d.html — página aparte (ADR-011, three.js no puede entrar al
  // grafo de main.ts): el configurador en 3D (sala3d/configurador.ts). El
  // sistema se arma dentro de la sala y el resultado del motor se ve en vivo.
  // «Mover en 3D» de la vista simple también abre aquí, con ese sistema
  // (ADR-021).
  sala3d: {
    titulo: 'The Hifi Match · Tu sala en 3D',
    marcaSub: 'Tu sala en 3D',
    vistaAria: 'Tu sala en 3D',
    panelAria: 'Arma tu sistema',
    seccionesAria: 'Partes del sistema',
    herramientasAria: 'Vista de la sala',
    // La vista se alcanza con Tab (sala3d-especificacion.md, «Accesibilidad»):
    // su nombre dice qué hacen las teclas y que todo está también en el panel.
    lienzoAria3d: 'Vista 3D de la sala. Con el foco aquí, las flechas giran la vista; con Mayús, la desplazan; + y − acercan o alejan. Todo lo que muestra está también en el panel.',
    lienzoAriaPlanta: 'Planta de la sala. Con el foco aquí, las flechas la desplazan; + y − acercan o alejan. Todo lo que muestra está también en el panel.',
    vistaSimple: 'Vista simple',
    otroIdioma: 'English',
    // Mis sistemas desde la sala 3D (ADR-019): el cuadro usa los textos de `sistemas`.
    botonGuardar: 'Guardar',
    misSistemas: 'Mis sistemas',
    cargando: 'Cargando tu sala…',
    sinWebgl: 'Este navegador no pudo abrir la vista 3D. Prueba con Chrome o Safari actualizados, o usa la vista simple.',
    // Sin fluidez (ADR-023): primero se apagan solas las sombras, sin aviso; si
    // sigue lenta, este aviso sobre la sala, con «Vista simple» al lado.
    fluidezAviso: 'La sala 3D va lenta en este equipo, aun con las sombras apagadas. La vista simple calcula lo mismo, con formularios.',
    fluidezSeguir: 'Seguir en 3D',
    botonLibre: 'Mover libre',
    botonEjemplo: 'Ejemplo',
    botonPlanta: 'Planta',
    botonVer3d: 'Ver 3D',
    botonCentrar: 'Centrar',
    seccionSala: 'Mi sala',
    // Sólo para lectores de pantalla: la marca ✓ de una sección completa.
    chipElegido: ' · elegido',
    // Equipos: un solo buscador por equipo (datos/busquedaEquipos.ts).
    fuente: 'Fuente',
    buscarPlaceholder: 'Escribe marca o modelo',
    cambiarPlaceholder: 'Cambiar por otro modelo',
    buscarAria: {
      spk: 'Buscar parlantes por marca o modelo',
      amp: 'Buscar amplificador por marca o modelo',
      dac: 'Buscar DAC por marca o modelo',
      streamer: 'Buscar streamer por marca o modelo',
    },
    notaOpcional: 'Es opcional: sin él, el resultado se calcula con el resto del sistema.',
    // Sólo para lectores de pantalla: cuántos equipos muestra la lista al escribir.
    resultadosEnLista: (p: { n: string }): string => (p.n === '1' ? '1 equipo en la lista' : `${p.n} equipos en la lista`),
    // Subwoofer: uno o dos, fuera del catálogo y sólo dibujados (el motor
    // todavía no calcula graves: yo/pendientes.md).
    seccionSub: 'Subwoofer',
    subCantidad: 'Cantidad',
    subCantidadOpciones: { ninguno: 'Ninguno', uno: 'Uno', dos: 'Dos iguales' },
    subTamano: 'Tamaño',
    subTamanoOpciones: { chico: 'Compacto', grande: 'Grande' },
    subUbicacion: 'Dónde van',
    subUbicacionOpciones: { lados: 'Uno a cada lado', opuestos: 'Esquinas opuestas' },
    notaSubUbicacion: 'Elegir dónde van vuelve a poner los dos subwoofers en ese lugar.',
    notaSub:
      'El subwoofer no tiene ficha: se dibuja, y en «Ver el sonido», con «Graves», se ve cómo reparte el grave en la sala. El resultado todavía no lo evalúa y el sitio no busca modelos de subwoofer. Para moverlo, usa «Mover libre» o la tabla de «Medidas».',
    // En cada amplificador, lo que calcula el motor con los parlantes
    // elegidos (potencia y acople eléctrico), nunca una afinidad de sonido.
    ampSinParlantes: 'Elige primero los parlantes: así cada amplificador muestra lo que calcula el motor con ellos.',
    ampPotencia: { ok: 'Potencia con margen', warn: 'Potencia justa', alert: 'Potencia insuficiente' },
    ampAcople: { ok: 'Acople correcto', warn: 'Acople con reparos', alert: 'Acople en conflicto' },
    ampAcopleSinDatos: 'Acople sin datos',
    // Mi sala
    frente: 'Frente',
    fondo: 'Fondo',
    alto: 'Alto',
    abiertaHacia: 'La sala está abierta hacia',
    abierta: { cerrada: 'Cerrada', atras: 'Atrás', izquierda: 'Izq.', derecha: 'Der.' },
    abiertaAria: { cerrada: 'Cerrada', atras: 'Abierta hacia atrás', izquierda: 'Abierta hacia la izquierda', derecha: 'Abierta hacia la derecha' },
    zonaAbierta: 'Zona abierta',
    zonaAbiertaNota: 'La zona abierta sólo se dibuja: el cálculo usa la sala de las medidas de arriba.',
    apoyo: 'Los parlantes van',
    apoyoOpciones: { atril: 'En atriles', mueble: 'Sobre el mueble' },
    // Un parlante de columna va en el piso: no se ofrecen atriles ni mueble.
    apoyoColumna: 'Son de columna: van en el piso, sin atril ni mueble.',
    // Sólo cuando la ficha no lo dice (equipos hallados en internet y unos
    // pocos del catálogo): la persona elige cómo dibujarlos.
    formaParlante: 'Tipo de parlante',
    formaParlanteOpciones: { atril: 'De estante', columna: 'De columna' },
    notaFormaParlante: 'Su ficha no dice si es de estante o de columna: elige cómo dibujarlo. Sólo cambia el dibujo.',
    asiento: 'Asiento',
    asientoOpciones: { sillon: 'Sillón', sofa: 'Sofá' },
    nivel: 'Volumen de escucha',
    notaMover:
      'Arrastra un parlante o el asiento: los parlantes se mueven en espejo y el asiento sobre el eje de la sala. Con «Mover libre» mueves cada objeto por separado, también el rack, la mesa y el subwoofer.',
    notaMoverLibre: 'Mover libre activo: cada objeto se mueve por separado.',
    notaGestos: 'La vista gira con un dedo y se desplaza con dos dedos, con el botón derecho o con Mayús.',
    // Secciones que el dueño adelantó al revisar la etapa 1 (2026-12-27).
    seccionMuros: 'Muros',
    seccionMedidas: 'Medidas',
    seccionSonido: 'Ver el sonido',
    seccionNumeros: 'Los números',
    botonMedidas: 'Medidas',
    // Mi sala: hacia dónde apuntan los parlantes. Sólo dibujo: el motor no
    // tiene datos de directividad (ficha `sala3d`).
    giro: 'Los parlantes apuntan',
    giroOpciones: { asiento: 'Al asiento', fijo: 'Ángulo fijo' },
    // Cabe en la columna de 62 px de los deslizadores; «hacia adentro» lo dice la nota.
    giroGrados: 'Giro',
    cruce: {
      enElAsiento: 'Los ejes de los parlantes se cruzan en el asiento.',
      delante: (p: { m: string }): string => `Los ejes de los parlantes se cruzan ${p.m} m delante del asiento.`,
      detras: (p: { m: string }): string => `Los ejes de los parlantes se cruzan ${p.m} m detrás del asiento.`,
      noSeCruzan: 'Los ejes de los parlantes no se cruzan: miran al frente o hacia afuera.',
    },
    notaGiro: 'Con «Ángulo fijo», el giro son los grados hacia adentro desde mirar al frente. Sólo cambia el dibujo: el sitio no tiene datos de cómo reparte el sonido cada parlante según el ángulo, así que el cálculo no cambia.',
    notaMateriales: 'El material de cada muro, del piso y del cielo se elige en «Muros».',
    botonUbicar: 'Ubicar todo por mí',
    notaUbicar: 'Devuelve los parlantes y el asiento a la ubicación que calcula el sitio, y el rack, la mesa y los subwoofers a su lugar inicial.',
    // Muros: el material entra al cálculo; lo que hay en el muro, no.
    superficie: 'Superficie',
    superficies: { izquierdo: 'Izquierdo', derecho: 'Derecho', frontal: 'Parlantes', posterior: 'Fondo', piso: 'Piso', techo: 'Cielo' },
    superficiesAria: { izquierdo: 'Muro izquierdo', derecho: 'Muro derecho', frontal: 'Muro de los parlantes', posterior: 'Muro del fondo', piso: 'Piso', techo: 'Cielo' },
    material: 'Material',
    notaMaterial: 'Sólo materiales con absorción publicada: el motor los usa en la reverberación y en los rebotes. Falta el ladrillo: todavía no hay una fuente para su absorción.',
    notaCeramica: 'El porcelanato vale también para cerámica: el motor los trata igual.',
    // Lo que cubre el muro entero (uno por muro) y lo que se agrega (varios, movibles).
    cubierta: 'Todo el muro',
    cubiertas: { liso: 'Liso', ventanalCompleto: 'Ventanal de muro a muro', ventanalConCortina: 'Ventanal con cortina', cortina: 'Cortina' },
    agregar: 'Agregar al muro',
    tiposElemento: { ventana: 'Ventana', puerta: 'Puerta', panel: 'Panel acústico', televisor: 'Televisor', cuadro: 'Cuadro', librero: 'Librero' },
    enEsteMuro: 'En este muro',
    tablaElementos: 'Lo que hay en este muro, con sus distancias en metros',
    columnaElemento: 'Elemento',
    columnaAltura: 'Altura',
    enElPiso: 'Piso',
    sinElementos: 'Todavía no hay nada colgado ni apoyado en este muro.',
    elegirElementoAria: (p: { objeto: string }): string => `Elegir: ${p.objeto}`,
    alturaAria: (p: { objeto: string }): string => `${p.objeto}: altura del centro sobre el piso, en metros`,
    quitar: 'Quitar',
    quitarAria: (p: { objeto: string }): string => `Quitar: ${p.objeto}`,
    noCabe: (p: { tipo: string }): string => `No hay lugar libre en este muro para: ${p.tipo}. Mueve o quita algo, o prueba en otro muro.`,
    notaElementos:
      'Medido al centro de cada elemento: desde el muro izquierdo (en los muros laterales, desde el de los parlantes) y desde el piso. Toca un elemento en la sala para elegirlo y arrástralo por su muro; con uno elegido, la tecla Supr (o Borrar) lo borra.',
    quitado: (p: { objeto: string }): string => `Se quitó: ${p.objeto}`,
    notaElemento: 'Lo que hay en el muro sólo se dibuja: no hay datos de absorción publicados para cada objeto, así que el cálculo usa el material del muro.',
    pideVidrio: (p: { material: string }): string => `Dibujaste un ventanal de muro a muro, pero el cálculo sigue usando «${p.material}».`,
    usarVidrio: 'Usar vidrio en el cálculo',
    pideAbertura: (p: { material: string }): string => `Este lado está abierto en el dibujo, pero el cálculo sigue usando un muro de «${p.material}».`,
    usarAbertura: 'Usar la abertura en el cálculo',
    muroAbierto: 'Este lado de la sala está abierto: no hay muro donde poner objetos.',
    materialEnTodos: 'Usar este material en los cuatro muros',
    notaTocarMuro: 'También puedes tocar un muro en la sala para elegirlo.',
    alfombra: 'Alfombra sobre el piso',
    alfombraOpciones: { si: 'Sí', no: 'No' },
    notaAlfombra: 'La alfombra sólo se dibuja: el cálculo usa el material del piso. Si la alfombra cubre todo el piso, elige «Alfombra» como material.',
    notaCielo: 'El cielo no se dibuja, para poder mirar la sala desde arriba, pero su material sí entra al cálculo.',
    // Medidas: cotas en la sala y la tabla editable (sala3d/medidas.ts).
    cotas: 'Cotas en la sala',
    cotasOpciones: { elegido: 'Sólo el elegido', todas: 'Todas' },
    medidasTabla: 'Distancia de cada objeto a los muros, en metros',
    medidasCabecera: 'Metros al muro',
    ejeCorto: { izq: 'Izq.', der: 'Der.', frente: 'Parlantes' },
    ejeLargo: { izq: 'al muro izquierdo', der: 'al muro derecho', frente: 'al muro de los parlantes' },
    objetoCorto: { parlanteIzq: 'Parlante izq.', parlanteDer: 'Parlante der.', asiento: 'Asiento', rack: 'Rack', mesa: 'Mesa', sub1: 'Subwoofer', sub2: 'Subwoofer 2' },
    objetoLargo: { parlanteIzq: 'Parlante izquierdo', parlanteDer: 'Parlante derecho', asiento: 'Asiento', rack: 'Rack', mesa: 'Mesa', sub1: 'Subwoofer', sub2: 'Subwoofer 2' },
    medidaAria: (p: { objeto: string; eje: string }): string => `${p.objeto}: distancia ${p.eje}, en metros`,
    elegirAria: (p: { objeto: string }): string => `Mostrar las cotas de: ${p.objeto}`,
    entreParlantes: 'Entre parlantes',
    asientoIzq: 'Asiento a parlante izquierdo',
    asientoDer: 'Asiento a parlante derecho',
    notaMedidas: 'Medido al centro de cada objeto. Escribe un valor y el objeto se mueve ahí.',
    notaMedidasNormal:
      'En modo normal, un parlante mueve también al otro, en espejo, y el asiento sólo va hacia adelante o hacia atrás. Para mover el rack, la mesa o un subwoofer, usa «Mover libre».',
    notaMedidasAbierta: 'Con la sala abierta, el lado abierto se mide hasta el borde de la zona abierta.',
    // Ver el sonido: los rebotes de la regla del motor (evaluarFiltroPeine).
    sonidoSuperficie: 'Rebote en',
    estadoReflexion: { fuerte: 'rebote fuerte', absorbida: 'rebote absorbido', fueraDeRango: 'rebote fuera de la zona de la voz' },
    reflexionCanal: { izq: 'Desde el parlante izquierdo', der: 'Desde el parlante derecho' },
    reflexionLugar: {
      desdeParlantes: (p: { m: string }): string => `rebota a ${p.m} m del muro de los parlantes`,
      desdeIzquierdo: (p: { m: string }): string => `rebota a ${p.m} m del muro izquierdo`,
    },
    reflexionDetalle: (p: { delta: string; nulo: string; absorbe: string }): string =>
      `camino ${p.delta} m más largo que el directo · primer nulo a ${p.nulo} Hz · la superficie absorbe cerca de ${p.absorbe} % ahí`,
    reflexionDegenerada: 'el parlante está casi sobre la superficie: no hay nulo que calcular',
    tratar: 'Tratar',
    tratarAria: {
      izquierdo: 'Poner panel acústico en el muro izquierdo',
      derecho: 'Poner panel acústico en el muro derecho',
      frontal: 'Poner panel acústico en el muro de los parlantes',
      posterior: 'Poner panel acústico en el muro del fondo',
      piso: 'Poner alfombra en todo el piso',
      techo: 'Poner panel acústico en el cielo',
    },
    notaTratar: 'Tratar cambia el material de toda la superficie: el motor conoce el material de cada superficie entera, no un panel puesto sólo en el punto de rebote.',
    noResuelvePiso:
      'Ni con alfombra en todo el piso se resuelve: en esa zona de frecuencias la alfombra casi no absorbe. En el cálculo, este rebote sólo cambia con la geometría: mover los parlantes o el asiento cambia la diferencia de camino.',
    noResuelve:
      'Ni con panel acústico en toda la superficie se resuelve en el cálculo. Este rebote sólo cambia con la geometría: mover los parlantes o el asiento cambia la diferencia de camino.',
    notaSonido: 'Modelo simple: una sala rectangular y el primer rebote en cada superficie. Sirve para orientarse; no reemplaza una medición.',
    notaLineas: (p: { min: string; max: string }): string =>
      `En la sala, cada línea va del parlante al punto de rebote y de ahí al asiento: ámbar, rebote fuerte; verde, absorbido; gris, el primer nulo cae fuera de la zona de la voz (${p.min} a ${p.max} Hz).`,
    // Ver el sonido: qué se muestra en la sala.
    verSonido: 'Mostrar en la sala',
    verReflexiones: 'Reflexiones',
    verGraves: 'Graves',
    verNada: 'Elige qué quieres ver en la sala: los rebotes o el reparto del grave.',
    // Ver el sonido: el mapa de graves (graves.ts del motor).
    gravesAsiento: {
      'asiento-refuerza-graves': 'Tu asiento refuerza el grave',
      'asiento-pierde-graves': 'Tu asiento pierde grave',
      'asiento-graves-parejo': 'Tu asiento recibe un grave parejo',
    },
    gravesAsientoDetalle: (p: { db: string }): string => `${p.db} dB respecto del promedio de la sala.`,
    gravesLeyenda: 'En el piso, naranja es más grave y azul, menos.',
    gravesMover: {
      parlantes: 'Mueve el sillón o los parlantes y mira cómo cambia.',
      subwoofer: 'Mueve el sillón o, con «Mover libre», el subwoofer, y mira cómo cambia.',
      subwoofers: 'Mueve el sillón o, con «Mover libre», los subwoofers, y mira cómo cambia.',
    },
    gravesOrigen: {
      parlantes: 'Calculado con el grave de los dos parlantes.',
      subwoofer: 'Calculado con el grave del subwoofer.',
      subwoofers: 'Calculado con el grave de los dos subwoofers.',
    },
    gravesVariacion: (p: { db: string; radio: string }): string =>
      `A ${p.radio} m a la redonda de tu asiento, el grave cambia en promedio ±${p.db} dB de un punto a otro, frecuencia por frecuencia.`,
    gravesSegundo: {
      'segundo-mucho-mas-parejo': { titulo: 'Dos dejan el grave bastante más parejo.', consejo: 'Buena señal para sumar el segundo.' },
      'segundo-algo-mas-parejo': { titulo: 'Dos lo dejan apenas más parejo.', consejo: 'Con uno ya funciona bien: el segundo no es urgente.' },
      'segundo-menos-parejo': { titulo: 'Aquí dos quedan menos parejos que uno.', consejo: 'Prueba moverlos o cambiar la disposición.' },
      'segundo-diferencia-pequena': { titulo: 'Aquí la diferencia es pequeña.', consejo: 'Prueba otra disposición antes de comprar el segundo.' },
    },
    gravesSegundoCifras: (p: { uno: string; dos: string }): string => `Variación alrededor de tu asiento: con uno, ±${p.uno} dB; con los dos, ±${p.dos} dB.`,
    gravesSinDatos: {
      'graves-muro-abierto': 'Con un muro abierto en el cálculo, el modelo de sala cerrada no aplica: no hay mapa de graves.',
      'graves-sin-rt60': 'Sin una reverberación estimada a 125 Hz no hay con qué amortiguar los modos: no hay mapa de graves.',
      'graves-sin-fuentes': 'Sin parlantes ni subwoofer no hay mapa de graves.',
    },
    gravesSalaAbierta: (p: { lado: string }): string =>
      `Tu sala está abierta hacia ${p.lado}: el cálculo la trata como cerrada, así que cerca de la abertura el grave real será distinto.`,
    gravesLadoAbierto: { atras: 'atrás', izquierda: 'la izquierda', derecha: 'la derecha' },
    notaGraves: (p: { min: string; max: string; rt60: string }): string =>
      `Cálculo, no medición: la suma de los modos de una sala rectangular de muros rígidos, de ${p.min} a ${p.max} Hz, amortiguados con la reverberación a 125 Hz de tus materiales (${p.rt60} s). Supone que lo que da el grave suena en fase y parejo, y el oído a media altura. Bajo 125 Hz las salas suelen amortiguar menos, así que los picos y valles reales pueden ser más marcados; las puertas abiertas, los muros livianos y los muebles grandes también lo cambian. Se confirma midiendo.`,
    fuenteGraves:
      'Modelo de modos: Welti y Devantier, J. Audio Eng. Soc. 54(5), 2006, ec. (1). Variación de un punto a otro: la de ese estudio, ec. (4), en la zona de escucha de 0,7 m de radio de ITU-R BS.1116-3 (§8.5.3.3).',
    criterioGraves: (p: { asiento: string; leve: string; claro: string }): string =>
      `±${p.asiento} dB para decir si el asiento gana o pierde grave, y ${p.leve} y ${p.claro} dB de diferencia para el segundo subwoofer.`,
    // Los números: sólo cifras que calcula el motor.
    cifraSpl: 'Nivel máximo en el asiento',
    cifraPico: 'Pico que pide el volumen elegido',
    cifraMargen: 'Margen sobre el pico',
    cifraDistancias: 'Distancia de cada parlante al asiento',
    cifraAngulo: 'Ángulo de escucha',
    cifraSeparacion: 'Separación entre parlantes',
    cifraMuroDetras: 'Parlantes al muro detrás de ellos',
    cifraAsientoMuro: 'Asiento al muro de atrás',
    cifraSinMuro: 'sin muro (abierto en el cálculo)',
    cifraSuperficie: 'Superficie del piso',
    cifraVolumen: 'Volumen de la sala',
    cifraReverb: 'Reverberación estimada',
    cifraModos: 'Primer modo de cada medida',
    izqDer: (p: { izq: string; der: string }): string => `izq. ${p.izq} m · der. ${p.der} m`,
    rangoS: (p: { min: string; max: string }): string => `${p.min} a ${p.max} s`,
    sinDatos: 'sin datos',
    modoEje: { largo: 'Fondo', ancho: 'Frente', alto: 'Alto' },
    modoValor: (p: { eje: string; hz: string }): string => `${p.eje} ${p.hz} Hz`,
    notaNumeros: 'Estimación en campo libre, con los dos parlantes sonando. No incluye el refuerzo de la sala: no es una medición.',
    notaReverb: 'La reverberación va de la sala amoblada a la sala vacía; ninguna de las dos es una medición.',
    detalleReglas: 'El detalle de cada regla',
    veredictoTitulo: 'Resultado general',
    numerosSinEquipos: 'El detalle de cada regla aparece al elegir parlantes y amplificador.',
    // La frase sobre la sala: el veredicto del motor (motor.veredicto) en
    // cuanto hay parlantes y amplificador; antes, lo que falta.
    fraseSinEquipos: 'Elige tus parlantes y tu amplificador',
    fraseSinEquiposSub: 'El resultado aparece aquí en cuanto estén los dos.',
    fraseFaltaAmp: 'Ahora elige el amplificador',
    fraseFaltaSpk: 'Ahora elige los parlantes',
    fraseFaltaSub: 'Sin parlantes y amplificador, el motor no tiene qué calcular.',
    /** Los grupos del veredicto dentro de la frase (la vista simple los nombra como sus tarjetas). */
    grupoFrase: { potencia: 'la potencia', acopleElectrico: 'el acople eléctrico', sala: 'la sala' },
    etiquetaAngulo: (p: { grados: string }): string => `${p.grados}°`,
    // «Mover en 3D» de la vista simple, cuando la sala 3D no puede abrir (ADR-021).
    noSoportadoTitulo: 'Vista 3D no disponible',
    noSoportadoCuerpo: 'Esta función necesita el sitio en línea — no funciona al abrir una copia descargada de la página directamente desde el disco.',
    noSoportadoSinWebgl: 'Este navegador no puede mostrar la sala en 3D. Prueba con Chrome o Safari actualizados.',
  },

  motor: {
    potencia: {
      titulo: 'Potencia frente a los picos de la sala',
      escalaInsuficiente: 'insuficiente',
      escalaEje: 'margen sobre el pico (dB)',
      escalaSobra: 'de sobra',
      verdicto: {
        'con-margen': 'Con margen',
        justo: 'Justo',
        insuficiente: 'Insuficiente',
      } satisfies Record<CodigoPotencia, string>,
      simple: {
        'con-margen': (p: { porcentaje: string }): string =>
          `Potencia superior a la necesaria: a este nivel, el amplificador usa sólo el ${p.porcentaje}% de su capacidad — queda margen de sobra para picos fuertes sin distorsión.`,
        justo: (p: { porcentaje: string }): string =>
          `Potencia ajustada: a este nivel, el amplificador ya usa cerca del ${p.porcentaje}% de su capacidad — los pasajes más dinámicos quedan al límite.`,
        insuficiente: (p: { porcentaje: string }): string =>
          `Potencia insuficiente: alcanzar este pico exigiría el ${p.porcentaje}% de la capacidad del amplificador, más de lo que tiene disponible — riesgo de recorte (clipping) en los picos.`,
      } satisfies Record<CodigoPotencia, (p: { porcentaje: string }) => string>,
      // Cuando el rango de sensibilidad (convención de medición desconocida,
      // impedancia <8 Ω) cruza un umbral de severidad, el % de capacidad
      // del pesimista solo no cuenta la historia completa — el veredicto
      // mismo es incierto por un dato de catálogo faltante. Reemplaza a
      // `simple` en ese caso puntual, no lo complementa.
      simpleRangoCruzaUmbral: (p: { codigoPesimista: string; codigoOptimista: string }): string =>
        `Según cómo esté medida la sensibilidad de este parlante, el resultado va de "${p.codigoPesimista}" a "${p.codigoOptimista}" — falta ese dato de catálogo para decidir cuál aplica.`,
      conMargen: (p: { amp: string; nivel: string; margenDb: string; distM: string }): string =>
        `El ${p.amp} entrega los picos a nivel <b>${p.nivel}</b> con <b>${p.margenDb} dB</b> de margen a ${p.distM} m. Alcanza con holgura.`,
      justoTexto: (p: { nivel: string; margenDb: string }): string =>
        `Llega a los picos a nivel <b>${p.nivel}</b>, pero con sólo <b>${p.margenDb} dB</b> de margen. En los transientes más fuertes queda al límite.`,
      insuficienteTexto: (p: { margenAbsDb: string; nivel: string; distM: string }): string =>
        `Faltan <b>${p.margenAbsDb} dB</b> para los picos a nivel <b>${p.nivel}</b> a ${p.distM} m. A ese volumen el amplificador recorta.`,
      calc: (p: { sens: string; distM: string; potenciaUsada: string; ohmUsados: string; splDb: string; nivel: string; picoDb: string; margenSigno: string }): string =>
        `SPL disponible = ${p.sens} − 20·log₁₀(${p.distM}) + 10·log₁₀(${p.potenciaUsada}) <span style="color:var(--faint)">(${p.ohmUsados} Ω)</span> + 3 <span style="color:var(--faint)">par</span> = <b>${p.splDb} dB</b><br>` +
        `objetivo en pico (${p.nivel}) = <b>${p.picoDb} dB</b><br>` +
        `margen = ${p.splDb} − ${p.picoDb} = <b>${p.margenSigno} dB</b>`,
      sensibilidadNormalizada: (p: { citada: string; efectiva: string }): string =>
        `Sensibilidad citada a 2,83V/1m (${p.citada} dB) normalizada a 1W/1m → <b>${p.efectiva} dB</b> — a esta impedancia no son la misma cifra (ver "confianza y convención" en la guía).`,
      // Sólo bajo 8 Ω la convención faltante mueve el número (2,83V y 1W
      // casi coinciden a 8 Ω): abajo de esa impedancia se muestra el rango
      // completo con magnitud y dirección; a 8 Ω o más, una nota liviana
      // que no degrada confianza — declarar la ambigüedad sin castigar un
      // dato que en la práctica no la tiene.
      sensibilidadRangoHtml: (p: { pesimista: string; optimista: string; margenOptimista: string }): string =>
        `La fuente citada no declara si la sensibilidad se midió a 2,83V o a 1W/1m — a esta impedancia sí cambia el resultado. Si es a 2,83V, la sensibilidad real es <b>${p.pesimista} dB</b> (el valor usado arriba, el caso conservador); si ya está a 1W/1m, es <b>${p.optimista} dB</b> y el margen sería <b>${p.margenOptimista} dB</b> en vez del de arriba.`,
      // Caso puntual dentro del rango de arriba: cuando los dos extremos
      // caen en códigos distintos, no es sólo "el margen cambia un poco" —
      // el veredicto mismo depende del dato que falta. Reemplaza a
      // sensibilidadRangoHtml en ese caso, no lo complementa.
      sensibilidadRangoCruzaUmbralHtml: (p: { pesimista: string; optimista: string; codigoPesimista: string; codigoOptimista: string }): string =>
        `La fuente citada no declara la convención de medición, y a esta impedancia eso cambia el veredicto, no sólo el margen: a 2,83V la sensibilidad real es <b>${p.pesimista} dB</b> ("${p.codigoPesimista}", el caso mostrado arriba); a 1W/1m ya sería <b>${p.optimista} dB</b> ("${p.codigoOptimista}"). Falta ese dato de catálogo para decidir cuál de los dos aplica.`,
      sensibilidadSinConvencionIrrelevanteHtml:
        'La fuente citada no declara si la sensibilidad se midió a 2,83V o a 1W/1m, pero a esta impedancia (8 Ω o más) las dos convenciones casi coinciden — no cambia el resultado.',
      potenciaCargaEstimadaHtml:
        'El amplificador no publica potencia a 4 Ω para este parlante — se usa la potencia a 8 Ω como aproximación de lo que realmente entrega a esta carga.',
      gananciaSalaInfo: (p: { gananciaDb: string; frecuenciaHz: string }): string =>
        `Bajo ≈${p.frecuenciaHz} Hz (el modo axial de la dimensión mayor de la sala) hay un refuerzo típico de sala pequeña de ~${p.gananciaDb} dB — no está incluido en el cálculo de arriba, que es de banda ancha.`,
      avisoRecMin: (p: { recomendadaW: string; entregadaW: string }): string =>
        `El fabricante recomienda desde ${p.recomendadaW} W para este parlante; el amplificador entrega ${p.entregadaW} W.`,
      fuente: (p: { sensFuente: string; sensNota: string; sensConf: string; potFuente: string; potConf: string; ohmUsados: string }): string =>
        `<b>Fuente sensibilidad:</b> ${p.sensFuente}${p.sensNota} <span class="conf">confianza ${p.sensConf}</span><br>` +
        `<b>Fuente potencia:</b> ${p.potFuente} (RMS, ${p.ohmUsados} Ω) <span class="conf">confianza ${p.potConf}</span>`,
      crestFactor: (p: { genero: string; crestFactorDb: string; nivelPromedio: string }): string =>
        `Con el crest factor típico de <b>${p.genero}</b> (~${p.crestFactorDb} dB pico-promedio), el pico de arriba implica escuchar en promedio alrededor de <b>${p.nivelPromedio} dB</b>. Es un valor típico del género, no de la grabación puntual que estés escuchando.`,
    },

    carga: {
      titulo: 'La carga que ve el amplificador',
      verdicto: {
        'sin-dato': 'Sin dato',
        'exige-corriente': 'Exige corriente',
        cubierto: 'Cubierto',
        'carga-benigna': 'Carga benigna',
        'epdr-critico': 'EPDR crítico',
        'epdr-ajustado': 'EPDR ajustado',
      } satisfies Record<CodigoCarga, string>,
      simple: {
        'sin-dato': 'No hay dato suficiente para evaluar esta carga.',
        'exige-corriente': 'Esta combinación pide más corriente de la que este amplificador reserva.',
        cubierto: 'El amplificador maneja bien esta carga.',
        'carga-benigna': 'Una carga fácil, sin riesgo para el amplificador.',
        'epdr-critico': 'El ángulo de fase de este parlante exige mucha más corriente de la que sugiere su impedancia mínima sola.',
        'epdr-ajustado': 'El ángulo de fase de este parlante exige algo más de corriente de la que sugiere su impedancia mínima sola.',
      } satisfies Record<CodigoCarga, string>,
      sinDatosTexto:
        'No hay una medición precisa de la impedancia mínima de este parlante. Las mediciones independientes no reportan caídas críticas, pero <b>sin el dato no se afirma que sea una carga fácil</b>.',
      sinDatosAviso: 'Un dato faltante no se cuenta como aprobado. <b>Pendiente:</b> curva de impedancia medida.',
      sinDatosFuente: (p: { nomZ: string }): string =>
        `<b>Fuente:</b> impedancia nominal ${p.nomZ} Ω (fábrica). Mínima: sin medición. <span class="conf">confianza baja</span>`,
      warnTexto: (p: { minZ: string }): string =>
        `La impedancia baja a <b>${p.minZ} Ω</b>, justo donde el bajo pide más corriente. Con un amplificador de potencia modesta puede sentirse el grave blando o sin control.`,
      warnAviso:
        'Conviene un amplificador que <b>doble su potencia al bajar de 8 a 4 Ω</b> (reserva ≥1,7×) o que entregue <b>60 W o más</b> en 8 Ω — señal de buena entrega de corriente.',
      duroPrefix: (p: { minZ: string }): string =>
        `La impedancia baja a <b>${p.minZ} Ω</b>, una carga exigente, pero este amplificador `,
      duroClauseConReserva: 'tiene reserva de corriente (casi dobla su potencia a 4 Ω) y la controla.',
      duroClauseConDatoP4: (p: { ratio: string }): string =>
        `aunque su reserva a 4 Ω (${p.ratio}×) no llega al umbral de 1,7×, entrega suficiente potencia (≥60 W en 8 Ω) como para controlarla.`,
      duroClauseSinDatoP4:
        'no hay dato de cuánto sube su potencia a 4 Ω, pero entrega suficiente potencia (≥60 W en 8 Ω) como para controlarla.',
      benignaTexto: 'La impedancia se mantiene alta; es una carga fácil para cualquier amplificador.',
      fuente: (p: { nomZ: string; minZ: string }): string =>
        `<b>Fuente:</b> impedancia nominal ${p.nomZ} Ω, mínima ${p.minZ} Ω (fábrica / medición). <span class="conf">confianza media</span>`,
      epdrTexto: (p: { epdr: string; theta: string }): string =>
        `Con un ángulo de fase de <b>${p.theta}°</b> en el punto más exigente, la resistencia equivalente de disipación de pico (EPDR) es <b>${p.epdr} Ω</b> — más baja que la impedancia mínima sola, porque un parlante reactivo exige más corriente de la que su magnitud sugiere.`,
      epdrCalc: (p: { minZ: string; theta: string; epdr: string }): string =>
        `EPDR = ${p.minZ} / (1 + |sen(${p.theta}°)|) = <b>${p.epdr} Ω</b>`,
      epdrSupuesto:
        'Ángulo de fase no publicado: se asume <b>-45°</b>, un supuesto conservador para impedancia nominal ≤4 Ω — criterio de este sitio, no una medición de este parlante.',
      epdrFuente:
        'Ángulo de fase citado por el fabricante o una medición independiente.',
    },

    amortiguamiento: {
      titulo: '¿La impedancia de salida del amplificador colorea el sonido?',
      nombreCorto: 'Amortiguamiento',
      verdicto: {
        'sin-dato': 'Sin dato',
        optimo: 'Óptimo',
        'con-reparos': 'Con reparos',
        critico: 'Crítico',
      } satisfies Record<CodigoAmortiguamiento, string>,
      simple: {
        'sin-dato': 'No hay dato suficiente para evaluar esta interacción.',
        optimo: 'La impedancia de salida del amplificador no altera la respuesta del parlante.',
        'con-reparos': 'La impedancia de salida del amplificador colorea un poco la respuesta del parlante en graves.',
        critico: 'La impedancia de salida del amplificador altera claramente la respuesta del parlante en graves.',
      } satisfies Record<CodigoAmortiguamiento, string>,
      sinDatosTexto:
        'Falta el factor de amortiguamiento del amplificador o la impedancia mínima del parlante. Sin ambos datos no se puede estimar esta interacción.',
      sinDatosAviso: 'Un dato faltante no se cuenta como aprobado. <b>Pendiente:</b> factor de amortiguamiento publicado.',
      /**
       * 4 franjas de TEXTO (no de severidad — ver TEXTO_TIER_*_MAX_DB en
       * amortiguamiento.ts) con 4 campos cada una: `titulo` (frase corta),
       * `explicacionFisica` (qué produce el desvío y por qué), `consecuenciaMedible`
       * (dónde/cuánto se desvía, en dB/Hz — nunca cómo "suena"), y
       * `accionSugerida` (qué hacer, si aplica). Deliberadamente sin
       * juicios de carácter tonal (cálido/musical/con cuerpo) ni
       * predicciones de sinergia por género — CLAUDE.md los prohíbe sin
       * excepción; y sin atribuir mecanismos que este cálculo no mide
       * (distorsión, excursión, comportamiento térmico): sólo describe la
       * desviación de nivel que la fórmula realmente calcula.
       */
      tiers: {
        optimo: {
          titulo: 'Sin alteración medible de la respuesta.',
          explicacionFisica: (p): string =>
            `La baja impedancia de salida del amplificador (Z_out ≈ ${p.zOut} Ω) mantiene la respuesta de frecuencia del parlante dentro de la variación medida, sin un realce identificable.`,
          consecuenciaMedible: (p): string =>
            `La curva de impedancia de este parlante (mínimo ${p.zMin} Ω, pico ${p.zMax} Ω) no produce una desviación de nivel detectable en ninguna banda.`,
          accionSugerida: (_p): string => 'Ninguna acción necesaria — combinación adecuada para escucha de referencia.',
        },
        moderado: {
          titulo: 'Realce de nivel moderado en la zona de resonancia.',
          explicacionFisica: (p): string =>
            `La interacción eléctrica produce un realce de +${p.deltaDb} dB concentrado cerca del pico de impedancia del parlante (${p.zMax} Ω), por la resistencia interna del amplificador (Z_out ≈ ${p.zOut} Ω).`,
          consecuenciaMedible: (_p): string =>
            'Es una desviación de nivel acotada a la banda de resonancia de graves, no un cambio en el resto de la respuesta.',
          accionSugerida: (_p): string =>
            'Un amplificador con mayor factor de amortiguamiento reduce este realce si se busca una respuesta más plana — se verifica escuchando y, si es posible, midiendo.',
        },
        severo: {
          titulo: 'Desviación de nivel amplia en la respuesta de frecuencia.',
          explicacionFisica: (p): string =>
            `La alta impedancia de salida del amplificador (Z_out ≈ ${p.zOut} Ω) interactúa con la variación entre los ${p.zMin} Ω mínimos y los ${p.zMax} Ω máximos del parlante, produciendo una desviación de +${p.deltaDb} dB respecto a la curva publicada.`,
          consecuenciaMedible: (_p): string =>
            'La desviación ya no se limita a un realce puntual: se extiende sobre un rango de frecuencias más amplio alrededor de la resonancia.',
          accionSugerida: (_p): string =>
            'Conviene un amplificador con mayor factor de amortiguamiento, o un parlante con una curva de impedancia más plana en graves.',
        },
        critico: {
          titulo: 'Desviación de nivel fuera del rango que este modelo considera manejable.',
          explicacionFisica: (p): string =>
            `La respuesta de frecuencia se desvía +${p.deltaDb} dB de la curva publicada — la interacción entre la impedancia de salida del amplificador y la del parlante domina la forma de la curva medida en esta zona.`,
          consecuenciaMedible: (_p): string =>
            'Es una desviación de nivel grande y localizada — este cálculo mide nivel, no distorsión, excursión ni comportamiento térmico.',
          accionSugerida: (_p): string =>
            'Combinación no recomendada tal como está — conviene otro amplificador (mayor factor de amortiguamiento) o otro parlante para esta electrónica.',
        },
      } satisfies Record<
        'optimo' | 'moderado' | 'severo' | 'critico',
        {
          titulo: string;
          explicacionFisica: (p: { zOut: string; zMin: string; zMax: string; deltaDb: string }) => string;
          consecuenciaMedible: (p: { zOut: string; zMin: string; zMax: string; deltaDb: string }) => string;
          accionSugerida: (p: { zOut: string; zMin: string; zMax: string; deltaDb: string }) => string;
        }
      >,
      calc: (p: { zOut: string; zMin: string; zMax: string; deltaDb: string }): string =>
        `Z_out = 8 / DF = <b>${p.zOut} Ω</b><br>ΔdB = 20·log₁₀( (${p.zMax}·(${p.zMin}+${p.zOut})) / (${p.zMin}·(${p.zMax}+${p.zOut})) ) = <b>${p.deltaDb} dB</b>`,
      zMaxSupuesto:
        'Impedancia de pico de graves no publicada: se asume <b>25 Ω</b>, un valor típico de referencia — criterio de este sitio, no una medición de este parlante.',
      fuente:
        '<b>Fórmula:</b> Z_out = 8/DF (el factor de amortiguamiento se publica referido a 8 Ω); ΔdB = 20·log₁₀(Zmax·(Zmin+Zout) / (Zmin·(Zmax+Zout))) — la diferencia de atenuación del divisor de tensión entre el pico y el mínimo de impedancia del parlante. No penaliza un factor de amortiguamiento bajo en sí (evita descartar electrónica valvular sin motivo): sólo cuenta la interacción real con la curva de impedancia de este parlante.',
    },

    puente: {
      tituloStreamer: '¿Conectan bien el streamer y el amplificador?',
      tituloDac: '¿Conectan bien el DAC y el amplificador?',
      subtitulo: 'Puente de impedancias',
      verdicto: {
        'sin-dato': 'Sin dato',
        'puente-correcto': 'Puente correcto',
        'puente-ajustado': 'Puente ajustado',
        'puente-insuficiente': 'Puente insuficiente',
      } satisfies Record<CodigoPuenteImpedancias, string>,
      simple: {
        'sin-dato': 'Falta dato para evaluar este empalme.',
        'puente-correcto': 'La señal pasa bien de la fuente al amplificador.',
        'puente-ajustado': 'El empalme funciona, pero con menos margen del ideal.',
        'puente-insuficiente': 'Se pierde señal entre la fuente y el amplificador.',
      } satisfies Record<CodigoPuenteImpedancias, string>,
      sinDatosTexto: (p: { fuente: string; amp: string }): string =>
        `Falta la impedancia de salida de <b>${p.fuente}</b> o la de entrada de <b>${p.amp}</b>. Sin ambos datos no se afirma que el puente sea correcto.`,
      sinDatosAviso:
        'Un dato faltante no se cuenta como aprobado. <b>Pendiente:</b> impedancia de salida de la fuente o de entrada del amplificador.',
      calc: (p: { amp: string; fuente: string; inZ: string; outZ: string; ratio: string }): string =>
        `ratioZ = Z entrada(${p.amp}) / Z salida(${p.fuente}) = ${p.inZ} / ${p.outZ} = <b>${p.ratio}×</b>`,
      okTexto: (p: { ratio: string; umbral: number }): string =>
        `La entrada del amplificador es <b>${p.ratio}×</b> la impedancia de salida de la fuente — sobre la convención de ${p.umbral}:1 para transferir la señal sin pérdida perceptible.`,
      warnTexto: (p: { ratio: string; umbral: number }): string =>
        `La entrada del amplificador es sólo <b>${p.ratio}×</b> la impedancia de salida de la fuente — bajo la convención de ${p.umbral}:1. Con cables largos o de alta capacitancia puede haber pérdida de nivel o de graves medible.`,
      warnAviso: 'Conviene una fuente con menor impedancia de salida, o cables de interconexión cortos y de baja capacitancia.',
      alertTexto: (p: { ratio: string }): string =>
        `La impedancia de entrada del amplificador es menor que la de salida de la fuente (<b>${p.ratio}×</b>) — la fuente no tiene margen para manejar esa entrada. Pérdida de nivel significativa.`,
      alertAviso:
        'Esta combinación no transfiere la señal correctamente. Conviene otra fuente o un preamplificador intermedio con baja impedancia de salida.',
      fuente: (p: { umbral: number; confianza: string }): string =>
        `<b>Convención:</b> puente de voltaje ≥${p.umbral}:1 (Rane «Sound System Interconnection»; Whitlock / Jensen Transformers) — no es un dato del equipo, es una convención de ingeniería de audio. <span class="conf">confianza ${p.confianza}</span>`,
    },

    recorrido: {
      tituloStreamer: '¿Vas a usar bien el dial de volumen con el streamer?',
      tituloDac: '¿Vas a usar bien el dial de volumen con el DAC?',
      subtitulo: 'Recorrido del volumen',
      verdicto: {
        'sin-dato': 'Sin dato',
        insuficiente: 'Insuficiente',
        'recorrido-sano': 'Recorrido de volumen sano',
        'recorrido-corto': 'Recorrido corto',
      } satisfies Record<CodigoRecorridoVolumen, string>,
      simple: {
        'sin-dato': 'Falta dato para evaluar el recorrido de volumen.',
        insuficiente: 'El volumen no va a alcanzar el nivel necesario.',
        'recorrido-sano': 'Vas a usar un rango cómodo del dial de volumen.',
        'recorrido-corto': 'Vas a mover el volumen en un rango muy chico del dial.',
      } satisfies Record<CodigoRecorridoVolumen, string>,
      sinDatosTexto: (p: { fuente: string; amp: string }): string =>
        `Falta el voltaje de salida de <b>${p.fuente}</b> o la sensibilidad de entrada de <b>${p.amp}</b>.`,
      sinDatosAviso:
        'Un dato faltante no se cuenta como aprobado. <b>Pendiente:</b> voltaje de salida de la fuente o sensibilidad de entrada del amplificador.',
      calc: (p: { fuente: string; amp: string; salidaV: string; sensV: string; margen: string }): string =>
        `margenV = salidaV(${p.fuente}) / sensEntrada(${p.amp}) = ${p.salidaV} / ${p.sensV} = <b>${p.margen}×</b>`,
      okTexto: (p: { margen: string }): string =>
        `La fuente entrega <b>${p.margen}×</b> la tensión que el amplificador necesita para su potencia nominal — recorrido de volumen sano.`,
      warnTexto: (p: { margen: string }): string =>
        `La fuente entrega <b>${p.margen}×</b> de sobra la tensión que necesita el amplificador — se usa sólo una fracción baja del recorrido del potenciómetro. El sistema funciona, con menos resolución de volumen en el rango de escucha habitual.`,
      alertTexto: (p: { margen: string }): string =>
        `La fuente entrega sólo <b>${p.margen}×</b> la tensión que el amplificador necesita para su potencia nominal — no alcanza. El margen que calculó la regla de potencia deja de ser válido con esta fuente conectada.`,
      alertAviso: 'Conviene una fuente con mayor tensión de salida, o revisar si hay una etapa de preamplificación intermedia.',
      fuente: (p: { umbral: number; confianza: string }): string =>
        `<b>Umbral de recorrido:</b> ${p.umbral}× — criterio del sitio, no una convención publicada; se verifica escuchando. <span class="conf">confianza ${p.confianza}</span>`,
    },

    modos: {
      titulo: 'Modos de sala (graves)',
      verdicto: {
        'modos-distribuidos': 'Bien distribuidos',
        'modos-agrupados': 'Modos agrupados',
      } satisfies Record<CodigoModos, string>,
      verdictoNulo: 'Nulo en el punto de escucha',
      verdictoAmbos: 'Modos agrupados y nulo en la escucha',
      verdictoAcoplamiento: 'Parlante en un nodo de presión',
      verdictoVarios: (p: { n: string }): string => `${p.n} problemas de modos a la vez`,
      simple: {
        'modos-distribuidos': 'Los graves de la sala están razonablemente parejos.',
        'modos-agrupados': 'Hay frecuencias graves que probablemente sonarán reforzadas.',
      } satisfies Record<CodigoModos, string>,
      simpleNulo: 'Tu posición de escucha cae en el hueco de graves de un modo en particular.',
      simpleAmbos: 'Hay graves reforzados en una frecuencia y, además, un hueco en otra — conviene revisar la posición de escucha.',
      simpleAcoplamiento: 'El parlante está ubicado donde apenas excita uno de los modos de graves de la sala.',
      simpleVarios: 'Hay más de un problema de graves a la vez en esta disposición — revisa el detalle técnico.',
      eje: { ancho: 'ancho', largo: 'largo', alto: 'alto' } satisfies Record<EjeSala, string>,
      textoOk: (p: { techo: string }): string =>
        `Las resonancias de graves de la sala están razonablemente distribuidas por debajo de ${p.techo} Hz — no se detectan coincidencias que refuercen una frecuencia en particular.`,
      textoWarn: (p: { n: string; techo: string }): string =>
        `${p.n} par(es) de modos caen dentro del umbral de agrupamiento por debajo de ${p.techo} Hz — señal de refuerzo de graves en esas frecuencias.`,
      parAgrupado: (p: { a: string; b: string; frecuenciaA: string; frecuenciaB: string }): string =>
        `${p.a} (${p.frecuenciaA} Hz) y ${p.b} (${p.frecuenciaB} Hz)`,
      fuente: (p: { techo: string; umbralExacto: string; umbral: string; minPares: string }): string =>
        `<b>Criterio:</b> modelo de sala rígida y rectangular, sólo modos axiales. "Agrupados" = al menos un par de modos de ejes distintos a menos de ${p.umbralExacto}% de diferencia entre sí, o ${p.minPares} o más pares a menos de ${p.umbral}% — un solapamiento casi exacto ya alcanza solo, hacen falta varios pares más flojos para lo mismo. Ambos umbrales (por debajo de ${p.techo} Hz) son criterio del sitio, no una convención publicada; se verifica midiendo/escuchando.`,
      fuenteNulo: (p: { ventana: string }): string =>
        `El nulo de escucha compara el punto de escucha calculado contra el centro exacto de la sala en profundidad (L/2, el nodo de presión del modo axial de largo de orden 1), con una ventana de ±${p.ventana}% de L — criterio del sitio, no una convención publicada.`,
      nuloEscucha: (p: { frecuencia: string }): string =>
        `<b>Punto de escucha cerca del nulo modal:</b> el punto dulce cae cerca del centro exacto de la sala en profundidad — la zona donde el primer modo axial de largo (${p.frecuencia} Hz) tiene su nulo de presión. Ese modo en particular puede sonar muy débil justo ahí; se verifica escuchando, y suele bastar con mover el punto de escucha o los parlantes unos centímetros.`,
      sugerenciaNulo:
        'Conviene mover el punto de escucha (o los parlantes) unos centímetros hacia adelante o atrás para salir del nulo — se verifica escuchando, el hueco de graves de ese modo debería notarse mucho menos apenas unos centímetros afuera del centro exacto.',
      sugerencia:
        'Conviene reposicionar los parlantes o el punto de escucha, o tratar acústicamente esas frecuencias — se verifica escuchando y midiendo en el espacio real. Un filtro paramétrico (EQ activo) centrado cerca de esas frecuencias también puede atenuar el refuerzo, pero ajustarlo bien exige medir la sala real: este modelo no tiene la amplitud ni la fase medidas como para proponer un Q o una atenuación en dB.',
      acoplamientoAlto: (p: { orden: string; frecuencia: string; productoPct: string }): string =>
        `<b>Parlante en un nodo de presión:</b> en la posición actual, el parlante excita sólo un ${p.productoPct}% del modo axial de largo orden ${p.orden} (${p.frecuencia} Hz) — la fuente está cerca de un punto donde ese modo casi no se genera, así que esa resonancia en particular puede sonar mucho más débil de lo esperado.`,
      sugerenciaAcoplamiento:
        'Conviene mover el parlante (adelante/atrás en la sala) unos centímetros para salir del nodo de presión de ese modo — se verifica escuchando: el refuerzo de esa frecuencia debería notarse más apenas se despega del punto exacto.',
      fuenteAcoplamiento: (p: { umbral: string }): string =>
        `<b>Acoplamiento modal:</b> misma forma cos(nπy/L) que el nulo de escucha, aplicada a la posición del parlante en vez de a la del oyente — un parlante en un nodo de presión de un modo casi no lo excita, sea cual sea la amplitud real de ese modo (que este modelo no mide). "Alto" cuando el producto parlante×escucha de algún orden (1-3) supera ${p.umbral}% — criterio del sitio.`,
      curvaOrden: (p: { orden: string; frecuencia: string }): string => `orden ${p.orden} (${p.frecuencia} Hz)`,
      curvasCaption:
        'Presión relativa a lo largo de cada eje afectado — sólo los agrupamientos de menor frecuencia (los más audibles y difíciles de tratar). Curvas 1D independientes por eje, no un mapa combinado de la sala.',
      // Modos tangenciales/oblicuos — geométricos, SIN severidad (ver
      // cabecera de modos.ts): nivel "calculado" de incertidumbre, nunca un
      // veredicto. intro3d/vacio3d llevan el mismo {techo} que ya usa
      // textoOk/textoWarn, para describir exactamente la misma región.
      intro3d: (p: { techo: string }): string =>
        `<b>Modos tangenciales y oblicuos (calculado, no es un veredicto):</b> además de los axiales de arriba, estas son las resonancias que involucran 2 ejes a la vez (tangenciales) o los 3 a la vez (oblicuos), hasta ${p.techo} Hz — misma geometría de sala rígida, calculada exactamente igual. Por convención general de acústica de salas, pierden más energía por ciclo que los axiales (reflejan contra más superficies: 2 los axiales, 4 los tangenciales, 6 los oblicuos), así que suelen sonar más débiles — pero cuánto más débiles en esta sala real es algo que este motor no mide, así que no les asigna una severidad propia ni intenta pronosticar cómo van a sonar.`,
      etiquetaTangenciales: 'Tangenciales (2 ejes a la vez)',
      etiquetaOblicuos: 'Oblicuos (los 3 ejes a la vez)',
      fila3dTangencial: (p: { ejes: string; ordenes: string; frecuencia: string }): string => `${p.ejes} (${p.ordenes}): ${p.frecuencia} Hz`,
      fila3dOblicuo: (p: { ordenes: string; frecuencia: string }): string => `ancho × largo × alto (${p.ordenes}): ${p.frecuencia} Hz`,
      vacio3d: (p: { techo: string }): string => `Ningún modo tangencial u oblicuo calculado por debajo de ${p.techo} Hz en esta sala.`,
      verTodos3d: 'Ver todos los modos 3D calculados',
    },

    filtroPeine: {
      titulo: 'Filtro peine por reflexión',
      verdictoOk: 'Sin nulos en zona audible',
      verdictoWarn: 'Nulo de peine en zona audible',
      // Asiento y muro de atrás (`evaluarAsientoMuroTrasero`; 0,8 m es criterio
      // del sitio para una sala de casa, ADR-015): va en esta tarjeta porque es
      // el mismo rebote de la fila «Trasera».
      verdictoMuroTrasero: 'Asiento cerca del muro de atrás',
      verdictoAmbos: 'Nulo de peine y asiento cerca del muro',
      simpleMuroTrasero: 'Tu asiento está muy cerca del muro de atrás: su rebote llega casi junto con el sonido directo y altera los graves que oyes.',
      calcMuroTrasero: (p: { distancia: string; umbral: string }): string => `Asiento → muro de atrás: ${p.distancia} m (criterio del sitio: más de ${p.umbral} m)`,
      calcSinMuroTrasero: 'Asiento → muro de atrás: sin muro (la abertura cuenta en el cálculo), la distancia mínima no aplica',
      avisoMuroTrasero: (p: { distancia: string; umbral: string; ideal: string; nulo: string }): string =>
        `<b>Asiento y muro de atrás:</b> tu cabeza queda a ${p.distancia} m de ese muro. Para una sala de casa, el sitio recomienda más de ${p.umbral} m (criterio del sitio); una sala de escucha profesional pide ${p.ideal} m o más. Tan cerca, su rebote llega casi junto con el sonido directo y cancela parte de los graves cerca de ${p.nulo} Hz. Si la sala lo permite, adelanta el asiento; se verifica midiendo.`,
      avisoMuroTraseroSinNulo: (p: { distancia: string; umbral: string; ideal: string }): string =>
        `<b>Asiento y muro de atrás:</b> tu cabeza queda a ${p.distancia} m de ese muro. Para una sala de casa, el sitio recomienda más de ${p.umbral} m (criterio del sitio); una sala de escucha profesional pide ${p.ideal} m o más. Tan cerca, su rebote llega casi junto con el sonido directo y altera los graves. Si la sala lo permite, adelanta el asiento; se verifica midiendo.`,
      fuenteMuroTrasero: (p: { umbral: string; ideal: string }): string =>
        `<b>Asiento y muro de atrás:</b> más de ${p.umbral} m entre tu cabeza y el muro de atrás es criterio del sitio, pensado para una sala de casa. EBU Tech 3276 (1998, Apéndice 1) pide ${p.ideal} m o más de los muros laterales y del de atrás en una sala de escucha profesional, algo muy difícil de lograr en una casa; ITU-R BS.1116-3 no fija distancia. Es geometría: no depende del material del muro. La frecuencia es el primer nulo del rebote trasero.`,
      simpleOk: 'Ninguna reflexión cercana llega justo a tiempo como para cancelar una frecuencia en la zona donde más se nota la voz, contra una superficie que no la absorbe.',
      simpleWarn: 'Al menos una reflexión cercana llega justo a tiempo como para cancelar parcialmente una frecuencia en la zona donde más se nota la voz — un bache angosto de timbre, no de volumen general — contra una superficie que casi no lo absorbe.',
      textoOk:
        'Cada reflexión temprana (frontal, lateral, trasera, techo, piso) interfiere con el sonido directo y cancela/refuerza frecuencias en peine, empezando en el primer nulo (c/2Δ, con Δ = diferencia de camino). Ninguno de los primeros nulos calculados cae, a la vez, dentro de la zona más audible (200-2000 Hz) y contra una superficie que refleje más de lo que absorbe ahí.',
      textoWarn: (p: { n: string }): string =>
        `Cada reflexión temprana interfiere con el sonido directo y cancela/refuerza frecuencias en peine, empezando en el primer nulo (c/2Δ). ${p.n} de las 10 combinaciones (5 reflexiones × 2 canales) tiene su primer nulo dentro de la zona más audible (200-2000 Hz) Y contra una superficie que refleje más de lo que absorbe ahí — ver el detalle técnico para saber cuáles.`,
      nombreReflexion: {
        frontal: 'Frontal (detrás del parlante)',
        lateral: 'Lateral',
        trasera: 'Trasera (detrás de la escucha)',
        piso: 'Piso',
        techo: 'Techo',
      } satisfies Record<NombreReflexion, string>,
      // "parlante izquierdo/derecho", no "lado izquierdo/derecho": el
      // canal nombra desde qué parlante sale el camino reflejado, nunca
      // un lado de la superficie — piso y techo no tienen lado, y
      // mostrar sólo "(izquierdo)" ahí generaba la duda de si en
      // realidad se refería a un muro. Reportado por el usuario.
      canalIzq: 'parlante izquierdo',
      canalDer: 'parlante derecho',
      severidadOk: 'fuera de zona / absorbida',
      severidadWarn: 'en zona audible, reflectante',
      fila: (p: { nombre: string; deltaM: string; nuloHz: string; refuerzoHz: string; alpha: string; severidad: string }): string =>
        `${p.nombre}: Δ=${p.deltaM} m → 1ᵉʳ nulo ${p.nuloHz} Hz, 1ᵉʳ refuerzo ${p.refuerzoHz} Hz (α≈${p.alpha}) — ${p.severidad}`,
      filaDegenerada: (p: { nombre: string }): string => `${p.nombre}: geometría degenerada (parlante ~sobre la superficie) — sin nulo finito que reportar`,
      sinNulos: 'Ninguna de las 10 combinaciones (5 reflexiones × 2 canales) cae en zona problemática — ver "las diez" para el detalle completo.',
      // Autocontenida a propósito: este texto también se muestra solo,
      // sin el simpleHtml/textoHtml de arriba como contexto, dentro de
      // "Qué conviene hacer" (arriba de la página, modeloRecomendacionesTop)
      // — tiene que explicarse sin depender de que el usuario haya
      // abierto la tarjeta completa. Reportado por el usuario: "primer
      // nulo en ≈250 Hz" solo, sin desarrollo, no se entendía.
      avisoFila: (p: { nombre: string; nuloHz: string }): string =>
        `<b>${p.nombre}:</b> el reflejo llega justo a tiempo para cancelar parte del sonido directo cerca de ${p.nuloHz} Hz — un bache angosto de timbre ahí, más notorio en voces e instrumentos, no una pérdida de volumen general.`,
      sugerencia:
        'Conviene tratar acústicamente esa superficie (panel absorbente en el primer punto de reflexión) o reposicionar parlantes/escucha para cambiar la diferencia de camino — se verifica escuchando y, si es posible, midiendo.',
      fuente: (p: { rangoMin: string; rangoMax: string; alphaMax: string }): string =>
        `<b>Criterio:</b> geometría de sala rígida, fuente puntual, primer orden — mismo modelo que el resto del bloque de sala. "Zona audible" = ${p.rangoMin}-${p.rangoMax} Hz (presencia/definición de voces e instrumentos), y "reflectante" = coeficiente de absorción menor a ${p.alphaMax} en la banda del nulo — ambos criterio del sitio. Sin ponderar por absorción, esta regla marcaría aviso en casi cualquier sala; con ella, sólo superficies que realmente devuelven la reflexión. No se suma con las demás reflexiones para armar una curva combinada: cada una es una pregunta acotada.`,
    },

    triangulo: {
      titulo: 'Triángulo de escucha',
      categoriaDirecto: 'Camino directo',
      nombreReflexion: {
        frontal: 'Reflexión frontal',
        lateral: 'Reflexión lateral',
        trasera: 'Reflexión trasera',
        piso: 'Reflexión de piso',
        techo: 'Reflexión de techo',
      } satisfies Record<NombreReflexion, string>,
      verdictoOk: 'Triángulo simétrico',
      verdictoAsimetria: 'Triángulo asimétrico',
      verdictoAngulo: {
        'angulo-estrecho': 'Ángulo angosto',
        'angulo-ok': 'Ángulo dentro de rango',
        'angulo-amplio': 'Ángulo amplio',
      } satisfies Record<CodigoAnguloEscucha, string>,
      verdictoAmbos: 'Triángulo asimétrico y ángulo fuera de rango',
      simpleOk: 'Los dos parlantes están a la misma distancia de la escucha, con un ángulo dentro del rango declarado.',
      simpleAsimetria: 'Un parlante queda notablemente más cerca de la escucha que el otro — la imagen estéreo puede correrse hacia ese lado.',
      simpleAngulo: {
        'angulo-estrecho': 'El ángulo entre los parlantes visto desde la escucha es más angosto que el rango declarado — escenario estrecho.',
        'angulo-ok': 'El ángulo entre los parlantes visto desde la escucha está dentro del rango declarado.',
        'angulo-amplio': 'El ángulo entre los parlantes visto desde la escucha es más amplio que el rango declarado — puede dejar un hueco central de fase.',
      } satisfies Record<CodigoAnguloEscucha, string>,
      simpleAmbos: 'El triángulo es asimétrico y, además, el ángulo cae fuera del rango declarado.',
      texto: (p: { angulo: string; convencion: string; referencia: string }): string =>
        `El ángulo que subtienden los dos parlantes visto desde el punto de escucha es de <b>${p.angulo}°</b>. La disposición de referencia de este sitio apunta, por diseño, a <b>~${p.referencia}°</b> — un escenario más cerrado que la convención de triángulo equilátero estéreo (<b>${p.convencion}°</b>), citada aquí como el otro punto de referencia posible, no como un objetivo que este análisis tenga que cumplir. Ninguno de los dos ángulos es "incorrecto" — un escenario más angosto o más amplio es una preferencia legítima —; el aviso salta fuera de un rango declarado que contempla los dos valores, para que quedar fuera sea una decisión consciente y no un efecto no declarado de la disposición automática.`,
      calcAngulo: (p: { angulo: string; min: string; max: string }): string => `ángulo = ${p.angulo}° (rango declarado: ${p.min}°-${p.max}°)`,
      filaAsimetria: (p: { nombre: string; deltaM: string; deltaUs: string }): string => `${p.nombre}: Δ = ${p.deltaM} m (${p.deltaUs} µs) entre canales`,
      diferenciaNivel: (p: { db: string }): string =>
        `Diferencia de nivel entre canales (camino directo, dos fuentes descorrelacionadas): ${p.db} dB — la misma asimetría de distancia de arriba, expresada como nivel en vez de tiempo.`,
      avisoAsimetria: (p: { items: string }): string =>
        `<b>Asimetría por encima del umbral en:</b> ${p.items}. Con cables/canales bien calibrados, esto viene de la posición, no de la electrónica — conviene revisar que ambos parlantes y la escucha estén donde el plano los muestra.`,
      avisoAnguloEstrecho: 'Un ángulo más amplio (parlantes más separados, o escucha más cerca) agranda la imagen estéreo — a costa de un centro más definido si se exagera.',
      avisoAnguloAmplio: 'Un ángulo más angosto (parlantes más juntos, o escucha más lejos) cierra el hueco central de fase entre los parlantes.',
      fuente: (p: { umbralM: string; convencion: string; referencia: string; min: string; max: string }): string =>
        `<b>Criterio:</b> asimetría — diferencia de camino homólogo entre canales mayor a ${p.umbralM} m (≈145 µs a 343 m/s), criterio del sitio. Ángulo — convención de triángulo equilátero estéreo (${p.convencion}°, no inventada por el sitio) y referencia propia del sitio (~${p.referencia}°, la que da la disposición automática por el factor 1,2 de la fila de escucha — declarada, no corregida); rango declarado ${p.min}°-${p.max}° antes de avisar, criterio del sitio, elegido para contemplar los dos valores. Geometría de sala rígida, primer orden, sin directividad — se verifica escuchando.`,
    },

    reverberacion: {
      titulo: 'Tiempo de reverberación estimado (RT60)',
      verdicto: {
        'rt60-estimado': 'Estimado, no medido',
        'rt60-fuera-de-dominio': 'No se puede estimar',
      } satisfies Record<CodigoReverberacion, string>,
      simple: {
        'rt60-estimado': 'Es un rango estimado, no una medición de tu sala — se verifica con una app de teléfono.',
        'rt60-fuera-de-dominio': 'Esta sala está fuera de lo que este modelo puede calcular — hace falta medir.',
      } satisfies Record<CodigoReverberacion, string>,
      texto: (p: { rtAmoblado: string; rtVacio: string; fs: string }): string =>
        `RT60 estimado entre <b>≈${p.rtAmoblado} s</b> (sala amoblada, con muebles/cortinas típicos) y <b>≈${p.rtVacio} s</b> (sala vacía, sólo las seis superficies) — dos escenarios declarados con un contenido supuesto (ver "Ver detalle técnico"), ninguno es una medición de tu sala real. Con sólo las superficies desnudas este modelo sobreestima casi cualquier sala doméstica; con un amoblado supuesto puede dar el resultado contrario según cuánto mobiliario se asuma — por eso ya no arma un semáforo con un solo número: el rango es la respuesta honesta. Por encima de ≈${p.fs} Hz (la frecuencia de Schroeder del escenario amoblado) el campo sonoro es lo bastante denso para que un tiempo de reverberación único tenga sentido; por debajo, el comportamiento está dominado por resonancias individuales — ver "Modos de sala" arriba. De todo este análisis, el RT60 es lo único que se puede medir uno mismo en unos minutos con una app de teléfono — ese número va a ser más confiable que cualquiera de los dos que se muestran aquí.`,
      textoFueraDeDominio:
        'Con los materiales elegidos, esta sala absorbe (o está tan abierta) que el sonido se apaga en uno o dos rebotes, no en muchos — la condición de "campo sonoro difuso" que tanto Sabine como Eyring necesitan para que promediar tenga sentido ya no se cumple aquí. Por eso esta tarjeta no muestra ningún número: seguir calculando con esas fórmulas daría una cifra que ya no describe la sala real, no una estimación conservadora. Esto es justo lo que se puede medir uno mismo con una app de teléfono — aquí el modelo no tiene nada mejor que ofrecer que esa medición.',
      superficies: {
        frontal: 'Muro frontal',
        posterior: 'Muro posterior',
        izquierdo: 'Muro izquierdo',
        derecho: 'Muro derecho',
        piso: 'Piso',
        techo: 'Techo',
      },
      calc: (p: {
        filas: Array<{ nombre: string; superficie: string; alpha: string; absorcion: string }>;
        absorcionEstructura: string;
        absorcionContenido: string;
        volumen: string;
        rtAmoblado: string | null;
        rtVacio: string | null;
        bandasAmoblado: Array<{ hz: string; alphaBar: string; rt60: string | null; metodo: string }>;
        bandasVacio: Array<{ hz: string; alphaBar: string; rt60: string | null; metodo: string }>;
        schroeder: string | null;
      }): string => {
        const filaBanda = (b: { hz: string; alphaBar: string; rt60: string | null; metodo: string }): string =>
          b.rt60 !== null
            ? `${b.hz} Hz: ᾱ=${b.alphaBar} → RT60 = ${b.rt60} s (${b.metodo})`
            : `${b.hz} Hz: ᾱ=${b.alphaBar} → fuera del dominio de Sabine/Eyring (ningún número aplica)`;
        return (
          p.filas.map((f) => `${f.nombre}: ${f.superficie} m² × ${f.alpha} = ${f.absorcion} sabines`).join('<br>') +
          `<br>Estructura (banda 500 Hz): <b>${p.absorcionEstructura} sabines</b> + contenido supuesto (escenario amoblado): <b>${p.absorcionContenido} sabines</b> — volumen: ${p.volumen} m³<br><br>` +
          `<b>Escenario amoblado (realista) — las 3 bandas:</b><br>` +
          p.bandasAmoblado.map(filaBanda).join('<br>') +
          `<br><br><b>Escenario vacío (caja desnuda) — las 3 bandas:</b><br>` +
          p.bandasVacio.map(filaBanda).join('<br>') +
          (p.rtAmoblado !== null && p.rtVacio !== null
            ? `<br><br>RT60 final (promedio 500+2000 Hz): <b>${p.rtAmoblado} s</b> (amoblado) — <b>${p.rtVacio} s</b> (vacío)`
            : `<br><br>RT60 final: no se promedia — al menos una de las bandas 500/2000 Hz quedó fuera del dominio del modelo (ver arriba)`) +
          (p.schroeder !== null
            ? `<br>Frecuencia de Schroeder (escenario amoblado): fs ≈ <b>${p.schroeder} Hz</b>`
            : `<br>Frecuencia de Schroeder: no se puede calcular sin un RT60 de 500 Hz válido`)
        );
      },
      fuente:
        '<b>Fórmula:</b> ecuación de Sabine (RT60 = 0,161·V/A) para bandas con absorción promedio ᾱ≤0,20; ecuación de Eyring (RT60 = 0,161·V/(−S·ln(1−ᾱ))) entre ese umbral y ᾱ=0,80, donde Sabine sobreestima el tiempo de reverberación — criterio de literatura de acústica arquitectónica, no inventado por el sitio. Por encima de ᾱ=0,80, ninguna de las dos fórmulas describe ya la sala — ambas asumen un campo sonoro difuso (muchos rebotes, no uno o dos) que a esa absorción deja de existir — así que esa banda no reporta un número. Se calcula por separado en 3 bandas (125/500/2000 Hz), sumando superficie por superficie en cada una — no un coeficiente único para toda la sala, ni siquiera un único valor de "muro": cada muro se orienta y se declara aparte. Los coeficientes de absorción por material y banda son criterio del sitio: valores típicos de literatura de acústica arquitectónica, no una medición de tu sala real. El contenido (mobiliario, cortinas, biblioteca) se suma como sabines por m² de piso, en dos escenarios — vacío (cero) y amoblado — también criterio del sitio, no una tabla publicada: el orden de magnitud es consistente con la literatura, pero no reemplaza medir. "Vacío" en un muro usa además el coeficiente de referencia histórico de Sabine para una abertura (α=1,0 en las 3 bandas: nada de lo que llega ahí vuelve a la sala). Se verifica midiendo con un decibelímetro o una app de RT60.',
      avisoVacio: (p: { muros: string }): string =>
        `<b>Muro(s) declarado(s) abertura:</b> ${p.muros}. No reflejan sonido — por eso este cálculo da una absorción mayor (RT60 más corto) que si esos muros fueran superficies reales, y el plano isométrico no dibuja la reflexión de ese muro. Los modos de sala (resonancias) de la sección de arriba <b>no se ajustan</b> para una abertura: siguen asumiendo paredes rígidas en los dos extremos de cada eje, así que la resonancia calculada en el eje de ese muro es menos representativa que en una sala cerrada.`,
    },

    componentes: {
      nombre: {
        potencia: 'Potencia',
        carga: 'Carga',
        modos: 'Modos de sala',
        filtroPeine: 'Filtro peine',
        trianguloEscucha: 'Triángulo de escucha',
        puenteStreamer: 'Puente de impedancias (Streamer)',
        recorridoStreamer: 'Recorrido de volumen (Streamer)',
        puenteDac: 'Puente de impedancias (DAC)',
        recorridoDac: 'Recorrido de volumen (DAC)',
      } satisfies Record<NombreComponenteEvaluacion, string>,
    },

    veredicto: {
      nombrePotencia: 'Potencia',
      nombreAcople: 'Acople eléctrico',
      nombreSala: 'Sala',
      tituloAlert: 'Configuración no recomendada',
      tituloWarn: 'Configuración soportada, con límites',
      tituloOk: 'Configuración totalmente compatible',
      subtextoAlert: (p: { grupos: string }): string => `Se detectaron incompatibilidades críticas en ${p.grupos}.`,
      subtextoWarn: (p: { grupos: string }): string => `El sistema funciona, pero conviene atender ${p.grupos}.`,
      subtextoOk: 'Todos los componentes operan dentro de los márgenes esperados.',
      estadoPotencia: {
        ok: 'Suficiente',
        warn: 'Ajustada',
        alert: 'Insuficiente',
      } satisfies Record<'ok' | 'warn' | 'alert', string>,
      estadoAcople: {
        ok: 'Correcto',
        warn: 'Con reparos',
        alert: 'Conflicto',
      } satisfies Record<'ok' | 'warn' | 'alert', string>,
      estadoAcopleSinDatos: 'Sin datos suficientes',
      estadoSala: {
        ok: 'En rango',
        warn: 'Con reparos',
      } satisfies Record<'ok' | 'warn', string>,
      sinDatosDetalle: 'No hay dato suficiente para evaluar este grupo.',
    },

    resumen: {
      titulo: 'En resumen',
      comportamiento: {
        ok: (p: { titulo: string }): string =>
          `El sistema en conjunto funciona bien: la mayoría de los aspectos evaluados están resueltos — ${p.titulo}.`,
        warn: (p: { titulo: string }): string =>
          `El sistema funciona, pero conviene revisar algunos puntos antes de darlo por cerrado — ${p.titulo}.`,
        alert: (p: { titulo: string }): string =>
          `El sistema tiene varios puntos que conviene resolver antes de considerarlo un buen match — ${p.titulo}.`,
      },
      fortalezasTitulo: 'Lo que funciona bien',
      debilidadesTitulo: 'Lo que conviene revisar',
      sinDatosTitulo: 'Sin datos suficientes',
      recomendacionTitulo: 'Recomendaciones',
      resumenConteo: (p: { evaluados: string; fortalezas: string; debilidades: string }): string =>
        `De ${p.evaluados} componentes evaluados: ${p.fortalezas} sin observaciones y ${p.debilidades} con algo para revisar.`,
      itemFortaleza: (p: { nombre: string; verdicto: string }): string => `${p.nombre}: ${p.verdicto}`,
      itemConDetalle: (p: { nombre: string; verdicto: string; detalle: string }): string =>
        `${p.nombre}: ${p.verdicto} (${p.detalle})`,
      itemSinDatos: (p: { nombre: string }): string => `${p.nombre}: no se evaluó — falta el dato del fabricante que esta regla necesita.`,
      sinFortalezas: 'Ningún componente evaluado quedó sin observaciones.',
      sinDebilidades: 'Ningún componente evaluado quedó con algo para revisar.',
      recomendacionConAviso: (p: { nombre: string; aviso: string }): string => `<b>${p.nombre}:</b> ${p.aviso}`,
      recomendacionTodoOk:
        'No hay ningún punto pendiente entre lo evaluado, con los datos disponibles. Igual conviene escuchar y medir en el espacio real: la predicción no reemplaza esa verificación.',
    },
  },

  catalogo: {
    min: 'mín',
    max: 'máx',
    salida: 'salida',
    // Calificador del chip de sensibilidad cuando sensibilidadConvencion es
    // null — derivado de ese dato estructurado, no texto suelto por equipo.
    sinConvencion: 'sin convención',
    // Confianza ('alta'|'media'|'baja') es un código interno del motor,
    // igual en los dos idiomas — sólo esta tabla lo convierte a palabra
    // visible. Usarla siempre que se muestre una Confianza real del
    // catálogo; las menciones de confianza fijas/editoriales (ej. "sin
    // medición, confianza baja" en la regla de carga) van como texto
    // literal en cada plantilla, no pasan por aquí.
    confianza: { alta: 'alta', media: 'media', baja: 'baja' } satisfies Record<Confianza, string>,
  },
};

export type Textos = typeof es;
