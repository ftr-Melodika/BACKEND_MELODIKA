import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const url = (ruta) => new URL(`../../../src/${ruta}`, import.meta.url).href;

const repoFalso = {};
const perfilServiceFalso = {};
const grupoServiceFalso = {};
let enviarMail;

mock.module(url('modulos/moderacion/repositories/denunciaRepository.js'), { defaultExport: class { constructor() { return repoFalso; } } });
mock.module(url('modulos/perfil/services/perfilService.js'), { defaultExport: perfilServiceFalso });
mock.module(url('modulos/grupo/services/grupoService.js'), { defaultExport: grupoServiceFalso });
mock.module(url('compartido/enviarMail.js'), { namedExports: { enviarMail: (m) => enviarMail(m) } });

const { default: servicio } = await import(url('modulos/moderacion/services/denunciaService.js'));

const DATOS = { motivo: 'acoso', detalle: null };
let creadas;
let mails;
let mensaje;
beforeEach(() => {
    creadas = [];
    mails = [];
    mensaje = { id: 'M1', contenido: 'feo', remitente_id: 'P2', remitente_cuenta_id: 'C2' };
    enviarMail = async (m) => { mails.push(m); };
    perfilServiceFalso.validarAccesoPerfil = async () => ({ cuenta: { id: 'C1' } });
    perfilServiceFalso.obtenerPorId = async (id) => ({ id, cuentaId: 'C2', activo: true, username: 'usuario_denunciado' });
    grupoServiceFalso.exigirMembresia = async () => ({});
    repoFalso.obtenerMensaje = async () => mensaje;
    repoFalso.contarDelDia = async () => 0;
    repoFalso.crear = async (d) => { creadas.push(d); return { denuncia: { id: 'D1', created_at: 'hoy' } }; };
});

const denunciarMensaje = () => servicio.denunciarMensaje('auth', 'P1', 'G1', 'M1', DATOS);
const denunciarPerfil = () => servicio.denunciarPerfil('auth', 'P1', 'P2', DATOS);
const rechaza = async (promesa, message) => {
    await assert.rejects(promesa, { message });
    assert.deepEqual([creadas, mails], [[], []]);
};

test('mensaje: guarda una copia del texto y avisa por mail', async () => {
    assert.deepEqual(await denunciarMensaje(), { id: 'D1', createdAt: 'hoy' });
    assert.deepEqual(creadas, [{
        tipo: 'mensaje', denuncianteId: 'P1', denunciadoId: 'P2', grupoId: 'G1', mensajeId: 'M1', contenido: 'feo', ...DATOS,
    }]);
    assert.match(mails[0].asunto, /^\[Melodika\] Denuncia/);
    assert.match(mails[0].texto, /D1[\s\S]*feo/);
});

test('persona: se guarda sin mensaje y el mail no dice quién es', async () => {
    await denunciarPerfil();
    assert.deepEqual(creadas, [{ tipo: 'perfil', denuncianteId: 'P1', denunciadoId: 'P2', ...DATOS }]);
    assert.doesNotMatch(mails[0].texto, /usuario_denunciado|P1|P2/);
});

test('mensaje que no está en el grupo o ya fue eliminado', async () => {
    mensaje = null;
    await rechaza(denunciarMensaje(), 'Mensaje no encontrado');
    mensaje = { id: 'M1', contenido: '', remitente_id: null, remitente_cuenta_id: null };
    await rechaza(denunciarMensaje(), 'Mensaje no encontrado');
});

test('no se denuncia lo propio, tampoco lo de otro perfil de la misma cuenta', async () => {
    mensaje.remitente_cuenta_id = 'C1';
    await rechaza(denunciarMensaje(), 'No podés denunciar tu propio mensaje');
    perfilServiceFalso.obtenerPorId = async (id) => ({ id, cuentaId: 'C1', activo: true });
    await rechaza(denunciarPerfil(), 'No podés denunciarte a vos mismo');
});

test('quien no está en el grupo no puede denunciar sus mensajes', async () => {
    grupoServiceFalso.exigirMembresia = async () => { throw new Error('No sos miembro de este grupo'); };
    await rechaza(denunciarMensaje(), 'No sos miembro de este grupo');
});

test('persona inexistente, dada de baja o eliminada en el momento', async () => {
    perfilServiceFalso.obtenerPorId = async () => null;
    await rechaza(denunciarPerfil(), 'El perfil no existe');
    perfilServiceFalso.obtenerPorId = async (id) => ({ id, cuentaId: 'C2', activo: false });
    await rechaza(denunciarPerfil(), 'El perfil no existe');
    perfilServiceFalso.obtenerPorId = async (id) => ({ id, cuentaId: 'C2', activo: true });
    repoFalso.crear = async () => ({ denuncia: undefined });
    await rechaza(denunciarPerfil(), 'El perfil no existe');
});

test('repetida y tope diario', async () => {
    repoFalso.contarDelDia = async () => 20;
    await rechaza(denunciarPerfil(), 'Demasiadas denuncias en un día');
    repoFalso.contarDelDia = async () => 19;
    repoFalso.crear = async () => ({ repetida: true });
    await rechaza(denunciarPerfil(), 'Ya hiciste esta denuncia');
});

test('si el mail falla, la denuncia igual queda', async () => {
    enviarMail = async () => { throw new Error('sin mail'); };
    assert.equal((await denunciarPerfil()).id, 'D1');
});
