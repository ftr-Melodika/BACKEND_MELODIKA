import status from 'http-status-codes';
import { CacheTemporal } from '../cacheTemporal.js';

// Crea un middleware que deja pasar `maximo` pedidos por clave en cada lapso; después responde 429.
// `obtenerClave(req)` dice qué se cuenta junto (ej. el email). Sin ella, todos los pedidos cuentan juntos.
// La cuenta vive en la memoria del proceso: se reinicia con el servidor.
export const limitarPedidos = ({ maximo, duracionMs, mensaje, obtenerClave = () => 'todos' }) => {
    const contadores = new CacheTemporal({ duracionMs, maximo: 1000 });

    return (req, res, next) => {
        const clave = obtenerClave(req);
        const contador = contadores.obtener(clave);

        // Se guarda solo el primero: el lapso se cuenta desde ese pedido
        if (!contador) {
            contadores.guardar(clave, { pedidos: 1 });
            return next();
        }
        if (contador.pedidos >= maximo) {
            return res.status(status.TOO_MANY_REQUESTS).json({ success: false, message: mensaje });
        }
        contador.pedidos += 1;
        next();
    };
};
