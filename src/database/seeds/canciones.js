// Archivo: src/database/seeds/canciones.js
// Catálogo de canciones de la sección Práctica. Se carga con: npm run seed:canciones
// No lleva letras: tienen derechos de autor. Los acordes van en cifrado americano (Em, C, G…).
//
// `progresion`: un elemento por compás (4/4), con sus acordes y su rasgueo:
//   - acordes: "Em" o "Em C" (dos acordes = medio compás cada uno).
//   - rasgueo: 8 corcheas, "1 y 2 y 3 y 4 y", o 16 semicorcheas, "1 e y a 2 e y a…".
//     D = ↓ abajo, U = ↑ arriba, X = golpe apagado, - = la mano pasa sin tocar. Con dos acordes, las 4 primeras corcheas son del primero y
//     las 4 últimas del segundo: cada acorde tiene su propio rasgueo. Si no duran lo mismo, un
//     "|" marca dónde cambia: 'DD|UUDDDU' = 2 corcheas del primero y 6 del segundo.
// `formas`: solo si la canción usa otra forma de un acorde (Wonderwall). Las demás salen de FORMAS.
// `bpm` es el tempo del original (verificado en Tunebat, SongBPM, GetSongBPM y Karaoke Version, nov. 2026).

// Cómo se arma cada acorde. Cuerda 1 = Mi agudo; las cuerdas que no se tocan no aparecen.
// Con capo, el traste 0 es el capo: las formas son las mismas y suenan más agudas.
const p = (cuerda, traste, dedo) => (traste === 0 ? { cuerda, traste } : { cuerda, traste, dedo });
export const FORMAS = {
  Em: [p(6, 0), p(5, 2, 2), p(4, 2, 3), p(3, 0), p(2, 0), p(1, 0)],
  Am: [p(5, 0), p(4, 2, 2), p(3, 2, 3), p(2, 1, 1), p(1, 0)],
  C: [p(5, 3, 3), p(4, 2, 2), p(3, 0), p(2, 1, 1), p(1, 0)],
  G: [p(6, 3, 2), p(5, 2, 1), p(4, 0), p(3, 0), p(2, 0), p(1, 3, 3)],
  D: [p(4, 0), p(3, 2, 1), p(2, 3, 3), p(1, 2, 2)],
  A: [p(5, 0), p(4, 2, 1), p(3, 2, 2), p(2, 2, 3), p(1, 0)],
  E: [p(6, 0), p(5, 2, 2), p(4, 2, 3), p(3, 1, 1), p(2, 0), p(1, 0)],
  B7: [p(5, 2, 2), p(4, 1, 1), p(3, 2, 3), p(2, 0), p(1, 2, 4)],
  // Con cejilla en el traste 2 (de la 5ta a la 1ra)
  Bm: [p(5, 2, 1), p(4, 4, 3), p(3, 4, 4), p(2, 3, 2), p(1, 2, 1)],
  // Do con el Sol en el bajo
  'C/G': [p(6, 3, 3), p(5, 3, 4), p(4, 2, 2), p(3, 0), p(2, 1, 1), p(1, 0)],
  // Con cejilla en el traste 1
  F: [p(6, 1, 1), p(5, 3, 3), p(4, 3, 4), p(3, 2, 2), p(2, 1, 1), p(1, 1, 1)],
  Fm: [p(6, 1, 1), p(5, 3, 3), p(4, 3, 4), p(3, 1, 1), p(2, 1, 1), p(1, 1, 1)],
  // Con cejilla en el traste 3
  Gm: [p(6, 3, 1), p(5, 5, 3), p(4, 5, 4), p(3, 3, 1), p(2, 3, 1), p(1, 3, 1)],
  Cm: [p(5, 3, 1), p(4, 5, 3), p(3, 5, 4), p(2, 4, 2), p(1, 3, 1)],
  Em7: [p(6, 0), p(5, 2, 1), p(4, 2, 2), p(3, 0), p(2, 3, 3), p(1, 3, 4)],
  Dsus4: [p(4, 0), p(3, 2, 1), p(2, 3, 3), p(1, 3, 4)],
  A7sus4: [p(5, 0), p(4, 2, 1), p(3, 0), p(2, 3, 3), p(1, 3, 4)],
  Dm: [p(4, 0), p(3, 2, 2), p(2, 3, 3), p(1, 1, 1)],
  E7: [p(6, 0), p(5, 2, 2), p(4, 0), p(3, 1, 1), p(2, 0), p(1, 0)],
  Fmaj7: [p(4, 3, 3), p(3, 2, 2), p(2, 1, 1), p(1, 0)],
};

// Todos los compases con el mismo rasgueo
const conRasgueo = (rasgueo, compases) => compases.map((acordes) => ({ acordes, rasgueo }));

const CANCIONES_BASE = [
  {
    id: 'de-musica-ligera', titulo: 'De música ligera', artista: 'Soda Stereo', bpm: 124, capo: 0, // original
    // En semicorcheas, 2 tiempos cada acorde. El primero: ↓ en el 1 y ↓ en el 2. El segundo, más
    // rápido: ↑ ↑ ↓ ↓ ↓ ↑ desde la "e" del 3, que se completa con el ↓ del acorde siguiente.
    //            1 e y a 2 e y a 3 e y a 4 e y a
    progresion: conRasgueo('D---D----UUDDDU-', ['Em C', 'G D']),
    consejo: 'Dos acordes por compás, 2 tiempos cada uno: el primero tranquilo (↓ ↓) y el segundo rápido (↑ ↑ ↓ ↓ ↓ ↑), que termina en el ↓ del acorde siguiente.',
  },
  {
    id: 'lamento-boliviano', titulo: 'Lamento boliviano', artista: 'Enanitos Verdes', bpm: 124, capo: 0,
    progresion: conRasgueo('D-DU-UDU', ['Em', 'Em', 'Bm', 'Bm', 'Am', 'Am', 'Em', 'B7']),
    consejo: 'Bm lleva cejilla en el traste 2. B7 te lleva de vuelta a Em.',
  },
  {
    id: 'flaca', titulo: 'Flaca', artista: 'Andrés Calamaro', bpm: 109, capo: 0,
    progresion: conRasgueo('D-DU-UDU', ['G', 'B7', 'Em', 'C', 'G', 'D', 'G', 'D']),
    consejo: 'Tranquila y sin apuro: dejá sonar cada acorde.',
  },
  {
    id: 'arrancarmelo', titulo: 'Arrancármelo', artista: 'WOS', bpm: 82, capo: 0,
    progresion: conRasgueo('D-DU-UDU', ['C/G', 'F', 'Fm', 'Gm']),
    notaRasgueo: 'En las primeras 2 estrofas, un solo golpe ↓ por acorde.',
    consejo: 'F, Fm y Gm llevan cejilla. De F a Fm solo se mueve un dedo.',
  },
  {
    // Publicada a 87 BPM, pero cada acorde dura 2 de esos tiempos y se rasguea en semicorcheas.
    // Contada al doble (174) entra en el formato de la app: un acorde por compás y 8 golpes cada uno.
    id: 'wonderwall', titulo: 'Wonderwall', artista: 'Oasis', bpm: 174, capo: 2,
    // El rasgueo cambia en cada compás
    progresion: [
      { acordes: 'Em7', rasgueo: 'D-D-D---' },
      { acordes: 'G', rasgueo: 'DUDUD-D-' },
      { acordes: 'Dsus4', rasgueo: 'DUDUD-D-' },
      { acordes: 'A7sus4', rasgueo: 'DUUUDUDU' },
    ],
    // En Wonderwall el Sol se toca con los dedos 3 y 4 en las cuerdas 2 y 1, como en los demás acordes
    formas: { G: [p(6, 3, 2), p(5, 2, 1), p(4, 0), p(3, 0), p(2, 3, 3), p(1, 3, 4)] },
    consejo: 'Los dedos 3 y 4 quedan fijos en las cuerdas 2 y 1 en los cuatro acordes: no los levantes.',
  },
  {
    id: 'creep', titulo: 'Creep', artista: 'Radiohead', bpm: 92, capo: 0,
    progresion: conRasgueo('DDUUDDUD', ['G', 'G', 'B7', 'B7', 'C', 'C', 'Cm', 'Cm']), // dos compases por acorde
    consejo: 'Cm lleva cejilla en el traste 3. De C a Cm la mano sube por el mástil.',
  },
  {
    id: 'riptide', titulo: 'Riptide', artista: 'Vance Joy', bpm: 102, capo: 1,
    progresion: conRasgueo('D-DUDUD-', ['Am', 'G', 'C', 'C']),
    consejo: 'Tres acordes abiertos y un rasgueo con mucho movimiento.',
  },
  {
    id: 'stand-by-me', titulo: 'Stand By Me', artista: 'Ben E. King', bpm: 118, capo: 2,
    progresion: conRasgueo('DUXUDUXU', ['G', 'G', 'Em', 'Em', 'C', 'D', 'G', 'G']), // vuelta de 8 compases
    consejo: 'La X es un golpe apagado: apoyá la palma sobre las cuerdas al rasguear.',
  },

  // Las siguientes son versiones simplificadas para aprender: un acorde por compás y un golpe ↓ por tiempo (negras).
  // Los tempos son los del original (los marcados con ~ son aproximados). Capo 0 en todas: no se verificó
  // un capo distinto. Fuentes del tempo: Tunebat, SongBPM, Hooktheory, Klang.io, Musicnotes y Karaoke Version (nov. 2026).
  {
    id: 'horse-with-no-name', titulo: 'Horse With No Name', artista: 'America', bpm: 125, capo: 0, // original ~125 (A CONFIRMAR con la grabación)
    progresion: conRasgueo('D-D-D-D-', ['Em', 'D', 'Em', 'D', 'Em', 'D', 'Em', 'D']),
    consejo: 'Solo dos acordes, Em y D: un golpe hacia abajo por tiempo y cambiá de acorde en cada compás.',
  },
  {
    // Curso 7 (MDs/temario-definitivo.md): solo el estribillo, en La – Mim (medio tono más abajo que la
    // grabación, que está en Si♭). Un compás de 4 tiempos por acorde y un solo golpe ↓ por compás.
    // Sin letra. A CONFIRMAR con la grabación: los compases por acorde y el tempo de 128 BPM.
    id: 'sera', titulo: 'Será', artista: 'Las Pelotas', bpm: 128, capo: 0, // A CONFIRMAR
    progresion: conRasgueo('D-------', ['A', 'Em', 'A', 'Em', 'A', 'Em', 'A', 'Em']),
    consejo: 'Dos acordes, La y Mim: un solo golpe hacia abajo al empezar cada compás. Usá los últimos tiempos para preparar el cambio.',
  },
  {
    id: 'oye-como-va', titulo: 'Oye cómo va', artista: 'Santana (versión de Tito Puente)', bpm: 128, capo: 0, // original ~128 (aproximado)
    progresion: conRasgueo('D-D-D-D-', ['Am', 'D', 'Am', 'D', 'Am', 'D', 'Am']),
    consejo: 'Am y D se alternan sin parar: el truco es hacer el cambio a tiempo, sin frenar el brazo.',
  },
  {
    id: 'three-little-birds', titulo: 'Three Little Birds', artista: 'Bob Marley', bpm: 74, capo: 0,
    progresion: conRasgueo('D-D-D-D-', ['A', 'D', 'A', 'D', 'A', 'E', 'A', 'D', 'A', 'E', 'A', 'D', 'A']),
    consejo: 'Tranquila, estilo reggae: dejá sonar cada acorde y no apures los cambios.',
  },
  {
    id: 'knockin-on-heavens-door', titulo: "Knockin' on Heaven's Door", artista: 'Bob Dylan', bpm: 70, capo: 0,
    progresion: conRasgueo('D-D-D-D-', ['G D', 'Am', 'G D', 'C']), // Sol y Re comparten compás
    consejo: 'Sol y Re duran 2 tiempos cada uno; Am y C, el compás entero. Tempo lento, ideal para practicar los cambios.',
  },
  {
    id: 'zombie', titulo: 'Zombie', artista: 'The Cranberries', bpm: 84, capo: 0,
    progresion: conRasgueo('D-D-D-D-', ['Em', 'C', 'G', 'D', 'Em', 'C', 'G', 'D']),
    consejo: 'Los mismos cuatro acordes se repiten toda la canción: cuando los cambios salgan solos, probá tocar más fuerte en el estribillo.',
  },
  {
    id: 'wish-you-were-here', titulo: 'Wish You Were Here', artista: 'Pink Floyd', bpm: 122, capo: 0, // original ~122 (aproximado)
    progresion: conRasgueo('D-D-D-D-', ['Em', 'G', 'C', 'D', 'Am', 'G', 'D', 'C', 'Am', 'G']),
    consejo: 'Cinco acordes en una progresión clásica: tocala suave y dejá sonar cada acorde.',
  },
  // Canciones de los cursos 9 a 11
  {
    id: 'el-fantasma', titulo: 'El fantasma', artista: 'Árbol', bpm: 139, capo: 0, // A CONFIRMAR con la grabación
    progresion: conRasgueo('D-------', ['G', 'D', 'Em', 'C']),
    consejo: 'Sol, Re, Mim y Do, siempre en ese orden: un solo golpe hacia abajo al empezar cada compás. Usá los últimos tiempos para preparar el cambio.',
  },
  {
    id: 'when-i-was-your-man', titulo: 'When I Was Your Man', artista: 'Bruno Mars', bpm: 73, capo: 0,
    progresion: conRasgueo('D-D-D-D-', ['Am', 'C', 'Dm', 'G', 'C', 'Fmaj7', 'G', 'C']),
    consejo: 'Cuatro golpes hacia abajo por compás, uno por tiempo. El Fa va como Fa7M, sin cejilla: al pasar desde el Do, el dedo 1 no se mueve.',
  },
  {
    id: 'cuando-no-estas', titulo: 'Cuando no estás', artista: 'Andrés Calamaro', bpm: 104, capo: 0, // A CONFIRMAR con la grabación
    progresion: conRasgueo('D-------', ['C', 'Am', 'C', 'Am', 'Dm', 'G', 'C', 'E7', 'Am', 'Fmaj7', 'C', 'E7', 'Fmaj7', 'G']),
    consejo: 'Un solo golpe hacia abajo por compás. El Mi7 es el Mi sin el dedo 3, y el Fa va como Fa7M, sin cejilla.',
  },
];

// Género y dificultad de cada canción (la portada es una URL y queda vacía hasta tener las imágenes).
// dificultad: 'facil' | 'intermedia' | 'dificil'. La app arma los filtros con los géneros distintos.
const DATOS_EXTRA = {
  'de-musica-ligera': { genero: 'Rock nacional', dificultad: 'intermedia' },
  'lamento-boliviano': { genero: 'Rock nacional', dificultad: 'intermedia' },
  flaca: { genero: 'Rock nacional', dificultad: 'intermedia' },
  arrancarmelo: { genero: 'Hip hop', dificultad: 'dificil' }, // cejillas: F, Fm y Gm
  wonderwall: { genero: 'Rock alternativo', dificultad: 'intermedia' },
  creep: { genero: 'Rock alternativo', dificultad: 'intermedia' },
  riptide: { genero: 'Pop', dificultad: 'facil' },
  'stand-by-me': { genero: 'Soul', dificultad: 'facil' },
  'horse-with-no-name': { genero: 'Folk rock', dificultad: 'facil' },
  sera: { genero: 'Rock nacional', dificultad: 'facil' },
  'oye-como-va': { genero: 'Latin rock', dificultad: 'facil' },
  'three-little-birds': { genero: 'Reggae', dificultad: 'facil' },
  'knockin-on-heavens-door': { genero: 'Folk rock', dificultad: 'facil' },
  zombie: { genero: 'Rock alternativo', dificultad: 'facil' },
  'wish-you-were-here': { genero: 'Rock', dificultad: 'facil' },
  'el-fantasma': { genero: 'Rock nacional', dificultad: 'facil' },
  'when-i-was-your-man': { genero: 'Pop', dificultad: 'intermedia' },
  'cuando-no-estas': { genero: 'Rock nacional', dificultad: 'intermedia' },
};

export const CANCIONES = CANCIONES_BASE.map((c) => ({ portada: null, ...DATOS_EXTRA[c.id], ...c }));
