import { pool } from '../../../database/db.js';
import { enTransaccion } from '../../../database/enTransaccion.js';
import Curso from '../entidades/Curso.js';
import Ejercicio from '../entidades/Ejercicio.js';
import { manejarErrorDB } from '../../../compartido/errores/manejarErrorDB.js';
import { MENSAJES_ERROR_DB } from '../../../compartido/errores/mensajesErrorDB.js';

// Fila de la base -> entidad (las consultas de cursos y de ejercicios devuelven siempre estas columnas)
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
    NINGUNA: 'ninguna',
});

// Pasos de escritura: reciben el `client` (o el pool) con el que consultar, así se pueden juntar en una transacción.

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

    const resXP = await client.query(
        'UPDATE perfiles SET xp = xp + $1 WHERE id = $2 RETURNING xp',
        [xpGanada, perfilId]
    );
    return resXP.rows[0] ? resXP.rows[0].xp : xpGanada;
}

async function insertarOmision(client, perfilId, ejercicioId) {
    await client.query(`
        INSERT INTO progreso_ejercicios (perfil_id, ejercicio_id, completado, omitida)
        VALUES ($1, $2, true, true)
        ON CONFLICT (perfil_id, ejercicio_id) DO NOTHING
    `, [perfilId, ejercicioId]);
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

    const resXP = await client.query(
        'UPDATE perfiles SET xp = xp + $1 WHERE id = $2 RETURNING xp',
        [xpGanada, perfilId]
    );
    return resXP.rows[0] ? resXP.rows[0].xp : xpGanada;
}

// progreso_cursos tiene UNIQUE (perfil_id, curso_id): si dos pedidos cierran el curso a la vez, el segundo no falla
async function insertarCursoCompletado(client, perfilId, cursoId) {
    await client.query(`
        INSERT INTO progreso_cursos (perfil_id, curso_id, completado)
        VALUES ($1, $2, true)
        ON CONFLICT (perfil_id, curso_id) DO NOTHING
    `, [perfilId, cursoId]);
}

class CursoRepository {

    async obtenerCursos() {
        try {
            const query = `SELECT id, nombre, descripcion, instrumento_id, camino_id, nivel, orden, obligatorio FROM cursos ORDER BY orden ASC, nombre ASC`;
            const resultado = await pool.query(query);
            return resultado.rows.map(row => aCurso(row));
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.OBTENER_CURSOS);
        }
    }

    async obtenerCursoPorId(cursoId) {
        try {
            const query = `SELECT id, nombre, descripcion, instrumento_id, camino_id, nivel, orden, obligatorio FROM cursos WHERE id = $1`;
            const resultado = await pool.query(query, [cursoId]);
            
            if (resultado.rows.length === 0) {
                return null;
            }

            const row = resultado.rows[0];
            return aCurso(row);
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.OBTENER_CURSO_POR_ID);
        }
    }

    async obtenerEjerciciosDeCurso(cursoId) {
        try {
            const query = `
                SELECT id, curso_id, nombre AS titulo, descripcion, tipo, orden, xp_recompensa,
                       youtube_id, duracion_segundos,
                       cuerda, traste_objetivo, nota_esperada, dot_left, dot_bottom,
                       texto_teoria, texto_destacado, instrucciones, practica
                FROM ejercicios
                WHERE curso_id = $1
                ORDER BY orden ASC
            `;
            const resultado = await pool.query(query, [cursoId]);
            return resultado.rows.map(row => aEjercicio(row));
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.OBTENER_EJERCICIOS);
        }
    }

    async obtenerTodosLosEjerciciosConCurso() {
        try {
            const query = `
                SELECT e.id, e.curso_id, c.nombre AS curso_nombre, e.nombre AS titulo, e.descripcion, e.tipo, e.orden,
                       e.xp_recompensa, e.youtube_id, e.duracion_segundos,
                       e.cuerda, e.traste_objetivo, e.nota_esperada, e.dot_left, e.dot_bottom,
                       e.texto_teoria, e.texto_destacado, e.instrucciones, e.practica
                FROM ejercicios e
                JOIN cursos c ON c.id = e.curso_id
                ORDER BY c.orden ASC, c.nombre ASC, e.orden ASC
            `;
            const resultado = await pool.query(query);
            return resultado.rows.map(row => {
                const ejercicio = aEjercicio(row);
                ejercicio.cursoNombre = row.curso_nombre;
                return ejercicio;
            });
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
                SELECT ejercicio_id FROM progreso_ejercicios
                WHERE perfil_id = $1 AND completado = true
            `;
            const resultado = await pool.query(query, [perfilId]);
            return resultado.rows;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.OBTENER_TODOS_EJERCICIOS_COMPLETADOS);
        }
    }

    async registrarProgresoYSumarXP(perfilId, ejercicioId, xpGanada) {
        try {
            return await enTransaccion((client) => insertarProgresoYSumarXP(client, perfilId, ejercicioId, xpGanada));
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.REGISTRAR_PROGRESO_XP);
        }
    }

    // La lección salteada cuenta como completada para desbloquear la siguiente, pero no suma XP
    async registrarOmision(perfilId, ejercicioId) {
        try {
            await insertarOmision(pool, perfilId, ejercicioId);
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.REGISTRAR_LECCION_OMITIDA);
        }
    }

    // Da el XP de una lección salteada que ahora sí tocó. Devuelve null si ya no estaba omitida,
    // así dos pedidos simultáneos no pueden cobrar el XP dos veces.
    async recuperarXPDeOmision(perfilId, ejercicioId, xpGanada) {
        try {
            return await enTransaccion((client) => recuperarXPYMarcarNoOmitida(client, perfilId, ejercicioId, xpGanada));
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.RECUPERAR_XP_OMITIDA);
        }
    }

    // Guarda el progreso de una lección y, si corresponde, cierra el curso, todo en UNA transacción:
    // si algo falla no queda la lección registrada sin el curso cerrado.
    // accion: ACCION_LECCION.COMPLETAR | RECUPERAR | OMITIR | NINGUNA (no escribe la lección).
    // Devuelve { xpTotal }: null si el XP ya estaba reclamado (no se cierra el curso), undefined si no cambió el XP.
    async registrarProgresoLeccion({ perfilId, cursoId, ejercicioId, accion, xpGanada = 0, cerrarCurso = false }) {
        try {
            return await enTransaccion(async (client) => {
                let xpTotal;
                if (accion === ACCION_LECCION.COMPLETAR) {
                    xpTotal = await insertarProgresoYSumarXP(client, perfilId, ejercicioId, xpGanada);
                } else if (accion === ACCION_LECCION.RECUPERAR) {
                    xpTotal = await recuperarXPYMarcarNoOmitida(client, perfilId, ejercicioId, xpGanada);
                } else if (accion === ACCION_LECCION.OMITIR) {
                    await insertarOmision(client, perfilId, ejercicioId);
                }
                if (xpTotal === null) return { xpTotal };

                if (cerrarCurso) await insertarCursoCompletado(client, perfilId, cursoId);
                return { xpTotal };
            });
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.REGISTRAR_PROGRESO_XP);
        }
    }

    async verificarCursoCompletado(perfilId, cursoId) {
        try {
            const query = `
                SELECT 1 FROM progreso_cursos
                WHERE perfil_id = $1 AND curso_id = $2 AND completado = true
                LIMIT 1
            `;
            const resultado = await pool.query(query, [perfilId, cursoId]);
            return resultado.rows.length > 0;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.VERIFICAR_CURSO_COMPLETADO);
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
