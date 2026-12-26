import status from "http-status-codes";
import { traducirErrorDB } from "../../../compartido/errores/erroresComunes.js";

// Lo lee la app para ofrecer "reenviar correo": no cambiarlo
const CODIGO_EMAIL_NO_CONFIRMADO = "EMAIL_NO_CONFIRMADO";

// Lo lanza cuentaService cuando no pudo hablar con Supabase
const MENSAJE_SIN_CONEXION_CUENTAS = "Sin conexión con el servicio de cuentas";
const MENSAJE_REINTENTAR_CONEXION = "No pudimos conectarnos. Probá de nuevo en un rato.";
const MENSAJE_CAMBIO_SIN_CONFIRMAR = "No pudimos confirmar el cambio. Probá entrar con la contraseña nueva antes de intentarlo otra vez.";
const MENSAJE_DEMASIADOS_INTENTOS = "Demasiados intentos. Por favor, esperá unos minutos.";
const MENSAJE_EMAIL_REGISTRADO = "El correo electrónico ya está registrado.";

// Mismo aviso en todos los módulos de cuentas cuando no se pudo llegar a Supabase
const SIN_CONEXION = { codigoEstado: status.SERVICE_UNAVAILABLE, mensajeUsuario: MENSAJE_REINTENTAR_CONEXION };

// Fallos pasajeros al confirmar o cambiar la contraseña (cambiarla y eliminar la cuenta).
// Devuelve { codigoEstado, mensajeUsuario } o null.
const MENSAJE_PASSWORD_DEBIL = "La contraseña es demasiado fácil de adivinar. Elegí otra.";

function traducirFalloDePassword(error) {
    if (error.code === "weak_password") {
        return { codigoEstado: status.BAD_REQUEST, mensajeUsuario: MENSAJE_PASSWORD_DEBIL };
    }
    if (error.message === MENSAJE_SIN_CONEXION_CUENTAS) return SIN_CONEXION;
    if (error.message === "Demasiados intentos con la contraseña") {
        return { codigoEstado: status.TOO_MANY_REQUESTS, mensajeUsuario: MENSAJE_DEMASIADOS_INTENTOS };
    }
    return null;
}

export function mapLoginError(error) {
    if (error.message === MENSAJE_SIN_CONEXION_CUENTAS) return SIN_CONEXION;

    let codigoEstado = error.status || status.INTERNAL_SERVER_ERROR;
    let mensajeUsuario;
    let codigo;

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
        mensajeUsuario = MENSAJE_DEMASIADOS_INTENTOS;
    } else if (codigoEstado >= 500) {
        mensajeUsuario = "Hubo un error interno en el servidor.";
    } else {
        mensajeUsuario = "No se pudo iniciar sesión.";
    }

    return { codigoEstado, mensajeUsuario, codigo };
}

export function mapEliminarCuentaError(error) {
    const traducido = traducirErrorDB(error) ?? traducirFalloDePassword(error);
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
    const traducido = traducirErrorDB(error) ?? traducirFalloDePassword(error);
    if (traducido) return traducido;

    switch (error.message) {
        case "Cambio de contraseña sin confirmar":
            return { codigoEstado: status.SERVICE_UNAVAILABLE, mensajeUsuario: MENSAJE_CAMBIO_SIN_CONFIRMAR };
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

export function mapTerminosError(error) {
    const traducido = traducirErrorDB(error);
    if (traducido) return traducido;

    switch (error.message) {
        case "Los términos cambiaron":
            return { codigoEstado: status.CONFLICT, mensajeUsuario: "Los términos cambiaron. Volvé a leerlos y aceptalos." };
        case "Cuenta no encontrada":
            return { codigoEstado: status.NOT_FOUND, mensajeUsuario: "No encontramos tu cuenta." };
        default:
            return { codigoEstado: error.status || status.INTERNAL_SERVER_ERROR, mensajeUsuario: "No pudimos registrar los términos. Intentá de nuevo más tarde." };
    }
}

// El service solo lanza cuando no pudo llegar a Supabase; el resto es un fallo inesperado.
export function mapRecuperarPasswordError(error) {
    return {
        codigoEstado: error.status || status.INTERNAL_SERVER_ERROR,
        mensajeUsuario: "No pudimos mandar el mail. Probá de nuevo en un rato."
    };
}

// Restablecer la contraseña, confirmar el correo y eliminar la cuenta desde la web canjean el código
// de un mail y fallan igual: solo cambian los textos.
const crearMapperDeCodigoCorreo = ({ errorDeEnlace, mensajeDeEnlace, mensajeGenerico }) => (error) => {
    const codigoEstado = error.status || status.INTERNAL_SERVER_ERROR;

    if (error.message === errorDeEnlace) {
        return { codigoEstado, mensajeUsuario: mensajeDeEnlace };
    }
    if (error.message === MENSAJE_SIN_CONEXION_CUENTAS) {
        return { codigoEstado, mensajeUsuario: MENSAJE_REINTENTAR_CONEXION };
    }
    if (codigoEstado === status.TOO_MANY_REQUESTS) {
        return { codigoEstado, mensajeUsuario: MENSAJE_DEMASIADOS_INTENTOS };
    }
    return { codigoEstado, mensajeUsuario: mensajeGenerico };
};

export const mapRestablecerPasswordError = crearMapperDeCodigoCorreo({
    errorDeEnlace: "Enlace de recuperación inválido",
    mensajeDeEnlace: "El enlace venció o ya se usó. Pedí uno nuevo desde la app.",
    // El código del correo puede haber quedado usado, así que hace falta uno nuevo
    mensajeGenerico: "No pudimos cambiar la contraseña. Pedí un enlace nuevo desde la app.",
});

export const mapConfirmarEmailError = crearMapperDeCodigoCorreo({
    errorDeEnlace: "Enlace de confirmación inválido",
    mensajeDeEnlace: "El enlace venció o ya se usó. Si ya confirmaste, iniciá sesión; si no, pedí otro correo desde la app.",
    mensajeGenerico: "No pudimos confirmar tu correo. Probá de nuevo en un rato.",
});

const mapCodigoEliminacionError = crearMapperDeCodigoCorreo({
    errorDeEnlace: "Enlace de eliminación inválido",
    mensajeDeEnlace: "El enlace venció o ya se usó. Pedí uno nuevo.",
    // El código del correo puede haber quedado usado, así que hace falta uno nuevo
    mensajeGenerico: "No pudimos eliminar la cuenta. Pedí un enlace nuevo.",
});

// Un código válido pero sin pedido de eliminación (por ejemplo, el del correo de confirmar cuenta)
export function mapConfirmarEliminacionError(error) {
    if (error.message === "Sin solicitud de eliminación vigente") {
        return {
            codigoEstado: status.BAD_REQUEST,
            mensajeUsuario: "Este enlace no sirve para eliminar la cuenta. Pedí uno nuevo desde la página de eliminación."
        };
    }
    return mapCodigoEliminacionError(error);
}

export function mapRegisterError(error) {
    if (error.message === MENSAJE_SIN_CONEXION_CUENTAS) return SIN_CONEXION;

    let codigoEstado = error.status || status.BAD_REQUEST;
    let mensajeUsuario;

    if (codigoEstado === 429 || error.message?.includes("rate limit")) {
        return {
            codigoEstado: status.TOO_MANY_REQUESTS,
            mensajeUsuario: "Demasiados intentos de registro. Por favor, esperá unos minutos."
        };
    }
    
    // Supabase responde 400 o 422 según la versión; `code` es su identificador del problema
    if (codigoEstado === 400 || codigoEstado === 422) {
        if (error.code === "user_already_exists") {
            return { codigoEstado, mensajeUsuario: MENSAJE_EMAIL_REGISTRADO };
        }
        if (error.code === "weak_password") {
            return { codigoEstado, mensajeUsuario: MENSAJE_PASSWORD_DEBIL };
        }
        switch (error.message) {
            case "User already registered":
            case "User already exists":
                mensajeUsuario = MENSAJE_EMAIL_REGISTRADO;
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
    if (error.message === MENSAJE_SIN_CONEXION_CUENTAS) {
        return { codigoEstado, mensajeUsuario: MENSAJE_REINTENTAR_CONEXION };
    }
    // Otros errores: no se muestra el texto interno
    return { codigoEstado, mensajeUsuario: "No se pudo renovar la sesión." };
}
