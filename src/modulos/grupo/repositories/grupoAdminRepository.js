// Consultas de lo que hace un admin dentro de su grupo
import { pool } from '../../../database/db.js';
import { enTransaccion } from '../../../database/enTransaccion.js';
import { retirarDeRanking } from '../../ranking/transacciones/retiroRanking.js';
import { ROL_ADMIN, ROL_MIEMBRO } from '../helpers/rolesGrupo.js';
import { MAX_INTEGRANTES_GRUPO } from '../helpers/limitesGrupo.js';
import { manejarErrorDB } from '../../../compartido/errores/manejarErrorDB.js';
import { MENSAJES_ERROR_DB } from '../../../compartido/errores/mensajesErrorDB.js';

// Integrantes activos del grupo $1 y cuántos de la lista $2 todavía no están en él
const CONTAR_LUGARES = `
    SELECT (
        SELECT COUNT(*)::int
        FROM chat_participantes cp
        JOIN perfiles p ON p.id = cp.perfil_id AND p.activo = true
        WHERE cp.chat_id = $1
    ) AS actuales, (
        SELECT COUNT(*)::int
        FROM unnest($2::uuid[]) AS miembro_id
        WHERE NOT EXISTS (
            SELECT 1 FROM chat_participantes cp WHERE cp.chat_id = $1 AND cp.perfil_id = miembro_id
        )
    ) AS nuevos
`;

class GrupoAdminRepository {

    // { rol } si el perfil (activo) está en el grupo, o null
    async obtenerMiembro(grupoId, perfilId) {
        try {
            const resultado = await pool.query(
                `SELECT cp.rol
                 FROM chat_participantes cp
                 JOIN perfiles p ON p.id = cp.perfil_id AND p.activo = true
                 WHERE cp.chat_id = $1 AND cp.perfil_id = $2`,
                [grupoId, perfilId]
            );
            return resultado.rows[0] ?? null;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_GRUPOS);
        }
    }

    async hacerAdmin(grupoId, perfilId) {
        return this._cambiarRol(grupoId, perfilId, ROL_ADMIN);
    }

    async quitarAdmin(grupoId, perfilId) {
        return this._cambiarRol(grupoId, perfilId, ROL_MIEMBRO);
    }

    async _cambiarRol(grupoId, perfilId, rol) {
        try {
            await pool.query(
                'UPDATE chat_participantes SET rol = $3 WHERE chat_id = $1 AND perfil_id = $2',
                [grupoId, perfilId, rol]
            );
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_GRUPOS);
        }
    }

    // Lo saca del grupo y de su ranking, y deja anotado que no puede volver solo
    async expulsar(grupoId, perfilId) {
        try {
            await enTransaccion(async (client) => {
                await client.query(
                    'DELETE FROM chat_participantes WHERE chat_id = $1 AND perfil_id = $2',
                    [grupoId, perfilId]
                );
                await client.query(
                    `INSERT INTO chat_expulsados (chat_id, perfil_id) VALUES ($1, $2)
                     ON CONFLICT (chat_id, perfil_id) DO NOTHING`,
                    [grupoId, perfilId]
                );
                await retirarDeRanking(client, grupoId, perfilId);
            });
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_GRUPOS);
        }
    }

    // Suma integrantes (a quien ya está no le cambia el rol) y les levanta la expulsión.
    // Si no entran todos, devuelve { lleno: true } sin tocar nada.
    // Se bloquea la fila del grupo: si dos personas agregan a la vez, la segunda ya ve el total actualizado.
    async agregarMiembros(grupoId, miembroIds) {
        try {
            return await enTransaccion(async (client) => {
                await client.query('SELECT id FROM chats WHERE id = $1 FOR UPDATE', [grupoId]);
                const { actuales, nuevos } = (await client.query(CONTAR_LUGARES, [grupoId, miembroIds])).rows[0];
                if (nuevos > 0 && actuales + nuevos > MAX_INTEGRANTES_GRUPO) return { lleno: true };

                await client.query(
                    'DELETE FROM chat_expulsados WHERE chat_id = $1 AND perfil_id = ANY($2::uuid[])',
                    [grupoId, miembroIds]
                );
                await client.query(
                    `INSERT INTO chat_participantes (chat_id, perfil_id, rol)
                     SELECT $1, miembro_id, '${ROL_MIEMBRO}' FROM unnest($2::uuid[]) AS miembro_id
                     ON CONFLICT (chat_id, perfil_id) DO NOTHING`,
                    [grupoId, miembroIds]
                );
                return { lleno: false };
            });
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_GRUPOS);
        }
    }

    // Solo cambia lo que venga: lo que está en undefined queda como estaba (descripcion o fotoUrl
    // en null la borran).
    async editar(grupoId, { nombre, descripcion, fotoUrl }) {
        try {
            await pool.query(
                `UPDATE chats
                 SET nombre = COALESCE($2, nombre),
                     descripcion = CASE WHEN $3::boolean THEN $4 ELSE descripcion END,
                     foto_url = CASE WHEN $5::boolean THEN $6 ELSE foto_url END
                 WHERE id = $1 AND es_grupo = true`,
                [grupoId, nombre ?? null, descripcion !== undefined, descripcion ?? null,
                    fotoUrl !== undefined, fotoUrl ?? null]
            );
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_GRUPOS);
        }
    }

    // Permisos del grupo: los que no vengan quedan como estaban
    async cambiarPermisos(grupoId, { soloAdminsEnvian, todosEditan, todosAgregan }) {
        try {
            await pool.query(
                `UPDATE chats
                 SET solo_admins_envian = COALESCE($2, solo_admins_envian),
                     todos_editan = COALESCE($3, todos_editan),
                     todos_agregan = COALESCE($4, todos_agregan)
                 WHERE id = $1 AND es_grupo = true`,
                [grupoId, soloAdminsEnvian ?? null, todosEditan ?? null, todosAgregan ?? null]
            );
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_GRUPOS);
        }
    }
}

export default GrupoAdminRepository;
