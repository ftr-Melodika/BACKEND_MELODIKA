import { pool } from '../database/db.js';
import { enTransaccion } from '../database/enTransaccion.js';
import { relevarAdministradores } from './relevoAdmin.js';
import { retirarDeRanking } from './retiroRanking.js';
import Cuenta from '../entities/Cuenta.js';
import { manejarErrorDB } from '../helpers/manejoErrores/manejarErrorDB.js';
import { MENSAJES_ERROR_DB } from '../helpers/manejoErrores/mensajesErrorDB.js'; 

const SQL_PERFILES_DE_LA_CUENTA = `
    SELECT p.id FROM perfiles p
    JOIN cuentas c ON c.id = p.cuenta_id
    WHERE c.auth_id = $1
    FOR UPDATE OF p
`;

// Rankings donde participa o figura como creador alguno de esos perfiles
const SQL_RANKINGS_DE_LOS_PERFILES = `
    SELECT chat_id, perfil_id FROM ranking_participantes WHERE perfil_id = ANY($1::uuid[])
    UNION
    SELECT chat_id, creador_id AS perfil_id FROM grupo_rankings WHERE creador_id = ANY($1::uuid[])
    ORDER BY chat_id, perfil_id
`;

// Antes de borrar la cuenta: sus grupos y rankings pasan a otras personas, igual que al borrar un perfil
async function entregarGruposYRankings(client, authId) {
    const perfiles = await client.query(SQL_PERFILES_DE_LA_CUENTA, [authId]);
    const perfilIds = perfiles.rows.map((fila) => fila.id);
    if (perfilIds.length === 0) return;

    await relevarAdministradores(client, perfilIds);

    const rankings = await client.query(SQL_RANKINGS_DE_LOS_PERFILES, [perfilIds]);
    for (const { chat_id: grupoId, perfil_id: perfilId } of rankings.rows) {
        await retirarDeRanking(client, grupoId, perfilId);
    }
}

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

    // Borra el usuario de Supabase Auth. Por las claves foráneas en cascada se van también
    // su cuenta, perfiles, progreso, amistades, mensajes, sesiones y refresh tokens.
    async eliminarPorAuthId(authId) {
        try {
            await enTransaccion(async (client) => {
                await entregarGruposYRankings(client, authId);
                await client.query('DELETE FROM auth.users WHERE id = $1', [authId]);
            });
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.ELIMINAR_CUENTA);
        }
    }

}

export default CuentaRepository;