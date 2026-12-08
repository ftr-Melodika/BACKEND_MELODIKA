import StatusCodes from 'http-status-codes';
import validadores from '../../helpers/validadores.js';
import { rechazar, validarIdEnRuta } from './comunes.js';

const LARGO_TOKEN_INVITACION = 22;
const FORMATO_TOKEN_INVITACION = new RegExp(`^[A-Za-z0-9_-]{${LARGO_TOKEN_INVITACION}}$`);

const validarOtroIdPerfil = validarIdEnRuta('otroId', "El formato del ID no es válido.");
const validarAmistadId = validarIdEnRuta('amistadId', "El formato del ID de la solicitud no es válido.");

// Token de invitación: 22 caracteres base64url
const esTokenInvitacionValido = (token) => typeof token === 'string' && FORMATO_TOKEN_INVITACION.test(token);

const estaPresente = (valor) => valor !== undefined && valor !== null;

// El destino se indica con uno solo de: destinoId, username o token (de un link de invitación)
const validarDatosSolicitud = (req, res, next) => {
    const { destinoId, username, token } = req.body ?? {};

    const indicados = [destinoId, username, token].filter(estaPresente).length;
    if (indicados !== 1) {
        return rechazar(res, "Indicá a quién enviar la solicitud: destinoId, username o token (solo uno).");
    }
    if (estaPresente(destinoId) && (typeof destinoId !== 'string' || !validadores.esIdValido(destinoId))) {
        return rechazar(res, "El perfil de destino no es válido.");
    }
    if (estaPresente(username) && (typeof username !== 'string' || !validadores.esUsernameValido(username))) {
        return rechazar(res, "El username no es válido.");
    }
    if (estaPresente(token) && !esTokenInvitacionValido(token)) {
        return rechazar(res, "El link de invitación no es válido.");
    }

    req.body = estaPresente(username) ? { username: username.trim() } : { destinoId, token };
    next();
};

// Un token mal formado no puede existir: se responde igual que uno inexistente
const validarTokenInvitacion = (req, res, next) => {
    if (!esTokenInvitacionValido(req.params.token)) {
        return res.status(StatusCodes.NOT_FOUND).json({ success: false, message: "Este link de invitación no es válido o ya fue reemplazado." });
    }
    next();
};

const validarAccionSolicitud = (req, res, next) => {
    const { accion } = req.body ?? {};
    if (accion !== 'aceptar' && accion !== 'rechazar') {
        return rechazar(res, "La acción debe ser 'aceptar' o 'rechazar'.");
    }
    next();
};

export {
    validarOtroIdPerfil,
    validarAmistadId,
    validarDatosSolicitud,
    validarAccionSolicitud,
    validarTokenInvitacion,
};
