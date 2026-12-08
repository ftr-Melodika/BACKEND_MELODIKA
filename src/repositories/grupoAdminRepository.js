// Consultas de lo que hace un admin dentro de su grupo
import { pool } from '../database/db.js';
import { enTransaccion } from '../database/enTransaccion.js';
import { retirarDeRanking } from './retiroRanking.js';
import { bloquearGrupo } from './chatGrupo.js';
import { MIEMBROS_ACTIVOS } from './miembrosActivos.js';
import { ROL_ADMIN, ROL_MIEMBRO } from '../helpers/rolesGrupo.js';
import { manejarErrorDB } from '../helpers/manejoErrores/manejarErrorDB.js';
import { MENSAJES_ERROR_DB } from '../helpers/manejoErrores/mensajesErrorDB.js';

const SQL_CAMBIAR_ROL = 'UPDATE chat_participantes SET rol = $3 WHERE chat_id = $1 AND perfil_id = $2';

const SQL_ES_ADMIN = `SELECT 1 FROM chat_participantes WHERE chat_id = $1 AND perfil_id = $2 AND rol = '${ROL_ADMIN}'`;

// Cuántos integrantes activos tiene el grupo y cuántos de los pedidos ($2) ya están
const SQL_CUPO = `
    SELECT COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE cp.perfil_id = ANY($2::uuid[]))::int AS ya_estan
    FROM ${MIEMBROS_ACTIVOS}
    WHERE cp.chat_id = $1
`;

// Para lo que puede dejar al grupo sin admins: con el grupo bloqueado (nadie sale ni cambia admins a
// la vez) se vuelve a exigir que quien pide siga siendo admin. Devuelve false, sin tocar nada, si ya no lo es.
const siSigueSiendoAdmin = (grupoId, adminId, operacion) => enTransaccion(async (client) => {
    await bloquearGrupo(client, grupoId);
    const admin = await client.query(SQL_ES_ADMIN, [grupoId, adminId]);
    if (admin.rows.length === 0) return false;
    await operacion(client);
    return true;
});

class GrupoAdminRepository {

    // { rol } si el perfil (activo) está en el grupo, o null
    async obtenerMiembro(grupoId, perfilId) {
        try {
            const resultado = await pool.query(
                `SELECT cp.rol
                 FROM ${MIEMBROS_ACTIVOS}
                 WHERE cp.chat_id = $1 AND cp.perfil_id = $2`,
                [grupoId, perfilId]
            );
            return resultado.rows[0] ?? null;
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_GRUPOS);
        }
    }

    async hacerAdmin(grupoId, perfilId) {
        try {
            await pool.query(SQL_CAMBIAR_ROL, [grupoId, perfilId, ROL_ADMIN]);
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_GRUPOS);
        }
    }

    // Devuelve false si quien pide dejó de ser admin
    async quitarAdmin(grupoId, adminId, perfilId) {
        try {
            return await siSigueSiendoAdmin(grupoId, adminId, (client) =>
                client.query(SQL_CAMBIAR_ROL, [grupoId, perfilId, ROL_MIEMBRO]));
        } catch (error) {
            manejarErrorDB(error, MENSAJES_ERROR_DB.GESTIONAR_GRUPOS);
        }
    }

    // Lo saca del grupo y de su ranking, y deja anotado que no puede volver solo.
    // Devuelve false si quien pide dejó de ser admin.
    async expulsar(grupoId, adminId, perfilId) {
        try {
            return await siSigueSiendoAdmin(grupoId, adminId, async (client) => {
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
    // Si con los nuevos se pasa de `maximo`, devuelve { lleno: true } sin tocar nada. El grupo se
    // bloquea para que dos tandas a la vez no se pasen del tope.
    async agregarMiembros(grupoId, miembroIds, maximo) {
        try {
            return await enTransaccion(async (client) => {
                await bloquearGrupo(client, grupoId);
                const cupo = (await client.query(SQL_CUPO, [grupoId, miembroIds])).rows[0];
                const nuevos = miembroIds.length - cupo.ya_estan;
                if (nuevos > 0 && cupo.total + nuevos > maximo) return { lleno: true };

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
