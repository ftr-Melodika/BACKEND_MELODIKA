import validadores from '../../../compartido/validacion/validadores.js';
import { rechazar } from '../../../compartido/validacion/comunes.js';

const validarDatosRecuperarPassword = (req, res, next) => {
    const email = req.body?.email;

    if (typeof email !== 'string' || !validadores.esEmailValido(email.trim())) {
        return rechazar(res, 'Ingresá un email válido.');
    }

    next();
};

export default validarDatosRecuperarPassword;
