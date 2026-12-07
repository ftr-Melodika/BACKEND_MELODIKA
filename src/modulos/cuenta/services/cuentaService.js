import status from 'http-status-codes';
import AuthRepository from '../repositories/authRepository.js';
import CuentaRepository from '../repositories/cuentaRepository.js';

const cuentaRepository = new CuentaRepository();
const authRepository = new AuthRepository();

// Estados de Supabase que significan "no se llegó al servicio" (0 = falló la red). No incluye 500 ni 504:
// pueden venir de un fallo al enviar el correo, que solo ocurre con cuentas que existen.
const ESTADOS_SIN_CONEXION_SUPABASE = [0, 502, 503];

const armarSesion = (session) => ({
    token: session.access_token,
    refreshToken: session.refresh_token,
    expiresAt: session.expires_at, // segundos desde epoch
});

const crearError = (mensaje, codigoEstado) => Object.assign(new Error(mensaje), { status: codigoEstado });

const errorSinConexion = () => crearError("Sin conexión con el servicio de cuentas", status.SERVICE_UNAVAILABLE);

const sinConexion = (error) => ESTADOS_SIN_CONEXION_SUPABASE.includes(error.status);

// Qué lanzar cuando Supabase rechaza el código de un correo: solo es "enlace inválido" si el problema es del código
const errorDeCodigoCorreo = (error, mensajeEnlaceInvalido) => {
    if (sinConexion(error)) return errorSinConexion();
    if (error.status >= status.INTERNAL_SERVER_ERROR || error.status === status.TOO_MANY_REQUESTS) {
        return crearError(error.message, error.status);
    }
    return crearError(mensajeEnlaceInvalido, status.BAD_REQUEST);
};

class CuentaService {
    async login(email, password) {
        // 1. Verificamos las credenciales directamente con Supabase
        const { data, error } = await authRepository.iniciarSesion(email, password);

        // 2. Si hay un error (contraseña incorrecta, mail no existe, etc.), cortamos acá
        if (error) {
            const err = new Error(error.message); 
            err.status = error.status; 
            throw err; 
        }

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
        const { data, error } = await authRepository.refrescarSesion(refreshToken);

        if (error || !data?.session) {
            const err = new Error('Sesión inválida, iniciá sesión de nuevo');
            err.status = status.UNAUTHORIZED;
            throw err;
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
        if (error) {
            const err = new Error(error.message);
            err.status = error.status;
            throw err;
        }

        // Con la confirmación de correo activada, Supabase no da error si el email ya tiene cuenta:
        // devuelve un usuario sin identidades
        if (data.user?.identities?.length === 0) {
            throw crearError("User already registered", status.BAD_REQUEST);
        }

        return { user: data.user };
    }

    // Reenvía el correo de confirmación. Como en la recuperación, no revela si la cuenta existe.
    async reenviarConfirmacion(email) {
        const { error } = await authRepository.reenviarConfirmacion(email);
        if (!error) return;

        if (sinConexion(error)) throw errorSinConexion();

        // El usuario no se entera, así que queda anotado (sin el email)
        console.warn(`Correo de confirmación no reenviado: ${error.status} ${error.code ?? error.name}`);
    }

    // Pide el correo de recuperación. Para no revelar si la cuenta existe, solo falla cuando no se pudo
    // llegar a Supabase: cualquier otro rechazo (límite de envíos, fallo del correo) termina igual que un éxito.
    async solicitarRecuperacionPassword(email) {
        const { error } = await authRepository.enviarRecuperacionPassword(email);
        if (!error) return;

        if (sinConexion(error)) throw errorSinConexion();

        // El usuario no se entera, así que queda anotado para poder detectar un correo mal configurado (sin el email)
        console.warn(`Recuperación de contraseña no enviada: ${error.status} ${error.code ?? error.name}`);
    }

    // Fija la contraseña nueva con el código del correo y cierra todas las sesiones abiertas.
    async restablecerPassword(tokenHash, passwordNueva) {
        // Cliente propio de esta operación: queda logueado como el dueño del código
        const cliente = authRepository.crearCliente();

        const { error: errorCodigo } = await authRepository.verificarCodigoRecuperacion(cliente, tokenHash);
        if (errorCodigo) throw errorDeCodigoCorreo(errorCodigo, "Enlace de recuperación inválido");

        const { error } = await authRepository.actualizarPassword(cliente, passwordNueva);
        // 'same_password' no es un fallo a medias: la contraseña pedida ya es la de la cuenta
        if (error && error.code !== 'same_password') throw crearError(error.message, error.status);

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
            const err = new Error("Falta la contraseña para confirmar");
            err.status = status.BAD_REQUEST;
            throw err;
        }
        const { data, error } = await authRepository.iniciarSesion(user.email, password, cliente);
        if (error) {
            const err = new Error("Contraseña incorrecta");
            err.status = status.FORBIDDEN;
            throw err;
        }
        return data.session;
    }

    async eliminarCuenta(user, password) {
        if (this.tieneContraseña(user)) {
            await this.confirmarPassword(user, password);
        }

        await cuentaRepository.eliminarPorAuthId(user.id);
    }

    // Pide el correo para eliminar la cuenta desde la web. Como en la recuperación, no revela si la cuenta existe.
    async solicitarEliminacion(email) {
        const { error } = await authRepository.enviarEnlaceEliminacion(email);
        if (!error) return;

        if (sinConexion(error)) throw errorSinConexion();

        // El usuario no se entera, así que queda anotado (sin el email)
        console.warn(`Enlace para eliminar la cuenta no enviado: ${error.status} ${error.code ?? error.name}`);
    }

    // Elimina la cuenta dueña del código del correo. No pide contraseña: tener el código demuestra que el
    // correo es suyo, y así sirve también para las cuentas de Google.
    async confirmarEliminacion(tokenHash) {
        const cliente = authRepository.crearCliente();

        const { data, error } = await authRepository.verificarCodigoEliminacion(cliente, tokenHash);
        if (error) throw errorDeCodigoCorreo(error, "Enlace de eliminación inválido");

        await cuentaRepository.eliminarPorAuthId(data.user.id);
    }

    async cambiarPassword(user, passwordActual, passwordNueva) {
        if (!this.tieneContraseña(user)) {
            const err = new Error("La cuenta no usa contraseña");
            err.status = status.BAD_REQUEST;
            throw err;
        }

        // Cliente propio de esta operación: queda logueado como el usuario para poder cambiarle la clave
        const cliente = authRepository.crearCliente();
        await this.confirmarPassword(user, passwordActual, cliente);

        const { error } = await authRepository.actualizarPassword(cliente, passwordNueva);
        if (error) {
            const err = new Error(error.message);
            err.status = error.status;
            throw err;
        }
    }
}

export default CuentaService;