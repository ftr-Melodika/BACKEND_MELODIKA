// Lo que las claves foráneas no resuelven solas al eliminar una cuenta. Se llama antes de borrarla,
// dentro de la misma transacción (`client`).
import { retirarDeRanking } from './retiroRanking.js';

// Todos los perfiles de la cuenta, también los dados de baja
const PERFILES_DE_LA_CUENTA = `
    SELECT p.id
    FROM perfiles p
    JOIN cuentas c ON c.id = p.cuenta_id
    WHERE c.auth_id = $1
`;

// Igual que al salir de un grupo: el ranking pasa a otra persona o, si no queda nadie, se borra.
// El orden fijo evita que dos borrados a la vez se traben entre sí.
async function retirarDeSusRankings(client, authId) {
    const participaciones = await client.query(
        `SELECT chat_id, perfil_id FROM chat_participantes
         WHERE perfil_id IN (${PERFILES_DE_LA_CUENTA})
         ORDER BY chat_id, perfil_id`,
        [authId]
    );
    for (const { chat_id, perfil_id } of participaciones.rows) {
        await retirarDeRanking(client, chat_id, perfil_id);
    }
}

// Si no se borran acá, la base los conserva sin autor (la clave foránea es SET NULL)
async function borrarMensajes(client, authId) {
    await client.query(`DELETE FROM mensajes WHERE remitente_id IN (${PERFILES_DE_LA_CUENTA})`, [authId]);
}

export async function limpiarDatosDeCuenta(client, authId) {
    await retirarDeSusRankings(client, authId);
    await borrarMensajes(client, authId);
}
