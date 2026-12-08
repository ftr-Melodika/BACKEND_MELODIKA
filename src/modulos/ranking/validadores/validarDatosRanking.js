import { rechazar, tieneNul, validarIdEnRuta, MENSAJE_ID_PERFIL_INVALIDO } from '../../../compartido/validacion/comunes.js';
import { esOfensivo, mensajeOfensivo } from '../../../compartido/validacion/filtroOfensivo.js';

const MAX_NOMBRE_RANKING = 40;

const validarSolicitanteId = validarIdEnRuta('solicitanteId', MENSAJE_ID_PERFIL_INVALIDO);
const validarParticipanteId = validarIdEnRuta('participanteId', MENSAJE_ID_PERFIL_INVALIDO);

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
    if (esOfensivo(nombreLimpio)) {
        return rechazar(res, mensajeOfensivo("El nombre del ranking"));
    }
    if (esPrivado !== undefined && typeof esPrivado !== 'boolean') {
        return rechazar(res, "esPrivado debe ser verdadero o falso.");
    }

    req.body = { nombre: nombreLimpio, esPrivado };
    next();
};

export { validarSolicitanteId, validarParticipanteId, validarEdicionRanking };
