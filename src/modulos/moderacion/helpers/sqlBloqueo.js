// Condición SQL: la cuenta del perfil `lector` bloqueó a la cuenta del perfil `otro`.
// Recibe expresiones SQL fijas del código ('$1', 'm.remitente_id'), nunca datos del usuario.
// Este archivo no importa nada: lo usan varios módulos sin que dependan en círculo.
export const SQL_BLOQUEO_A = (lector, otro) => `EXISTS (
    SELECT 1
    FROM bloqueos b
    JOIN perfiles lector ON lector.cuenta_id = b.cuenta_id
    JOIN perfiles otro ON otro.cuenta_id = b.cuenta_bloqueada_id
    WHERE lector.id = ${lector} AND otro.id = ${otro}
)`;
