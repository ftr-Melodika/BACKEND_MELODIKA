import { pool } from '../../../database/db.js';
import { manejarErrorDB } from '../../../compartido/errores/manejarErrorDB.js';
import { MENSAJES_ERROR_DB } from '../../../compartido/errores/mensajesErrorDB.js';

// Pedidos de eliminación de cuenta desde la web (migración 022). Se guarda el hash del email, no el email.
class SolicitudEliminacionRepository {
    // Anota un pedido que vence en `minutos` y, de paso, borra los vencidos
    async registrar(emailHash, minutos) {
        try {
            await pool.query(
                `WITH vencidas AS (
                     DELETE FROM solicitudes_eliminacion WHERE vence_en <= now()
                 )
                 INSERT INTO solicitudes_eliminacion (email_hash, vence_en)
                 VALUES ($1, now() + make_interval(mins => $2))`,
                [emailHash, minutos]
            );
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.SOLICITUD_ELIMINACION);
        }
    }

    // Gasta los pedidos vigentes de ese email. Devuelve true si había alguno.
    async consumirVigente(emailHash) {
        try {
            const resultado = await pool.query(
                `DELETE FROM solicitudes_eliminacion
                 WHERE email_hash = $1 AND vence_en > now()
                 RETURNING id`,
                [emailHash]
            );
            return resultado.rows.length > 0;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.SOLICITUD_ELIMINACION);
        }
    }
}

export default SolicitudEliminacionRepository;
