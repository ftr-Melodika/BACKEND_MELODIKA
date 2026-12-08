import { rechazar, validarIdEnRuta, MENSAJE_ID_PERFIL_INVALIDO } from '../../../compartido/validacion/comunes.js';

// El id de una canción es un texto corto tipo "horse-with-no-name"
const FORMATO_ID_CANCION = /^[a-z0-9-]{1,100}$/;
const MENSAJE_ID_CANCION_INVALIDO = "El formato del ID de la canción no es válido.";

// Las estrellas son un entero de 1 a 3
const MIN_ESTRELLAS = 1;
const MAX_ESTRELLAS = 3;

const validarPerfilIdCancion = validarIdEnRuta('perfilId', MENSAJE_ID_PERFIL_INVALIDO);

// Sirve para las rutas con :cancionId y para el detalle (:id)
const crearValidadorIdCancion = (parametro) => (req, res, next) => {
    const id = req.params[parametro];
    if (typeof id !== 'string' || !FORMATO_ID_CANCION.test(id)) {
        return rechazar(res, MENSAJE_ID_CANCION_INVALIDO);
    }
    next();
};

const validarIdCancion = crearValidadorIdCancion('cancionId');
const validarIdCancionDetalle = crearValidadorIdCancion('id');

const validarEstrellas = (req, res, next) => {
    const estrellas = req.body?.estrellas;
    if (!Number.isInteger(estrellas) || estrellas < MIN_ESTRELLAS || estrellas > MAX_ESTRELLAS) {
        return rechazar(res, "Las estrellas deben ser un número entero de 1 a 3.");
    }
    next();
};

export { validarPerfilIdCancion, validarIdCancion, validarIdCancionDetalle, validarEstrellas };
