import { rechazar, validarIdEnRuta, MENSAJE_ID_PERFIL_INVALIDO } from '../../../compartido/validacion/comunes.js';

const validarPerfilIdCurso = validarIdEnRuta('perfilId', MENSAJE_ID_PERFIL_INVALIDO);
const validarCursoId = validarIdEnRuta('cursoId', "El formato del ID del curso no es válido.");
const validarLeccionId = validarIdEnRuta('leccionId', "El formato del ID de la lección no es válido.");

// "omitida" es opcional; si viene, tiene que ser true o false
const validarOmitida = (req, res, next) => {
    const omitida = req.body?.omitida;

    if (omitida !== undefined && typeof omitida !== 'boolean') {
        return rechazar(res, "El campo omitida debe ser true o false.");
    }
    next();
};

export { validarPerfilIdCurso, validarCursoId, validarLeccionId, validarOmitida };
