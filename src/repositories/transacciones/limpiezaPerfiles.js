// Lo que las claves foráneas no resuelven solas al eliminar perfiles (uno, o todos los de una cuenta).
// Se llama antes de borrarlos, dentro de la misma transacción (`client`).
import { retirarDeRanking } from './retiroRanking.js';

// Igual que al salir de un grupo: el ranking pasa a otra persona o, si no queda nadie, se borra.
// El orden fijo evita que dos borrados a la vez se traben entre sí.
async function retirarDeSusRankings(client, perfilIds) {
    const participaciones = await client.query(
        `SELECT chat_id, perfil_id FROM chat_participantes
         WHERE perfil_id = ANY($1::uuid[])
         ORDER BY chat_id, perfil_id`,
        [perfilIds]
    );
    for (const { chat_id, perfil_id } of participaciones.rows) {
        await retirarDeRanking(client, chat_id, perfil_id);
    }
}

// Si no se borran acá, la base los conserva sin autor (la clave foránea es SET NULL)
async function borrarMensajes(client, perfilIds) {
    await client.query('DELETE FROM mensajes WHERE remitente_id = ANY($1::uuid[])', [perfilIds]);
}

export async function limpiarDatosDePerfiles(client, perfilIds) {
    await retirarDeSusRankings(client, perfilIds);
    await borrarMensajes(client, perfilIds);
}
