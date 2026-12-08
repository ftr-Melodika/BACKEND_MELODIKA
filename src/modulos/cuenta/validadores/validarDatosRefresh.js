import { rechazar } from '../../../compartido/validacion/comunes.js';

const validarRefreshToken = (req, res, next) => {
    const { refreshToken } = req.body ?? {};

    if (typeof refreshToken !== 'string' || !refreshToken.trim()) {
        return rechazar(res, "refreshToken requerido");
    }
    next();
};

export default validarRefreshToken;
