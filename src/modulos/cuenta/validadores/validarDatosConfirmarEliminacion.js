import { rechazar, esTokenHashValido } from '../../../compartido/validacion/comunes.js';

const validarDatosConfirmarEliminacion = (req, res, next) => {
    const { tokenHash } = req.body ?? {};

    if (!esTokenHashValido(tokenHash)) {
        return rechazar(res, 'Este enlace no es válido. Pedí uno nuevo.');
    }

    next();
};

export default validarDatosConfirmarEliminacion;
