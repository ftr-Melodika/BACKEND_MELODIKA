import { pool } from '../database/db.js';
import { manejarErrorDB } from '../helpers/manejoErrores/manejarErrorDB.js';
import { MENSAJES_ERROR_DB } from '../helpers/manejoErrores/mensajesErrorDB.js';

const UNIQUE_VIOLATION = '23505';

// Resultado de crearDenuncia() cuando ese perfil ya había denunciado ese mensaje
export const DENUNCIA_REPETIDA = 'denuncia-repetida';

class ModeracionRepository {

    // El mensaje con su remitente, solo si es de ese grupo
    async obtenerMensaje(grupoId, mensajeId) {
        try {
            const resultado = await pool.query(
                `SELECT m.id, m.tipo, m.contenido, m.remitente_id, p.username AS remitente_username
                 FROM mensajes m
                 LEFT JOIN perfiles p ON p.id = m.remitente_id
                 WHERE m.id = $1 AND m.chat_id = $2`,
                [mensajeId, grupoId]
            );
            return resultado.rows[0] ?? null;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_MODERACION);
        }
    }

    // Devuelve { id, created_at } o DENUNCIA_REPETIDA
    async crearDenuncia({ denuncianteId, denunciadoId, grupoId, mensajeId, contenido, motivo, detalle }) {
        try {
            const resultado = await pool.query(
                `INSERT INTO denuncias (denunciante_id, denunciado_id, chat_id, mensaje_id, contenido, motivo, detalle)
                 VALUES ($1, $2, $3, $4, $5, $6, $7)
                 RETURNING id, created_at`,
                [denuncianteId, denunciadoId, grupoId, mensajeId, contenido, motivo, detalle]
            );
            return resultado.rows[0];
        } catch (error) {
            if (error.code === UNIQUE_VIOLATION) return DENUNCIA_REPETIDA;
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_MODERACION);
        }
    }

    // Bloquear dos veces no cambia nada
    async bloquear(bloqueadorId, bloqueadoId) {
        try {
            await pool.query(
                `INSERT INTO bloqueos (bloqueador_id, bloqueado_id)
                 VALUES ($1, $2)
                 ON CONFLICT (bloqueador_id, bloqueado_id) DO NOTHING`,
                [bloqueadorId, bloqueadoId]
            );
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_MODERACION);
        }
    }

    async desbloquear(bloqueadorId, bloqueadoId) {
        try {
            await pool.query(
                'DELETE FROM bloqueos WHERE bloqueador_id = $1 AND bloqueado_id = $2',
                [bloqueadorId, bloqueadoId]
            );
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_MODERACION);
        }
    }

    async listarBloqueados(bloqueadorId) {
        try {
            const resultado = await pool.query(
                `SELECT p.id, p.nombre, p.username, b.created_at
                 FROM bloqueos b
                 JOIN perfiles p ON p.id = b.bloqueado_id
                 WHERE b.bloqueador_id = $1 AND p.activo = true
                 ORDER BY b.created_at DESC, p.id ASC`,
                [bloqueadorId]
            );
            return resultado.rows;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_MODERACION);
        }
    }
}

export default ModeracionRepository;
