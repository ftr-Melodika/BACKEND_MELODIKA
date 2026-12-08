import status from "http-status-codes";
import { crearMapperModulo, traducirErrorMembresiaGrupo, ERROR_AL_PROCESAR } from "../../../compartido/errores/erroresComunes.js";
import { MENSAJES_ERROR_DB } from "../../../compartido/errores/mensajesErrorDB.js";

const caso = (codigoEstado, mensajeUsuario) => ({ codigoEstado, mensajeUsuario });

export const mapRankingError = crearMapperModulo({
    mensajeFilaInexistente: "No se pudo completar la operación: el perfil o el grupo indicado no existe.",
    mensajeGenerico: "No se pudo completar la operación con el ranking.",
    traductores: [traducirErrorMembresiaGrupo],
    casos: {
        [MENSAJES_ERROR_DB.GESTIONAR_RANKING_GRUPO]: ERROR_AL_PROCESAR,
        "El grupo ya tiene un ranking": caso(status.CONFLICT, "Este grupo ya tiene un ranking. Aceptá la invitación para entrar."),
        "El grupo todavía no tiene un ranking": caso(status.NOT_FOUND, "Este grupo todavía no tiene un ranking. Invitá al grupo para crearlo."),
        "Solo los admins pueden invitar al ranking": caso(status.FORBIDDEN, "En este grupo solo los admins pueden invitar al ranking."),
        "Solo quien creó el ranking puede hacer esto": caso(status.FORBIDDEN, "Solo quien creó el ranking puede hacer esto."),
        "Los cambios del ranking no son válidos": caso(status.BAD_REQUEST, "Indicá qué querés cambiar: nombre (texto) o esPrivado (verdadero o falso)."),
        "Solicitud no encontrada": caso(status.NOT_FOUND, "Esa solicitud ya no está pendiente."),
        "Participante no encontrado": caso(status.NOT_FOUND, "Esa persona no está en el ranking."),
        "No podés sacarte a vos mismo del ranking": caso(status.BAD_REQUEST, "No podés sacarte a vos mismo. Para irte, usá \"Salir del ranking\"."),
    },
});
