// Estados de una amistad guardados en la base
export const ESTADO_PENDIENTE = 'pendiente';
export const ESTADO_ACEPTADA = 'aceptada';
export const ESTADO_RECHAZADA = 'rechazada';

// Estados de la relación entre dos perfiles que ve la app
const RELACION_NINGUNA = 'ninguna';
export const RELACION_AMIGOS = 'amigos';
export const RELACION_PROPIA = 'propia';

export const mismoPerfil = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();

// Una solicitud rechazada no se le informa al emisor: para ambos cuenta como "ninguna".
export function describirRelacion(amistad, perfilId) {
    if (!amistad || amistad.estado === ESTADO_RECHAZADA) {
        return { estado: RELACION_NINGUNA, amistadId: null };
    }
    if (amistad.estado === ESTADO_ACEPTADA) {
        return { estado: RELACION_AMIGOS, amistadId: amistad.id };
    }
    const estado = mismoPerfil(amistad.perfil_1_id, perfilId) ? 'enviada' : 'recibida';
    return { estado, amistadId: amistad.id };
}
