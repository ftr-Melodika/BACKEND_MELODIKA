// Lo que las claves foráneas no resuelven solas al eliminar perfiles (uno, o todos los de una cuenta).
// Se llama antes de borrarlos, dentro de la misma transacción (`client`).
import { retirarDeRanking } from '../../ranking/transacciones/retiroRanking.js';
import { anonimizarDenuncias } from '../../moderacion/transacciones/anonimizarDenuncias.js';
import { heredarAdmin } from '../../grupo/transacciones/heredarAdmin.js';
import { CONTENIDO_MENSAJE_ELIMINADO } from '../../grupo/helpers/mensajeEliminado.js';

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

// La fila queda (así el chat no pierde el orden ni los cursores), pero sin texto y sin autor
async function vaciarMensajes(client, perfilIds) {
    await client.query(
        'UPDATE mensajes SET contenido = $2, remitente_id = NULL WHERE remitente_id = ANY($1::uuid[])',
        [perfilIds, CONTENIDO_MENSAJE_ELIMINADO]
    );
}

export async function limpiarDatosDePerfiles(client, perfilIds) {
    await heredarAdmin(client, perfilIds);
    await retirarDeSusRankings(client, perfilIds);
    await vaciarMensajes(client, perfilIds);
    await anonimizarDenuncias(client, perfilIds);
}
