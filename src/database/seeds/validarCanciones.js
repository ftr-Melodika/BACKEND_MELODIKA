// Archivo: src/database/seeds/validarCanciones.js
// Revisa el catálogo de canciones (sin base de datos) y arma las formas de sus acordes.
import { FORMAS } from './canciones.js';
import { cancionesDePractica } from './cursosGuitarra.js';

// 8 corcheas o 16 semicorcheas, sin contar los "|" que marcan dónde cambia el acorde
const DIFICULTADES = ['facil', 'intermedia', 'dificil'];
const RASGUEO_VALIDO = /^([DUX-]{8}|[DUX-]{16})$/;

const acordesDeCompas = (compas) => compas.acordes.split(' ').filter(Boolean);

// Las formas de todos los acordes de la canción: las propias de la canción y, si no, las comunes
export function formasDeCancion(cancion) {
  const formas = {};
  for (const compas of cancion.progresion) {
    for (const acorde of acordesDeCompas(compas)) formas[acorde] = cancion.formas?.[acorde] ?? FORMAS[acorde];
  }
  return formas;
}

function validarCompas(donde, compas, errores) {
  const acordes = typeof compas?.acordes === 'string' ? acordesDeCompas(compas) : [];
  if (![1, 2].includes(acordes.length)) errores.push(`${donde}: tiene que tener 1 o 2 acordes`);
  const rasgueo = typeof compas?.rasgueo === 'string' ? compas.rasgueo : '';
  if (!RASGUEO_VALIDO.test(rasgueo.replace(/\|/g, ''))) {
    errores.push(`${donde}: el rasgueo tiene que ser 8 o 16 letras D, U, X o -`);
  }
  // "|" marca dónde cambia el acorde ('DD|UUDDDU'); sin marca, cada acorde toca la mitad
  const marcas = (rasgueo.match(/\|/g) || []).length;
  if (marcas && marcas !== acordes.length - 1) {
    errores.push(`${donde}: con ${acordes.length} acorde(s) va ${acordes.length - 1} "|" (o ninguno)`);
    return;
  }
  const partes = rasgueo.replace(/\|/g, '').length;
  const tramos = marcas
    ? rasgueo.split('|')
    : acordes.map((_, j) => rasgueo.slice((j * partes) / acordes.length, ((j + 1) * partes) / acordes.length));
  // Cada acorde tiene que tocarse al menos una vez en su parte del compás
  acordes.forEach((acorde, j) => {
    if (!/[DUX]/.test(tramos[j] ?? '')) errores.push(`${donde}: ${acorde} no tiene ningún golpe`);
  });
}

function validarCancion(c, donde, errores) {
  if (!c.id || !c.titulo || !c.artista || !c.consejo) errores.push(`${donde}: faltan datos`);
  if (!Number.isInteger(c.bpm) || c.bpm < 40 || c.bpm > 220) errores.push(`${donde}: tempo inválido`);
  if (c.dificultad != null && !DIFICULTADES.includes(c.dificultad)) errores.push(`${donde}: dificultad inválida (facil, intermedia o dificil)`);
  if (c.portada != null && !/^https?:\/\//.test(c.portada)) errores.push(`${donde}: la portada tiene que ser una URL`);
  if (!Number.isInteger(c.capo) || c.capo < 0 || c.capo > 7) errores.push(`${donde}: capo inválido`);
  if (!Array.isArray(c.progresion) || c.progresion.length === 0) {
    errores.push(`${donde}: sin progresión`);
    return;
  }
  c.progresion.forEach((compas, i) => validarCompas(`${donde}, compás ${i + 1}`, compas, errores));
  for (const [acorde, forma] of Object.entries(formasDeCancion(c))) {
    if (!Array.isArray(forma) || forma.length === 0) errores.push(`${donde}: no hay forma para ${acorde}`);
  }
}

// Devuelve la lista de errores. También revisa que las lecciones no usen canciones que no están.
export function validarCanciones(canciones, cursos = []) {
  const errores = [];
  const ids = new Set();
  for (const c of canciones) {
    const donde = c.id || c.titulo || '(sin id)';
    if (ids.has(c.id)) errores.push(`${donde}: id repetido`);
    ids.add(c.id);
    validarCancion(c, donde, errores);
  }
  for (const leccion of cursos.flatMap((curso) => curso.lecciones)) {
    for (const id of cancionesDePractica(leccion.practica)) {
      if (!ids.has(id)) errores.push(`${leccion.nombre}: usa la canción "${id}", que no está en el catálogo`);
    }
  }
  return errores;
}
