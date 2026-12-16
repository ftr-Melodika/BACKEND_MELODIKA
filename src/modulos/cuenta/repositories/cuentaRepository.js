import { pool } from '../../../database/db.js';
import { enTransaccion } from '../../../database/enTransaccion.js';
import { limpiarDatosDePerfiles } from '../../perfil/transacciones/limpiezaPerfiles.js';
import Cuenta from '../entidades/Cuenta.js';
import { manejarErrorDB } from '../../../compartido/errores/manejarErrorDB.js';
import { MENSAJES_ERROR_DB } from '../../../compartido/errores/mensajesErrorDB.js'; 

class CuentaRepository {
    async encontrarPorAuthId(authId) {
        try {
            const query = 'SELECT id, auth_id FROM cuentas WHERE auth_id = $1';
            const resultado = await pool.query(query, [authId]);
            
            if (resultado.rows.length === 0) {
                return null;
            }

            const row = resultado.rows[0];
            return new Cuenta(row.id, row.auth_id);
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.BUSCAR_CUENTA_AUTH);
        }
    }

    // Borra el usuario de Supabase Auth. Por las claves foráneas en cascada se van también su cuenta,
    // perfiles, progreso, eventos, amistades, participaciones en grupos, sesiones y refresh tokens.
    // Antes se limpia lo que la cascada no cubre; todo junto: si algo falla, no se borra nada.
    // Los grupos que quedan sin integrantes se conservan, como cuando sale la última persona.
    // Devuelve las fotos que tenían sus perfiles, para borrar los archivos después.
    async eliminarPorAuthId(authId) {
        try {
            return await enTransaccion(async (client) => {
                // Todos sus perfiles, también los dados de baja. Bloqueados para que no entren datos nuevos.
                const perfiles = await client.query(
                    `SELECT p.id, p.avatar_url FROM perfiles p
                     JOIN cuentas c ON c.id = p.cuenta_id
                     WHERE c.auth_id = $1
                     FOR UPDATE OF p`,
                    [authId]
                );
                await limpiarDatosDePerfiles(client, perfiles.rows.map((perfil) => perfil.id));
                await client.query('DELETE FROM auth.users WHERE id = $1', [authId]);
                return perfiles.rows.map((perfil) => perfil.avatar_url).filter(Boolean);
            });
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.ELIMINAR_CUENTA);
        }
    }

}

export default CuentaRepository;