import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// Repositorios falsos: nada sale a la red ni toca la base.
const auth = {};          // comportamiento del cliente de login/refresh (authClient)
const compartido = {};    // comportamiento del cliente compartido (supabase)
const repo = { eliminarPorAuthId: async () => {} };
const clientesCreados = [];
const olvidadas = []; // cuentas que se pidió olvidar de la memoria

const resetAuth = () => {
    auth.signInWithPassword = async () => ({ data: { session: null, user: null }, error: null });
    auth.refreshSession = async () => ({ data: { session: null }, error: null });
    auth.updateUser = async () => ({ error: null });
    auth.cerrarSesion = async () => ({ error: null });
    auth.resetPasswordForEmail = async () => ({ error: null });
    auth.verifyOtp = async () => ({ error: null });
    auth.cerrarTodas = async () => ({ error: null });
    auth.usarSesion = async () => ({ error: null });
    auth.cerrarOtras = async () => ({ error: null });
    auth.cerrarCliente = async () => ({ error: null });
    olvidadas.length = 0;
    compartido.signUp = async () => ({ data: { user: null }, error: null });
    repo.eliminarPorAuthId = async () => {};
};
resetAuth();

const url = (p) => new URL(p, import.meta.url).href;
// El repositorio de auth falso reparte a los mismos comportamientos que antes simulaba el SDK.
class AuthRepositoryFalso {
    crearCliente() { const cliente = {}; clientesCreados.push(cliente); return cliente; }
    iniciarSesion(email, password, cliente) { return auth.signInWithPassword({ email, password }, cliente); }
    refrescarSesion(refreshToken) { return auth.refreshSession({ refresh_token: refreshToken }); }
    registrar(d) {
        return compartido.signUp({
            email: d.email, password: d.password,
            options: { data: { nombre: d.nombre, apellido: d.apellido, telefono: d.telefono } },
        });
    }
    cerrarSesion(accessToken, refreshToken) { return auth.cerrarSesion(accessToken, refreshToken); }
    actualizarPassword(cliente, passwordNueva) { return auth.updateUser({ password: passwordNueva }, cliente); }
    usarSesion(cliente, accessToken) { return auth.usarSesion(cliente, accessToken); }
    cerrarOtrasSesiones(accessToken) { return auth.cerrarOtras(accessToken); }
    cerrarSesionDelCliente(cliente) { return auth.cerrarCliente(cliente); }
    enviarRecuperacionPassword(email) { return auth.resetPasswordForEmail(email); }
    enviarEnlaceEliminacion(email) { return auth.enviarEnlace(email); }
    verificarCodigoEliminacion(cliente, tokenHash) { return auth.verifyOtp(tokenHash); }
    verificarCodigoRecuperacion(cliente, tokenHash) { return auth.verifyOtp(tokenHash); }
    cerrarTodasLasSesiones() { return auth.cerrarTodas(); }
}
mock.module(url('../../../src/modulos/cuenta/repositories/authRepository.js'), { defaultExport: AuthRepositoryFalso });
class CuentaRepositoryFalso {
    eliminarPorAuthId(...a) { return repo.eliminarPorAuthId(...a); }
}
mock.module(url('../../../src/modulos/cuenta/repositories/cuentaRepository.js'), { defaultExport: CuentaRepositoryFalso });
// Pedidos de eliminación en memoria: hash del email -> vence en (ms)
const solicitudes = new Map();
class SolicitudEliminacionRepositoryFalso {
    async registrar(emailHash, minutos) { solicitudes.set(emailHash, Date.now() + minutos * 60_000); }
    async consumirVigente(emailHash) {
        const vigente = (solicitudes.get(emailHash) ?? 0) > Date.now();
        solicitudes.delete(emailHash);
        return vigente;
    }
}
mock.module(url('../../../src/modulos/cuenta/repositories/solicitudEliminacionRepository.js'), { defaultExport: SolicitudEliminacionRepositoryFalso });
const { hashEmail } = await import('../../../src/modulos/cuenta/helpers/hashEmail.js');
// Storage falso: anota las fotos que se piden borrar
const fotosBorradas = [];
mock.module(url('../../../src/compartido/fotosStorage.js'), {
    namedExports: { borrarFoto: async (u) => { fotosBorradas.push(u); } },
});
mock.module(url('../../../src/modulos/perfil/services/perfilService.js'), {
    defaultExport: { olvidarCuenta: (authId) => olvidadas.push(authId) },
});

const CuentaService = (await import('../../../src/modulos/cuenta/services/cuentaService.js')).default;
const servicio = new CuentaService();

const usuarioEmail = { id: 'u1', email: 'a@a.com', app_metadata: { providers: ['email'] } };
const usuarioGoogle = { id: 'u2', email: 'g@a.com', app_metadata: { provider: 'google', providers: ['google'] } };
const SESION = { access_token: 'AT', refresh_token: 'RT', expires_at: 123 };

beforeEach(() => {
    resetAuth();
    clientesCreados.length = 0;
});

// ---------- login ----------
test('login devuelve token, refreshToken, expiresAt y usuario, y manda email y password', async () => {
    let args;
    auth.signInWithPassword = async (a) => { args = a; return { data: { session: SESION, user: { id: 'u1' } }, error: null }; };
    const r = await servicio.login('a@a.com', 'clave');
    assert.deepEqual(args, { email: 'a@a.com', password: 'clave' });
    assert.deepEqual(r, { token: 'AT', refreshToken: 'RT', expiresAt: 123, user: { id: 'u1' } });
});

test('login con credenciales malas lanza el mensaje y el status de Supabase', async () => {
    auth.signInWithPassword = async () => ({ data: {}, error: { message: 'Invalid login credentials', status: 400 } });
    await assert.rejects(() => servicio.login('a@a.com', 'x'), (e) => {
        assert.equal(e.message, 'Invalid login credentials');
        assert.equal(e.status, 400);
        return true;
    });
});

test('login y registro sin conexión con Supabase lanzan 503', async () => {
    for (const estado of [0, 502, 503]) {
        const error = { message: 'x', status: estado };
        auth.signInWithPassword = async () => ({ data: {}, error });
        compartido.signUp = async () => ({ data: {}, error });
        const esperado = { status: 503, message: 'Sin conexión con el servicio de cuentas' };
        await assert.rejects(() => servicio.login('a@a.com', 'x'), esperado);
        await assert.rejects(() => servicio.registrar({ email: 'n@n.com', password: 'p' }), esperado);
    }
});

// ---------- refrescarSesion ----------
test('refrescarSesion devuelve la sesión nueva', async () => {
    let args;
    auth.refreshSession = async (a) => { args = a; return { data: { session: SESION }, error: null }; };
    const r = await servicio.refrescarSesion('viejo');
    assert.deepEqual(args, { refresh_token: 'viejo' });
    assert.deepEqual(r, { token: 'AT', refreshToken: 'RT', expiresAt: 123 });
});

test('refrescarSesion con error lanza 401 con mensaje genérico', async () => {
    auth.refreshSession = async () => ({ data: {}, error: { message: 'detalle interno' } });
    await assert.rejects(() => servicio.refrescarSesion('x'), (e) => {
        assert.equal(e.message, 'Sesión inválida, iniciá sesión de nuevo');
        assert.equal(e.status, 401);
        return true;
    });
});

test('refrescarSesion sin sesión en la respuesta lanza 401', async () => {
    auth.refreshSession = async () => ({ data: { session: null }, error: null });
    await assert.rejects(() => servicio.refrescarSesion('x'), { status: 401 });
});

test('refrescarSesion con data indefinida lanza 401 (no revienta)', async () => {
    auth.refreshSession = async () => ({ data: undefined, error: null });
    await assert.rejects(() => servicio.refrescarSesion('x'), { status: 401 });
});

test('refrescarSesion con un fallo pasajero de Supabase lanza 503, no 401', async () => {
    const fallos = [{ status: 0 }, { status: 429 }, { status: 500 }, { status: 504 }, { name: 'AuthUnknownError' }];
    for (const fallo of fallos) {
        auth.refreshSession = async () => ({ data: { session: null }, error: { message: 'x', ...fallo } });
        await assert.rejects(() => servicio.refrescarSesion('x'),
            { status: 503, message: 'Sin conexión con el servicio de cuentas' }, JSON.stringify(fallo));
    }
});

test('refrescarSesion con un refresh token rechazado (400/401/403) sigue dando 401', async () => {
    for (const estado of [400, 401, 403]) {
        auth.refreshSession = async () => ({ data: {}, error: { message: 'x', status: estado } });
        await assert.rejects(() => servicio.refrescarSesion('x'), { status: 401 });
    }
});

test('refrescarSesion responde 503 a los 8 s aunque Supabase siga reintentando', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    let fallarTarde;
    auth.refreshSession = () => new Promise((_, rechazar) => { fallarTarde = rechazar; });
    let resultado;
    const pedido = servicio.refrescarSesion('x').catch((error) => { resultado = error; });

    t.mock.timers.tick(7999);
    await new Promise(setImmediate);
    assert.equal(resultado, undefined, 'todavía está esperando');
    t.mock.timers.tick(1);
    await pedido;
    assert.equal(resultado.status, 503);
    assert.equal(resultado.message, 'Sin conexión con el servicio de cuentas');

    // El fallo que llega después ya está atendido: no queda como promesa rechazada sin manejar
    fallarTarde(new Error('tarde'));
    await new Promise(setImmediate);
});

// ---------- registrar ----------
test('registrar envía email, password y metadatos y devuelve el usuario', async () => {
    let args;
    compartido.signUp = async (a) => { args = a; return { data: { user: { id: 'n1' } }, error: null }; };
    const r = await servicio.registrar({ email: 'n@n.com', password: 'p', nombre: 'N', apellido: 'A', telefono: '11' });
    assert.deepEqual(args, {
        email: 'n@n.com', password: 'p',
        options: { data: { nombre: 'N', apellido: 'A', telefono: '11' } },
    });
    assert.deepEqual(r, { user: { id: 'n1' } });
});

test('registrar conserva el código de Supabase para el mapper', async () => {
    compartido.signUp = async () => ({ data: {}, error: { message: 'x', status: 422, code: 'weak_password' } });
    await assert.rejects(() => servicio.registrar({}), { status: 422, code: 'weak_password' });
});

test('registrar con error de Supabase lanza mensaje y status', async () => {
    compartido.signUp = async () => ({ data: {}, error: { message: 'User already registered', status: 422 } });
    await assert.rejects(() => servicio.registrar({ email: 'n@n.com', password: 'p' }), (e) => {
        assert.equal(e.message, 'User already registered');
        assert.equal(e.status, 422);
        return true;
    });
});

// ---------- tieneContraseña ----------
test('tieneContraseña es true si entre los proveedores está email', () => {
    assert.equal(servicio.tieneContraseña(usuarioEmail), true);
    assert.equal(servicio.tieneContraseña({ app_metadata: { providers: ['google', 'email'] } }), true);
});

test('tieneContraseña es false para cuentas solo de Google', () => {
    assert.equal(servicio.tieneContraseña(usuarioGoogle), false);
});

test('tieneContraseña usa "provider" si no hay lista "providers"', () => {
    assert.equal(servicio.tieneContraseña({ app_metadata: { provider: 'email' } }), true);
    assert.equal(servicio.tieneContraseña({ app_metadata: { provider: 'google' } }), false);
});

// ---------- confirmarPassword ----------
const CREDENCIALES_MALAS = { message: 'Invalid login credentials', code: 'invalid_credentials', status: 400 };
test('confirmarPassword rechaza una contraseña vacía, en blanco o no string con 400', async () => {
    for (const mala of ['', '   ', undefined, null, 123]) {
        await assert.rejects(() => servicio.confirmarPassword(usuarioEmail, mala), (e) => {
            assert.equal(e.message, 'Falta la contraseña para confirmar');
            assert.equal(e.status, 400);
            return true;
        });
    }
});

test('confirmarPassword con contraseña incorrecta lanza 403 sin exponer el detalle', async () => {
    auth.signInWithPassword = async () => ({ data: {}, error: CREDENCIALES_MALAS });
    await assert.rejects(() => servicio.confirmarPassword(usuarioEmail, 'mala'), (e) => {
        assert.equal(e.message, 'Contraseña incorrecta');
        assert.equal(e.status, 403);
        return true;
    });
});

test('confirmarPassword: un corte da 503, el límite 429 y nada de eso es "contraseña incorrecta"', async () => {
    const casos = [
        [{ status: 0 }, 503, 'Sin conexión con el servicio de cuentas'],
        [{ status: 502 }, 503, 'Sin conexión con el servicio de cuentas'],
        [{ name: 'AuthUnknownError' }, 503, 'Sin conexión con el servicio de cuentas'],
        [{ status: 429 }, 429, 'Demasiados intentos con la contraseña'],
        [{ status: 400, code: 'user_banned', message: 'detalle' }, 500, 'detalle'],
    ];
    for (const [fallo, estado, mensaje] of casos) {
        auth.signInWithPassword = async () => ({ data: {}, error: { message: 'x', ...fallo } });
        await assert.rejects(() => servicio.confirmarPassword(usuarioEmail, 'ok'),
            { status: estado, message: mensaje }, JSON.stringify(fallo));
    }
});

test('confirmarPassword correcta devuelve la sesión y usa el email del usuario', async () => {
    let args;
    auth.signInWithPassword = async (a) => { args = a; return { data: { session: SESION }, error: null }; };
    assert.deepEqual(await servicio.confirmarPassword(usuarioEmail, 'ok'), SESION);
    assert.deepEqual(args, { email: 'a@a.com', password: 'ok' });
});

test('confirmarPassword le pasa al repositorio el cliente que recibe', async () => {
    let recibido;
    auth.signInWithPassword = async (_a, cliente) => { recibido = cliente; return { data: { session: SESION }, error: null }; };
    const cliente = {};
    await servicio.confirmarPassword(usuarioEmail, 'ok', cliente);
    assert.equal(recibido, cliente);
});

// ---------- eliminarCuenta ----------
test('eliminarCuenta de cuenta con contraseña la confirma y luego elimina por authId', async () => {
    const orden = [];
    auth.signInWithPassword = async () => { orden.push('confirmar'); return { data: { session: SESION }, error: null }; };
    repo.eliminarPorAuthId = async (id) => { orden.push(`eliminar:${id}`); };
    await servicio.eliminarCuenta(usuarioEmail, 'ok');
    assert.deepEqual(orden, ['confirmar', 'eliminar:u1']);
});

test('eliminarCuenta con contraseña incorrecta no elimina nada', async () => {
    auth.signInWithPassword = async () => ({ data: {}, error: CREDENCIALES_MALAS });
    let eliminado = false;
    repo.eliminarPorAuthId = async () => { eliminado = true; };
    await assert.rejects(() => servicio.eliminarCuenta(usuarioEmail, 'mala'), { status: 403 });
    assert.equal(eliminado, false);
    assert.deepEqual(olvidadas, []);
});

test('eliminarCuenta olvida la cuenta recordada', async () => {
    await servicio.eliminarCuenta(usuarioGoogle);
    assert.deepEqual(olvidadas, ['u2']);
});

test('eliminarCuenta sin contraseña falla con 400 y no elimina', async () => {
    let eliminado = false;
    repo.eliminarPorAuthId = async () => { eliminado = true; };
    await assert.rejects(() => servicio.eliminarCuenta(usuarioEmail, undefined), { status: 400 });
    assert.equal(eliminado, false);
});

test('eliminarCuenta de cuenta Google elimina sin pedir contraseña', async () => {
    let pidioLogin = false;
    auth.signInWithPassword = async () => { pidioLogin = true; return { data: {}, error: null }; };
    let id;
    repo.eliminarPorAuthId = async (a) => { id = a; };
    await servicio.eliminarCuenta(usuarioGoogle);
    assert.equal(pidioLogin, false);
    assert.equal(id, 'u2');
});

// ---------- cambiarPassword ----------
test('cambiarPassword rechaza cuentas sin contraseña con 400', async () => {
    await assert.rejects(() => servicio.cambiarPassword(usuarioGoogle, 'a', 'b'), (e) => {
        assert.equal(e.message, 'La cuenta no usa contraseña');
        assert.equal(e.status, 400);
        return true;
    });
});

// Registra qué se hizo con qué sesión: "temporal" (la de confirmar la clave) o "app" (la del pedido)
const espiarCambio = () => {
    const pasos = [];
    const cual = (cliente) => (cliente === clientesCreados[0] ? 'temporal' : 'app');
    auth.signInWithPassword = async (_a, cliente) => { pasos.push(`confirmar:${cual(cliente)}`); return { data: { session: SESION }, error: null }; };
    auth.usarSesion = async (cliente, token) => { pasos.push(`usar:${cual(cliente)}:${token}`); return { error: null }; };
    auth.updateUser = async (_a, cliente) => { pasos.push(`guardar:${cual(cliente)}`); return { error: null }; };
    auth.cerrarOtras = async (token) => { pasos.push(`cerrarOtras:${token}`); return { error: null }; };
    auth.cerrarCliente = async (cliente) => { pasos.push(`cerrar:${cual(cliente)}`); return { error: null }; };
    return pasos;
};

const cambiar = () => servicio.cambiarPassword(usuarioEmail, 'actual', 'nueva', 'TOKEN-APP');

test('cambiarPassword guarda con la sesión de la app y cierra las otras con su token', async () => {
    const pasos = espiarCambio();
    await cambiar();
    assert.deepEqual(pasos, ['confirmar:temporal', 'usar:app:TOKEN-APP', 'guardar:app', 'cerrarOtras:TOKEN-APP']);
});

test('cambiarPassword: si Supabase pide una sesión reciente, usa la temporal y la cierra', async () => {
    const pasos = espiarCambio();
    const guardar = auth.updateUser;
    auth.updateUser = async (a, cliente) => {
        await guardar(a, cliente);
        return { error: cliente === clientesCreados[0] ? null : { status: 400, code: 'reauthentication_needed' } };
    };
    await cambiar();
    assert.deepEqual(pasos.slice(2), ['guardar:app', 'guardar:temporal', 'cerrar:temporal']);
});

test('cambiarPassword con contraseña actual incorrecta no actualiza', async () => {
    const pasos = espiarCambio();
    auth.signInWithPassword = async () => ({ data: {}, error: CREDENCIALES_MALAS });
    await assert.rejects(cambiar, { status: 403 });
    assert.deepEqual(pasos, []);
});

test('cambiarPassword: si falla al actualizar lanza el error y cierra solo la sesión temporal', async () => {
    const pasos = espiarCambio();
    auth.updateUser = async () => ({ error: { message: 'Password too weak', status: 422 } });
    await assert.rejects(cambiar, { message: 'Password too weak', status: 422 });
    assert.deepEqual(pasos.slice(2), ['cerrar:temporal']);
});

test('cambiarPassword: corte o límite al actualizar -> 503 / 429', async () => {
    espiarCambio();
    auth.updateUser = async () => ({ error: { status: 500, message: 'x' } });
    await assert.rejects(cambiar, { status: 503, message: 'Sin conexión con el servicio de cuentas' });
    auth.updateUser = async () => ({ error: { status: 429, message: 'x' } });
    await assert.rejects(cambiar, { status: 429, message: 'Demasiados intentos con la contraseña' });
});

test('cambiarPassword: si la clave ya cambió y falla el cierre, no da error y solo avisa', async () => {
    const aviso = mock.method(console, 'warn', () => {});
    espiarCambio();
    auth.cerrarOtras = async () => ({ error: { status: 500 } });
    await cambiar();
    auth.cerrarOtras = async () => { throw new Error('sin red'); };
    await cambiar();
    assert.equal(aviso.mock.callCount(), 2);
    assert.ok(!JSON.stringify(aviso.mock.calls.map((c) => c.arguments)).includes('TOKEN-APP'));
    aviso.mock.restore();
});

test('cambiarPassword no espera más de lo que aguanta la app si Supabase no responde', async (t) => {
    espiarCambio();
    t.mock.timers.enable({ apis: ['setTimeout'] });
    auth.updateUser = () => new Promise(() => {});
    let resultado;
    const pedido = cambiar().catch((error) => { resultado = error; });
    await new Promise(setImmediate);
    t.mock.timers.tick(4000);
    await pedido;
    assert.equal(resultado.status, 503);
    // El pedido puede aplicarse después: no se responde "probá de nuevo"
    assert.equal(resultado.message, 'Cambio de contraseña sin confirmar');
});

test('cerrarSesion: delega en el repositorio y avisa que se cerró', async () => {
    let args;
    auth.cerrarSesion = async (...a) => { args = a; return { error: null }; };
    assert.deepEqual(await servicio.cerrarSesion('AT', 'RT'), { cerrada: true });
    assert.deepEqual(args, ['AT', 'RT']);
});

test('cerrarSesion: sin ningún token no llama a Supabase', async () => {
    let llamado = false;
    auth.cerrarSesion = async () => { llamado = true; return { error: null }; };
    assert.deepEqual(await servicio.cerrarSesion(null, null), { cerrada: false });
    assert.equal(llamado, false);
});

test('cerrarSesion es idempotente: si Supabase da error o se cae, no lanza', async () => {
    auth.cerrarSesion = async () => ({ error: { message: 'token vencido' } });
    assert.deepEqual(await servicio.cerrarSesion('AT', 'RT'), { cerrada: false });
    auth.cerrarSesion = async () => { throw new Error('sin red'); };
    assert.deepEqual(await servicio.cerrarSesion('AT', 'RT'), { cerrada: false });
});

// ---------- recuperar contraseña ----------
test('solicitarRecuperacionPassword no revela rechazos que dependen de la cuenta', async () => {
    const aviso = mock.method(console, 'warn', () => {});
    for (const estado of [400, 429, 500, 504]) {
        auth.resetPasswordForEmail = async () => ({ error: { status: estado, name: 'AuthApiError' } });
        await servicio.solicitarRecuperacionPassword('a@a.com');
    }
    assert.equal(aviso.mock.callCount(), 4);
    assert.ok(!JSON.stringify(aviso.mock.calls.map((c) => c.arguments)).includes('a@a.com'));
    aviso.mock.restore();
});

test('solicitarRecuperacionPassword lanza 503 si no se llega a Supabase', async () => {
    for (const estado of [0, 502, 503]) {
        auth.resetPasswordForEmail = async () => ({ error: { status: estado } });
        await assert.rejects(() => servicio.solicitarRecuperacionPassword('a@a.com'), { status: 503, message: 'Sin conexión con el servicio de cuentas' });
    }
});

// ---------- restablecer contraseña ----------
const espiarRestablecer = () => {
    const pasos = [];
    auth.verifyOtp = async (t) => { pasos.push(`codigo:${t}`); return { error: null }; };
    auth.updateUser = async () => { pasos.push('guardar'); return { error: null }; };
    auth.cerrarTodas = async () => { pasos.push('cerrar'); return { error: null }; };
    return pasos;
};

test('restablecerPassword canjea el código, guarda y cierra las sesiones, en ese orden', async () => {
    const pasos = espiarRestablecer();
    await servicio.restablecerPassword('H', 'Nueva1!');
    assert.deepEqual(pasos, ['codigo:H', 'guardar', 'cerrar']);
    assert.equal(clientesCreados.length, 1);
});

test('restablecerPassword con código vencido lanza 400 y no guarda nada', async () => {
    const pasos = espiarRestablecer();
    auth.verifyOtp = async () => ({ error: { status: 403, code: 'otp_expired' } });
    await assert.rejects(() => servicio.restablecerPassword('H', 'Nueva1!'), { status: 400, message: 'Enlace de recuperación inválido' });
    assert.deepEqual(pasos, []);
});

test('restablecerPassword con la misma contraseña igual cierra las sesiones', async () => {
    const pasos = espiarRestablecer();
    auth.updateUser = async () => ({ error: { status: 422, code: 'same_password' } });
    await servicio.restablecerPassword('H', 'Nueva1!');
    assert.deepEqual(pasos, ['codigo:H', 'cerrar']);
});

test('restablecerPassword: si falla al guardar lanza y no cierra sesiones', async () => {
    const pasos = espiarRestablecer();
    auth.updateUser = async () => ({ error: { status: 500, message: 'x' } });
    await assert.rejects(() => servicio.restablecerPassword('H', 'Nueva1!'), { status: 500 });
    assert.deepEqual(pasos, ['codigo:H']);
});

test('restablecerPassword: si solo falla el cierre de sesiones no lanza', async () => {
    const aviso = mock.method(console, 'warn', () => {});
    espiarRestablecer();
    auth.cerrarTodas = async () => ({ error: { status: 500 } });
    await servicio.restablecerPassword('H', 'Nueva1!');
    assert.equal(aviso.mock.callCount(), 1);
    aviso.mock.restore();
});

// ---------- eliminar la cuenta desde la web ----------
test('solicitarEliminacion no revela si la cuenta existe y solo falla sin conexión', async () => {
    const aviso = mock.method(console, 'warn', () => {});
    for (const error of [null, { status: 422, code: 'otp_disabled' }, { status: 429 }, { status: 500 }]) {
        auth.enviarEnlace = async () => ({ error });
        await servicio.solicitarEliminacion('a@a.com');
    }
    assert.equal(aviso.mock.callCount(), 3);
    assert.ok(!JSON.stringify(aviso.mock.calls.map((c) => c.arguments)).includes('a@a.com'));
    aviso.mock.restore();
    auth.enviarEnlace = async () => ({ error: { status: 0 } });
    await assert.rejects(() => servicio.solicitarEliminacion('a@a.com'), { status: 503 });
});

test('solicitarEliminacion anota el pedido (hash del email en minúsculas) solo si el correo salió', async () => {
    solicitudes.clear();
    auth.enviarEnlace = async () => ({ error: null });
    await servicio.solicitarEliminacion(' A@A.com ');
    assert.deepEqual([...solicitudes.keys()], [hashEmail('a@a.com')]);
    assert.ok(![...solicitudes.keys()][0].includes('a@a.com'), 'no se guarda el email');

    // Sin cuenta (otp_disabled), límite de envíos o fallo del correo: misma respuesta, nada anotado
    solicitudes.clear();
    const aviso = mock.method(console, 'warn', () => {});
    for (const error of [{ status: 422, code: 'otp_disabled' }, { status: 429 }, { status: 500 }]) {
        auth.enviarEnlace = async () => ({ error });
        assert.equal(await servicio.solicitarEliminacion('b@a.com'), undefined);
    }
    aviso.mock.restore();
    assert.equal(solicitudes.size, 0);
});

test('confirmarEliminacion borra la cuenta dueña del código, también si es de Google, y gasta el pedido', async () => {
    solicitudes.clear();
    auth.enviarEnlace = async () => ({ error: null });
    await servicio.solicitarEliminacion('G@a.com');
    const borradas = [];
    repo.eliminarPorAuthId = async (id) => { borradas.push(id); };
    auth.verifyOtp = async (codigo) => { assert.equal(codigo, 'H'); return { data: { user: usuarioGoogle }, error: null }; };
    await servicio.confirmarEliminacion('H');
    assert.deepEqual(borradas, ['u2']);
    assert.deepEqual(olvidadas, ['u2']);
    assert.equal(clientesCreados.length, 1, 'el código se canjea en un cliente propio del pedido');
    assert.equal(solicitudes.size, 0, 'el pedido queda gastado');
});

test('eliminar la cuenta borra las fotos de sus perfiles después de borrar los datos', async () => {
    fotosBorradas.length = 0;
    solicitudes.clear();
    auth.enviarEnlace = async () => ({ error: null });
    await servicio.solicitarEliminacion('g@a.com');
    let borradaLaCuenta = false;
    repo.eliminarPorAuthId = async () => { borradaLaCuenta = true; return ['https://f/1.jpg', 'https://f/2.jpg']; };
    auth.verifyOtp = async () => ({ data: { user: usuarioGoogle }, error: null });
    await servicio.confirmarEliminacion('H');
    assert.equal(borradaLaCuenta, true);
    assert.deepEqual(fotosBorradas, ['https://f/1.jpg', 'https://f/2.jpg']);
});

test('confirmarEliminacion sin pedido vigente (p. ej. código de confirmar cuenta) no borra y cierra la sesión', async () => {
    repo.eliminarPorAuthId = async () => { throw new Error('no debe borrar'); };
    auth.verifyOtp = async () => ({ data: { user: usuarioEmail }, error: null });
    const cerradas = [];
    auth.cerrarCliente = async (cliente) => { cerradas.push(cliente); return { error: null }; };

    solicitudes.clear(); // sin pedido
    await assert.rejects(() => servicio.confirmarEliminacion('H'), { status: 400, message: 'Sin solicitud de eliminación vigente' });

    solicitudes.set(hashEmail('a@a.com'), Date.now() - 1000); // pedido vencido
    await assert.rejects(() => servicio.confirmarEliminacion('H'), { status: 400, message: 'Sin solicitud de eliminación vigente' });

    solicitudes.set(hashEmail('otro@a.com'), Date.now() + 60_000); // pedido de otro correo
    await assert.rejects(() => servicio.confirmarEliminacion('H'), { status: 400, message: 'Sin solicitud de eliminación vigente' });

    assert.equal(cerradas.length, 3);
    assert.deepEqual(olvidadas, []);
});

test('confirmarEliminacion con código vencido o sin conexión no borra nada', async () => {
    repo.eliminarPorAuthId = async () => { throw new Error('no debe borrar'); };
    auth.verifyOtp = async () => ({ data: { user: null }, error: { status: 403, code: 'otp_expired' } });
    await assert.rejects(() => servicio.confirmarEliminacion('H'), { status: 400, message: 'Enlace de eliminación inválido' });
    auth.verifyOtp = async () => ({ data: { user: null }, error: { status: 503 } });
    await assert.rejects(() => servicio.confirmarEliminacion('H'), { status: 503 });
});
