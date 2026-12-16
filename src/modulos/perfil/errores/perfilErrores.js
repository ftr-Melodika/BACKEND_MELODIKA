import status from "http-status-codes";
import validadores from "../../../compartido/validacion/validadores.js";
import { traducirErrorDB, traducirErrorAccesoPerfil, traducirErrorFoto } from "../../../compartido/errores/erroresComunes.js";
import { MENSAJES_ERROR_DB } from "../../../compartido/errores/mensajesErrorDB.js";
import { mensajeOfensivo } from "../../../compartido/validacion/filtroOfensivo.js";

// Códigos de Postgres propios de crear/actualizar perfiles
const ERRORES_BD_PERFIL = {
    "23505": { codigoEstado: status.CONFLICT, mensajeUsuario: "El nombre de usuario ya está en uso." },
    "23503": { codigoEstado: status.BAD_REQUEST, mensajeUsuario: "No se pudo vincular el perfil a la cuenta." },
    "23502": { codigoEstado: status.BAD_REQUEST, mensajeUsuario: "Faltan datos obligatorios para crear el perfil." },
    "23514": { codigoEstado: status.BAD_REQUEST, mensajeUsuario: "Los datos del perfil no cumplen las reglas requeridas." },
    "22001": { codigoEstado: status.BAD_REQUEST, mensajeUsuario: "Alguno de los datos del perfil es demasiado largo." }
};

// Índice de la migración 012: salta como 23505, igual que el username repetido
const INDICE_NOMBRE_UNICO = "perfiles_cuenta_nombre_unico";
const NOMBRE_REPETIDO = {
    codigoEstado: status.CONFLICT,
    mensajeUsuario: "Ya tenés un perfil con este nombre. Elegí otro nombre para tu nuevo perfil.",
};

export function mapPerfilError(error) {
    if (error.constraint === INDICE_NOMBRE_UNICO) return NOMBRE_REPETIDO;

    const errorBD = ERRORES_BD_PERFIL[validadores.obtenerCodigoDb(error)]
        ?? traducirErrorDB(error, { mensajeIdInvalido: "El ID del perfil proporcionado no tiene un formato válido." });
    if (errorBD) return errorBD;

    const errorAcceso = traducirErrorAccesoPerfil(error.message) ?? traducirErrorFoto(error.message);
    if (errorAcceso) return errorAcceso;

    let codigoEstado = error.status || status.INTERNAL_SERVER_ERROR;
    let mensajeUsuario;

    switch (error.message) {
        case "Límite de perfiles alcanzado":
            mensajeUsuario = "Ya tenés el máximo de 4 perfiles permitidos.";
            codigoEstado = status.BAD_REQUEST;
            break;
        case MENSAJES_ERROR_DB.OBTENER_PERFIL_POR_ID:
        case MENSAJES_ERROR_DB.BUSCAR_PERFILES:
        case MENSAJES_ERROR_DB.CREAR_PERFIL:
        case MENSAJES_ERROR_DB.ACTUALIZAR_PERFIL:
        case MENSAJES_ERROR_DB.ELIMINAR_PERFIL:
            mensajeUsuario = "Hubo un problema al acceder a la base de datos. Intentá de nuevo más tarde.";
            codigoEstado = status.SERVICE_UNAVAILABLE;
            break;
        case "Ya tienes un perfil con este nombre":
            return NOMBRE_REPETIDO;
        case "Perfil no encontrado para racha":
            mensajeUsuario = "No se encontró el perfil para actualizar la racha.";
            codigoEstado = status.NOT_FOUND;
            break;
        case "No se pudo completar la operación con los perfiles.":
        case "No se pudo procesar la racha.":
            mensajeUsuario = "Hubo un problema al procesar la solicitud. Intentá de nuevo más tarde.";
            codigoEstado = status.INTERNAL_SERVER_ERROR;
            break;
        case "La foto de perfil no es válida":
            mensajeUsuario = "La foto de perfil no es válida o es demasiado grande.";
            codigoEstado = status.BAD_REQUEST;
            break;
        case "Nombre de perfil ofensivo":
            mensajeUsuario = mensajeOfensivo("El nombre");
            codigoEstado = status.BAD_REQUEST;
            break;
        case "Límite de mensajes alcanzado":
            mensajeUsuario = "Ya mandaste varios mensajes. Probá de nuevo en un rato.";
            codigoEstado = status.TOO_MANY_REQUESTS;
            break;
        case "No se pudo enviar el mensaje. Probá de nuevo en unos minutos.":
            mensajeUsuario = error.message;
            codigoEstado = status.INTERNAL_SERVER_ERROR;
            break;
        default:
            mensajeUsuario = codigoEstado >= 500
                ? "Hubo un error interno en el servidor"
                : "No se pudo completar la operación con los perfiles.";
            break;
    }

    return { codigoEstado, mensajeUsuario };
}
