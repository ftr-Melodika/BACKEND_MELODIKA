import status from "http-status-codes";
import validadores from "../../../compartido/validacion/validadores.js";
import { traducirErrorDB, traducirErrorAccesoPerfil, traducirErrorMembresiaGrupo } from "../../../compartido/errores/erroresComunes.js";

export function mapModeracionError(error) {
    // 23503: lo que se quería denunciar o bloquear se eliminó en ese momento
    if (validadores.obtenerCodigoDb(error) === "23503") {
        return { codigoEstado: status.NOT_FOUND, mensajeUsuario: "Ese perfil o mensaje ya no existe." };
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
        case "No se pudo procesar la denuncia o el bloqueo.":
            mensajeUsuario = "Hubo un problema al procesar la solicitud. Intentá de nuevo más tarde.";
            codigoEstado = status.INTERNAL_SERVER_ERROR;
            break;
        case "Mensaje no encontrado":
            mensajeUsuario = "No encontramos ese mensaje en este grupo.";
            codigoEstado = status.NOT_FOUND;
            break;
        case "No podés denunciar tu propio mensaje":
            mensajeUsuario = "No podés denunciar un mensaje tuyo.";
            codigoEstado = status.BAD_REQUEST;
            break;
        case "No podés denunciarte a vos mismo":
            mensajeUsuario = "No podés denunciar un perfil de tu propia cuenta.";
            codigoEstado = status.BAD_REQUEST;
            break;
        case "Ya hiciste esta denuncia":
            mensajeUsuario = "Ya hiciste esta denuncia. La vamos a revisar.";
            codigoEstado = status.CONFLICT;
            break;
        case "Demasiadas denuncias en un día":
            mensajeUsuario = "Llegaste al máximo de denuncias por día. Probá de nuevo mañana.";
            codigoEstado = status.TOO_MANY_REQUESTS;
            break;
        case "No podés bloquearte a vos mismo":
            mensajeUsuario = "No podés bloquear un perfil de tu propia cuenta.";
            codigoEstado = status.BAD_REQUEST;
            break;
        default:
            mensajeUsuario = codigoEstado >= 500
                ? "Hubo un error interno en el servidor"
                : "No se pudo completar la denuncia o el bloqueo.";
            break;
    }

    return { codigoEstado, mensajeUsuario };
}
