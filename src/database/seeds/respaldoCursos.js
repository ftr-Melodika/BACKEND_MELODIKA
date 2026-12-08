// Archivo: src/database/seeds/respaldoCursos.js
// Backup de los cursos de guitarra con su progreso, y restauración.
import { GUITARRA } from './cursosGuitarra.js';
import { borrarCursos } from './borrarCursos.js';
import { insertarFilas } from './respaldo.js';

// En orden de carga: cada tabla apunta a las anteriores
const TABLAS = ['cursos', 'ejercicios', 'curso_prerequisitos', 'progreso_cursos', 'progreso_ejercicios'];
const TABLAS_DE_PROGRESO = ['progreso_cursos', 'progreso_ejercicios'];
const idsDe = (filas) => filas.map((f) => f.id);

export async function leerDatosDeCursos(client) {
  const filas = async (sql, params) => (await client.query(sql, params)).rows;
  const cursos = await filas('SELECT * FROM cursos WHERE instrumento_id = $1', [GUITARRA]);
  const ids = idsDe(cursos);
  const ejercicios = await filas('SELECT * FROM ejercicios WHERE curso_id = ANY($1)', [ids]);
  return {
    fecha: new Date().toISOString(),
    cursos,
    ejercicios,
    curso_prerequisitos: await filas('SELECT * FROM curso_prerequisitos WHERE curso_id = ANY($1) OR prerequisito_id = ANY($1)', [ids]),
    progreso_cursos: await filas('SELECT * FROM progreso_cursos WHERE curso_id = ANY($1)', [ids]),
    progreso_ejercicios: await filas('SELECT * FROM progreso_ejercicios WHERE ejercicio_id = ANY($1)', [idsDe(ejercicios)]),
  };
}

// Avances que hay hoy en la base y no estaban en el backup: restaurar los borraría
export function avancesPosteriores(actual, backup) {
  const nuevos = (tabla, clave) => {
    const conocidas = new Set(backup[tabla].map(clave));
    return actual[tabla].filter((f) => !conocidas.has(clave(f))).length;
  };
  return {
    // Una lección que estaba omitida y después se completó también es un avance
    ejercicios: nuevos('progreso_ejercicios', (f) => `${f.perfil_id}|${f.ejercicio_id}|${Boolean(f.omitida)}`),
    cursos: nuevos('progreso_cursos', (f) => `${f.perfil_id}|${f.curso_id}`),
  };
}

// El progreso de perfiles que ya se borraron no se puede reinsertar (clave foránea)
async function sinPerfilesBorrados(client, datos, log) {
  const ids = [...new Set(TABLAS_DE_PROGRESO.flatMap((tabla) => datos[tabla].map((f) => f.perfil_id)))];
  const { rows } = await client.query('SELECT id FROM perfiles WHERE id = ANY($1)', [ids]);
  const existentes = new Set(rows.map((r) => r.id));
  const filtrados = { ...datos };
  for (const tabla of TABLAS_DE_PROGRESO) {
    filtrados[tabla] = datos[tabla].filter((f) => existentes.has(f.perfil_id));
    const salteadas = datos[tabla].length - filtrados[tabla].length;
    if (salteadas) log(`  ${tabla}: se saltean ${salteadas} filas de perfiles que ya no existen`);
  }
  return filtrados;
}

export async function restaurarCursos(client, datos, { forzar = false, log = console.log } = {}) {
  const actual = await leerDatosDeCursos(client);
  const { ejercicios, cursos } = avancesPosteriores(actual, datos);
  if (ejercicios || cursos) {
    const detalle = `${ejercicios} de lecciones y ${cursos} de cursos`;
    if (!forzar) {
      throw new Error(`Hay avances de alumnos que no están en el backup (${detalle}) y se perderían. `
        + 'No se cambió nada. Si igual querés restaurar, agregá --forzar.');
    }
    log(`  --forzar: se pierden avances que no están en el backup (${detalle})`);
  }

  const filtrados = await sinPerfilesBorrados(client, datos, log);
  await borrarCursos(client, idsDe(actual.cursos));
  for (const tabla of TABLAS) await insertarFilas(client, tabla, filtrados[tabla]);
}
