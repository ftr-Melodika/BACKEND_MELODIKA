// Archivo: src/database/seeds/sincronizarCursos.js
// Deja en la base los cursos de guitarra como están en el archivo. Corre dentro de la transacción
// que abre seedCursos.js.
//
// Cada lección se reconoce por su `clave`: si ya existe se actualiza en su lugar (aunque haya cambiado
// de nombre, de orden o de curso) y el progreso se conserva; si es nueva se crea; si ya no está en el
// archivo se borra. Nunca borra lecciones con progreso salvo con `forzar`.
import { GUITARRA } from './cursosGuitarra.js';
import { borrarCursos, borrarEjercicios } from './borrarCursos.js';

// Empareja cada lección del archivo con su fila de la base: por clave y, para las filas que todavía
// no tienen (primera carga después de la migración 018), por nombre.
export function emparejarLecciones(cursos, filas) {
  const porClave = new Map(filas.filter((f) => f.clave).map((f) => [f.clave, f]));
  const sinClavePorNombre = new Map();
  for (const fila of filas) {
    if (!fila.clave && !sinClavePorNombre.has(fila.nombre)) sinClavePorNombre.set(fila.nombre, fila);
  }
  const pares = cursos.flatMap((curso) => curso.lecciones.map((leccion, i) => ({
    curso,
    leccion,
    orden: i + 1,
    fila: porClave.get(leccion.clave) ?? sinClavePorNombre.get(leccion.nombre) ?? null,
  })));
  const usadas = new Set(pares.map((par) => par.fila?.id));
  return { pares, sobrantes: filas.filter((f) => !usadas.has(f.id)) };
}

const filaDeLeccion = ({ curso, leccion, orden, fila }) => ({
  id: fila?.id,
  clave: leccion.clave,
  nombre: leccion.nombre,
  descripcion: leccion.descripcion,
  orden,
  xp_recompensa: leccion.xp,
  tipo: leccion.tipo,
  texto_teoria: leccion.texto_teoria,
  texto_destacado: leccion.texto_destacado,
  instrucciones: leccion.instrucciones ?? [],
  practica: leccion.practica ?? null,
  curso_id: curso.id,
});

async function exigirSinProgreso(client, lecciones, { forzar, log }) {
  if (!lecciones.length) return;
  const { rows } = await client.query(
    'SELECT ejercicio_id, COUNT(*)::int AS alumnos FROM progreso_ejercicios WHERE ejercicio_id = ANY($1) GROUP BY ejercicio_id',
    [lecciones.map((l) => l.id)],
  );
  if (!rows.length) return;
  const nombres = new Map(lecciones.map((l) => [l.id, l.nombre]));
  const detalle = rows.map((r) => `"${nombres.get(r.ejercicio_id)}" (${r.alumnos} con progreso)`).join(', ');
  if (!forzar) {
    throw new Error(`Se borrarían lecciones con progreso de alumnos: ${detalle}. No se cambió nada. `
      + 'Revisá que no hayas cambiado ninguna clave; si de verdad querés borrarlas con su progreso, agregá --forzar.');
  }
  log(`  --forzar: se borra el progreso de ${detalle}`);
}

async function guardarCursos(client, cursos) {
  await client.query(
    `INSERT INTO cursos (id, nombre, descripcion, instrumento_id, nivel, orden, obligatorio)
     SELECT id, nombre, descripcion, instrumento_id, nivel, orden, true
     FROM jsonb_populate_recordset(NULL::public.cursos, $1::jsonb)
     ON CONFLICT (id) DO UPDATE SET nombre = EXCLUDED.nombre, descripcion = EXCLUDED.descripcion, nivel = EXCLUDED.nivel, orden = EXCLUDED.orden`,
    [JSON.stringify(cursos.map(({ lecciones, ...curso }) => curso))],
  );
}

// Las columnas que el archivo no usa (video, cuerda, punto del dibujo…) se vacían: si no, una lección
// reutilizada arrastraría los datos de la anterior.
async function actualizarLecciones(client, filas) {
  if (!filas.length) return;
  await client.query(
    `UPDATE ejercicios AS e SET
       clave = x.clave, nombre = x.nombre, descripcion = x.descripcion, orden = x.orden, xp_recompensa = x.xp_recompensa,
       tipo = x.tipo, texto_teoria = x.texto_teoria, texto_destacado = x.texto_destacado, instrucciones = x.instrucciones,
       practica = x.practica, curso_id = x.curso_id,
       youtube_id = NULL, duracion_segundos = NULL, cuerda = NULL, traste_objetivo = NULL, nota_esperada = NULL,
       dot_left = NULL, dot_bottom = NULL
     FROM jsonb_populate_recordset(NULL::public.ejercicios, $1::jsonb) AS x
     WHERE e.id = x.id`,
    [JSON.stringify(filas)],
  );
}

async function insertarLecciones(client, filas) {
  if (!filas.length) return;
  await client.query(
    `INSERT INTO ejercicios (clave, nombre, descripcion, orden, xp_recompensa, tipo, texto_teoria, texto_destacado, instrucciones, practica, curso_id)
     SELECT clave, nombre, descripcion, orden, xp_recompensa, tipo, texto_teoria, texto_destacado, instrucciones, practica, curso_id
     FROM jsonb_populate_recordset(NULL::public.ejercicios, $1::jsonb)`,
    [JSON.stringify(filas)],
  );
}

// "Curso completado" se recalcula donde cambiaron las lecciones. Las filas se borran (no se ponen en
// false) porque al volver a completar el curso se insertan con ON CONFLICT DO NOTHING.
// `perdieron`: cursos de los que salió alguna lección; `recibieron`: los que sumaron una que ya existía.
async function recalcularCursosCompletados(client, { perdieron, recibieron }, log) {
  if (!perdieron.length && !recibieron.length) return;
  const quitados = await client.query(
    `DELETE FROM progreso_cursos AS pc
     WHERE pc.curso_id = ANY($1) AND EXISTS (
       SELECT 1 FROM ejercicios e
       WHERE e.curso_id = pc.curso_id AND NOT EXISTS (
         SELECT 1 FROM progreso_ejercicios pe
         WHERE pe.ejercicio_id = e.id AND pe.perfil_id = pc.perfil_id AND pe.completado = true))`,
    [perdieron],
  );
  const agregados = await client.query(
    `INSERT INTO progreso_cursos (perfil_id, curso_id, completado)
     SELECT pe.perfil_id, e.curso_id, true
     FROM progreso_ejercicios pe
     JOIN ejercicios e ON e.id = pe.ejercicio_id
     WHERE e.curso_id = ANY($1) AND pe.completado = true
     GROUP BY pe.perfil_id, e.curso_id
     HAVING COUNT(*) = (SELECT COUNT(*) FROM ejercicios t WHERE t.curso_id = e.curso_id)
     ON CONFLICT (perfil_id, curso_id) DO NOTHING`,
    [[...perdieron, ...recibieron]],
  );
  if (quitados.rowCount || agregados.rowCount) {
    log(`  Cursos completados recalculados: ${quitados.rowCount} dejan de estarlo y ${agregados.rowCount} pasan a estarlo`);
  }
}

async function leerLecciones(client) {
  const { rows } = await client.query(
    `SELECT e.id, e.nombre, e.curso_id, e.clave FROM ejercicios e JOIN cursos c ON c.id = e.curso_id
     WHERE c.instrumento_id = $1 ORDER BY c.orden, e.orden, e.id`,
    [GUITARRA],
  );
  return rows;
}

async function borrarTodo(client, opciones) {
  await exigirSinProgreso(client, await leerLecciones(client), opciones);
  const viejos = (await client.query('SELECT id FROM cursos WHERE instrumento_id = $1', [GUITARRA])).rows.map((c) => c.id);
  await borrarCursos(client, viejos);
  opciones.log(`  Desde cero: se borraron ${viejos.length} cursos de guitarra con su progreso`);
}

// Cursos que siguen existiendo y de los que salieron o a los que entraron lecciones ya existentes
function cursosAfectados(cursos, { pares, sobrantes }) {
  const movidas = pares.filter((par) => par.fila && par.fila.curso_id !== par.curso.id);
  const vigentes = new Set(cursos.map((c) => c.id));
  const salidas = [...sobrantes.map((f) => f.curso_id), ...movidas.map((par) => par.fila.curso_id)];
  const perdieron = new Set(salidas.filter((id) => vigentes.has(id)));
  const recibieron = new Set(movidas.map((par) => par.curso.id).filter((id) => !perdieron.has(id)));
  return { perdieron: [...perdieron], recibieron: [...recibieron] };
}

function resumirCurso(curso, pares) {
  const delCurso = pares.filter((par) => par.curso.id === curso.id);
  const nuevas = delCurso.filter((par) => !par.fila).length;
  const actualizadas = delCurso.filter((par) => par.fila?.curso_id === curso.id).length;
  const movidas = delCurso.length - nuevas - actualizadas;
  return `  ${curso.orden}. ${curso.nombre}: ${delCurso.length} lecciones (${actualizadas} actualizadas, ${movidas} movidas de otro curso, ${nuevas} nuevas)`;
}

export async function sincronizarCursos(client, cursos, { desdeCero = false, forzar = false, log = console.log } = {}) {
  const opciones = { forzar, log };
  if (desdeCero) await borrarTodo(client, opciones);

  const emparejadas = emparejarLecciones(cursos, await leerLecciones(client));
  const { pares, sobrantes } = emparejadas;
  // Antes de escribir nada: si se fuera a perder progreso, se corta acá
  await exigirSinProgreso(client, sobrantes, opciones);

  // Primero los cursos, para poder mover lecciones a los nuevos
  await guardarCursos(client, cursos);
  await actualizarLecciones(client, pares.filter((par) => par.fila).map(filaDeLeccion));
  await insertarLecciones(client, pares.filter((par) => !par.fila).map(filaDeLeccion));
  cursos.forEach((curso) => log(resumirCurso(curso, pares)));

  // Lo que ya no está en el archivo: lecciones y, después, cursos
  await borrarEjercicios(client, sobrantes.map((f) => f.id));
  if (sobrantes.length) log(`  Lecciones borradas: ${sobrantes.map((f) => f.nombre).join(', ')}`);
  const cursosViejos = (await client.query(
    'SELECT id, nombre FROM cursos WHERE instrumento_id = $1 AND NOT (id = ANY($2))',
    [GUITARRA, cursos.map((c) => c.id)],
  )).rows;
  await borrarCursos(client, cursosViejos.map((c) => c.id));
  cursosViejos.forEach((c) => log(`  Curso borrado: ${c.nombre}`));

  await recalcularCursosCompletados(client, cursosAfectados(cursos, emparejadas), log);
}
