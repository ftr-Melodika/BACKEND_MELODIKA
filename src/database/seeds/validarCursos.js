// Archivo: src/database/seeds/validarCursos.js
// Revisa los cursos del archivo contra la base antes de cargarlos. Solo lee.
import { cancionesDePractica } from './cursosGuitarra.js';

export const MENSAJE_FALTA_CLAVE = 'Falta la columna ejercicios.clave: corré primero npm run migrar -- 020_ejercicios_clave.sql';
const TIPOS_DE_MIGRACIONES = ['ritmo', 'consignas', 'notasAlAzar'];

async function existeColumnaClave(client) {
  const { rows } = await client.query(
    "SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'ejercicios' AND column_name = 'clave'",
  );
  return rows.length > 0;
}

function nombresRepetidos(cursos) {
  return cursos.flatMap((curso) => {
    const nombres = curso.lecciones.map((l) => l.nombre);
    return nombres.filter((n, i) => nombres.indexOf(n) !== i).map((n) => `${curso.nombre}: nombre repetido "${n}"`);
  });
}

async function cancionesFaltantes(client, lecciones) {
  const existentes = new Set((await client.query('SELECT id FROM canciones_practica')).rows.map((r) => r.id));
  return lecciones.flatMap(({ curso, leccion }) => cancionesDePractica(leccion.practica)
    .filter((id) => !existentes.has(id))
    .map((id) => `${curso.nombre} / ${leccion.nombre}: la canción "${id}" no está en canciones_practica (¿corriste npm run seed:canciones?)`));
}

// Todas las prácticas se validan en una sola consulta
async function practicasRechazadas(client, lecciones) {
  const practicas = lecciones.map(({ leccion }, i) => ({ i, practica: leccion.practica ?? null }));
  const { rows } = await client.query(
    'SELECT x.i FROM jsonb_to_recordset($1::jsonb) AS x(i int, practica jsonb) WHERE practica_valida(x.practica) IS NOT TRUE ORDER BY x.i',
    [JSON.stringify(practicas)],
  );
  return rows.map(({ i }) => {
    const { curso, leccion } = lecciones[i];
    const pista = TIPOS_DE_MIGRACIONES.includes(leccion.practica?.tipo) ? ' (¿aplicaste las migraciones 001 y 008?)' : '';
    return `${curso.nombre} / ${leccion.nombre}: la BD rechaza la práctica${pista}`;
  });
}

export async function validarCursos(client, cursos) {
  const lecciones = cursos.flatMap((curso) => curso.lecciones.map((leccion) => ({ curso, leccion })));
  const errores = (await existeColumnaClave(client)) ? [] : [MENSAJE_FALTA_CLAVE];
  errores.push(...nombresRepetidos(cursos));
  errores.push(...await cancionesFaltantes(client, lecciones));
  errores.push(...await practicasRechazadas(client, lecciones));
  return { errores, total: lecciones.length };
}
