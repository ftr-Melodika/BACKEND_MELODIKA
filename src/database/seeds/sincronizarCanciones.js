// Archivo: src/database/seeds/sincronizarCanciones.js
// Deja en la base el catálogo de canciones. Corre dentro de la transacción que abre seedCanciones.js.
// Borrar una canción borra en cascada sus favoritas y estrellas (migraciones 009 y 010), así que
// antes se revisa quién la usa.
import { cancionesDePractica } from './cursosGuitarra.js';
import { formasDeCancion } from './validarCanciones.js';

const TABLAS_DE_USUARIOS = [
  ['canciones_favoritas', 'favoritas'],
  ['canciones_estrellas', 'estrellas'],
];

export async function leerDatosDeCanciones(client) {
  const filas = async (tabla) => (await client.query(`SELECT * FROM ${tabla}`)).rows;
  return {
    fecha: new Date().toISOString(),
    canciones_practica: await filas('canciones_practica'),
    canciones_favoritas: await filas('canciones_favoritas'),
    canciones_estrellas: await filas('canciones_estrellas'),
  };
}

// Lecciones (del archivo y de la base) que usan alguna de esas canciones. Ni --forzar lo saltea:
// quedaría una lección apuntando a una canción que no existe.
async function exigirSinLecciones(client, ids, cursos) {
  const enBase = (await client.query('SELECT nombre, practica FROM ejercicios WHERE practica IS NOT NULL')).rows;
  const lecciones = [...cursos.flatMap((curso) => curso.lecciones), ...enBase];
  const usos = lecciones.flatMap((leccion) => cancionesDePractica(leccion.practica)
    .filter((id) => ids.has(id))
    .map((id) => `"${leccion.nombre}" usa "${id}"`));
  if (!usos.length) return;
  throw new Error(`No se puede borrar una canción que usan las lecciones: ${[...new Set(usos)].join(', ')}. `
    + 'No se cambió nada. Primero sacala de cursosGuitarra.js y corré npm run seed:cursos (si le cambiaste el id, '
    + 'dejá un momento también el viejo en canciones.js).');
}

async function exigirSinDatosDeUsuarios(client, ids, { forzar, log }) {
  const usos = [];
  for (const [tabla, nombre] of TABLAS_DE_USUARIOS) {
    const { rows } = await client.query(
      `SELECT cancion_id, COUNT(*)::int AS total FROM ${tabla} WHERE cancion_id = ANY($1) GROUP BY cancion_id`,
      [[...ids]],
    );
    usos.push(...rows.map((r) => `"${r.cancion_id}" (${r.total} ${nombre})`));
  }
  if (!usos.length) return;
  if (!forzar) {
    throw new Error(`Borrar estas canciones borraría datos de usuarios: ${usos.join(', ')}. `
      + 'No se cambió nada. Si de verdad querés borrarlas, agregá --forzar.');
  }
  log(`--forzar: se borran datos de usuarios de ${usos.join(', ')}`);
}

const filaDeCancion = (c, i) => ({
  id: c.id,
  titulo: c.titulo,
  artista: c.artista,
  bpm: c.bpm,
  capo: c.capo,
  progresion: c.progresion,
  formas: formasDeCancion(c),
  nota_rasgueo: c.notaRasgueo ?? null,
  consejo: c.consejo,
  orden: i + 1,
  genero: c.genero ?? null,
  portada: c.portada ?? null,
  dificultad: c.dificultad ?? null,
});

async function guardarCanciones(client, canciones) {
  await client.query(
    `INSERT INTO canciones_practica (id, titulo, artista, bpm, capo, progresion, formas, nota_rasgueo, consejo, orden, genero, portada, dificultad)
     SELECT id, titulo, artista, bpm, capo, progresion, formas, nota_rasgueo, consejo, orden, genero, portada, dificultad
     FROM jsonb_populate_recordset(NULL::public.canciones_practica, $1::jsonb)
     ON CONFLICT (id) DO UPDATE SET titulo = EXCLUDED.titulo, artista = EXCLUDED.artista, bpm = EXCLUDED.bpm,
       capo = EXCLUDED.capo, progresion = EXCLUDED.progresion, formas = EXCLUDED.formas,
       nota_rasgueo = EXCLUDED.nota_rasgueo, consejo = EXCLUDED.consejo, orden = EXCLUDED.orden,
       genero = EXCLUDED.genero, portada = EXCLUDED.portada, dificultad = EXCLUDED.dificultad`,
    [JSON.stringify(canciones.map(filaDeCancion))],
  );
}

export async function sincronizarCanciones(client, canciones, cursos, { forzar = false, log = console.log } = {}) {
  const antes = (await client.query('SELECT id, titulo FROM canciones_practica')).rows;
  const enArchivo = new Set(canciones.map((c) => c.id));
  const sobrantes = antes.filter((r) => !enArchivo.has(r.id));
  const idsSobrantes = new Set(sobrantes.map((r) => r.id));

  // Antes de escribir nada
  if (sobrantes.length) {
    await exigirSinLecciones(client, idsSobrantes, cursos);
    await exigirSinDatosDeUsuarios(client, idsSobrantes, { forzar, log });
  }

  await guardarCanciones(client, canciones);
  const existentes = new Set(antes.map((r) => r.id));
  canciones.forEach((c) => log(`${existentes.has(c.id) ? 'Actualizada' : 'Nueva'}: ${c.titulo}`));

  if (!sobrantes.length) return;
  await client.query('DELETE FROM canciones_practica WHERE id = ANY($1)', [[...idsSobrantes]]);
  sobrantes.forEach((r) => log(`Borrada: ${r.titulo}`));
}
