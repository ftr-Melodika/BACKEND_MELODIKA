import validadores from '../../helpers/validadores.js';
import { rechazar } from './comunes.js';

const validarCambioPassword = (req, res, next) => {
    const { passwordActual, passwordNueva } = req.body ?? {};

    if (typeof passwordActual !== 'string' || typeof passwordNueva !== 'string'
        || !passwordActual.trim() || !passwordNueva.trim()) {
        return rechazar(res, 'Tenés que enviar la contraseña actual y la nueva.');
    }

    const mensajeError = validadores.mensajeErrorPassword(passwordNueva);
    if (mensajeError) {
        return rechazar(res, mensajeError);
    }

    if (passwordActual === passwordNueva) {
        return rechazar(res, 'La contraseña nueva debe ser distinta de la actual.');
    }

    next();
};

export default validarCambioPassword;
