import status from 'http-status-codes';

// ¿El pedido a Supabase falló por algo pasajero? En ese caso no sabemos si la sesión sirve o no, así que
// no hay que darla por inválida: la app cerraría la sesión de la persona sin motivo.
// 0 = falló la red · 429 = demasiados pedidos · 5xx = falló Supabase · AuthUnknownError = respuesta ilegible
export const esFalloTemporalSupabase = (error) =>
    error.status === 0
    || error.status === status.TOO_MANY_REQUESTS
    || error.status >= status.INTERNAL_SERVER_ERROR
    || error.name === 'AuthUnknownError';
