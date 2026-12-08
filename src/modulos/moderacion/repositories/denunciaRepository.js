import { pool } from '../../../database/db.js';
import { manejarErrorDB } from '../../../compartido/errores/manejarErrorDB.js';
import { MENSAJES_ERROR_DB } from '../../../compartido/errores/mensajesErrorDB.js';

const UNIQUE_VIOLATION = '23505';

class DenunciaRepository {

    // El mensaje con la cuenta de quien lo escribió, solo si es de ese grupo
    async obtenerMensaje(grupoId, mensajeId) {
        try {
            const resultado = await pool.query(
                `SELECT m.id, m.contenido, m.remitente_id, p.cuenta_id AS remitente_cuenta_id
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

    // Denuncias que hizo la cuenta (con cualquiera de sus perfiles) en las últimas 24 horas
    async contarDelDia(cuentaId) {
        try {
            const resultado = await pool.query(
                `SELECT COUNT(*)::int AS total
                 FROM denuncias d
                 JOIN perfiles p ON p.id = d.denunciante_id
                 WHERE p.cuenta_id = $1 AND d.created_at > now() - interval '24 hours'`,
                [cuentaId]
            );
            return resultado.rows[0].total;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_MODERACION);
        }
    }

    // Devuelve { denuncia }, { repetida: true } o { denuncia: undefined } si el denunciado ya no existe.
    // La copia del perfil (nombre, usuario y foto) se toma en el momento, dentro de la misma consulta.
    async crear({ tipo, denuncianteId, denunciadoId, grupoId = null, mensajeId = null, contenido = null, motivo, detalle }) {
        try {
            const resultado = await pool.query(
                `INSERT INTO denuncias (tipo, denunciante_id, denunciado_id, chat_id, mensaje_id, contenido,
                                        motivo, detalle, perfil_nombre, perfil_username, perfil_avatar)
                 SELECT $1::text, $2::uuid, p.id, $4::uuid, $5::uuid, $6::text,
                        $7::text, $8::text, p.nombre, p.username, p.avatar_url
                 FROM perfiles p
                 WHERE p.id = $3
                 RETURNING id, created_at`,
                [tipo, denuncianteId, denunciadoId, grupoId, mensajeId, contenido, motivo, detalle]
            );
            return { denuncia: resultado.rows[0] };
        } catch (error) {
            if (error.code === UNIQUE_VIOLATION) return { repetida: true };
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_MODERACION);
        }
    }

    async borrarAnterioresA(dias) {
        try {
            await pool.query(
                'DELETE FROM denuncias WHERE created_at < now() - make_interval(days => $1::int)',
                [dias]
            );
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_MODERACION);
        }
    }
}

export default DenunciaRepository;
