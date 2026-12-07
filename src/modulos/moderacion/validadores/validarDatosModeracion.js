import { rechazar, tieneNul, validarIdEnRuta } from '../../../compartido/validacion/comunes.js';

// Los mismos que acepta la tabla `denuncias` (migración 018)
const MOTIVOS_DENUNCIA = ['spam', 'acoso', 'odio', 'sexual', 'violencia', 'otro'];
const MAX_DETALLE_DENUNCIA = 500;

const validarMensajeId = validarIdEnRuta('mensajeId', "El formato del ID del mensaje no es válido.");

// El detalle es opcional, también con motivo 'otro'
const validarDatosDenuncia = (req, res, next) => {
    const { motivo, detalle } = req.body ?? {};

    if (!MOTIVOS_DENUNCIA.includes(motivo)) {
        return rechazar(res, "Elegí un motivo para la denuncia.");
    }
    if (detalle !== undefined && detalle !== null && (typeof detalle !== 'string' || tieneNul(detalle))) {
        return rechazar(res, "El detalle de la denuncia no es válido.");
    }
    const detalleLimpio = detalle?.trim() || null;
    if (detalleLimpio && detalleLimpio.length > MAX_DETALLE_DENUNCIA) {
        return rechazar(res, `El detalle puede tener hasta ${MAX_DETALLE_DENUNCIA} caracteres.`);
    }

    req.body = { motivo, detalle: detalleLimpio };
    next();
};

export { validarMensajeId, validarDatosDenuncia };
