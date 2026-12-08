import { rechazar, esTokenHashValido, MENSAJE_ENLACE_INVALIDO } from './comunes.js';

const validarDatosConfirmarEmail = (req, res, next) => {
    const { tokenHash } = req.body ?? {};

    if (!esTokenHashValido(tokenHash)) {
        return rechazar(res, MENSAJE_ENLACE_INVALIDO);
    }

    next();
};

export default validarDatosConfirmarEmail;
