import status from "http-status-codes";
import validadores from "../../../compartido/validacion/validadores.js";
import { traducirErrorDB, traducirErrorAccesoPerfil, traducirErrorMembresiaGrupo } from "../../../compartido/errores/erroresComunes.js";

export function mapRankingError(error) {
    // 23503: el perfil o el grupo indicado ya no existe
    if (validadores.obtenerCodigoDb(error) === "23503") {
        return { codigoEstado: status.BAD_REQUEST, mensajeUsuario: "No se pudo completar la operación: el perfil o el grupo indicado no existe." };
    }

    const errorBD = traducirErrorDB(error);
    if (errorBD) return errorBD;

    const errorAcceso = traducirErrorAccesoPerfil(error.message);
    if (errorAcceso) return errorAcceso;

    const errorMembresia = traducirErrorMembresiaGrupo(error.message);
    if (errorMembresia) return errorMembresia;

    let codigoEstado = error.status || status.INTERNAL_SERVER_ERROR;
    let mensajeUsuario;

    switch (error.message) {
        case "No se pudo procesar la operación del ranking.":
            mensajeUsuario = "Hubo un problema al procesar la solicitud. Intentá de nuevo más tarde.";
            codigoEstado = status.INTERNAL_SERVER_ERROR;
            break;
        case "El grupo ya tiene un ranking":
            mensajeUsuario = "Este grupo ya tiene un ranking. Aceptá la invitación para entrar.";
            codigoEstado = status.CONFLICT;
            break;
        case "El grupo todavía no tiene un ranking":
            mensajeUsuario = "Este grupo todavía no tiene un ranking. Invitá al grupo para crearlo.";
            codigoEstado = status.NOT_FOUND;
            break;
        case "Solo quien creó el ranking puede hacer esto":
            mensajeUsuario = "Solo quien creó el ranking puede hacer esto.";
            codigoEstado = status.FORBIDDEN;
            break;
        case "Los cambios del ranking no son válidos":
            mensajeUsuario = "Indicá qué querés cambiar: nombre (texto) o esPrivado (verdadero o falso).";
            codigoEstado = status.BAD_REQUEST;
            break;
        case "Solicitud no encontrada":
            mensajeUsuario = "Esa solicitud ya no está pendiente.";
            codigoEstado = status.NOT_FOUND;
            break;
        case "Participante no encontrado":
            mensajeUsuario = "Esa persona no está en el ranking.";
            codigoEstado = status.NOT_FOUND;
            break;
        case "No podés sacarte a vos mismo del ranking":
            mensajeUsuario = "No podés sacarte a vos mismo. Para irte, usá \"Salir del ranking\".";
            codigoEstado = status.BAD_REQUEST;
            break;
        default:
            mensajeUsuario = codigoEstado >= 500
                ? "Hubo un error interno en el servidor"
                : "No se pudo completar la operación con el ranking.";
            break;
    }

    return { codigoEstado, mensajeUsuario };
}
