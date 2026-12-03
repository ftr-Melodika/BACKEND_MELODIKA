import validadores from '../../helpers/validadores.js';
import { rechazar } from './comunes.js';

const validarDatosRecuperarPassword = (req, res, next) => {
    const email = req.body?.email;

    if (typeof email !== 'string' || !validadores.esEmailValido(email.trim())) {
        return rechazar(res, 'Ingresá un email válido.');
    }

    next();
};

export default validarDatosRecuperarPassword;
