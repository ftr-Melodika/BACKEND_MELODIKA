import validadores from '../../helpers/validadores.js';
import { rechazar, tieneNul } from './validarDatosGrupo.js';

const MAX_NOMBRE_RANKING = 40;

// Valida un ID de perfil que llega en la URL (solicitante o participante)
const validarIdEnRuta = (parametro) => (req, res, next) => {
    if (!validadores.esIdValido(req.params[parametro])) {
        return rechazar(res, "El formato del ID del perfil no es válido.");
    }
    next();
};

const validarSolicitanteId = validarIdEnRuta('solicitanteId');
const validarParticipanteId = validarIdEnRuta('participanteId');

// Los dos campos son opcionales, pero tiene que venir al menos uno.
// nombre null o vacío = volver al nombre del grupo.
const validarEdicionRanking = (req, res, next) => {
    const { nombre, esPrivado } = req.body ?? {};

    if (nombre === undefined && esPrivado === undefined) {
        return rechazar(res, "Indicá qué querés cambiar: nombre o esPrivado.");
    }
    if (nombre !== undefined && nombre !== null && (typeof nombre !== 'string' || tieneNul(nombre))) {
        return rechazar(res, "El nombre del ranking no es válido.");
    }
    const nombreLimpio = typeof nombre === 'string' ? nombre.trim() || null : nombre;
    if (nombreLimpio && nombreLimpio.length > MAX_NOMBRE_RANKING) {
        return rechazar(res, `El nombre del ranking puede tener hasta ${MAX_NOMBRE_RANKING} caracteres.`);
    }
    if (esPrivado !== undefined && typeof esPrivado !== 'boolean') {
        return rechazar(res, "esPrivado debe ser verdadero o falso.");
    }

    req.body = { nombre: nombreLimpio, esPrivado };
    next();
};

export { validarSolicitanteId, validarParticipanteId, validarEdicionRanking };
