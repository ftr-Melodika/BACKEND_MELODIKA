import status from "http-status-codes";
import validadores from "../validadores.js";
import { traducirErrorDB, traducirErrorAccesoPerfil, traducirErrorMembresiaGrupo } from "./erroresComunes.js";

export function mapModeracionError(error) {
    // 23503: el perfil a bloquear (o el grupo/mensaje denunciado) ya no existe
    if (validadores.obtenerCodigoDb(error) === "23503") {
        return { codigoEstado: status.NOT_FOUND, mensajeUsuario: "No encontramos ese perfil." };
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
        case "Ya denunciaste este mensaje":
            mensajeUsuario = "Ya denunciaste este mensaje. Lo estamos revisando.";
            codigoEstado = status.CONFLICT;
            break;
        case "No podés bloquearte a vos mismo":
            mensajeUsuario = "No podés bloquearte a vos mismo.";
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
