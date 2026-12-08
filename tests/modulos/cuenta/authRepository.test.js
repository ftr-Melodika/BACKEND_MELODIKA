import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

// Cliente de Supabase falso: nada sale a la red.
const llamadas = [];
const respuesta = { data: { x: 1 }, error: { message: 'm', status: 400 } };
let creados = 0;
const crearCliente = () => ({
    numero: ++creados,
    auth: {
        signUp: async (a) => { llamadas.push(['signUp', a]); return respuesta; },
        admin: { signOut: async (...a) => { llamadas.push(['adminSignOut', ...a]); return { error: null }; } },
        signInWithPassword: async (a) => { llamadas.push(['signIn', a]); return respuesta; },
        refreshSession: async (a) => { llamadas.push(['refresh', a]); return respuesta; },
        updateUser: async (a) => { llamadas.push(['update', a]); return respuesta; },
        setSession: async (a) => { llamadas.push(['setSession', a]); return respuesta.ok ?? { error: null }; },
        signOut: async (a) => { llamadas.push(['signOut', a]); return { error: null }; },
        resetPasswordForEmail: async (a) => { llamadas.push(['reset', a]); return respuesta; },
        signInWithOtp: async (a) => { llamadas.push(['signInWithOtp', a]); return respuesta; },
        verifyOtp: async (a) => { llamadas.push(['verifyOtp', a]); return respuesta; },
    },
});
const url = (p) => new URL(p, import.meta.url).href;
mock.module(url('../../../src/database/supabase.js'), {
    namedExports: {
        // El cliente compartido no tiene que usarse para abrir sesiones
        supabase: { auth: {} },
        crearClienteAuth: crearCliente,
    },
});

const AuthRepository = (await import('../../../src/modulos/cuenta/repositories/authRepository.js')).default;
const repo = new AuthRepository();

test('iniciarSesion delega en signInWithPassword y devuelve { data, error } sin transformar', async () => {
    llamadas.length = 0;
    assert.equal(await repo.iniciarSesion('a@a.com', 'p'), respuesta);
    assert.deepEqual(llamadas[0], ['signIn', { email: 'a@a.com', password: 'p' }]);
});

test('iniciarSesion usa el cliente que se le pase', async () => {
    let usado = false;
    const cliente = { auth: { signInWithPassword: async () => { usado = true; return respuesta; } } };
    await repo.iniciarSesion('a@a.com', 'p', cliente);
    assert.equal(usado, true);
});

test('refrescarSesion delega en refreshSession', async () => {
    llamadas.length = 0;
    assert.equal(await repo.refrescarSesion('RT'), respuesta);
    assert.deepEqual(llamadas[0], ['refresh', { refresh_token: 'RT' }]);
});

test('refrescarSesion usa un cliente nuevo en cada pedido (uno compartido mezcla sesiones)', async () => {
    const antes = creados;
    await repo.refrescarSesion('A');
    await repo.refrescarSesion('B');
    assert.equal(creados - antes, 2);
});

test('cerrarOtrasSesiones usa el access token del pedido con scope others', async () => {
    llamadas.length = 0;
    await repo.cerrarOtrasSesiones('AT');
    assert.deepEqual(llamadas, [['adminSignOut', 'AT', 'others']]);
});

test('registrar delega en signUp con los metadatos', async () => {
    llamadas.length = 0;
    const r = await repo.registrar({ email: 'e', password: 'p', nombre: 'N', apellido: 'A', telefono: '1' });
    assert.equal(r, respuesta);
    assert.deepEqual(llamadas[0], ['signUp', { email: 'e', password: 'p', options: { data: { nombre: 'N', apellido: 'A', telefono: '1' } } }]);
});

test('actualizarPassword delega en updateUser del cliente dado', async () => {
    llamadas.length = 0;
    const cliente = repo.crearCliente();
    assert.equal(await repo.actualizarPassword(cliente, 'nueva'), respuesta);
    assert.deepEqual(llamadas[0], ['update', { password: 'nueva' }]);
});

test('cerrarSesion con access token: arma la sesión con él y cierra solo esta sesión (scope local)', async () => {
    llamadas.length = 0;
    const r = await repo.cerrarSesion('AT', 'RT');
    assert.deepEqual(r, { error: null });
    assert.deepEqual(llamadas, [
        ['setSession', { access_token: 'AT', refresh_token: 'RT' }],
        ['signOut', { scope: 'local' }],
    ]);
});

test('cerrarSesion sin refresh token manda un valor de relleno (Supabase lo exige)', async () => {
    llamadas.length = 0;
    await repo.cerrarSesion('AT', null);
    assert.equal(llamadas[0][1].refresh_token, 'sin-refresh-token');
});

test('cerrarSesion sin access token (venció): recupera la sesión con el refresh token y la cierra', async () => {
    llamadas.length = 0;
    await repo.cerrarSesion(null, 'RT');
    assert.deepEqual(llamadas[0], ['refresh', { refresh_token: 'RT' }]);
});

test('enviarRecuperacionPassword delega en resetPasswordForEmail', async () => {
    llamadas.length = 0;
    assert.equal(await repo.enviarRecuperacionPassword('a@a.com'), respuesta);
    assert.deepEqual(llamadas[0], ['reset', 'a@a.com']);
});

test('verificarCodigoRecuperacion canjea el código como tipo recovery', async () => {
    llamadas.length = 0;
    await repo.verificarCodigoRecuperacion(repo.crearCliente(), 'H');
    assert.deepEqual(llamadas[0], ['verifyOtp', { token_hash: 'H', type: 'recovery' }]);
});

test('eliminar desde la web: el enlace no crea cuentas y el código se canjea como email', async () => {
    llamadas.length = 0;
    await repo.enviarEnlaceEliminacion('a@a.com');
    await repo.verificarCodigoEliminacion(repo.crearCliente(), 'H');
    assert.deepEqual(llamadas, [
        ['signInWithOtp', { email: 'a@a.com', options: { shouldCreateUser: false } }],
        ['verifyOtp', { token_hash: 'H', type: 'email' }],
    ]);
});

test('cerrarTodasLasSesiones usa scope global', async () => {
    llamadas.length = 0;
    await repo.cerrarTodasLasSesiones(repo.crearCliente());
    assert.deepEqual(llamadas[0], ['signOut', { scope: 'global' }]);
});
