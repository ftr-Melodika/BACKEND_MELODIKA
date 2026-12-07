// Sacar a alguien de un ranking. Lo usan salir del ranking, salir del grupo, que un admin saque a alguien
// y eliminar un perfil o una cuenta, cada uno dentro de su propia transacción.

// Participantes que siguen contando: están en el grupo y tienen el perfil activo
const PARTICIPANTES_VIGENTES = `
    SELECT rp.perfil_id, rp.created_at
    FROM ranking_participantes rp
    JOIN chat_participantes cp ON cp.chat_id = rp.chat_id AND cp.perfil_id = rp.perfil_id
    JOIN perfiles p ON p.id = rp.perfil_id AND p.activo = true
    WHERE rp.chat_id = $1
`;

// Bloquea el ranking hasta el final de la transacción, para que dos cambios a la vez no se pisen.
// Devuelve la fila, o null si el grupo no tiene ranking.
export async function bloquearRanking(client, grupoId) {
    const resultado = await client.query(
        'SELECT es_privado FROM grupo_rankings WHERE chat_id = $1 FOR UPDATE',
        [grupoId]
    );
    return resultado.rows[0] ?? null;
}

// Quita su participación y su solicitud. Si era quien creó el ranking, pasa a serlo el
// participante más antiguo; si no queda nadie, el ranking se borra.
export async function retirarDeRanking(client, grupoId, perfilId) {
    if (!await bloquearRanking(client, grupoId)) return;

    await client.query('DELETE FROM ranking_solicitudes WHERE chat_id = $1 AND perfil_id = $2', [grupoId, perfilId]);
    await client.query('DELETE FROM ranking_participantes WHERE chat_id = $1 AND perfil_id = $2', [grupoId, perfilId]);

    await client.query(
        `WITH vigentes AS (${PARTICIPANTES_VIGENTES})
         UPDATE grupo_rankings gr
         SET creador_id = (SELECT perfil_id FROM vigentes ORDER BY created_at ASC, perfil_id ASC LIMIT 1)
         WHERE gr.chat_id = $1
           AND NOT EXISTS (SELECT 1 FROM vigentes v WHERE v.perfil_id = gr.creador_id)`,
        [grupoId]
    );
    await client.query(
        `DELETE FROM grupo_rankings WHERE chat_id = $1 AND NOT EXISTS (${PARTICIPANTES_VIGENTES})`,
        [grupoId]
    );
}
