import { supabase, crearClienteAuth } from '../database/supabase.js';

// Cliente solo para login/refresh (ver database/supabase.js)
const authClient = crearClienteAuth();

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

    registrar({ email, password, nombre, apellido, telefono }) {
        return supabase.auth.signUp({
            email,
            password,
            options: {
                data: { nombre, apellido, telefono }
            }
        });
    }

    actualizarPassword(cliente, passwordNueva) {
        return cliente.auth.updateUser({ password: passwordNueva });
    }
}

export default AuthRepository;
