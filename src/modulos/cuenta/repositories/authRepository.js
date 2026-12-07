import { supabase, crearClienteAuth } from '../../../database/supabase.js';

// Cliente solo para login/refresh (ver database/supabase.js)
const authClient = crearClienteAuth();

// Supabase exige un valor de refresh token para armar la sesión, aunque el access token siga vigente
const REFRESH_TOKEN_NO_ENVIADO = 'sin-refresh-token';

// Envuelve las llamadas de Supabase Auth. Devuelve el resultado crudo { data, error }:
// el service decide cómo lanzar los errores.
class AuthRepository {
    // Cliente propio de una operación: queda logueado como el usuario que inicia sesión con él
    crearCliente() {
        return crearClienteAuth();
    }

    iniciarSesion(email, password, cliente = authClient) {
        return cliente.auth.signInWithPassword({ email, password });
    }

    refrescarSesion(refreshToken) {
        return authClient.auth.refreshSession({ refresh_token: refreshToken });
    }

    // Cierra la sesión del dispositivo: el refresh token de esa sesión deja de servir.
    // scope 'local' = solo esta sesión (no desloguea los otros dispositivos del usuario).
    // Con access token se arma la sesión con él; sin access token (venció) se recupera con el refresh token.
    async cerrarSesion(accessToken, refreshToken) {
        const cliente = crearClienteAuth();
        const { error } = accessToken
            ? await cliente.auth.setSession({ access_token: accessToken, refresh_token: refreshToken ?? REFRESH_TOKEN_NO_ENVIADO })
            : await cliente.auth.refreshSession({ refresh_token: refreshToken });
        if (error) return { error };
        return cliente.auth.signOut({ scope: 'local' });
    }

    registrar({ email, password, nombre, apellido, telefono }) {
        return supabase.auth.signUp({
            email,
            password,
            options: {
                data: { nombre, apellido, telefono }
            }
        });
    }

    // Vuelve a mandar el correo para confirmar una cuenta nueva
    reenviarConfirmacion(email) {
        return authClient.auth.resend({ type: 'signup', email });
    }

    // Supabase manda el correo con el enlace (la dirección sale de la plantilla configurada en su panel)
    enviarRecuperacionPassword(email) {
        return authClient.auth.resetPasswordForEmail(email);
    }

    // Canjea el código del correo (sirve una sola vez): el cliente queda logueado como ese usuario
    verificarCodigoRecuperacion(cliente, tokenHash) {
        return cliente.auth.verifyOtp({ token_hash: tokenHash, type: 'recovery' });
    }

    // Canjea el código del correo de registro (sirve una sola vez) y deja la cuenta confirmada
    verificarCodigoConfirmacion(cliente, tokenHash) {
        return cliente.auth.verifyOtp({ token_hash: tokenHash, type: 'email' });
    }

    // Correo con un enlace de un solo uso (plantilla "Magic Link"). Solo se usa para eliminar la cuenta desde la web.
    // shouldCreateUser false: si el email no tiene cuenta, no crea una.
    enviarEnlaceEliminacion(email) {
        return authClient.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
    }

    // Canjea el código de ese correo (sirve una sola vez). Devuelve en data.user de quién es.
    verificarCodigoEliminacion(cliente, tokenHash) {
        return cliente.auth.verifyOtp({ token_hash: tokenHash, type: 'email' });
    }

    // scope 'local' = solo la sesión que tiene abierta este cliente
    cerrarSesionDelCliente(cliente) {
        return cliente.auth.signOut({ scope: 'local' });
    }

    actualizarPassword(cliente, passwordNueva) {
        return cliente.auth.updateUser({ password: passwordNueva });
    }

    // scope 'global' = todas las sesiones del usuario, en todos los dispositivos
    cerrarTodasLasSesiones(cliente) {
        return cliente.auth.signOut({ scope: 'global' });
    }
}

export default AuthRepository;
