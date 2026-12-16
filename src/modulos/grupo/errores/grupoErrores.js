import status from "http-status-codes";
import { crearMapperModulo, traducirErrorMembresiaGrupo, traducirErrorFoto, ERROR_AL_PROCESAR } from "../../../compartido/errores/erroresComunes.js";
import { MENSAJES_ERROR_DB } from "../../../compartido/errores/mensajesErrorDB.js";
import { MAX_INTEGRANTES_GRUPO } from "../helpers/limitesGrupo.js";

const caso = (codigoEstado, mensajeUsuario) => ({ codigoEstado, mensajeUsuario });

export const mapGrupoError = crearMapperModulo({
    mensajeFilaInexistente: "No se pudo completar la operación: el perfil o el grupo indicado no existe.",
    mensajeGenerico: "No se pudo completar la operación con los grupos.",
    traductores: [traducirErrorMembresiaGrupo, traducirErrorFoto],
    casos: {
        [MENSAJES_ERROR_DB.GESTIONAR_GRUPOS]: ERROR_AL_PROCESAR,
        "Solo podés agregar a tus amigos": caso(status.BAD_REQUEST, "Solo podés agregar al grupo a personas que ya son tus amigas."),
        "Mensaje no encontrado": caso(status.NOT_FOUND, "No encontramos ese mensaje en este grupo."),
        "Solo un admin del grupo puede hacer esto": caso(status.FORBIDDEN, "Solo un admin del grupo puede hacer esto."),
        "No se puede quitar a quien creó el grupo": caso(status.FORBIDDEN, "A quien creó el grupo no se lo puede sacar ni quitarle el admin."),
        "No podés hacer esto sobre vos": caso(status.BAD_REQUEST, "No podés hacer esto sobre vos. Si querés irte, usá Salir del grupo."),
        "Esa persona no es miembro del grupo": caso(status.NOT_FOUND, "Esa persona no está en el grupo."),
        "Solo los admins pueden enviar mensajes": caso(status.FORBIDDEN, "En este grupo solo los admins pueden enviar mensajes."),
        "Solo un admin puede volver a agregar a esa persona": caso(status.FORBIDDEN, "A esa persona la sacaron del grupo: solo un admin puede volver a agregarla."),
        "El grupo está lleno": caso(status.CONFLICT, `No entran todos: un grupo puede tener hasta ${MAX_INTEGRANTES_GRUPO} integrantes.`),
        "Sos el único admin del grupo": caso(status.CONFLICT, "Sos el único admin del grupo: designá otro admin antes de salir."),
    },
});
