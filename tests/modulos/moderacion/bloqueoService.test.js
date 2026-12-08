import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const url = (ruta) => new URL(`../../../src/${ruta}`, import.meta.url).href;

const repoFalso = {};
const perfilServiceFalso = {};
mock.module(url('modulos/moderacion/repositories/bloqueoRepository.js'), { defaultExport: class { constructor() { return repoFalso; } } });
mock.module(url('modulos/perfil/services/perfilService.js'), { defaultExport: perfilServiceFalso });

const { default: servicio } = await import(url('modulos/moderacion/services/bloqueoService.js'));

let llamadas;
beforeEach(() => {
    llamadas = [];
    perfilServiceFalso.validarAccesoPerfil = async () => ({ cuenta: { id: 'C1' } });
    perfilServiceFalso.obtenerPorId = async (id) => ({ id, cuentaId: 'C2', activo: true });
    for (const accion of ['bloquear', 'desbloquear']) {
        repoFalso[accion] = async (...a) => { llamadas.push([accion, ...a]); };
    }
});

test('bloquear guarda cuenta contra cuenta y qué perfil se eligió', async () => {
    assert.deepEqual(await servicio.bloquear('auth', 'P1', 'P2'), { perfilId: 'P2', bloqueado: true });
    assert.deepEqual(llamadas, [['bloquear', 'C1', 'C2', 'P2']]);
});

test('no se bloquea a la propia cuenta ni a quien no existe', async () => {
    perfilServiceFalso.obtenerPorId = async (id) => ({ id, cuentaId: 'C1', activo: true });
    await assert.rejects(servicio.bloquear('auth', 'P1', 'P9'), { message: 'No podés bloquearte a vos mismo' });
    perfilServiceFalso.obtenerPorId = async () => null;
    await assert.rejects(servicio.bloquear('auth', 'P1', 'P9'), { message: 'El perfil no existe' });
    assert.deepEqual(llamadas, []);
});

test('desbloquear no exige que el perfil todavía exista', async () => {
    perfilServiceFalso.obtenerPorId = async () => null;
    assert.deepEqual(await servicio.desbloquear('auth', 'P1', 'P2'), { perfilId: 'P2', bloqueado: false });
    assert.deepEqual(llamadas, [['desbloquear', 'C1', 'P2']]);
});

test('listar es por cuenta; obtenerEntre traduce los nombres', async () => {
    repoFalso.listar = async (cuentaId) => [{ id: 'P2', nombre: null, username: null, created_at: cuentaId }];
    assert.deepEqual(await servicio.listarBloqueados('auth', 'P1'), [{ id: 'P2', nombre: null, username: null, bloqueadoEn: 'C1' }]);
    repoFalso.obtenerEntre = async () => ({ lo_bloquee: true, me_bloqueo: false });
    assert.deepEqual(await servicio.obtenerEntre('P1', 'P2'), { loBloquee: true, meBloqueo: false });
});
