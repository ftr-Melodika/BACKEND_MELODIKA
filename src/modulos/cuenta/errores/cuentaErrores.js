import status from "http-status-codes";
import validadores from "../../../compartido/validacion/validadores.js";
import { traducirErrorDB } from "../../../compartido/errores/erroresComunes.js";

// Lo lee la app para ofrecer "reenviar correo": no cambiarlo
const CODIGO_EMAIL_NO_CONFIRMADO = "EMAIL_NO_CONFIRMADO";

export function mapLoginError(error) {
    let codigoEstado = error.status || status.INTERNAL_SERVER_ERROR;
    let mensajeUsuario;
    let codigo;
    const codigoDb = validadores.obtenerCodigoDb(error);
    
    if (codigoDb) {
        if (codigoDb === "23505") {
            return { codigoEstado: status.CONFLICT, mensajeUsuario: "El correo electrónico ya está registrado en la base de datos." };
        }
        if (["ECONNREFUSED", "ENOTFOUND", "ETIMEDOUT"].includes(codigoDb)) {
            return { codigoEstado: status.SERVICE_UNAVAILABLE, mensajeUsuario: "No se pudo conectar con la base de datos. Intentá más tarde." };
        }
    }
    
    if (codigoEstado === 400 || codigoEstado === 401 || codigoEstado == 422 || codigoEstado == 403) {
        switch (error.message) {
            case "Invalid login credentials":
                mensajeUsuario = "El correo electrónico o la contraseña son incorrectos.";
                break;
            case "User not found":
                mensajeUsuario = "No encontramos ninguna cuenta con este correo electrónico.";
                break;
            case "Too many requests":
                mensajeUsuario = "Demasiados intentos fallidos. Por favor, intentá de nuevo más tarde.";
                codigoEstado = status.TOO_MANY_REQUESTS;
                break;
            case "Email not confirmed":
                mensajeUsuario = "Tenés que confirmar tu correo electrónico antes de iniciar sesión. Revisá tu bandeja de entrada.";
                codigoEstado = status.FORBIDDEN;
                codigo = CODIGO_EMAIL_NO_CONFIRMADO;
                break;
            default:
                mensajeUsuario = "No se pudo iniciar sesión. Verificá tus datos.";
                break;
        }
    } else if (error.status === 429 || error.message?.includes("rate limit")) {
        codigoEstado = status.TOO_MANY_REQUESTS;
        mensajeUsuario = "Demasiados intentos. Por favor, esperá unos minutos.";
    } else if (codigoEstado >= 500) {
        mensajeUsuario = "Hubo un error interno en el servidor.";
    } else {
        mensajeUsuario = "No se pudo iniciar sesión.";
    }

    return { codigoEstado, mensajeUsuario, codigo };
}

export function mapEliminarCuentaError(error) {
    const traducido = traducirErrorDB(error);
    if (traducido) return traducido;

    switch (error.message) {
        case "Falta la contraseña para confirmar":
            return { codigoEstado: status.BAD_REQUEST, mensajeUsuario: "Ingresá tu contraseña para confirmar que querés eliminar la cuenta." };
        case "Contraseña incorrecta":
            return { codigoEstado: status.FORBIDDEN, mensajeUsuario: "La contraseña es incorrecta." };
        default:
            return { codigoEstado: error.status || status.INTERNAL_SERVER_ERROR, mensajeUsuario: "No se pudo eliminar la cuenta. Intentá de nuevo más tarde." };
    }
}

export function mapCambiarPasswordError(error) {
    const traducido = traducirErrorDB(error);
    if (traducido) return traducido;

    switch (error.message) {
        case "Falta la contraseña para confirmar":
            return { codigoEstado: status.BAD_REQUEST, mensajeUsuario: "Ingresá tu contraseña actual." };
        case "Contraseña incorrecta":
            return { codigoEstado: status.FORBIDDEN, mensajeUsuario: "La contraseña actual es incorrecta." };
        case "La cuenta no usa contraseña":
            return { codigoEstado: status.BAD_REQUEST, mensajeUsuario: "Tu cuenta entra con Google, no tiene contraseña para cambiar." };
        case "New password should be different from the old password.":
            return { codigoEstado: status.BAD_REQUEST, mensajeUsuario: "La contraseña nueva debe ser distinta de la actual." };
        default:
            return { codigoEstado: error.status || status.INTERNAL_SERVER_ERROR, mensajeUsuario: "No se pudo cambiar la contraseña. Intentá de nuevo más tarde." };
    }
}

// El service solo lanza cuando no pudo llegar a Supabase; el resto es un fallo inesperado.
export function mapRecuperarPasswordError(error) {
    return {
        codigoEstado: error.status || status.INTERNAL_SERVER_ERROR,
        mensajeUsuario: "No pudimos mandar el mail. Probá de nuevo en un rato."
    };
}

export function mapRestablecerPasswordError(error) {
    const codigoEstado = error.status || status.INTERNAL_SERVER_ERROR;

    if (error.message === "Enlace de recuperación inválido") {
        return { codigoEstado, mensajeUsuario: "El enlace venció o ya se usó. Pedí uno nuevo desde la app." };
    }
    if (error.message === "Sin conexión con el servicio de cuentas") {
        return { codigoEstado, mensajeUsuario: "No pudimos conectarnos. Probá de nuevo en un rato." };
    }
    if (codigoEstado === status.TOO_MANY_REQUESTS) {
        return { codigoEstado, mensajeUsuario: "Demasiados intentos. Por favor, esperá unos minutos." };
    }
    // El código del correo puede haber quedado usado, así que hace falta uno nuevo
    return { codigoEstado, mensajeUsuario: "No pudimos cambiar la contraseña. Pedí un enlace nuevo desde la app." };
}

export function mapConfirmarEmailError(error) {
    const codigoEstado = error.status || status.INTERNAL_SERVER_ERROR;

    if (error.message === "Enlace de confirmación inválido") {
        return { codigoEstado, mensajeUsuario: "El enlace venció o ya se usó. Si ya confirmaste, iniciá sesión; si no, pedí otro correo desde la app." };
    }
    if (error.message === "Sin conexión con el servicio de cuentas") {
        return { codigoEstado, mensajeUsuario: "No pudimos conectarnos. Probá de nuevo en un rato." };
    }
    if (codigoEstado === status.TOO_MANY_REQUESTS) {
        return { codigoEstado, mensajeUsuario: "Demasiados intentos. Por favor, esperá unos minutos." };
    }
    return { codigoEstado, mensajeUsuario: "No pudimos confirmar tu correo. Probá de nuevo en un rato." };
}

export function mapConfirmarEliminacionError(error) {
    const codigoEstado = error.status || status.INTERNAL_SERVER_ERROR;

    if (error.message === "Enlace de eliminación inválido") {
        return { codigoEstado, mensajeUsuario: "El enlace venció o ya se usó. Pedí uno nuevo." };
    }
    if (error.message === "Sin conexión con el servicio de cuentas") {
        return { codigoEstado, mensajeUsuario: "No pudimos conectarnos. Probá de nuevo en un rato." };
    }
    if (codigoEstado === status.TOO_MANY_REQUESTS) {
        return { codigoEstado, mensajeUsuario: "Demasiados intentos. Por favor, esperá unos minutos." };
    }
    // El código del correo puede haber quedado usado, así que hace falta uno nuevo
    return { codigoEstado, mensajeUsuario: "No pudimos eliminar la cuenta. Pedí un enlace nuevo." };
}

export function mapRegisterError(error) {
    let codigoEstado = error.status || status.BAD_REQUEST;
    let mensajeUsuario;

    if (codigoEstado === 429 || error.message?.includes("rate limit")) {
        return {
            codigoEstado: status.TOO_MANY_REQUESTS,
            mensajeUsuario: "Demasiados intentos de registro. Por favor, esperá unos minutos."
        };
    }
    
    if (codigoEstado === 400) {
        switch (error.message) {
            case "User already registered":
            case "User already exists":
                mensajeUsuario = "El correo electrónico ya está registrado.";
                break;
            case "Invalid email":
                mensajeUsuario = "El correo electrónico no tiene un formato válido.";
                break;
            default:
                mensajeUsuario = "No se pudo registrar la cuenta. Verificá los datos ingresados.";
                break;
        }
    } else if (codigoEstado >= 500) {
        mensajeUsuario = "Hubo un error interno en el servidor";
    } else {
        mensajeUsuario = "No se pudo registrar la cuenta";
    }
    
    return { codigoEstado, mensajeUsuario };
}

// Renovar sesión: cuentaService lanza 401 con este texto si el refresh token no sirve.
const MENSAJE_SESION_INVALIDA = "Sesión inválida, iniciá sesión de nuevo";

export function mapRefrescarError(error) {
    const traducido = traducirErrorDB(error);
    if (traducido) return traducido;

    const codigoEstado = error.status || status.INTERNAL_SERVER_ERROR;
    if (error.message === MENSAJE_SESION_INVALIDA) {
        return { codigoEstado: status.UNAUTHORIZED, mensajeUsuario: MENSAJE_SESION_INVALIDA };
    }
    // Otros errores: se mantiene lo que se devolvía antes de tener mapper (status y mensaje del error)
    return { codigoEstado, mensajeUsuario: error.message || "No se pudo renovar la sesión." };
}
