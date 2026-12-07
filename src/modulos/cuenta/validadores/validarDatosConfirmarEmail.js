import { rechazar } from '../../../compartido/validacion/comunes.js';

const validarDatosConfirmarEmail = (req, res, next) => {
    const { tokenHash } = req.body ?? {};

    if (typeof tokenHash !== 'string' || !tokenHash.trim()) {
        return rechazar(res, 'Este enlace no es válido. Pedí uno nuevo desde la app.');
    }

    next();
};

export default validarDatosConfirmarEmail;
