import StatusCodes from 'http-status-codes';
import validadores from '../../../compartido/validacion/validadores.js';
import { rechazar, validarIdEnRuta } from '../../../compartido/validacion/comunes.js';
import { esOfensivo, mensajeOfensivo } from '../../../compartido/validacion/filtroOfensivo.js';

const MIN_MENSAJE = 10;
const MAX_MENSAJE = 2000;
const MAX_CATEGORIA = 50;
const MAX_NOMBRE_CONTACTO = 100;
const MAX_EMAIL = 254;
const LARGO_TOKEN_INVITACION = 22;
const FORMATO_TOKEN_INVITACION = new RegExp(`^[A-Za-z0-9_-]{${LARGO_TOKEN_INVITACION}}$`);

const validarDatosCrearPerfil = (req, res, next) => {
    const { nombre, username, pais, fecha_nacimiento, genero, esZurdo } = req.body ?? {};

    if (esZurdo !== undefined && typeof esZurdo !== 'boolean') {
        return rechazar(res, 'esZurdo debe ser verdadero o falso.');
    }

    if (!nombre) {
        return rechazar(res, 'El nombre es obligatorio.');
    }

    if (!username) {
        return rechazar(res, 'El username es obligatorio.');
    }
    
    // 2. Validar formato del Nombre usando tu helper existente
    if (!validadores.esNombreValido(nombre)) {
        return rechazar(res, 'El nombre debe tener al menos 3 letras y no contener números ni símbolos.');
    }

    // 3. Validar formato del Username
    if (!validadores.esUsernameValido(username)) {
        return rechazar(res, 'El username debe tener entre 3 y 20 caracteres. Solo letras, números o guiones bajos.');
    }

    if (esOfensivo(nombre)) {
        return rechazar(res, mensajeOfensivo('El nombre'));
    }
    if (esOfensivo(username)) {
        return rechazar(res, mensajeOfensivo('El username'));
    }

    // 4. Validar formato del País (solo si el usuario lo envió, ya que asumo es opcional)
    if (pais && !validadores.esPaisValido(pais)) {
        return rechazar(res, 'El formato del país no es válido.');
    }

    if (fecha_nacimiento && !validadores.esFechaValida(fecha_nacimiento)) {
        return rechazar(res, 'Formato de fecha inválido (debe ser AAAA-MM-DD).');
    }

    if (genero && !validadores.esGeneroValido(genero)) {
        return rechazar(res, 'Género no válido.');
    }

    // 5. Limpieza de datos (Opcional pero muy recomendado)
    // Esto asegura que si el usuario mandó "  Facu  ", a tu Service llegue "Facu" limpio.
    req.body.nombre = nombre.trim();
    req.body.username = username.trim().toLowerCase(); // El username siempre en minúsculas
    if (pais) {
        req.body.pais = pais.trim();
    }

    next(); 
};

const validarDatosActualizarPerfil = (req, res, next) => {
    req.body ??= {}; // sin body, los campos opcionales quedan sin enviar
    const { nombre, pais, fecha_nacimiento, genero, esPublico, esZurdo } = req.body;

    if (esZurdo !== undefined && typeof esZurdo !== 'boolean') {
        return rechazar(res, 'esZurdo debe ser verdadero o falso.');
    }

    if (esPublico !== undefined && typeof esPublico !== 'boolean') {
        return rechazar(res, 'esPublico debe ser verdadero o falso.');
    }

    // Solo validamos los campos que el usuario mande
    if (nombre && !validadores.esNombreValido(nombre)) {
        return rechazar(res, 'El nombre debe tener al menos 3 letras y no contener números ni símbolos.');
    }
    if (esOfensivo(nombre)) {
        return rechazar(res, mensajeOfensivo('El nombre'));
    }
    
    if (pais && !validadores.esPaisValido(pais)) {
        return rechazar(res, 'El formato del país no es válido.');
    }

    if (fecha_nacimiento && !validadores.esFechaValida(fecha_nacimiento)) {
        return rechazar(res, 'Formato de fecha inválido (debe ser AAAA-MM-DD).');
    }

    if (genero && !validadores.esGeneroValido(genero)) {
        return rechazar(res, 'Género no válido.');
    }

    if (nombre) req.body.nombre = nombre.trim();
    if (pais) req.body.pais = pais.trim();

    next();
};

const TIPOS_MENSAJE = ['feedback', 'reporte_error', 'contacto'];

const validarDatosMensaje = (req, res, next) => {
    const { tipo, categoria, mensaje } = req.body ?? {};

    if (!TIPOS_MENSAJE.includes(tipo)) {
        return rechazar(res, 'Tipo de mensaje no válido.');
    }

    if (typeof mensaje !== 'string' || mensaje.trim().length < MIN_MENSAJE || mensaje.trim().length > MAX_MENSAJE) {
        return rechazar(res, `El mensaje debe tener entre ${MIN_MENSAJE} y ${MAX_MENSAJE} caracteres.`);
    }

    if (categoria !== undefined && (typeof categoria !== 'string' || categoria.length > MAX_CATEGORIA)) {
        return rechazar(res, 'La categoría no es válida.');
    }

    const { nombre, email } = req.body ?? {};

    if (nombre !== undefined && (typeof nombre !== 'string' || nombre.trim().length === 0 || nombre.length > MAX_NOMBRE_CONTACTO)) {
        return rechazar(res, 'El nombre no es válido.');
    }

    if (email !== undefined && (typeof email !== 'string' || email.length > MAX_EMAIL || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))) {
        return rechazar(res, 'El email no es válido.');
    }

    if (nombre !== undefined) req.body.nombre = nombre.trim();
    if (email !== undefined) req.body.email = email.trim();
    req.body.mensaje = mensaje.trim();
    next();
};

const validarIdPerfil = validarIdEnRuta('id', "El formato del ID no es válido.");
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
    validarDatosCrearPerfil,
    validarDatosActualizarPerfil,
    validarIdPerfil,
    validarDatosMensaje,
    validarOtroIdPerfil,
    validarAmistadId,
    validarDatosSolicitud,
    validarAccionSolicitud,
    validarTokenInvitacion,
};
