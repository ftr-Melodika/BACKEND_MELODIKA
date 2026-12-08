// Al eliminar un perfil o una cuenta, las denuncias en su contra quedan sin nada que diga de quién eran.
// Se conservan el texto denunciado y el motivo hasta que se cumplan los 90 días.
// (El denunciante lo resuelve la clave foránea, que lo deja en null.)
export async function anonimizarDenuncias(client, perfilIds) {
    await client.query(
        `UPDATE denuncias
         SET denunciado_id = NULL, chat_id = NULL, mensaje_id = NULL,
             perfil_nombre = NULL, perfil_username = NULL, perfil_avatar = NULL
         WHERE denunciado_id = ANY($1::uuid[])`,
        [perfilIds]
    );
}
