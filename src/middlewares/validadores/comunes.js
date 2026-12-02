import StatusCodes from 'http-status-codes';
import validadores from '../../helpers/validadores.js';

export const MENSAJE_ID_PERFIL_INVALIDO = "El formato del ID del perfil no es válido.";

// Responde 400 con el formato de error del proyecto: { success: false, message }
export const rechazar = (res, message) => res.status(StatusCodes.BAD_REQUEST).json({ success: false, message });

// Postgres rechaza el carácter NUL en columnas de texto: sin esto terminaría en un 500
export const tieneNul = (texto) => texto.includes('\u0000');

// Crea un validador que exige que un parámetro de la ruta (UUID) tenga formato válido
export const validarIdEnRuta = (parametro, mensaje) => (req, res, next) => {
    if (typeof req.params[parametro] !== 'string' || !validadores.esIdValido(req.params[parametro])) {
        return rechazar(res, mensaje);
    }
    next();
};
