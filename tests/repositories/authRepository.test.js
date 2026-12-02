import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

// Cliente de Supabase falso: nada sale a la red.
const llamadas = [];
const respuesta = { data: { x: 1 }, error: { message: 'm', status: 400 } };
const crearCliente = () => ({
    auth: {
        signInWithPassword: async (a) => { llamadas.push(['signIn', a]); return respuesta; },
        refreshSession: async (a) => { llamadas.push(['refresh', a]); return respuesta; },
        updateUser: async (a) => { llamadas.push(['update', a]); return respuesta; },
    },
});
const url = (p) => new URL(p, import.meta.url).href;
mock.module(url('../../src/database/supabase.js'), {
    namedExports: {
        supabase: { auth: { signUp: async (a) => { llamadas.push(['signUp', a]); return respuesta; } } },
        crearClienteAuth: crearCliente,
    },
});

const AuthRepository = (await import('../../src/repositories/authRepository.js')).default;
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
