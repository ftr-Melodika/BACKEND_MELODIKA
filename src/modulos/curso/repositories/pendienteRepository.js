import { pool } from '../../../database/db.js';
import { manejarErrorDB } from '../../../compartido/errores/manejarErrorDB.js';
import { MENSAJES_ERROR_DB } from '../../../compartido/errores/mensajesErrorDB.js';

class PendienteRepository {

    // Las más viejas primero
    async obtenerPendientes(perfilId) {
        try {
            const resultado = await pool.query(`
                SELECT e.id AS leccion_id, c.id AS curso_id, c.nombre AS curso_titulo, e.nombre AS titulo,
                    p.motivo, p.omitida_en, p.clases_desde_aviso
                FROM progreso_ejercicios p
                JOIN ejercicios e ON e.id = p.ejercicio_id
                JOIN cursos c ON c.id = e.curso_id
                WHERE p.perfil_id = $1 AND p.omitida = true
                ORDER BY p.omitida_en ASC NULLS FIRST, c.orden ASC, e.orden ASC
            `, [perfilId]);
            return resultado.rows.map((row) => ({
                leccionId: row.leccion_id,
                cursoId: row.curso_id,
                cursoTitulo: row.curso_titulo,
                titulo: row.titulo,
                motivo: row.motivo,
                omitidaEn: row.omitida_en,
                leccionesDesdeAviso: row.clases_desde_aviso,
            }));
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.OBTENER_PENDIENTES);
        }
    }

    // Devuelve false si la lección no estaba pendiente para ese perfil
    async posponer(perfilId, leccionId) {
        try {
            const resultado = await pool.query(`
                UPDATE progreso_ejercicios SET clases_desde_aviso = 0
                WHERE perfil_id = $1 AND ejercicio_id = $2 AND omitida = true
            `, [perfilId, leccionId]);
            return resultado.rowCount > 0;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.POSPONER_PENDIENTE);
        }
    }
}

export default PendienteRepository;
