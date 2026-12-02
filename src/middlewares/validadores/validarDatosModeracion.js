import validadores from '../../helpers/validadores.js';
import { rechazar, tieneNul } from './validarDatosGrupo.js';

export const MOTIVOS_DENUNCIA = ['spam', 'acoso', 'odio', 'sexual', 'violencia', 'otro'];
const MAX_DETALLE_DENUNCIA = 500;

const validarMensajeId = (req, res, next) => {
    if (!validadores.esIdValido(req.params.mensajeId)) {
        return rechazar(res, "El formato del ID del mensaje no es válido.");
    }
    next();
};

// detalle es opcional; con motivo 'otro' conviene que lo escriban, pero no se exige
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
