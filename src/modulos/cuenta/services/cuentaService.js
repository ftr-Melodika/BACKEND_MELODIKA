import status from 'http-status-codes';
import AuthRepository from '../repositories/authRepository.js';
import CuentaRepository from '../repositories/cuentaRepository.js';
import SolicitudEliminacionRepository from '../repositories/solicitudEliminacionRepository.js';
import perfilService from '../../perfil/services/perfilService.js';
import { errorConEstado } from '../../../compartido/errorConEstado.js';
import { esFalloTemporalSupabase } from '../../../compartido/erroresSupabase.js';
import { conLimiteDeTiempo } from '../helpers/conLimiteDeTiempo.js';
import { hashEmail } from '../helpers/hashEmail.js';
import { borrarFoto } from '../../../compartido/fotosStorage.js';

const cuentaRepository = new CuentaRepository();
const authRepository = new AuthRepository();
const solicitudEliminacionRepository = new SolicitudEliminacionRepository();

// Cuánto sirve un pedido de eliminación. Tiene que ser igual o mayor que la duración del enlace del correo
// en Supabase (panel: Authentication → Email → "Email OTP Expiration", 1 h por defecto): verificarlo allá.
const MINUTOS_VIGENCIA_SOLICITUD_ELIMINACION = 70;

// Estados de Supabase que significan "no se llegó al servicio" (0 = falló la red). No incluye 500 ni 504:
// pueden venir de un fallo al enviar el correo, que solo ocurre con cuentas que existen.
const ESTADOS_SIN_CONEXION_SUPABASE = [0, 502, 503];

// Tiempos máximos de espera a Supabase. La librería puede reintentar ~25 s, y la app no espera tanto:
// el refresh responde en 8 s y el cambio de contraseña (los tres pasos juntos) antes de 10 s.
const LIMITE_REFRESCO_MS = 8000;
const LIMITE_CONFIRMAR_PASSWORD_MS = 3500;
const LIMITE_CAMBIAR_PASSWORD_MS = 4000;
const LIMITE_CERRAR_SESIONES_MS = 1500;

const armarSesion = (session) => ({
    token: session.access_token,
    refreshToken: session.refresh_token,
    expiresAt: session.expires_at, // segundos desde epoch
});

const errorSinConexion = () => errorConEstado("Sin conexión con el servicio de cuentas", status.SERVICE_UNAVAILABLE);

const sinConexion = (error) => ESTADOS_SIN_CONEXION_SUPABASE.includes(error.status);

// Si vence el tiempo mientras se guarda la contraseña nueva, el pedido sigue en curso y puede aplicarse
// igual: no se puede decir "probá de nuevo"
const errorCambioSinConfirmar = () =>
    errorConEstado("Cambio de contraseña sin confirmar", status.SERVICE_UNAVAILABLE);

// Qué lanzar cuando Supabase rechaza el código de un correo: solo es "enlace inválido" si el problema es del código
const errorDeCodigoCorreo = (error, mensajeEnlaceInvalido) => {
    if (sinConexion(error)) return errorSinConexion();
    if (error.status >= status.INTERNAL_SERVER_ERROR || error.status === status.TOO_MANY_REQUESTS) {
        return errorConEstado(error.message, error.status);
    }
    return errorConEstado(mensajeEnlaceInvalido, status.BAD_REQUEST);
};

// Qué lanzar si el fallo con la contraseña es pasajero; null si no lo es
const errorPasajeroDePassword = (error) => {
    if (error.status === status.TOO_MANY_REQUESTS) {
        return errorConEstado("Demasiados intentos con la contraseña", status.TOO_MANY_REQUESTS);
    }
    return esFalloTemporalSupabase(error) ? errorSinConexion() : null;
};

const sonCredencialesInvalidas = (error) =>
    error.code === 'invalid_credentials' || error.message === 'Invalid login credentials';

// El mapper necesita el código de Supabase (ej. 'weak_password')
const errorDeSupabase = (error) => Object.assign(errorConEstado(error.message, error.status), { code: error.code });

// Solo las credenciales inválidas significan "contraseña incorrecta"
const errorAlConfirmarPassword = (error) => {
    if (sonCredencialesInvalidas(error)) return errorConEstado("Contraseña incorrecta", status.FORBIDDEN);
    return errorPasajeroDePassword(error) ?? errorConEstado(error.message, status.INTERNAL_SERVER_ERROR);
};

// Cierra sesiones cuando el resultado de la operación ya está decidido: si falla, solo queda anotado
const cerrarSinFallar = async (cerrar, aviso) => {
    try {
        const { error } = await conLimiteDeTiempo(cerrar(), LIMITE_CERRAR_SESIONES_MS, errorSinConexion);
        if (error) console.warn(`${aviso}: ${error.status}`);
    } catch (error) {
        console.warn(`${aviso}: ${error.status ?? error.name}`);
    }
};

// Pide un correo sin revelar si la cuenta existe: solo falla cuando no se pudo llegar a Supabase.
// Cualquier otro rechazo (límite de envíos, fallo del correo) termina igual que un éxito.
// Devuelve true si Supabase mandó el correo (solo para uso interno: la respuesta al usuario no cambia).
const enviarCorreoSinRevelar = async (enviar, aviso) => {
    const { error } = await enviar();
    if (!error) return true;

    if (sinConexion(error)) throw errorSinConexion();

    // El usuario no se entera, así que queda anotado para detectar un correo mal configurado (sin el email)
    console.warn(`${aviso}: ${error.status} ${error.code ?? error.name}`);
    return false;
};

class CuentaService {
    async login(email, password) {
        // 1. Verificamos las credenciales directamente con Supabase
        const { data, error } = await authRepository.iniciarSesion(email, password);

        // 2. Si hay un error (contraseña incorrecta, mail no existe, etc.), cortamos acá
        if (error && sinConexion(error)) throw errorSinConexion();
        if (error) throw errorConEstado(error.message, error.status);

        // 3. Si todo está bien, simplemente devolvemos el token y el usuario al Controller.
        // (El trigger de la base de datos ya nos garantiza que este usuario existe en nuestra tabla 'cuentas',
        // así que no hace falta buscarlo ni intentar crearlo de nuevo acá).
        return {
            ...armarSesion(data.session),
            user: data.user
        };
    }

    // Canjea un refresh token por una sesión nueva (access token + refresh token nuevos).
    // Supabase rota el refresh token: la app tiene que guardar SIEMPRE el nuevo que devolvemos.
    async refrescarSesion(refreshToken) {
        const { data, error } = await conLimiteDeTiempo(
            authRepository.refrescarSesion(refreshToken), LIMITE_REFRESCO_MS, errorSinConexion);

        // Primero lo pasajero: un 401 acá hace que la app cierre la sesión
        if (error && esFalloTemporalSupabase(error)) throw errorSinConexion();

        if (error || !data?.session) {
            throw errorConEstado('Sesión inválida, iniciá sesión de nuevo', status.UNAUTHORIZED);
        }

        return armarSesion(data.session);
    }

    // Cierra la sesión: invalida el refresh token en Supabase. Es idempotente: si el token ya venció,
    // ya estaba cerrado o Supabase falla, no se lanza error (el cliente igual cierra su sesión local).
    async cerrarSesion(accessToken, refreshToken) {
        if (!accessToken && !refreshToken) return { cerrada: false };
        try {
            const { error } = await authRepository.cerrarSesion(accessToken, refreshToken);
            return { cerrada: !error };
        } catch {
            return { cerrada: false };
        }
    }

    async registrar(cuentaData) {
        const { data, error } = await authRepository.registrar(cuentaData);
        if (error && sinConexion(error)) throw errorSinConexion();
        // El código de Supabase (ej. weak_password) lo usa el mapper
        if (error) throw Object.assign(errorConEstado(error.message, error.status), { code: error.code });

        // Con la confirmación de correo activada, Supabase no da error si el email ya tiene cuenta:
        // devuelve un usuario sin identidades
        if (data.user?.identities?.length === 0) {
            throw errorConEstado("User already registered", status.BAD_REQUEST);
        }

        return { user: data.user };
    }

    // Reenvía el correo de confirmación. Como en la recuperación, no revela si la cuenta existe.
    async reenviarConfirmacion(email) {
        await enviarCorreoSinRevelar(
            () => authRepository.reenviarConfirmacion(email), 'Correo de confirmación no reenviado');
    }

    // Pide el correo de recuperación, sin revelar si la cuenta existe.
    async solicitarRecuperacionPassword(email) {
        await enviarCorreoSinRevelar(
            () => authRepository.enviarRecuperacionPassword(email), 'Recuperación de contraseña no enviada');
    }

    // Fija la contraseña nueva con el código del correo y cierra todas las sesiones abiertas.
    async restablecerPassword(tokenHash, passwordNueva) {
        // Cliente propio de esta operación: queda logueado como el dueño del código
        const cliente = authRepository.crearCliente();

        const { error: errorCodigo } = await authRepository.verificarCodigoRecuperacion(cliente, tokenHash);
        if (errorCodigo) throw errorDeCodigoCorreo(errorCodigo, "Enlace de recuperación inválido");

        const { error } = await authRepository.actualizarPassword(cliente, passwordNueva);
        // 'same_password' no es un fallo a medias: la contraseña pedida ya es la de la cuenta
        if (error && error.code !== 'same_password') throw errorDeSupabase(error);

        const { error: errorCierre } = await authRepository.cerrarTodasLasSesiones(cliente);
        // La contraseña ya cambió: no se le responde error al usuario, queda anotado
        if (errorCierre) console.warn(`No se pudieron cerrar las sesiones tras restablecer la contraseña: ${errorCierre.status}`);
    }

    // Confirma el correo con el código del mail. Supabase abre una sesión al hacerlo: se cierra enseguida,
    // porque la persona inicia sesión desde la app.
    async confirmarEmail(tokenHash) {
        const cliente = authRepository.crearCliente();

        const { error } = await authRepository.verificarCodigoConfirmacion(cliente, tokenHash);
        if (error) throw errorDeCodigoCorreo(error, "Enlace de confirmación inválido");

        const { error: errorCierre } = await authRepository.cerrarSesionDelCliente(cliente);
        // La cuenta ya quedó confirmada: no se le responde error al usuario, queda anotado
        if (errorCierre) console.warn(`No se pudo cerrar la sesión tras confirmar el correo: ${errorCierre.status}`);
    }

    // Las cuentas que entran con Google no tienen contraseña: solo se les pide a las de email.
    tieneContraseña(user) {
        const proveedores = user.app_metadata?.providers ?? [user.app_metadata?.provider];
        return proveedores.includes('email');
    }

    // Comprueba la contraseña con Supabase y devuelve la sesión que abre (sirve para actuar como ese usuario)
    async confirmarPassword(user, password, cliente) {
        if (typeof password !== 'string' || password.trim() === '') {
            throw errorConEstado("Falta la contraseña para confirmar", status.BAD_REQUEST);
        }
        const { data, error } = await conLimiteDeTiempo(
            authRepository.iniciarSesion(user.email, password, cliente), LIMITE_CONFIRMAR_PASSWORD_MS, errorSinConexion);
        if (error) throw errorAlConfirmarPassword(error);
        return data.session;
    }

    async eliminarCuenta(user, password) {
        if (this.tieneContraseña(user)) {
            await this.confirmarPassword(user, password);
        }

        await this._borrarCuenta(user.id);
    }

    // Borra la cuenta, la saca de la memoria y borra las fotos de sus perfiles
    // (lo usan eliminar desde la app y desde la web)
    async _borrarCuenta(authId) {
        const fotos = await cuentaRepository.eliminarPorAuthId(authId);
        perfilService.olvidarCuenta(authId);
        await Promise.all((fotos ?? []).map(borrarFoto));
    }

    // Pide el correo para eliminar la cuenta desde la web. Como en la recuperación, no revela si la cuenta existe.
    // El pedido se anota solo si el correo salió (cuenta existente y sin límite de envíos): así la tabla no se
    // llena con pedidos falsos. La respuesta es la misma en los dos casos.
    async solicitarEliminacion(email) {
        const enviado = await enviarCorreoSinRevelar(
            () => authRepository.enviarEnlaceEliminacion(email), 'Enlace para eliminar la cuenta no enviado');
        if (enviado) {
            await solicitudEliminacionRepository.registrar(hashEmail(email), MINUTOS_VIGENCIA_SOLICITUD_ELIMINACION);
        }
    }

    // Elimina la cuenta dueña del código del correo. No pide contraseña: tener el código demuestra que el
    // correo es suyo, y así sirve también para las cuentas de Google. Confirmar la cuenta usa el mismo tipo
    // de código, por eso además tiene que haber un pedido de eliminación vigente para ese correo.
    async confirmarEliminacion(tokenHash) {
        // Cliente propio de esta operación: queda logueado como el dueño del código
        const cliente = authRepository.crearCliente();

        const { data, error } = await authRepository.verificarCodigoEliminacion(cliente, tokenHash);
        if (error) throw errorDeCodigoCorreo(error, "Enlace de eliminación inválido");

        const habiaPedido = await solicitudEliminacionRepository.consumirVigente(hashEmail(data.user.email));
        if (!habiaPedido) {
            await cerrarSinFallar(
                () => authRepository.cerrarSesionDelCliente(cliente), 'No se pudo cerrar la sesión del enlace sin pedido');
            throw errorConEstado("Sin solicitud de eliminación vigente", status.BAD_REQUEST);
        }

        await this._borrarCuenta(data.user.id);
    }

    // Cambia la contraseña y cierra las otras sesiones; la de la app (accessToken) sigue abierta.
    async cambiarPassword(user, passwordActual, passwordNueva, accessToken) {
        if (!this.tieneContraseña(user)) {
            throw errorConEstado("La cuenta no usa contraseña", status.BAD_REQUEST);
        }

        // Confirmar la contraseña actual abre una sesión temporal en este cliente
        const temporal = authRepository.crearCliente();
        await this.confirmarPassword(user, passwordActual, temporal);
        const cerrarTemporal = () => cerrarSinFallar(
            () => authRepository.cerrarSesionDelCliente(temporal), 'No se pudo cerrar la sesión temporal');

        let usoSesionTemporal;
        try {
            const cambio = await conLimiteDeTiempo(
                this._guardarPasswordNueva(accessToken, temporal, passwordNueva), LIMITE_CAMBIAR_PASSWORD_MS, errorCambioSinConfirmar);
            if (cambio.error) {
                throw errorPasajeroDePassword(cambio.error) ?? errorDeSupabase(cambio.error);
            }
            usoSesionTemporal = cambio.usoSesionTemporal;
        } catch (error) {
            await cerrarTemporal();
            throw error;
        }

        // La contraseña ya cambió: desde acá no se le responde error al usuario
        if (usoSesionTemporal) return cerrarTemporal();
        await cerrarSinFallar(
            () => authRepository.cerrarOtrasSesiones(accessToken),
            'No se pudieron cerrar las otras sesiones tras cambiar la contraseña');
    }

    // Al cambiar la contraseña, Supabase cierra las sesiones menos la que hizo el cambio:
    // por eso se cambia con la sesión de la app y no con la temporal.
    async _guardarPasswordNueva(accessToken, temporal, passwordNueva) {
        const sesionApp = authRepository.crearCliente();
        const { error: errorSesion } = await authRepository.usarSesion(sesionApp, accessToken);
        if (errorSesion) return { error: errorSesion };

        const { error } = await authRepository.actualizarPassword(sesionApp, passwordNueva);
        if (error?.code !== 'reauthentication_needed') return { error };

        // Supabase puede exigir una sesión reciente para cambiar la clave: ahí solo sirve la temporal
        const reintento = await authRepository.actualizarPassword(temporal, passwordNueva);
        return { error: reintento.error, usoSesionTemporal: true };
    }
}

export default CuentaService;
