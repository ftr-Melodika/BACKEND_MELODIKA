import status from "http-status-codes";
import validadores from "../../../compartido/validacion/validadores.js";
import { traducirErrorDB, traducirErrorAccesoPerfil, traducirErrorMembresiaGrupo } from "../../../compartido/errores/erroresComunes.js";
import { MAX_INTEGRANTES_GRUPO } from "../helpers/limitesGrupo.js";

export function mapGrupoError(error) {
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
        case "No se pudo procesar la operación del grupo.":
            mensajeUsuario = "Hubo un problema al procesar la solicitud. Intentá de nuevo más tarde.";
            codigoEstado = status.INTERNAL_SERVER_ERROR;
            break;
        case "Solo podés agregar a tus amigos":
            mensajeUsuario = "Solo podés agregar al grupo a personas que ya son tus amigas.";
            codigoEstado = status.BAD_REQUEST;
            break;
        case "Mensaje no encontrado":
            mensajeUsuario = "No encontramos ese mensaje en este grupo.";
            codigoEstado = status.NOT_FOUND;
            break;
        case "Solo un admin del grupo puede hacer esto":
            mensajeUsuario = "Solo un admin del grupo puede hacer esto.";
            codigoEstado = status.FORBIDDEN;
            break;
        case "No se puede quitar a quien creó el grupo":
            mensajeUsuario = "A quien creó el grupo no se lo puede sacar ni quitarle el admin.";
            codigoEstado = status.FORBIDDEN;
            break;
        case "No podés hacer esto sobre vos":
            mensajeUsuario = "No podés hacer esto sobre vos. Si querés irte, usá Salir del grupo.";
            codigoEstado = status.BAD_REQUEST;
            break;
        case "Esa persona no es miembro del grupo":
            mensajeUsuario = "Esa persona no está en el grupo.";
            codigoEstado = status.NOT_FOUND;
            break;
        case "Solo los admins pueden enviar mensajes":
            mensajeUsuario = "En este grupo solo los admins pueden enviar mensajes.";
            codigoEstado = status.FORBIDDEN;
            break;
        case "Solo un admin puede volver a agregar a esa persona":
            mensajeUsuario = "A esa persona la sacaron del grupo: solo un admin puede volver a agregarla.";
            codigoEstado = status.FORBIDDEN;
            break;
        case "El grupo está lleno":
            mensajeUsuario = `No entran todos: un grupo puede tener hasta ${MAX_INTEGRANTES_GRUPO} integrantes.`;
            codigoEstado = status.CONFLICT;
            break;
        case "Sos el único admin del grupo":
            mensajeUsuario = "Sos el único admin del grupo: designá otro admin antes de salir.";
            codigoEstado = status.CONFLICT;
            break;
        default:
            mensajeUsuario = codigoEstado >= 500
                ? "Hubo un error interno en el servidor"
                : "No se pudo completar la operación con los grupos.";
            break;
    }

    return { codigoEstado, mensajeUsuario };
}
