import { supabase } from '../database/supabase.js';
import status from 'http-status-codes';
import { CacheTemporal } from '../helpers/cacheTemporal.js';
import { esFalloTemporalSupabase } from '../helpers/erroresSupabase.js';

// Preguntarle a Supabase por el token en cada pedido sumaba un viaje de red a todas las rutas.
// Un token ya verificado se recuerda un minuto. Costo: un token revocado puede seguir sirviendo
// hasta ese minuto (igual que un JWT firmado, que sirve hasta que vence).
const SEGUNDOS_CACHE_TOKEN = 60;
const tokensVerificados = new CacheTemporal({ duracionMs: SEGUNDOS_CACHE_TOKEN * 1000, maximo: 1000 });

// Saca un token de la memoria (por ejemplo al cerrar sesión, para que no siga sirviendo ese minuto)
export const olvidarToken = (token) => tokensVerificados.borrar(token);

const MENSAJE_SIN_TOKEN = 'Acceso denegado. Token no provisto.';

const verificarToken = async (req, res, next) => {
    const authHeader = req.headers.authorization;

    // 1. Verificamos que manden el header "Authorization" con el formato correcto
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(status.UNAUTHORIZED).json({ success: false, message: MENSAJE_SIN_TOKEN });
    }

    // 2. Cortamos el texto para quedarnos solo con el token puro
    const token = authHeader.split(' ')[1];
    // Con un token vacío, getUser("") usaría la sesión que tenga guardada el cliente
    if (!token) {
        return res.status(status.UNAUTHORIZED).json({ success: false, message: MENSAJE_SIN_TOKEN });
    }

    // 3. Si ya lo verificamos hace poco, no hace falta volver a preguntar
    let user = tokensVerificados.obtener(token);

    // 4. Si no, le preguntamos a Supabase si el token es válido (solo los válidos se recuerdan)
    if (!user) {
        const { data, error } = await supabase.auth.getUser(token);
        // No se pudo preguntar: no es lo mismo que un token inválido (el 401 haría que la app cierre la sesión)
        if (error && esFalloTemporalSupabase(error)) {
            console.warn(`No se pudo verificar un token con Supabase: ${error.status} ${error.name}`);
            return res.status(status.SERVICE_UNAVAILABLE).json({ success: false, message: 'No pudimos conectarnos. Probá de nuevo en un rato.' });
        }
        if (error || !data?.user) {
            return res.status(status.UNAUTHORIZED).json({ success: false, message: 'Token inválido o expirado' });
        }
        user = data.user;
        tokensVerificados.guardar(token, user);
    }

    // 5. Si está todo ok, guardamos el usuario en la request y pasamos al controller
    req.user = user;
    req.accessToken = token;
    next();
};

export default verificarToken;
