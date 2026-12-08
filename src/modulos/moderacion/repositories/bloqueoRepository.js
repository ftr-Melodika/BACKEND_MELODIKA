import { pool } from '../../../database/db.js';
import { enTransaccion } from '../../../database/enTransaccion.js';
import { cortarAmistades } from '../../amistad/transacciones/cortarAmistades.js';
import { SQL_BLOQUEO_A } from '../helpers/sqlBloqueo.js';
import { manejarErrorDB } from '../../../compartido/errores/manejarErrorDB.js';
import { MENSAJES_ERROR_DB } from '../../../compartido/errores/mensajesErrorDB.js';

class BloqueoRepository {

    // Guarda el bloqueo y corta las amistades, todo junto. Bloquear dos veces no cambia nada.
    async bloquear(cuentaId, cuentaBloqueadaId, perfilBloqueadoId) {
        try {
            await enTransaccion(async (client) => {
                await client.query(
                    `INSERT INTO bloqueos (cuenta_id, cuenta_bloqueada_id, perfil_bloqueado_id)
                     VALUES ($1, $2, $3)
                     ON CONFLICT (cuenta_id, cuenta_bloqueada_id) DO NOTHING`,
                    [cuentaId, cuentaBloqueadaId, perfilBloqueadoId]
                );
                await cortarAmistades(client, cuentaId, cuentaBloqueadaId);
            });
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_MODERACION);
        }
    }

    // Sirve cualquier perfil de la cuenta bloqueada, o el que se eligió al bloquear aunque ya no exista
    async desbloquear(cuentaId, perfilId) {
        try {
            await pool.query(
                `DELETE FROM bloqueos
                 WHERE cuenta_id = $1
                   AND (perfil_bloqueado_id = $2
                        OR cuenta_bloqueada_id = (SELECT cuenta_id FROM perfiles WHERE id = $2))`,
                [cuentaId, perfilId]
            );
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_MODERACION);
        }
    }

    // Un renglón por cuenta bloqueada. Si el perfil ya no existe, nombre y username vienen en null.
    async listar(cuentaId) {
        try {
            const resultado = await pool.query(
                `SELECT b.perfil_bloqueado_id AS id, p.nombre, p.username, b.created_at
                 FROM bloqueos b
                 LEFT JOIN perfiles p ON p.id = b.perfil_bloqueado_id AND p.activo = true
                 WHERE b.cuenta_id = $1
                 ORDER BY b.created_at DESC, b.perfil_bloqueado_id ASC`,
                [cuentaId]
            );
            return resultado.rows;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_MODERACION);
        }
    }

    // { lo_bloquee, me_bloqueo } entre las cuentas de dos perfiles
    async obtenerEntre(perfilId, otroId) {
        try {
            const resultado = await pool.query(
                `SELECT ${SQL_BLOQUEO_A('$1', '$2')} AS lo_bloquee, ${SQL_BLOQUEO_A('$2', '$1')} AS me_bloqueo`,
                [perfilId, otroId]
            );
            return resultado.rows[0];
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_MODERACION);
        }
    }
}

export default BloqueoRepository;
