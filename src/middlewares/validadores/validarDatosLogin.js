import validadores from '../../helpers/validadores.js';
import { rechazar } from './comunes.js';

const validarLogin = (req, res, next) => {
    const { email, password } = req.body ?? {};

    if (!validadores.tieneEmail(email)) {
        return rechazar(res, "Email mal ingresado");
    }
    if (!validadores.tienePassword(password)) {
        return rechazar(res, "Contraseña mal ingresada");
    }
    req.body.email = email.trim();
    next();
};

export default validarLogin;
