// Archivo: src/database/seeds/cursosGuitarra.js
// Contenido de los cursos de guitarra. Lo carga seedCursos.js.
//
// Fuente: docs/temario-definitivo.md (13 cursos, diseñados clase por clase). Reglas que se
// cumplen en todas las clases:
// - Los textos en pantalla nunca dicen "la app".
// - Sin videos por ahora: las clases que eran solo video (12.1 y 13.1 del temario) no se cargan y las que
//   siguen se corren un número.
// - Canciones y riffs a velocidad original, en una sola consigna. Se puede practicar a x0.5
//   (`escalon: 0.5`), pero la clase se aprueba solo a velocidad original.
// - El recordatorio de toda clase a tiempo termina con «¿Te cuesta? Probala a x0.5.»
//
// Formato de cada práctica (lo valida practica_valida en la base; migraciones 001, 007 y 008):
// - `consignas`: varias prácticas seguidas en una clase; cada una lleva su `instruccion`.
// - `notasAlAzar`: el curso dice cuántas notas, qué cuerdas, qué trastes y qué dedo; las notas se arman
//   distintas cada vez que se entra a la clase.
// - `secuencia` con `tempo`: riff a tiempo. `cancion` con `bpm`: pisa el tempo de la canción en esa consigna.
// - Campos que la base no revisa y que interpreta el frontend: `vecesPorCuerda`, `vueltas`, `rasgueo`,
//   `con`, `direcciones`, `noMeSale`, `formaAprendida` y `acordeSegunAprobado`.
//
// Pendiente en el frontend (los cursos ya están escritos como pide el temario):
// - 1.3: notas al azar con el traste 0 y `vecesPorCuerda`. Hasta entonces esa clase no funciona.
// - Rasgueo en corcheas (curso 12): hoy es solo una guía, sin puntaje, y no usa `direcciones`.
//
// Cada lección lleva una `clave` fija (conClave): es lo que la identifica en la base. No se cambia
// aunque se renombre, se mueva o se renumere la clase, porque el progreso de los alumnos depende de ella.
// El nombre que se ve se arma solo: "<n° de curso>.<n° de lección> · <título>".
import { CANCIONES } from './canciones.js';

export const GUITARRA = '6c990a6d-47cd-4df8-83bd-acbb521da352';
const id = (n) => `b0000000-0000-4000-a000-0000000000${n}`;

// ───────────────────────── Ayudas para armar prácticas ─────────────────────────

const NOTAS = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
const MIDI_AL_AIRE = { 1: 64, 2: 59, 3: 55, 4: 50, 5: 45, 6: 40 };
const nombreNota = (cuerda, traste) => NOTAS[(MIDI_AL_AIRE[cuerda] + traste) % 12];

const DE_LA_1_A_LA_6 = [1, 2, 3, 4, 5, 6];
const DE_LA_6_A_LA_1 = [6, 5, 4, 3, 2, 1];

// Posición: cuerda (1 = Mi agudo), traste (0 = al aire) y dedo (1 índice … 4 meñique)
const p = (cuerda, traste, dedo) => (traste === 0 ? { cuerda, traste } : { cuerda, traste, dedo });
const nota = (cuerda, traste, dedo) => ({ tipo: 'nota', nombre: nombreNota(cuerda, traste), posiciones: [p(cuerda, traste, dedo)] });
// Lista de [cuerda, traste, dedo] -> pasos de nota
const notas = (lista) => lista.map(([c, t, d]) => nota(c, t, d));
// Cuerda por cuerda, los trastes pedidos. `dedo` fijo o, si no se pasa, el número del traste.
const porCuerdas = (cuerdas, trastes, dedo) => cuerdas.flatMap((c) => trastes.map((t) => [c, t, dedo ?? t]));

// Formas de los acordes (los mismos nombres que usa la app)
const ACORDES = {
  Mim: [p(6, 0), p(5, 2, 2), p(4, 2, 3), p(3, 0), p(2, 0), p(1, 0)],
  Mi: [p(6, 0), p(5, 2, 2), p(4, 2, 3), p(3, 1, 1), p(2, 0), p(1, 0)],
  Lam: [p(5, 0), p(4, 2, 2), p(3, 2, 3), p(2, 1, 1), p(1, 0)],
  La: [p(5, 0), p(4, 2, 1), p(3, 2, 2), p(2, 2, 3), p(1, 0)],
  Re: [p(4, 0), p(3, 2, 1), p(2, 3, 3), p(1, 2, 2)],
  Sol: [p(6, 3, 2), p(5, 2, 1), p(4, 0), p(3, 0), p(2, 0), p(1, 3, 3)],
  Do: [p(5, 3, 3), p(4, 2, 2), p(3, 0), p(2, 1, 1), p(1, 0)],
  Rem: [p(4, 0), p(3, 2, 2), p(2, 3, 3), p(1, 1, 1)],
  Fa7M: [p(4, 3, 3), p(3, 2, 2), p(2, 1, 1), p(1, 0)],
  Mi7: [p(6, 0), p(5, 2, 2), p(4, 0), p(3, 1, 1), p(2, 0), p(1, 0)],
  Si7: [p(5, 2, 2), p(4, 1, 1), p(3, 2, 3), p(2, 0), p(1, 2, 4)],
  // Las formas de Fa con cejilla del curso 13, de menor a mayor
  'Fa (1 y 2)': [p(4, 3, 3), p(3, 2, 2), p(2, 1, 1), p(1, 1, 1)],
  'Fa con bajo en la 5': [p(5, 3, 3), p(4, 3, 4), p(3, 2, 2), p(2, 1, 1), p(1, 1, 1)],
  'Fa completo': [p(6, 1, 1), p(5, 3, 3), p(4, 3, 4), p(3, 2, 2), p(2, 1, 1), p(1, 1, 1)],
};
// `forma` permite mostrar un nombre con las posiciones de otro (ej. «Fa» con la forma «Fa completo»)
const acorde = (nombre, forma = nombre) => ({ tipo: 'acorde', nombre, posiciones: ACORDES[forma] });

const secuencia = (nombre, pasos, tempo) => ({ tipo: 'secuencia', nombre, pasos, ...(tempo ? { tempo } : {}) });

// Cuánto hay que acertar para aprobar una clase a tiempo
const APROBAR_A_TIEMPO = 0.75;
// Selector x0.5: para practicar. Solo aprueba la velocidad de la consigna.
const ESCALON_PRACTICA = 0.5;
// Riff a tiempo: una duración (en pulsos) por nota
const aTempo = (nombre, lista, bpm, duraciones) =>
  secuencia(nombre, notas(lista), { bpm, duraciones, aprobar: APROBAR_A_TIEMPO, escalon: ESCALON_PRACTICA, vueltas: 1 });

// Notas al azar: el curso indica cuántas, en qué cuerdas y trastes y con qué dedo.
// Se reparten por traste (`vecesPorTraste`) o por cuerda (`vecesPorCuerda`).
const notasAlAzar = (nombre, { cantidad, cuerdas, trastes, dedo, dedoPorTraste, vecesPorTraste, vecesPorCuerda }) => ({
  tipo: 'notasAlAzar', nombre, cantidad, cuerdas, trastes,
  ...(dedo ? { dedo } : {}),
  ...(dedoPorTraste ? { dedoPorTraste } : {}),
  ...(vecesPorTraste ? { vecesPorTraste } : {}),
  ...(vecesPorCuerda ? { vecesPorCuerda } : {}),
  sinRepetirSeguidas: true, // nunca la misma nota dos veces seguidas
});

// Cambio entre dos acordes: A → B → A → B → A (4 cambios), con un rasgueo por acorde.
// Cada acorde se pasa por su nombre o ya armado con acorde(nombre, forma).
const comoAcorde = (x) => (typeof x === 'string' ? acorde(x) : x);
function cambio(a, b) {
  const [uno, otro] = [a, b].map(comoAcorde);
  return secuencia(`${uno.nombre} ↔ ${otro.nombre}`, [uno, otro, uno, otro, uno]);
}
// Acorde: cuerda por cuerda (con el pulgar, de la más grave a la 1) y un rasgueo tres veces
const cuerdaPorCuerda = (nombre, forma = nombre) =>
  secuencia(`${nombre}: cuerda por cuerda`, [...ACORDES[forma]].sort((a, b) => b.cuerda - a.cuerda).map((pos) => ({ tipo: 'nota', nombre: nombreNota(pos.cuerda, pos.traste), posiciones: [pos] })));
const rasgueoTresVeces = (nombre, forma = nombre) => secuencia(`${nombre}: un rasgueo, tres veces`, Array.from({ length: 3 }, () => acorde(nombre, forma)));

// Ejercicio de tempo con metrónomo. etapas: [[bpm, compases], …]. `opciones`: con, subdivision, patron, direcciones.
const ritmo = (nombre, etapas, { compas = 4, ...opciones } = {}) => ({
  tipo: 'ritmo', nombre, compas,
  etapas: etapas.map(([bpm, compases]) => ({ bpm, compases })),
  aprobar: APROBAR_A_TIEMPO,
  ...opciones,
});

// Canción del catálogo (canciones_practica). `bpm` pisa el tempo de la canción en esa consigna.
const cancion = (cancionId, fase, opciones = {}) => ({ tipo: 'cancion', cancionId, fase, ...opciones });
// El tempo de la grabación sale del catálogo (canciones.js): no se copia en cada clase
function bpmDeCancion(cancionId) {
  const encontrada = CANCIONES.find((c) => c.id === cancionId);
  if (!encontrada) throw new Error(`Falta la canción "${cancionId}" en canciones.js`);
  return encontrada.bpm;
}
const cancionATiempo = (cancionId, { vueltas = 1, ...opciones } = {}) =>
  cancion(cancionId, 'tocar', { bpm: bpmDeCancion(cancionId), aprobar: APROBAR_A_TIEMPO, escalon: ESCALON_PRACTICA, vueltas, ...opciones });

// Una consigna de una clase: la práctica más su instrucción
const consigna = (instruccion, practica) => ({ ...practica, instruccion });
const consignas = (lista) => ({ tipo: 'consignas', consignas: lista });

// ───────────────────────── Tipos de lección y textos ─────────────────────────

const XP_PRACTICA = 50;
const XP_CANCION_TOCAR = 100;
const X05 = '¿Te cuesta? Probala a x0.5.';

const PISAR_CON_INDICE = 'Pisá con el índice el traste marcado y tocá la cuerda con el pulgar. Esperá el ✓.';
const PISAR_CON_DEDO = 'Pisá el traste marcado con el dedo indicado y tocá la cuerda con el pulgar. Esperá el ✓.';
const PISAR_CUERDA_MARCADA = 'Pisá el traste marcado con el dedo indicado y tocá la cuerda marcada con el pulgar. Esperá el ✓.';
const TOCAR_AL_AIRE = 'Tocá con el pulgar la cuerda marcada, sin rozar las otras. Esperá el ✓.';
const A_LA_LINEA = 'Pisá el traste marcado con el dedo indicado y tocá cada nota cuando llegue a la línea.';

const EN_BLOQUE = 'Mové los dedos juntos, como un bloque, no de a uno.';
const DEDO_FIJO = 'Si un dedo está en el mismo lugar en los dos acordes, no lo levantes: se queda fijo.';
const FIJO_O_BLOQUE = 'Si un dedo se repite, dejalo fijo. Si no, mové los dedos juntos, como un bloque.';
const TODA_LA_MANO = 'Se mueve toda la mano: los dedos juntos, como un bloque.';
const TRES_EN_BLOQUE = 'Se mueve toda la mano: los tres dedos juntos, como un bloque.';
const UN_RASGUEO_POR_ACORDE = 'Rasgueá una vez con el pulgar cada acorde cuando llegue a la línea.';
const CUATRO_POR_ACORDE = 'Rasgueá con el pulgar un golpe por tiempo: cuatro por acorde.';
const CUATRO_TIEMPOS = `Tenés 4 tiempos en cada acorde: usá los últimos para preparar el próximo. ${X05}`;
const CUATRO_GOLPES = `Cuatro golpes por acorde. En el cuarto, ya andá preparando el próximo. ${X05}`;

// Pone la clave fija a una clase. Tiene que ser única y no se cambia nunca.
const conClave = (clave, leccion) => ({ clave, ...leccion });

// Una clase. `objetivo` queda como descripción. Sin teoría en pantalla.
// Si no se pasan instrucciones, se usa la de la primera consigna.
function clase(titulo, practica, { objetivo, destacado = null, instrucciones, xp = XP_PRACTICA }) {
  const porDefecto = practica.tipo === 'consignas' ? [practica.consignas[0].instruccion] : [];
  return {
    titulo, tipo: 'practica', descripcion: objetivo, texto_teoria: null,
    texto_destacado: destacado, instrucciones: instrucciones ?? porDefecto, practica, xp,
  };
}

// Melodía o riff sin tiempo: una consigna por tramo, [[nombre, lista de notas], …]
const claseDeMelodia = (titulo, tramos, { objetivo, destacado }) =>
  clase(titulo, consignas(tramos.map(([nombre, lista]) => consigna(PISAR_CUERDA_MARCADA, secuencia(nombre, notas(lista))))),
    { objetivo, destacado });

// Clases de acordes: consigna 1 cuerda por cuerda y consigna 2 un rasgueo tres veces.
// `extra`: consignas que se suman después. `datos`: campos que se agregan a la práctica.
function claseDeAcorde(titulo, nombre, { objetivo, destacado, primeraCuerda, forma = nombre, extra = [], datos = {} }) {
  return clase(titulo, { ...consignas([
    consigna(`Armá el ${nombre} y tocá cada cuerda con el pulgar, de la ${primeraCuerda} a la 1.`, cuerdaPorCuerda(nombre, forma)),
    consigna(`Armá el ${nombre}, rasgueá una vez y soltá la mano. Tres veces.`, rasgueoTresVeces(nombre, forma)),
    ...extra,
  ]), ...datos }, { objetivo, destacado });
}

// Clase de cambio entre dos acordes sin dedos fijos
const claseDeCambioEnBloque = (titulo, a, b, objetivo) =>
  clase(titulo, cambio(a, b), {
    objetivo,
    destacado: EN_BLOQUE,
    instrucciones: [`Armá el ${a}, rasgueá una vez y pasá al ${b} con los tres dedos a la vez.`],
  });

// Clase de varios cambios de acordes: [[instrucción, acordeA, acordeB], …]
const claseDeCambios = (titulo, cambios, { objetivo, destacado }) =>
  clase(titulo, consignas(cambios.map(([instruccion, a, b]) => consigna(instruccion, cambio(a, b)))), { objetivo, destacado });

// Clase para aprender una canción sin tiempo: sus acordes y después los cambios
const claseDeAprenderCancion = (titulo, cancionId, { nombreCancion, objetivo, destacado }) =>
  clase(titulo, cancion(cancionId, 'aprender'), {
    objetivo,
    destacado,
    instrucciones: [`Aprendé cada acorde de ${nombreCancion} y después los cambios entre acordes.`],
  });

// Clase de una canción a tiempo, a la velocidad original
const claseDeCancionATiempo = (titulo, cancionId, { instruccion, objetivo, destacado, ...opciones }) =>
  clase(titulo, cancionATiempo(cancionId, opciones),
    { objetivo, destacado, instrucciones: [instruccion], xp: XP_CANCION_TOCAR });

// ═════════════════════════ CURSO 1 · PRIMEROS PASOS ═════════════════════════

const alAire = (cuerdas) => notas(cuerdas.map((cuerda) => [cuerda, 0]));

const curso1 = {
  id: id('71'),
  nombre: 'Primeros pasos',
  descripcion: 'Tené la guitarra afinada y tocá cualquier cuerda al aire, limpia, sabiendo su número.',
  lecciones: [
    conClave('afinar-la-guitarra', clase('Afiná tu guitarra',
      { tipo: 'afinacion', nombre: 'Afinación estándar', toleranciaCents: 10, msEstable: 1000, cuerdas: DE_LA_6_A_LA_1.map((cuerda) => ({ cuerda })) },
      { objetivo: 'Dejar las 6 cuerdas afinadas.',
        destacado: 'Girá la clavija de a poco y mirá la aguja. Si se aleja del centro, girá para el otro lado.',
        instrucciones: ['Tocá la cuerda pedida y girá su clavija despacio hasta que la aguja quede en el centro.'] })),

    conClave('cuerdas-al-aire-en-orden', clase('Las 6 cuerdas',
      consignas([
        consigna(TOCAR_AL_AIRE, secuencia('Consigna 1 · De la 6 a la 1', alAire(DE_LA_6_A_LA_1))),
        consigna(TOCAR_AL_AIRE, secuencia('Consigna 2 · De la 1 a la 6', alAire(DE_LA_1_A_LA_6))),
      ]),
      { objetivo: 'Saber qué número tiene cada cuerda y tocarla sola con el pulgar.',
        destacado: 'La 6 es la más gruesa y queda arriba. La 1 es la más fina y queda abajo.' })),

    // `dedo` no se usa al aire, pero la base pide que la práctica diga uno
    conClave('cuerdas-al-aire-al-azar', clase('Encontrá cada cuerda',
      notasAlAzar('Encontrá cada cuerda', { cantidad: 12, cuerdas: DE_LA_1_A_LA_6, trastes: [0], dedo: 1, vecesPorCuerda: 2 }),
      { objetivo: 'Encontrar cualquier cuerda por su número, sin recorrerlas en orden.',
        destacado: '¿Dudás? Contá desde la 6, la más gruesa.',
        instrucciones: [TOCAR_AL_AIRE] })),
  ],
};

// ═════════════════════════ CURSO 2 · TRASTES ═════════════════════════

const TRASTES_1_A_4 = [1, 2, 3, 4];
const INDICE = 1;

const claseDeTrastesEnOrden = (titulo, cuerdas, { objetivo, destacado }) =>
  clase(titulo, secuencia(titulo, notas(porCuerdas(cuerdas, TRASTES_1_A_4, INDICE))),
    { objetivo, destacado, instrucciones: [PISAR_CON_INDICE] });

const curso2 = {
  id: id('72'),
  nombre: 'Trastes',
  descripcion: 'Pisá con el índice cualquier traste del 1 al 4, en las 6 cuerdas, y que la nota suene limpia.',
  lecciones: [
    conClave('trastes-en-cuerdas-finas', claseDeTrastesEnOrden('Trastes en las cuerdas 1, 2 y 3', [1, 2, 3], {
      objetivo: 'Pisar con el índice los trastes 1 a 4 de las cuerdas finas, y que cada nota suene limpia.',
      destacado: 'Punta del dedo, pegado al metal del traste.',
    })),
    conClave('trastes-en-cuerdas-gruesas', claseDeTrastesEnOrden('Trastes en las cuerdas 4, 5 y 6', [4, 5, 6], {
      objetivo: 'Pisar con el índice los trastes 1 a 4 de las cuerdas gruesas, y que cada nota suene limpia.',
      destacado: 'Las cuerdas gruesas piden un poco más de fuerza: apoyá firme, pero sin apretar de más.',
    })),
    conClave('trastes-al-azar', clase('Trastes al azar',
      notasAlAzar('Trastes al azar', { cantidad: 12, cuerdas: DE_LA_1_A_LA_6, trastes: TRASTES_1_A_4, dedo: INDICE, vecesPorTraste: 3 }),
      { objetivo: 'Encontrar y pisar cualquier traste del 1 al 4 en cualquier cuerda.',
        destacado: 'Primero buscá la cuerda, después el traste.',
        instrucciones: [PISAR_CON_INDICE] })),
  ],
};

// ═════════════════════════ CURSO 3 · DEDOS 1 Y 2 ═════════════════════════

const NUMERO_ES_EL_DEDO = 'El número del círculo es el dedo: 1 índice, 2 mayor.';

// Come As You Are (Nirvana), con la afinación normal: cuerdas 6 y 5, trastes 0 a 2
const COME_PARTE_1 = [[6, 0], [6, 0], [6, 1, 1], [6, 2, 2], [5, 0], [6, 2, 2], [5, 0], [6, 2, 2]];
const COME_PARTE_2 = [[6, 2, 2], [6, 1, 1], [6, 0], [5, 2, 2], [6, 0]];

const curso3 = {
  id: id('73'),
  nombre: 'Dedos 1 y 2',
  descripcion: 'Pisá con el dedo que corresponde a cada traste y tocá sin apuro el riff de Come As You Are (Nirvana).',
  lecciones: [
    conClave('dedos-indice-y-mayor-en-orden', clase('Dedos 1 y 2 en orden',
      secuencia('Dedos 1 y 2 en orden', notas(porCuerdas(DE_LA_1_A_LA_6, [1, 2]))),
      { objetivo: 'Pisar el traste 1 con el índice y el traste 2 con el mayor, cuerda por cuerda.',
        destacado: NUMERO_ES_EL_DEDO,
        instrucciones: [PISAR_CON_DEDO] })),

    conClave('dedos-indice-y-mayor-al-azar', clase('Dedos 1 y 2 al azar',
      notasAlAzar('Dedos 1 y 2 al azar', { cantidad: 8, cuerdas: DE_LA_1_A_LA_6, trastes: [1, 2], dedoPorTraste: true, vecesPorTraste: 4 }),
      { objetivo: 'Pisar el traste 1 con el índice y el traste 2 con el mayor, en cualquier cuerda.',
        destacado: NUMERO_ES_EL_DEDO,
        instrucciones: [PISAR_CON_DEDO] })),

    conClave('riff-come-as-you-are', claseDeMelodia('Come As You Are, nota por nota', [
      ['Consigna 1 · Primera parte', COME_PARTE_1],
      ['Consigna 2 · Segunda parte', COME_PARTE_2],
      ['Consigna 3 · El riff entero', [...COME_PARTE_1, ...COME_PARTE_2]],
    ], { objetivo: 'Tocar tu primer riff famoso, sin apuro, con los dedos 1 y 2.',
      destacado: 'Traste 1 con el índice, traste 2 con el mayor. El 0 es la cuerda al aire.' })),
  ],
};

// ═════════════════════════ CURSO 4 · DEDO 3 ═════════════════════════

const UN_DEDO_POR_TRASTE = 'Un dedo por traste: el 1 en el traste 1, el 2 en el 2 y el 3 en el 3.';

// Oda a la alegría en Sol: cuerdas 3 y 2, trastes 0 a 3
const SOL = [3, 0];
const LA = [3, 2, 2];
const SI = [2, 0];
const DO = [2, 1, 1];
const RE = [2, 3, 3];
const ODA_COMUN = [SI, SI, DO, RE, RE, DO, SI, LA, SOL, SOL, LA, SI];
const ODA_FRASE_1 = [...ODA_COMUN, SI, LA, LA];
const ODA_FRASE_2 = [...ODA_COMUN, LA, SOL, SOL];
const ODA = [...ODA_FRASE_1, ...ODA_FRASE_2];

const curso4 = {
  id: id('74'),
  nombre: 'Dedo 3',
  descripcion: 'Sumá el anular y tocá sin apuro la melodía de Oda a la alegría con los dedos 1, 2 y 3.',
  lecciones: [
    conClave('dedo-anular-en-orden', clase('Dedo 3 en orden',
      secuencia('Dedo 3 en orden', notas(porCuerdas(DE_LA_1_A_LA_6, [1, 2, 3]))),
      { objetivo: 'Pisar los trastes 1, 2 y 3 con su dedo, cuerda por cuerda.',
        destacado: UN_DEDO_POR_TRASTE,
        instrucciones: [PISAR_CON_DEDO] })),

    conClave('dedo-anular-al-azar', clase('Dedo 3 al azar',
      notasAlAzar('Dedo 3 al azar', { cantidad: 9, cuerdas: DE_LA_1_A_LA_6, trastes: [1, 2, 3], dedoPorTraste: true, vecesPorTraste: 3 }),
      { objetivo: 'Pisar cada traste del 1 al 3 con su dedo (índice, mayor y anular), en cualquier cuerda.',
        destacado: UN_DEDO_POR_TRASTE,
        instrucciones: [PISAR_CON_DEDO] })),

    conClave('melodia-oda-a-la-alegria', claseDeMelodia('Oda a la alegría, nota por nota', [
      ['Consigna 1 · Frase 1', ODA_FRASE_1],
      ['Consigna 2 · Frase 2', ODA_FRASE_2],
      ['Consigna 3 · La melodía entera', ODA],
    ], { objetivo: 'Tocar la melodía entera sin apuro, usando los tres dedos.',
      destacado: 'Un dedo por traste: el índice en el 1, el mayor en el 2 y el anular en el 3.' })),
  ],
};

// ═════════════════════════ CURSO 5 · PULSO ═════════════════════════

const CUERDA_6_EN_CADA_CLIC = 'Tocá la cuerda 6 al aire con el pulgar en cada clic.';
const UN_CLIC = [[60, 4]];
const SUBIR_DE_A_POCO = [[60, 4], [70, 4], [80, 4]];

// Independencia: en cada cuerda, de la 6 a la 1, los trastes 1, 2 y 3 (una nota por pulso)
const INDEPENDENCIA = porCuerdas(DE_LA_6_A_LA_1, [1, 2, 3]);
const BPM_INDEPENDENCIA = 60;

// Todas las notas duran 1 pulso, salvo las tres del final de cada frase
const FINAL_DE_FRASE = [1.5, 0.5, 2];
const ODA_DURACIONES_FRASE = [...ODA_COMUN.map(() => 1), ...FINAL_DE_FRASE];
const ODA_DURACIONES = [...ODA_DURACIONES_FRASE, ...ODA_DURACIONES_FRASE];
const BPM_ODA = 80;

const curso5 = {
  id: id('75'),
  nombre: 'Pulso',
  descripcion: 'Tocá a tiempo con el metrónomo hasta tocar Oda a la alegría a tiempo.',
  lecciones: [
    conClave('pulso-con-palmas', clase('El pulso',
      consignas([
        consigna('Esperá la cuenta y aplaudí con cada clic.', ritmo('Consigna 1 · Un aplauso por clic', UN_CLIC)),
        consigna('Aplaudí con el clic y acompañá cada subida de velocidad.', ritmo('Consigna 2 · Subir de a poco', SUBIR_DE_A_POCO)),
      ]),
      { objetivo: 'Aplaudir justo con el clic del metrónomo y acompañarlo cuando acelera.',
        destacado: 'Aplaudí justo con el clic, ni antes ni después.' })),

    conClave('pulso-una-cuerda-por-clic', clase('Una cuerda por clic',
      consignas([
        consigna(CUERDA_6_EN_CADA_CLIC, ritmo('Consigna 1 · Un golpe por clic', UN_CLIC, { con: 'guitarra' })),
        consigna(CUERDA_6_EN_CADA_CLIC, ritmo('Consigna 2 · Subir de a poco', SUBIR_DE_A_POCO, { con: 'guitarra' })),
      ]),
      { objetivo: 'Tocar con el pulgar justo con el clic, primero lento y después más rápido.',
        destacado: 'Igual que con las palmas: justo con el clic, ni antes ni después.' })),

    conClave('independencia-de-dedos', clase('Independencia: 1-2-3',
      consignas([
        consigna(PISAR_CON_DEDO, secuencia('Consigna 1 · Nota por nota', notas(INDEPENDENCIA))),
        consigna(A_LA_LINEA, aTempo('Consigna 2 · A tiempo', INDEPENDENCIA, BPM_INDEPENDENCIA, INDEPENDENCIA.map(() => 1))),
      ]),
      { objetivo: 'Mover cada dedo por separado y a tiempo, sin arrastrar a los otros.',
        destacado: `Dejá apoyado el dedo que ya pisaste mientras baja el siguiente. ${X05}` })),

    conClave('oda-a-la-alegria-a-tiempo', clase('Oda a la alegría, a tiempo',
      aTempo('Oda a la alegría', ODA, BPM_ODA, ODA_DURACIONES),
      { objetivo: 'Tocar la melodía a tiempo, a la velocidad final.',
        destacado: `Tocá cada nota justo cuando llega a la línea. Si te perdés una, seguí con la siguiente. ${X05}`,
        instrucciones: [A_LA_LINEA] })),
  ],
};

// ═════════════════════════ CURSO 6 · PRIMEROS ACORDES ═════════════════════════

const curso6 = {
  id: id('76'),
  nombre: 'Primeros acordes',
  descripcion: 'Armá Mim, Mi, Lam y La, y aprendé a cambiar entre ellos.',
  lecciones: [
    conClave('acorde-mi-menor', claseDeAcorde('Mim', 'Mim', { objetivo: 'Armar el primer acorde y que suenen limpias las 6 cuerdas.', destacado: 'Dedos arqueados: que suenen las 6 cuerdas.', primeraCuerda: 6 })),
    conClave('acorde-mi-mayor', claseDeAcorde('Mi', 'Mi', { objetivo: 'Armar el Mi y que suenen limpias las 6 cuerdas.', destacado: 'El Mim + el índice en la cuerda 3, traste 1.', primeraCuerda: 6 })),
    conClave('acorde-la-menor', claseDeAcorde('Lam', 'Lam', { objetivo: 'Armar el Lam y que suenen limpias las cuerdas de la 5 a la 1.', destacado: 'La forma de Mi, una cuerda más abajo. La cuerda 6 no se toca.', primeraCuerda: 5 })),
    conClave('acorde-la-mayor', claseDeAcorde('La', 'La', { objetivo: 'Armar el La y que suenen limpias las cuerdas de la 5 a la 1.', destacado: 'Tres dedos en fila en el traste 2: cuerdas 4, 3 y 2. La cuerda 6 no se toca.', primeraCuerda: 5 })),

    conClave('cambios-mi-menor-mi-mayor-la-menor', claseDeCambios('Cambios fáciles', [
      ['Los dedos 2 y 3 no se mueven: solo entra y sale el índice.', 'Mim', 'Mi'],
      ['La forma entera baja o sube una cuerda: los tres dedos se mueven juntos.', 'Mi', 'Lam'],
      ['Los dedos 2 y 3 bajan juntos una cuerda y, en Lam, se suma el índice.', 'Mim', 'Lam'],
    ], { objetivo: 'Cambiar entre Mim, Mi y Lam sin rearmar los acordes, dejando quietos los dedos que se repiten.', destacado: DEDO_FIJO })),

    conClave('cambio-mi-menor-la-mayor', claseDeCambioEnBloque('Cambio Mim ↔ La', 'Mim', 'La', 'Cambiar entre Mim y La, el cambio que usa Será en el curso 7.')),
  ],
};

// ═════════════════════════ CURSO 7 · PRIMER RASGUEO ═════════════════════════

const curso7 = {
  id: id('77'),
  nombre: 'Primer rasgueo',
  descripcion: 'Tocá el estribillo de Será (Las Pelotas), rasgueando La y Mim a tiempo.',
  lecciones: [
    conClave('sera-aprender', claseDeAprenderCancion('Será: acordes y cambio', 'sera', { nombreCancion: 'Será', objetivo: 'Repasar La y Mim dentro de la canción y el cambio entre ellos, sin tiempo.' })),
    conClave('sera-a-tiempo', claseDeCancionATiempo('Será: el estribillo a tiempo', 'sera', {
      instruccion: UN_RASGUEO_POR_ACORDE,
      objetivo: 'Tocar el estribillo de Será a la velocidad original, con un rasgueo por acorde.',
      destacado: CUATRO_TIEMPOS,
    })),
  ],
};

// ═════════════════════════ CURSO 8 · RE Y RASGUEO DE 4 GOLPES ═════════════════════════

const curso8 = {
  id: id('78'),
  nombre: 'Re y rasgueo de 4 golpes',
  descripcion: 'Sumá el Re y tocá Horse With No Name (America), rasgueando un golpe por tiempo.',
  lecciones: [
    conClave('acorde-re-mayor', claseDeAcorde('Re', 'Re', { objetivo: 'Armar el Re y que suenen limpias las cuerdas de la 4 a la 1.', destacado: 'Un triángulo en las cuerdas 3, 2 y 1. La 6 y la 5 no se tocan.', primeraCuerda: 4 })),
    conClave('cambio-mi-menor-re-mayor', claseDeCambioEnBloque('Cambio Mim ↔ Re', 'Mim', 'Re', 'Cambiar entre Mim y Re, el cambio de la canción.')),

    conClave('rasgueo-de-cuatro-golpes', clase('Rasgueo de 4 golpes',
      ritmo('Rasgueo con las cuerdas apagadas', [[100, 4]], { con: 'guitarra' }),
      { objetivo: 'Rasguear un golpe por tiempo, parejo y sin frenar la mano.',
        destacado: 'Mano que pisa apoyada, sin apretar: que suene seco. Un golpe por clic.',
        instrucciones: ['Esperá la cuenta y rasgueá con el pulgar un golpe por clic.'] })),

    conClave('horse-with-no-name-aprender', claseDeAprenderCancion('Horse With No Name: aprender', 'horse-with-no-name', { nombreCancion: 'Horse With No Name', objetivo: 'Repasar Mim y Re dentro de la canción y el cambio entre ellos, sin tiempo.' })),
    conClave('horse-with-no-name-a-tiempo', claseDeCancionATiempo('Horse With No Name a tiempo', 'horse-with-no-name', {
      instruccion: CUATRO_POR_ACORDE,
      objetivo: 'Tocar Horse With No Name con 4 golpes por compás, a la velocidad original.',
      destacado: CUATRO_GOLPES,
    })),
  ],
};

// ═════════════════════════ CURSO 9 · SOL Y DO ═════════════════════════

const curso9 = {
  id: id('79'),
  nombre: 'Sol y Do',
  descripcion: 'Sumá el Sol y el Do hasta tocar El fantasma (Árbol), con un golpe por compás.',
  lecciones: [
    conClave('acorde-sol-mayor', claseDeAcorde('Sol', 'Sol', { objetivo: 'Armar el Sol y que suenen limpias las 6 cuerdas.', destacado: 'Dedos 2 y 1 en las cuerdas 6 y 5, el 3 en la 1. Arqueados: que suenen las 3 del medio.', primeraCuerda: 6 })),
    conClave('acorde-do-mayor', claseDeAcorde('Do', 'Do', { objetivo: 'Armar el Do y que suenen limpias las cuerdas 5 a 1.', destacado: 'Como el Lam, pero el dedo 3 va a la cuerda 5, traste 3. La cuerda 6 no se toca.', primeraCuerda: 5 })),
    conClave('cambio-sol-re', claseDeCambioEnBloque('Cambio Sol ↔ Re', 'Sol', 'Re', 'Pasar de Sol a Re y volver, sin frenar entre acorde y acorde.')),
    conClave('cambio-do-sol', claseDeCambioEnBloque('Cambio Do ↔ Sol', 'Do', 'Sol', 'Pasar de Do a Sol y volver, sin frenar entre acorde y acorde.')),
    conClave('el-fantasma-aprender', claseDeAprenderCancion('El fantasma: aprender', 'el-fantasma', { nombreCancion: 'El fantasma', objetivo: 'Repasar Sol, Re, Mim y Do dentro de la canción y todos sus cambios.', destacado: EN_BLOQUE })),
    conClave('el-fantasma-a-tiempo', claseDeCancionATiempo('El fantasma a tiempo', 'el-fantasma', { instruccion: UN_RASGUEO_POR_ACORDE, vueltas: 4, objetivo: 'Tocar El fantasma a la velocidad original, con un rasgueo por acorde.', destacado: CUATRO_TIEMPOS })),
  ],
};

// ═════════════════════════ CURSO 10 · REM Y FA7M ═════════════════════════

const curso10 = {
  id: id('80'),
  nombre: 'Rem y Fa7M',
  descripcion: 'Sumá el Rem y el Fa7M, el Fa fácil, hasta tocar la estrofa y el estribillo de When I Was Your Man (Bruno Mars), con cuatro golpes por compás.',
  lecciones: [
    conClave('acorde-re-menor', claseDeAcorde('Rem', 'Rem', { objetivo: 'Armar el Rem y que suenen limpias las cuerdas 4 a 1.', destacado: 'El dedo 3 va como en el Re. Las cuerdas 6 y 5 no se tocan.', primeraCuerda: 4 })),
    conClave('acorde-fa-septima-mayor', claseDeAcorde('Fa7M', 'Fa7M', { objetivo: 'Armar el Fa7M y que suenen limpias las cuerdas 4 a 1.', destacado: 'Como el Do, pero los dedos 3 y 2 bajan una cuerda. La cuerda 1 suena al aire.', primeraCuerda: 4 })),
    conClave('cambios-con-re-menor', claseDeCambios('Cambios con Rem', [
      ['Los dedos 1 y 2 bajan una cuerda en el mismo traste; el 3 salta a la cuerda 2.', 'Do', 'Rem'],
      [TRES_EN_BLOQUE, 'Rem', 'Sol'],
    ], { objetivo: 'Pasar de Do a Rem y de Rem a Sol sin frenar entre acorde y acorde.', destacado: EN_BLOQUE })),
    conClave('cambios-con-fa-septima-mayor', claseDeCambios('Cambios con Fa7M', [
      ['El dedo 1 no se mueve: los dedos 3 y 2 bajan juntos una cuerda.', 'Do', 'Fa7M'],
      [TRES_EN_BLOQUE, 'Fa7M', 'Sol'],
    ], { objetivo: 'Pasar de Do a Fa7M y de Fa7M a Sol sin frenar entre acorde y acorde.', destacado: DEDO_FIJO })),
    conClave('when-i-was-your-man-aprender', claseDeAprenderCancion('When I Was Your Man: aprender', 'when-i-was-your-man', { nombreCancion: 'When I Was Your Man', objetivo: 'Repasar Lam, Do, Rem, Sol y Fa7M dentro de la canción y todos sus cambios.', destacado: FIJO_O_BLOQUE })),
    conClave('when-i-was-your-man-a-tiempo', claseDeCancionATiempo('When I Was Your Man a tiempo', 'when-i-was-your-man', {
      instruccion: CUATRO_POR_ACORDE,
      objetivo: 'Tocar la estrofa y el estribillo de When I Was Your Man a la velocidad original, rasgueando un golpe por tiempo.',
      destacado: CUATRO_GOLPES,
    })),
  ],
};

// ═════════════════════════ CURSO 11 · MI7 Y SI7 ═════════════════════════

const curso11 = {
  id: id('81'),
  nombre: 'Mi7 y Si7',
  descripcion: 'Sumá el Mi7 y el Si7 hasta tocar Flaca y Cuando no estás (Andrés Calamaro), con un golpe por compás.',
  lecciones: [
    conClave('acorde-mi-septima', claseDeAcorde('Mi7', 'Mi7', {
      objetivo: 'Armar el Mi7 y que suenen limpias las 6 cuerdas, y pasar del Mi al Mi7 levantando un solo dedo.',
      destacado: 'Es el Mi sin el dedo 3. Los dedos 2 y 1 no se mueven.',
      primeraCuerda: 6,
      extra: [consigna('Armá el Mi y rasgueá. Levantá el dedo 3 y rasgueá el Mi7. Volvé a apoyarlo.', cambio('Mi', 'Mi7'))],
    })),
    conClave('acorde-si-septima', claseDeAcorde('Si7', 'Si7', { objetivo: 'Armar el Si7 y que suenen limpias las cuerdas 5 a 1.', destacado: 'El meñique va en la cuerda 1, traste 2. Dedos arqueados: la cuerda 2 tiene que sonar al aire.', primeraCuerda: 5 })),
    conClave('cambios-con-mi-septima', claseDeCambios('Cambios con Mi7', [
      ['Como Mi ↔ Lam: los dedos 2 y 1 bajan juntos una cuerda y en el Lam se suma el dedo 3.', 'Mi7', 'Lam'],
      [TODA_LA_MANO, 'Do', 'Mi7'],
      [TODA_LA_MANO, 'Mi7', 'Fa7M'],
    ], { objetivo: 'Pasar del Mi7 al Lam, del Do al Mi7 y del Mi7 al Fa7M sin frenar entre acorde y acorde.', destacado: EN_BLOQUE })),
    conClave('cambios-con-si-septima', claseDeCambios('Cambios con Si7', [
      ['El dedo 2 no se mueve de la cuerda 5: los otros entran y salen.', 'Mim', 'Si7'],
      [TODA_LA_MANO, 'Sol', 'Si7'],
    ], { objetivo: 'Pasar de Mim a Si7 y de Sol a Si7 sin frenar entre acorde y acorde.', destacado: DEDO_FIJO })),
    conClave('flaca-aprender', claseDeAprenderCancion('Flaca: aprender', 'flaca', { nombreCancion: 'Flaca', objetivo: 'Repasar Sol, Si7, Mim, Do y Re dentro de la canción y todos sus cambios.', destacado: FIJO_O_BLOQUE })),
    // `rasgueo` pisa el de la canción: un solo golpe por compás
    conClave('flaca-a-tiempo', claseDeCancionATiempo('Flaca a tiempo', 'flaca', { instruccion: UN_RASGUEO_POR_ACORDE, rasgueo: 'D-------', vueltas: 2, objetivo: 'Tocar Flaca a la velocidad original, con un rasgueo por acorde.', destacado: CUATRO_TIEMPOS })),
    conClave('cuando-no-estas-aprender', claseDeAprenderCancion('Cuando no estás: aprender', 'cuando-no-estas', { nombreCancion: 'Cuando no estás', objetivo: 'Repasar Do, Lam, Rem, Sol, Mi7 y Fa7M dentro de la canción y todos sus cambios.', destacado: FIJO_O_BLOQUE })),
    conClave('cuando-no-estas-a-tiempo', claseDeCancionATiempo('Cuando no estás a tiempo', 'cuando-no-estas', { instruccion: UN_RASGUEO_POR_ACORDE, objetivo: 'Tocar la estrofa y el estribillo de Cuando no estás a la velocidad original, con un rasgueo por acorde.', destacado: CUATRO_TIEMPOS })),
  ],
};

// ═════════════════════════ CURSO 12 · RASGUEO ABAJO-ARRIBA ═════════════════════════

const FLECHAS = 'Armá el Mim y rasgueá siguiendo las flechas.';

// Clase de un patrón de rasgueo en corcheas: despacio y más rápido
const claseDeRasgueo = (titulo, patron, { instruccion = FLECHAS, direcciones, objetivo, destacado }) =>
  clase(titulo, consignas([['Consigna 1 · Despacio', 60], ['Consigna 2 · Más rápido', 80]].map(([nombre, bpm]) =>
    consigna(instruccion, ritmo(nombre, [[bpm, 4]], { con: 'guitarra', subdivision: 2, patron, ...(direcciones ? { direcciones } : {}) })))),
  { objetivo, destacado });

const curso12 = {
  id: id('82'),
  nombre: 'Rasgueo abajo-arriba',
  descripcion: 'Aprendé el rasgueo abajo-arriba hasta tocar Flaca (Andrés Calamaro) con el fogonero.',
  lecciones: [
    conClave('rasgueo-abajo-arriba-parejo', claseDeRasgueo('Abajo-arriba parejo', [1, 1, 1, 1, 1, 1, 1, 1], {
      instruccion: 'Armá el Mim y rasgueá abajo y arriba siguiendo las flechas.',
      objetivo: 'Rasguear abajo en cada tiempo y arriba en cada «y», con la mano en movimiento constante.',
      destacado: 'La mano no para: baja en cada número y sube en cada «y».',
    })),
    conClave('rasgueo-fogonero', claseDeRasgueo('El fogonero', [1, 0, 1, 1, 0, 1, 1, 0], {
      objetivo: 'Rasguear el fogonero, D-DU-UD- (↓ · ↓ ↑ · ↑ ↓ ·), con la mano en movimiento constante.',
      destacado: 'En los huecos la mano se mueve igual, pero pasa sin tocar las cuerdas.',
    })),
    // `direcciones`: este patrón no alterna abajo y arriba de forma pareja
    conClave('rasgueo-dos-abajo-dos-arriba', claseDeRasgueo('El patrón D-D-UUDD', [1, 0, 1, 0, 1, 1, 1, 1], {
      direcciones: ['D', null, 'D', null, 'U', 'U', 'D', 'D'],
      objetivo: 'Rasguear D-D-UUDD con la mano firme.',
      destacado: 'Dos arriba seguidos y dos abajo seguidos: la mano no va y viene pareja. Mirá las flechas.',
    })),
    conClave('flaca-con-fogonero', claseDeCancionATiempo('Flaca con el fogonero', 'flaca', {
      instruccion: 'Rasgueá el fogonero en cada acorde, siguiendo las flechas.', rasgueo: 'D-DU-UD-', vueltas: 2,
      objetivo: 'Tocar Flaca a la velocidad original con el fogonero.',
      destacado: `Usá el hueco del final para cambiar de acorde. ${X05}`,
    })),
  ],
};

// ═════════════════════════ CURSO 13 · CEJILLA ═════════════════════════

// Estas clases se pueden dejar con «no me sale»; `formaAprendida` es la forma de Fa que enseña cada una
const datosDeFa = (forma) => ({ noMeSale: true, formaAprendida: { acorde: 'Fa', posiciones: ACORDES[forma] } });
// En los cambios finales se llama «Fa» y trae la forma fácil como base (ver `acordeSegunAprobado`)
const FA_FINAL = acorde('Fa', 'Fa7M');

const curso13 = {
  id: id('83'),
  nombre: 'Cejilla',
  descripcion: 'Aprendé la cejilla de a pasos, desde el Fa7M hasta el Fa completo, y llegá hasta donde puedas.',
  lecciones: [
    conClave('repaso-fa-septima-mayor', claseDeAcorde('Fa7M', 'Fa7M', { objetivo: 'Volver a armar el Fa7M, el punto de partida de todos los Fa del curso.', destacado: 'Desde acá sale cada Fa del curso: el dedo 2 se queda siempre en la cuerda 3, traste 2.', primeraCuerda: 4, datos: datosDeFa('Fa7M') })),
    conClave('fa-con-cejilla-chica', claseDeAcorde('Fa con cejilla en 1 y 2', 'Fa', {
      forma: 'Fa (1 y 2)', primeraCuerda: 4, datos: datosDeFa('Fa (1 y 2)'),
      objetivo: 'Apretar las cuerdas 1 y 2 con el dedo 1 y que suenen limpias las cuerdas 4 a 1.',
      destacado: 'Armá el Fa7M y acostá el dedo 1 hasta la cuerda 1. Apretá cerca del traste. Es difícil: si no sale, volvé otro día.',
      extra: [consigna('Armá el Fa7M y rasgueá. Acostá el dedo 1 hasta la cuerda 1 y rasgueá el Fa. Volvé a levantarlo.', cambio('Fa7M', acorde('Fa', 'Fa (1 y 2)')))],
    })),
    conClave('fa-con-bajo-en-la-quinta', claseDeAcorde('Fa con bajo en la 5', 'Fa', {
      forma: 'Fa con bajo en la 5', primeraCuerda: 5, datos: datosDeFa('Fa con bajo en la 5'),
      objetivo: 'Armar el Fa de 5 cuerdas y que suenen limpias las cuerdas 5 a 1.',
      destacado: 'El dedo 3 baja a la cuerda 5 y el meñique toma su lugar en la 4. Es difícil: si no sale, volvé otro día.',
      extra: [consigna('Pasá del Fa de la clase anterior al Fa con bajo y volvé, rasgueando cada uno.', cambio('Fa (1 y 2)', 'Fa con bajo en la 5'))],
    })),
    conClave('fa-completo', claseDeAcorde('Fa completo', 'Fa', {
      forma: 'Fa completo', primeraCuerda: 6, datos: datosDeFa('Fa completo'),
      objetivo: 'Armar el Fa completo y que suenen limpias las 6 cuerdas.',
      destacado: 'El dedo 1 bien derecho sobre el traste 1, apenas de costado. Es la cejilla más difícil: si no sale, volvé otro día.',
      extra: [consigna('Pasá del Fa de 5 cuerdas al Fa completo y volvé, rasgueando cada uno.', cambio('Fa con bajo en la 5', 'Fa completo'))],
    })),
    // `acordeSegunAprobado`: se usa la forma de Fa más avanzada que el alumno haya aprobado
    conClave('cambios-con-fa', clase('Cambios con Fa',
      { ...consignas([
        consigna('El dedo 1 no se mueve de la cuerda 2, traste 1: los otros cambian de lugar.', cambio('Do', FA_FINAL)),
        consigna('El dedo 1 tampoco se mueve: los otros cambian de lugar.', cambio('Lam', FA_FINAL)),
        consigna(TODA_LA_MANO, cambio(FA_FINAL, 'Sol')),
      ]), acordeSegunAprobado: 'Fa' },
      { objetivo: 'Pasar del Fa a los acordes que más lo acompañan sin frenar entre acorde y acorde.', destacado: DEDO_FIJO })),
  ],
};

// ───────────────────────── Armado final ─────────────────────────

const PLAN = [curso1, curso2, curso3, curso4, curso5, curso6, curso7, curso8, curso9, curso10, curso11, curso12, curso13];

function armarCursos() {
  return PLAN.map((curso, i) => {
    const orden = i + 1;
    const lecciones = curso.lecciones.map(({ titulo, ...l }, j) => ({
      ...l,
      nombre: `${orden}.${j + 1} · ${titulo}`,
    }));
    return { id: curso.id, nombre: curso.nombre, descripcion: curso.descripcion, nivel: 'principiante', orden, lecciones, instrumento_id: GUITARRA };
  });
}

export const CURSOS = armarCursos();

// ───────────────────────── Controles ─────────────────────────
// Errores que la base no detecta pero que harían que la app ignore la práctica sin avisar,
// o que rompen las reglas del temario.

const textosDeClase = (l) => [
  l.texto_destacado, ...l.instrucciones,
  ...(l.practica.tipo === 'consignas' ? l.practica.consignas.map((c) => c.instruccion) : []),
].filter(Boolean);

// Las partes de una práctica: sus consignas o, si no tiene, ella misma
const practicasDeClase = (pr) => (pr?.tipo === 'consignas' ? pr.consignas : [pr].filter(Boolean));
// Ids de las canciones que usa una práctica
export const cancionesDePractica = (pr) => practicasDeClase(pr).filter((parte) => parte.tipo === 'cancion').map((parte) => parte.cancionId);

// Palabras en minúscula separadas por guiones, sin números de orden
const FORMATO_CLAVE = /^[a-z]+(-[a-z]+)*$/;

function controlarPractica(nombre, pr, errores) {
  if (pr.tipo === 'secuencia') {
    if (pr.pasos.length < 3) errores.push(`${nombre}: una secuencia necesita al menos 3 pasos`);
    if (pr.pasos.some((paso) => paso.posiciones.some((pos) => pos.cuerda < 1 || pos.cuerda > 6))) errores.push(`${nombre}: cuerda inválida`);
    if (pr.tempo && pr.tempo.duraciones.length !== pr.pasos.length) errores.push(`${nombre}: el tempo tiene ${pr.tempo.duraciones.length} duraciones para ${pr.pasos.length} notas`);
    if (pr.tempo && pr.pasos.some((paso) => paso.tipo !== 'nota')) errores.push(`${nombre}: un riff a tempo solo puede tener notas sueltas`);
  }
  if (pr.tipo === 'ritmo' && pr.patron && pr.patron.length !== pr.compas * (pr.subdivision || 1)) errores.push(`${nombre}: el patrón no coincide con el compás`);
  if (pr.tipo === 'notasAlAzar') {
    const [veces, grupos, de] = pr.vecesPorCuerda ? [pr.vecesPorCuerda, pr.cuerdas.length, 'cuerdas'] : [pr.vecesPorTraste, pr.trastes.length, 'trastes'];
    if (veces * grupos !== pr.cantidad) errores.push(`${nombre}: ${pr.cantidad} notas no se reparten parejo entre ${grupos} ${de}`);
    if (pr.cuerdas.length * pr.trastes.length < 2) errores.push(`${nombre}: con una sola nota posible no se puede evitar repetirla`);
  }
}

(() => {
  const errores = [];
  const nombres = new Set();
  const claves = new Set();
  for (const curso of CURSOS) {
    for (const l of curso.lecciones) {
      if (nombres.has(l.nombre)) errores.push(`Nombre repetido: ${l.nombre}`);
      nombres.add(l.nombre);
      if (!FORMATO_CLAVE.test(l.clave ?? '')) errores.push(`${l.nombre}: falta la clave o tiene un formato inválido`);
      if (claves.has(l.clave)) errores.push(`Clave repetida: ${l.clave}`);
      claves.add(l.clave);
      if (l.instrucciones.length === 0) errores.push(`${l.nombre}: faltan instrucciones`);
      // Regla del temario: los textos en pantalla nunca dicen "la app"
      for (const texto of [...textosDeClase(l), ...practicasDeClase(l.practica).map((c) => c.nombre)].filter(Boolean)) {
        if (/\bla app\b/i.test(texto)) errores.push(`${l.nombre}: un texto en pantalla dice "la app": ${texto}`);
      }
      const partes = practicasDeClase(l.practica);
      if (l.practica.tipo === 'consignas' && partes.some((c) => !c.instruccion)) errores.push(`${l.nombre}: hay una consigna sin instrucción`);
      partes.forEach((pr, i) => controlarPractica(`${l.nombre} (consigna ${i + 1})`, pr, errores));
      // Regla del temario: toda clase con x0.5 cierra el recordatorio invitando a usarlo
      const permiteX05 = partes.some((pr) => pr.escalon || pr.tempo?.escalon);
      if (permiteX05 && !l.texto_destacado?.endsWith(X05)) errores.push(`${l.nombre}: el recordatorio tiene que terminar con «${X05}»`);
    }
  }
  if (errores.length) throw new Error(`Cursos de guitarra con errores:\n- ${errores.join('\n- ')}`);
})();
