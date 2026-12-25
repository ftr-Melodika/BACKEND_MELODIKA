import status from "http-status-codes";
import validadores from "../validacion/validadores.js";

const MENSAJE_SIN_CONEXION = "No se pudo conectar con la base de datos. Intentá de nuevo más tarde.";
const MENSAJE_ID_INVALIDO = "El ID proporcionado no tiene un formato válido.";

// Cortes y saturación de la base: algunos códigos de red o de Postgres y, otros, solo por el texto
const CODIGOS_SIN_CONEXION = new Set(["ECONNREFUSED", "ENOTFOUND", "ETIMEDOUT", "ECONNRESET", "EPIPE", "57P01", "53300"]);
const TEXTOS_SIN_CONEXION = /connection terminated|timeout exceeded when trying to connect|max ?clients/i;

const esFalloDeConexion = (error) =>
    CODIGOS_SIN_CONEXION.has(validadores.obtenerCodigoDb(error)) ||
    TEXTOS_SIN_CONEXION.test(error.cause?.message ?? error.message ?? "");

// Errores de base de datos que se traducen igual en todos los módulos.
// Devuelve { codigoEstado, mensajeUsuario } o null si el código no es de los comunes.
export function traducirErrorDB(error, { mensajeIdInvalido = MENSAJE_ID_INVALIDO } = {}) {
    if (esFalloDeConexion(error)) {
        return { codigoEstado: status.SERVICE_UNAVAILABLE, mensajeUsuario: MENSAJE_SIN_CONEXION };
    }

    switch (validadores.obtenerCodigoDb(error)) {
        case "22P02":
            return { codigoEstado: status.BAD_REQUEST, mensajeUsuario: mensajeIdInvalido };
        case "42703":
            return {
                codigoEstado: status.SERVICE_UNAVAILABLE,
                mensajeUsuario: "Esta función todavía no está disponible. Intentá de nuevo más tarde."
            };
        case "25006":
            return {
                codigoEstado: status.SERVICE_UNAVAILABLE,
                mensajeUsuario: "La base de datos no está aceptando cambios en este momento. Intentá de nuevo más tarde."
            };
        default:
            return null;
    }
}

// Errores que lanza perfilService.validarAccesoPerfil, usado por perfiles, amistades y grupos.
const ERRORES_ACCESO_PERFIL = {
    "Cuenta no encontrada": {
        codigoEstado: status.NOT_FOUND,
        mensajeUsuario: "No encontramos una cuenta asociada a tu usuario."
    },
    "El perfil no existe": {
        codigoEstado: status.NOT_FOUND,
        mensajeUsuario: "No pudimos encontrar el perfil solicitado."
    },
    "Acceso denegado al perfil": {
        codigoEstado: status.FORBIDDEN,
        mensajeUsuario: "No tenés permisos para modificar este perfil."
    },
    "El perfil se encuentra eliminado": {
        codigoEstado: status.BAD_REQUEST,
        mensajeUsuario: "Esta acción no se puede realizar porque el perfil ya fue eliminado."
    }
};

// Devuelve { codigoEstado, mensajeUsuario } o null si el mensaje no es de acceso al perfil.
export function traducirErrorAccesoPerfil(mensaje) {
    return ERRORES_ACCESO_PERFIL[mensaje] ?? null;
}

// Lo lee la app para saber que la persona ya no está en el grupo: no cambiarlo
const CODIGO_NO_SOS_MIEMBRO = "NO_SOS_MIEMBRO";

// Errores que lanza grupoService al comprobar el grupo y la pertenencia, usado por grupos y rankings.
const ERRORES_MEMBRESIA_GRUPO = {
    "Grupo no encontrado": {
        codigoEstado: status.NOT_FOUND,
        mensajeUsuario: "No encontramos ese grupo."
    },
    "No sos miembro de este grupo": {
        codigoEstado: status.FORBIDDEN,
        mensajeUsuario: "No formás parte de este grupo.",
        codigo: CODIGO_NO_SOS_MIEMBRO
    }
};

// Devuelve { codigoEstado, mensajeUsuario, codigo? } o null si el mensaje no es de pertenencia al grupo.
export function traducirErrorMembresiaGrupo(mensaje) {
    return ERRORES_MEMBRESIA_GRUPO[mensaje] ?? null;
}

// Fotos de perfiles y grupos (Storage): el texto lo lanza fotosStorage.js
export const MENSAJE_FOTO_NO_GUARDADA = "No se pudo guardar la foto";

// Devuelve { codigoEstado, mensajeUsuario } o null si el mensaje no es de fotos.
export function traducirErrorFoto(mensaje) {
    if (mensaje !== MENSAJE_FOTO_NO_GUARDADA) return null;
    return {
        codigoEstado: status.SERVICE_UNAVAILABLE,
        mensajeUsuario: "No pudimos guardar la foto. Probá de nuevo en un rato."
    };
}

// 23503: se apunta a una fila que ya no existe
const CODIGO_FILA_INEXISTENTE = "23503";
const MENSAJE_ERROR_INTERNO = "Hubo un error interno en el servidor";

// Falló la base al procesar algo: es el texto que lanzan los repositories de amistades, grupos y rankings
export const ERROR_AL_PROCESAR = {
    codigoEstado: status.INTERNAL_SERVER_ERROR,
    mensajeUsuario: "Hubo un problema al procesar la solicitud. Intentá de nuevo más tarde."
};

export const caso = (codigoEstado, mensajeUsuario) => ({ codigoEstado, mensajeUsuario });

// Armazón de los mappers de amistades, grupos y rankings.
// `casos`: texto lanzado -> { codigoEstado, mensajeUsuario }. `traductores`: traducciones compartidas
// extra (reciben el texto y devuelven la respuesta o null).
export function crearMapperModulo({ casos, mensajeFilaInexistente, mensajeGenerico, traductores = [] }) {
    const traductoresDeTexto = [traducirErrorAccesoPerfil, ...traductores];

    return (error) => {
        if (validadores.obtenerCodigoDb(error) === CODIGO_FILA_INEXISTENTE) {
            return { codigoEstado: status.BAD_REQUEST, mensajeUsuario: mensajeFilaInexistente };
        }

        const errorBD = traducirErrorDB(error);
        if (errorBD) return errorBD;

        for (const traducir of traductoresDeTexto) {
            const traducido = traducir(error.message);
            if (traducido) return traducido;
        }

        if (Object.hasOwn(casos, error.message)) return casos[error.message];

        const codigoEstado = error.status || status.INTERNAL_SERVER_ERROR;
        return {
            codigoEstado,
            mensajeUsuario: codigoEstado >= 500 ? MENSAJE_ERROR_INTERNO : mensajeGenerico,
        };
    };
}
