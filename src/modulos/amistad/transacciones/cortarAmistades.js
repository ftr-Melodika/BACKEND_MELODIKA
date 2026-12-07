// Borra amistades y solicitudes (también las rechazadas) entre todos los perfiles de dos cuentas.
// Corre dentro de la transacción de quien llama (`client`): lo usa el bloqueo.
export async function cortarAmistades(client, cuentaId, otraCuentaId) {
    await client.query(
        `DELETE FROM amistades a
         USING perfiles p1, perfiles p2
         WHERE p1.id = a.perfil_1_id AND p2.id = a.perfil_2_id
           AND ((p1.cuenta_id = $1 AND p2.cuenta_id = $2) OR (p1.cuenta_id = $2 AND p2.cuenta_id = $1))`,
        [cuentaId, otraCuentaId]
    );
}
