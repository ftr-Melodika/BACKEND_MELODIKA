import { rechazar } from '../../../compartido/validacion/comunes.js';

// El refreshToken es opcional, pero si viene tiene que ser texto
const validarDatosLogout = (req, res, next) => {
    const { refreshToken } = req.body ?? {};

    if (refreshToken !== undefined && refreshToken !== null && typeof refreshToken !== 'string') {
        return rechazar(res, "refreshToken debe ser texto.");
    }
    next();
};

export default validarDatosLogout;
