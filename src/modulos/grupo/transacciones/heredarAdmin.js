// Que un grupo no quede sin admin al eliminar un perfil o una cuenta. Se llama antes de borrarlos,
// dentro de la misma transacción (`client`).
import { ROL_ADMIN } from '../helpers/rolesGrupo.js';

// En los grupos donde los perfiles $1 eran los únicos admins, el integrante activo más antiguo.
// Los grupos que ya estaban sin admin no se tocan.
const HEREDEROS = `
    SELECT DISTINCT ON (cp.chat_id) cp.chat_id, cp.perfil_id
    FROM chat_participantes cp
    JOIN perfiles p ON p.id = cp.perfil_id AND p.activo = true
    WHERE cp.perfil_id <> ALL($1::uuid[])
      AND EXISTS (
          SELECT 1 FROM chat_participantes saliente
          WHERE saliente.chat_id = cp.chat_id AND saliente.perfil_id = ANY($1::uuid[])
            AND saliente.rol = '${ROL_ADMIN}'
      )
      AND NOT EXISTS (
          SELECT 1 FROM chat_participantes otro
          JOIN perfiles po ON po.id = otro.perfil_id AND po.activo = true
          WHERE otro.chat_id = cp.chat_id AND otro.perfil_id <> ALL($1::uuid[])
            AND otro.rol = '${ROL_ADMIN}'
      )
    ORDER BY cp.chat_id, cp.created_at, cp.perfil_id
`;

export async function heredarAdmin(client, perfilIds) {
    // Si dos integrantes se eliminan a la vez, el segundo espera y ya ve quién quedó de admin.
    // NO KEY: no frena a quienes solo referencian el grupo; los mensajes nuevos esperan su turno (chatGrupo.js).
    await client.query(
        `SELECT id FROM chats
         WHERE id IN (SELECT chat_id FROM chat_participantes WHERE perfil_id = ANY($1::uuid[]))
         ORDER BY id
         FOR NO KEY UPDATE`,
        [perfilIds]
    );
    await client.query(
        `UPDATE chat_participantes cp
         SET rol = '${ROL_ADMIN}'
         FROM (${HEREDEROS}) heredero
         WHERE cp.chat_id = heredero.chat_id AND cp.perfil_id = heredero.perfil_id`,
        [perfilIds]
    );
}
