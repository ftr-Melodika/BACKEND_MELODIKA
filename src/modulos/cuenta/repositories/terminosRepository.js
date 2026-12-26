import { pool } from '../../../database/db.js';
import { manejarErrorDB } from '../../../compartido/errores/manejarErrorDB.js';
import { MENSAJES_ERROR_DB } from '../../../compartido/errores/mensajesErrorDB.js';

// Aceptación de los términos (migración 025). Devuelven la fila de la cuenta, o null si no existe.
class TerminosRepository {
    async obtener(authId) {
        try {
            const resultado = await pool.query(
                'SELECT terminos_version, terminos_aceptados_en FROM cuentas WHERE auth_id = $1',
                [authId]
            );
            return resultado.rows[0] ?? null;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.BUSCAR_TERMINOS);
        }
    }

    // Volver a aceptar la misma versión conserva la fecha original
    async registrar(authId, version) {
        try {
            const resultado = await pool.query(
                `UPDATE cuentas
                 SET terminos_version = $2,
                     terminos_aceptados_en = CASE WHEN terminos_version = $2 THEN terminos_aceptados_en ELSE now() END
                 WHERE auth_id = $1
                 RETURNING terminos_version, terminos_aceptados_en`,
                [authId, version]
            );
            return resultado.rows[0] ?? null;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.ACEPTAR_TERMINOS);
        }
    }
}

export default TerminosRepository;
