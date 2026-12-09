import StatusCodes from 'http-status-codes';
import validadores from './validadores.js';

export const MENSAJE_ID_PERFIL_INVALIDO = "El formato del ID del perfil no es válido.";

export const mensajeNombreInvalido = (campo) => `El ${campo} debe tener al menos 3 letras y no contener números ni símbolos.`;

// Código que llega en los correos (confirmar email y restablecer contraseña)
// Registro de cuenta y perfiles: la edad mínima (EDAD_MINIMA en validadores.js)
export const MENSAJE_FECHA_INVALIDA = 'Formato de fecha inválido (debe ser AAAA-MM-DD).';
export const mensajeMenorDeEdad = (edadMinima) =>
    `Melodika es para personas de ${edadMinima} años o más. No podés usar esta fecha de nacimiento.`;

export const MENSAJE_ENLACE_INVALIDO = 'Este enlace no es válido. Pedí uno nuevo desde la app.';
export const esTokenHashValido = (tokenHash) => typeof tokenHash === 'string' && tokenHash.trim() !== '';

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
