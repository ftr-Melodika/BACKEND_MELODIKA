import { ROL_ADMIN } from '../helpers/rolesGrupo.js';

// Pone en fila estas bajas con las salidas, expulsiones y cambios de admin de los mismos grupos (que también
// bloquean el chat): sin esto, dos admins que se van a la vez pueden dejar el grupo sin ninguno.
// Siempre en el mismo orden (por id) para que dos bajas no se traben entre sí.
const SQL_BLOQUEAR_GRUPOS_DE_LOS_PERFILES = `
    SELECT id FROM chats
    WHERE es_grupo AND id IN (SELECT chat_id FROM chat_participantes WHERE perfil_id = ANY($1::uuid[]))
    ORDER BY id
    FOR NO KEY UPDATE
`;

// Antes de dar de baja perfiles: en cada grupo donde se va el último admin activo, asciende a otro integrante
// para que el grupo no quede sin quien lo maneje. No hay fecha de ingreso al grupo, así que se elige al creador
// si sigue adentro y, si no, al integrante con el perfil más antiguo.
// Recibe el client de la transacción que da la baja, y se llama ANTES de la baja.
export async function relevarAdministradores(client, perfilIds) {
    await client.query(SQL_BLOQUEAR_GRUPOS_DE_LOS_PERFILES, [perfilIds]);
    await client.query(
        `UPDATE chat_participantes SET rol = $2
         WHERE (chat_id, perfil_id) IN (
             SELECT DISTINCT ON (relevo.chat_id) relevo.chat_id, relevo.perfil_id
             FROM chat_participantes saliente
             JOIN chats c ON c.id = saliente.chat_id AND c.es_grupo
             JOIN chat_participantes relevo ON relevo.chat_id = saliente.chat_id AND relevo.perfil_id <> ALL($1::uuid[])
             JOIN perfiles p ON p.id = relevo.perfil_id AND p.activo = true
             WHERE saliente.perfil_id = ANY($1::uuid[]) AND saliente.rol = $2
               AND NOT EXISTS (
                   SELECT 1 FROM chat_participantes otro
                   JOIN perfiles po ON po.id = otro.perfil_id AND po.activo = true
                   WHERE otro.chat_id = saliente.chat_id AND otro.perfil_id <> ALL($1::uuid[]) AND otro.rol = $2
               )
             ORDER BY relevo.chat_id, (relevo.perfil_id = c.creador_id) DESC NULLS LAST, p.created_at, p.id
         )`,
        [perfilIds, ROL_ADMIN]
    );
}
