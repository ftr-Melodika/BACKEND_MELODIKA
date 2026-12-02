import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const url = (ruta) => new URL(`../../src/${ruta}`, import.meta.url).href;

const DENUNCIA_REPETIDA = Symbol('DENUNCIA_REPETIDA');
const repoFalso = {};
const perfilServiceFalso = {};
const grupoServiceFalso = {};
const mails = [];

mock.module(url('repositories/moderacionRepository.js'), {
    defaultExport: class { constructor() { return repoFalso; } },
    namedExports: { DENUNCIA_REPETIDA },
});
mock.module(url('services/perfilService.js'), { defaultExport: perfilServiceFalso });
mock.module(url('services/grupoService.js'), { defaultExport: grupoServiceFalso });
mock.module(url('helpers/enviarMail.js'), { namedExports: { enviarMail: async (m) => { mails.push(m); } } });

const { default: servicio } = await import(url('services/moderacionService.js'));

let llamadas;
beforeEach(() => {
    llamadas = [];
    mails.length = 0;
    for (const o of [repoFalso, perfilServiceFalso, grupoServiceFalso]) {
        for (const k of Object.keys(o)) delete o[k];
    }
    perfilServiceFalso.validarAccesoPerfil = async (...a) => { llamadas.push(['acceso', ...a]); return { perfilExistente: { username: 'yo' } }; };
    grupoServiceFalso.exigirMembresia = async (...a) => { llamadas.push(['membresia', ...a]); };
});

const rechaza = (promesa, mensaje) => assert.rejects(promesa, (e) => { assert.equal(e.message, mensaje); return true; });
const filaMensaje = (extra = {}) => ({ id: 'M1', tipo: 'texto', contenido: 'feo', remitente_id: 'P2', remitente_username: 'otro', ...extra });
const DATOS = { motivo: 'acoso', detalle: null };

test('denunciarMensaje: valida acceso y membresía, guarda copia del texto y avisa por mail', async () => {
    repoFalso.obtenerMensaje = async (g, m) => { llamadas.push(['mensaje', g, m]); return filaMensaje(); };
    repoFalso.crearDenuncia = async (d) => { llamadas.push(['crear', d]); return { id: 'D1', created_at: 'hoy' }; };
    const r = await servicio.denunciarMensaje('auth', 'P1', 'G1', 'M1', DATOS);
    assert.deepEqual(r, { id: 'D1', createdAt: 'hoy' });
    assert.deepEqual(llamadas[0], ['acceso', 'auth', 'P1']);
    assert.deepEqual(llamadas[1], ['membresia', 'G1', 'P1']);
    assert.deepEqual(llamadas.find(l => l[0] === 'crear')[1], {
        denuncianteId: 'P1', denunciadoId: 'P2', grupoId: 'G1', mensajeId: 'M1', contenido: 'feo', motivo: 'acoso', detalle: null,
    });
    await new Promise(r => setImmediate(r));
    assert.equal(mails.length, 1);
    assert.match(mails[0].texto, /@otro/);
});

test('denunciarMensaje: mensaje de otro grupo o inexistente', async () => {
    repoFalso.obtenerMensaje = async () => null;
    await rechaza(servicio.denunciarMensaje('auth', 'P1', 'G1', 'M1', DATOS), 'Mensaje no encontrado');
});

test('denunciarMensaje: no se puede denunciar el propio (sin distinguir mayúsculas)', async () => {
    repoFalso.obtenerMensaje = async () => filaMensaje({ remitente_id: 'p1' });
    await rechaza(servicio.denunciarMensaje('auth', 'P1', 'G1', 'M1', DATOS), 'No podés denunciar tu propio mensaje');
});

test('denunciarMensaje: dos veces el mismo mensaje', async () => {
    repoFalso.obtenerMensaje = async () => filaMensaje();
    repoFalso.crearDenuncia = async () => DENUNCIA_REPETIDA;
    await rechaza(servicio.denunciarMensaje('auth', 'P1', 'G1', 'M1', DATOS), 'Ya denunciaste este mensaje');
});

test('denunciarMensaje: no miembro no puede denunciar', async () => {
    grupoServiceFalso.exigirMembresia = async () => { throw new Error('No sos miembro de este grupo'); };
    repoFalso.obtenerMensaje = async () => { throw new Error('no debe llamarse'); };
    await rechaza(servicio.denunciarMensaje('auth', 'P1', 'G1', 'M1', DATOS), 'No sos miembro de este grupo');
});

test('bloquear: no a uno mismo; si no, guarda (bloqueador, bloqueado)', async () => {
    repoFalso.bloquear = async (...a) => { llamadas.push(['bloquear', ...a]); };
    await rechaza(servicio.bloquear('auth', 'P1', 'p1'), 'No podés bloquearte a vos mismo');
    assert.deepEqual(await servicio.bloquear('auth', 'P1', 'P2'), { perfilId: 'P2', bloqueado: true });
    assert.deepEqual(llamadas.at(-1), ['bloquear', 'P1', 'P2']);
});

test('desbloquear y listarBloqueados validan acceso y arman la respuesta', async () => {
    repoFalso.desbloquear = async (...a) => { llamadas.push(['desbloquear', ...a]); };
    repoFalso.listarBloqueados = async () => [{ id: 'P2', nombre: 'Otro', username: 'otro', created_at: 'ayer' }];
    assert.deepEqual(await servicio.desbloquear('auth', 'P1', 'P2'), { perfilId: 'P2', bloqueado: false });
    assert.deepEqual(llamadas.at(-1), ['desbloquear', 'P1', 'P2']);
    assert.deepEqual(await servicio.listarBloqueados('auth', 'P1'), [{ id: 'P2', nombre: 'Otro', username: 'otro', bloqueadoEn: 'ayer' }]);
    assert.ok(llamadas.filter(l => l[0] === 'acceso').length >= 2);
});
