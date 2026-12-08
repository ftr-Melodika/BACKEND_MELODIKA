// Operaciones sobre el chat de un grupo que comparten varios repositories

const TIPO_MENSAJE_TEXTO = 'texto';

// Cuáles de estos perfiles fueron sacados del grupo. `ejecutor` es el pool o el client de una transacción.
export async function consultarExpulsados(ejecutor, grupoId, perfilIds) {
    const resultado = await ejecutor.query(
        'SELECT perfil_id FROM chat_expulsados WHERE chat_id = $1 AND perfil_id = ANY($2::uuid[])',
        [grupoId, perfilIds]
    );
    return resultado.rows.map(fila => fila.perfil_id);
}

// FOR NO KEY UPDATE pone en fila los cambios del grupo sin frenar a quien solo lo referencia por
// clave foránea. Orden de bloqueos: primero el chat, después el ranking.
const SQL_BLOQUEAR_GRUPO = 'SELECT id FROM chats WHERE id = $1 FOR NO KEY UPDATE';

export async function bloquearGrupo(client, grupoId) {
    await client.query(SQL_BLOQUEAR_GRUPO, [grupoId]);
}

// Los mensajes de un grupo se guardan de a uno (con el chat bloqueado) y la hora se toma después de
// conseguir el turno: así ninguno queda con una hora anterior a la de otro que ya se veía, y el
// cursor ?despues= no lo saltea. `ejecutor` es el pool o el client de una transacción.
export async function insertarMensaje(ejecutor, { grupoId, remitenteId, contenido, tipo = TIPO_MENSAJE_TEXTO }) {
    const resultado = await ejecutor.query(
        `WITH turno AS MATERIALIZED (${SQL_BLOQUEAR_GRUPO})
         INSERT INTO mensajes (chat_id, remitente_id, contenido, tipo, created_at)
         SELECT turno.id, $2::uuid, $3::text, $4::text, clock_timestamp()
         FROM turno
         RETURNING id, tipo, contenido, created_at, remitente_id`,
        [grupoId, remitenteId, contenido, tipo]
    );
    return resultado.rows[0];
}
