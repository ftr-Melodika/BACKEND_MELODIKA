import validadores from '../../../compartido/validacion/validadores.js';
import { rechazar } from '../../../compartido/validacion/comunes.js';

// Se valida todo antes de usar el código del correo, porque sirve una sola vez
const validarDatosRestablecerPassword = (req, res, next) => {
    const { tokenHash, passwordNueva } = req.body ?? {};

    if (typeof tokenHash !== 'string' || !tokenHash.trim()) {
        return rechazar(res, 'Este enlace no es válido. Pedí uno nuevo desde la app.');
    }

    if (!validadores.tienePassword(passwordNueva)) {
        return rechazar(res, 'Ingresá la contraseña nueva.');
    }

    const mensajeError = validadores.mensajeErrorPassword(passwordNueva);
    if (mensajeError) {
        return rechazar(res, mensajeError);
    }

    next();
};

export default validarDatosRestablecerPassword;
