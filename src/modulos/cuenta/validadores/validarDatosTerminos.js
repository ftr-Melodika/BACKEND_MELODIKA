import { rechazar } from '../../../compartido/validacion/comunes.js';

const validarDatosTerminos = (req, res, next) => {
    const { version } = req.body ?? {};

    if (typeof version !== 'string' || version.trim() === '') {
        return rechazar(res, "Falta la versión de los términos que aceptás.");
    }

    next();
};

export default validarDatosTerminos;
