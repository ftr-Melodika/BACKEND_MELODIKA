// Archivo: src/database/seeds/borrarCursos.js
// Borrado de lecciones y cursos con lo que depende de ellos (lo usan la carga y la restauración).

// Borra lecciones con su progreso
export async function borrarEjercicios(client, ids) {
  if (!ids.length) return;
  await client.query('UPDATE progreso_cursos SET ultimo_ejercicio_id = NULL WHERE ultimo_ejercicio_id = ANY($1)', [ids]);
  await client.query('DELETE FROM progreso_ejercicios WHERE ejercicio_id = ANY($1)', [ids]);
  await client.query('DELETE FROM ejercicios WHERE id = ANY($1)', [ids]);
}

// Borra cursos con todo lo que depende de ellos
export async function borrarCursos(client, ids) {
  if (!ids.length) return;
  const ejercicios = (await client.query('SELECT id FROM ejercicios WHERE curso_id = ANY($1)', [ids])).rows.map((r) => r.id);
  await client.query('DELETE FROM progreso_cursos WHERE curso_id = ANY($1)', [ids]);
  await borrarEjercicios(client, ejercicios);
  await client.query('DELETE FROM curso_prerequisitos WHERE curso_id = ANY($1) OR prerequisito_id = ANY($1)', [ids]);
  await client.query('DELETE FROM cursos WHERE id = ANY($1)', [ids]);
}
