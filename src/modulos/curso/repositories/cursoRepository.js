import { pool } from '../../../database/db.js';
import { enTransaccion } from '../../../database/enTransaccion.js';
import Curso from '../entidades/Curso.js';
import Ejercicio from '../entidades/Ejercicio.js';
import { manejarErrorDB } from '../../../compartido/errores/manejarErrorDB.js';
import { MENSAJES_ERROR_DB } from '../../../compartido/errores/mensajesErrorDB.js';
import { insertarOmision, reiniciarPendiente, contarLeccionParaPendientes } from '../transacciones/escribirPendientes.js';

const COLUMNAS_CURSO = 'id, nombre, descripcion, instrumento_id, camino_id, nivel, orden, obligatorio';
const COLUMNAS_EJERCICIO = `id, curso_id, nombre AS titulo, descripcion, tipo, orden, xp_recompensa,
    youtube_id, duracion_segundos, cuerda, traste_objetivo, nota_esperada, dot_left, dot_bottom,
    texto_teoria, texto_destacado, instrucciones, practica`;

// Fila de la base -> entidad
const aCurso = (row) => new Curso(
    row.id, row.nombre, row.descripcion, row.instrumento_id, row.camino_id, row.nivel, row.orden, row.obligatorio
);

const aEjercicio = (row) => new Ejercicio(
    row.id, row.curso_id, row.titulo, row.descripcion, row.tipo, row.orden, row.xp_recompensa,
    row.youtube_id, row.duracion_segundos, row.cuerda, row.traste_objetivo, row.nota_esperada,
    row.dot_left, row.dot_bottom, row.texto_teoria, row.texto_destacado, row.instrucciones, row.practica
);

// Qué hace registrarProgresoLeccion con la lección
export const ACCION_LECCION = Object.freeze({
    COMPLETAR: 'completar',
    RECUPERAR: 'recuperar',
    OMITIR: 'omitir',
    REOMITIR: 'reomitir',
    NINGUNA: 'ninguna',
});

// Pasos de escritura: reciben el `client` (o el pool) con el que consultar, así se pueden juntar en una transacción.

// Devuelve el XP total del perfil
async function sumarXP(client, perfilId, xpGanada) {
    const resXP = await client.query(
        'UPDATE perfiles SET xp = xp + $1 WHERE id = $2 RETURNING xp',
        [xpGanada, perfilId]
    );
    return resXP.rows[0] ? resXP.rows[0].xp : xpGanada;
}

// Devuelve el XP total, o null si otro pedido simultáneo ya guardó la lección (no se suma XP dos veces)
async function insertarProgresoYSumarXP(client, perfilId, ejercicioId, xpGanada) {
    const resProgreso = await client.query(`
        INSERT INTO progreso_ejercicios (perfil_id, ejercicio_id, completado)
        VALUES ($1, $2, true)
        ON CONFLICT (perfil_id, ejercicio_id) DO NOTHING
        RETURNING perfil_id
    `, [perfilId, ejercicioId]);
    // El INSERT no escribió nada, así que no hay nada que revertir
    if (resProgreso.rowCount === 0) return null;

    return sumarXP(client, perfilId, xpGanada);
}

// Devuelve el XP total, o null si la lección ya no estaba omitida
async function recuperarXPYMarcarNoOmitida(client, perfilId, ejercicioId, xpGanada) {
    const actualizacion = await client.query(`
        UPDATE progreso_ejercicios
        SET omitida = false
        WHERE perfil_id = $1 AND ejercicio_id = $2 AND omitida = true
        RETURNING id
    `, [perfilId, ejercicioId]);

    // Ninguna fila cambió: no hay nada que revertir
    if (actualizacion.rows.length === 0) return null;

    return sumarXP(client, perfilId, xpGanada);
}

// progreso_cursos tiene UNIQUE (perfil_id, curso_id): si dos pedidos cierran el curso a la vez, el segundo no falla
async function insertarCursoCompletado(client, perfilId, cursoId) {
    await client.query(`
        INSERT INTO progreso_cursos (perfil_id, curso_id, completado)
        VALUES ($1, $2, true)
        ON CONFLICT (perfil_id, curso_id) DO NOTHING
    `, [perfilId, cursoId]);
}

// Hace que las escrituras de lecciones de un mismo perfil vayan de a una: sin esto, dos pedidos a la vez
// con las dos últimas lecciones no verían la del otro y el curso quedaría sin cerrar.
// Es lo primero que bloquea la transacción, así que no puede haber esperas cruzadas.
async function bloquearPerfil(client, perfilId) {
    await client.query('SELECT 1 FROM perfiles WHERE id = $1 FOR NO KEY UPDATE', [perfilId]);
}

// Si ya no queda ninguna lección sin hacer ni omitir, registra el curso: eso desbloquea el siguiente
// (aprobado). Completado es además no tener ninguna omitida. Se cuenta después de escribir la lección.
async function cerrarCursoSiEstaTerminado(client, perfilId, cursoId) {
    const resultado = await client.query(`
        SELECT COUNT(*) FILTER (WHERE p.completado IS NOT TRUE)::int AS sin_hacer,
            COUNT(*) FILTER (WHERE p.omitida)::int AS omitidas
        FROM ejercicios e
        LEFT JOIN progreso_ejercicios p ON p.ejercicio_id = e.id AND p.perfil_id = $1
        WHERE e.curso_id = $2
    `, [perfilId, cursoId]);
    const { sin_hacer: sinHacer, omitidas } = resultado.rows[0];
    const cursoAprobado = sinHacer === 0;
    if (cursoAprobado) await insertarCursoCompletado(client, perfilId, cursoId);
    return { cursoAprobado, cursoCompletado: cursoAprobado && omitidas === 0 };
}

// Escribe la lección según la acción. Devuelve el XP total, null si ya estaba reclamado o undefined si no cambia.
async function escribirLeccion(client, { perfilId, ejercicioId, accion, xpGanada, motivo }) {
    if (accion === ACCION_LECCION.COMPLETAR) return insertarProgresoYSumarXP(client, perfilId, ejercicioId, xpGanada);
    if (accion === ACCION_LECCION.RECUPERAR) return recuperarXPYMarcarNoOmitida(client, perfilId, ejercicioId, xpGanada);
    if (accion === ACCION_LECCION.OMITIR) await insertarOmision(client, perfilId, ejercicioId, motivo);
    if (accion === ACCION_LECCION.REOMITIR) await reiniciarPendiente(client, perfilId, ejercicioId, motivo);
    return undefined;
}

// Solo cuentan las lecciones completadas de verdad (las omitidas no dan XP: xpTotal queda undefined)
const completoUnaLeccion = (accion) =>
    accion === ACCION_LECCION.COMPLETAR || accion === ACCION_LECCION.RECUPERAR;

class CursoRepository {

    async obtenerCursos() {
        try {
            const query = `SELECT ${COLUMNAS_CURSO} FROM cursos ORDER BY orden ASC, nombre ASC`;
            const resultado = await pool.query(query);
            return resultado.rows.map(row => aCurso(row));
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.OBTENER_CURSOS);
        }
    }

    async obtenerEjerciciosDeCurso(cursoId) {
        try {
            const query = `SELECT ${COLUMNAS_EJERCICIO} FROM ejercicios WHERE curso_id = $1 ORDER BY orden ASC`;
            const resultado = await pool.query(query, [cursoId]);
            return resultado.rows.map(row => aEjercicio(row));
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.OBTENER_EJERCICIOS);
        }
    }

    // Lo justo para contar el progreso (sin textos ni práctica): { id, cursoId, titulo }, en orden dentro de cada curso
    async obtenerTodosLosEjerciciosConCurso() {
        try {
            const resultado = await pool.query('SELECT id, curso_id, nombre AS titulo FROM ejercicios ORDER BY orden ASC');
            return resultado.rows.map(row => ({ id: row.id, cursoId: row.curso_id, titulo: row.titulo }));
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.OBTENER_TODOS_EJERCICIOS);
        }
    }

    async obtenerProgresoCursos(perfilId) {
        try {
            const query = `
                SELECT curso_id
                FROM progreso_cursos
                WHERE perfil_id = $1 AND completado = true
            `;
            const resultado = await pool.query(query, [perfilId]);
            return resultado.rows;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.OBTENER_PROGRESO_CURSOS);
        }
    }

    async obtenerEjerciciosCompletados(perfilId, cursoId) {
        try {
            const query = `
                SELECT progreso_ejercicios.ejercicio_id, progreso_ejercicios.omitida
                FROM progreso_ejercicios
                JOIN ejercicios ON progreso_ejercicios.ejercicio_id = ejercicios.id
                WHERE progreso_ejercicios.perfil_id = $1 AND ejercicios.curso_id = $2 AND progreso_ejercicios.completado = true
            `;
            const resultado = await pool.query(query, [perfilId, cursoId]);
            return resultado.rows;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.OBTENER_EJERCICIOS_COMPLETADOS);
        }
    }

    async obtenerTodosLosEjerciciosCompletados(perfilId) {
        try {
            const query = `
                SELECT ejercicio_id, omitida FROM progreso_ejercicios
                WHERE perfil_id = $1 AND completado = true
            `;
            const resultado = await pool.query(query, [perfilId]);
            return resultado.rows;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.OBTENER_TODOS_EJERCICIOS_COMPLETADOS);
        }
    }

    // Guarda el progreso de una lección y, si con ella se terminó el curso, lo cierra, todo en UNA
    // transacción: si algo falla no queda la lección registrada sin el curso cerrado.
    // accion: ACCION_LECCION.COMPLETAR | RECUPERAR | OMITIR | REOMITIR | NINGUNA (no escribe la lección).
    // Devuelve { xpTotal, cursoAprobado, cursoCompletado }. xpTotal es null si el XP ya estaba reclamado
    // (no se cierra el curso) y undefined si no cambió el XP.
    async registrarProgresoLeccion({ perfilId, cursoId, ejercicioId, accion, xpGanada = 0, motivo }) {
        try {
            return await enTransaccion(async (client) => {
                await bloquearPerfil(client, perfilId);
                const xpTotal = await escribirLeccion(client, { perfilId, ejercicioId, accion, xpGanada, motivo });
                if (xpTotal === null) return { xpTotal, cursoAprobado: false, cursoCompletado: false };
                if (completoUnaLeccion(accion)) await contarLeccionParaPendientes(client, perfilId);

                const estadoCurso = await cerrarCursoSiEstaTerminado(client, perfilId, cursoId);
                return { xpTotal, ...estadoCurso };
            });
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.REGISTRAR_PROGRESO_XP);
        }
    }

    async registrarCursoCompletado(perfilId, cursoId) {
        try {
            await insertarCursoCompletado(pool, perfilId, cursoId);
            return true;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.REGISTRAR_CURSO_COMPLETADO);
        }
    }
}

export default CursoRepository;
