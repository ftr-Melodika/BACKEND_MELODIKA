import status from "http-status-codes";
import { crearMapperModulo, ERROR_AL_PROCESAR } from "../../../compartido/errores/erroresComunes.js";
import { MENSAJES_ERROR_DB } from "../../../compartido/errores/mensajesErrorDB.js";

const caso = (codigoEstado, mensajeUsuario) => ({ codigoEstado, mensajeUsuario });

export const mapAmistadError = crearMapperModulo({
    mensajeFilaInexistente: "No se pudo completar la operación: el perfil indicado no existe.",
    mensajeGenerico: "No se pudo completar la operación con las amistades.",
    casos: {
        [MENSAJES_ERROR_DB.GESTIONAR_AMISTADES]: ERROR_AL_PROCESAR,
        [MENSAJES_ERROR_DB.GESTIONAR_INVITACIONES]: caso(status.INTERNAL_SERVER_ERROR, "Hubo un problema con el link de invitación. Intentá de nuevo más tarde."),
        "Invitación no válida": caso(status.NOT_FOUND, "Este link de invitación no es válido o ya fue reemplazado."),
        "No existe un perfil con ese username": caso(status.NOT_FOUND, "No encontramos a nadie con ese nombre de usuario."),
        "No podés enviarte una solicitud a vos mismo": caso(status.BAD_REQUEST, "No podés enviarte una solicitud de amistad a vos mismo."),
        "Bloqueaste a este perfil": caso(status.CONFLICT, "Bloqueaste a esta persona. Desbloqueala para enviarle una solicitud."),
        "Ya son amigos": caso(status.CONFLICT, "Ya son amigos."),
        "Ya le enviaste una solicitud a este perfil": caso(status.CONFLICT, "Ya le enviaste una solicitud a este perfil."),
        "Este perfil ya te envió una solicitud": caso(status.CONFLICT, "Este perfil ya te envió una solicitud. Podés aceptarla desde tus solicitudes."),
        "Ya existe una solicitud o amistad con este perfil": caso(status.CONFLICT, "Ya existe una solicitud o amistad con este perfil."),
        "Solicitud no encontrada": caso(status.NOT_FOUND, "No encontramos esa solicitud."),
        "No podés responder esta solicitud": caso(status.FORBIDDEN, "Solo quien recibió la solicitud puede responderla."),
        "La solicitud ya fue respondida": caso(status.CONFLICT, "Esta solicitud ya fue respondida."),
        "No podés eliminar esta solicitud": caso(status.FORBIDDEN, "No tenés permisos para eliminar esta solicitud."),
    },
});
