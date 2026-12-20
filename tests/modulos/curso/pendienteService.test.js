import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const repo = {};
const perfil = {};
class PendienteRepositoryFalso {
    obtenerPendientes(...a) { return repo.obtenerPendientes(...a); }
    posponer(...a) { return repo.posponer(...a); }
}
const url = (p) => new URL(p, import.meta.url).href;
mock.module(url('../../../src/modulos/curso/repositories/pendienteRepository.js'), { defaultExport: PendienteRepositoryFalso });
mock.module(url('../../../src/modulos/perfil/services/perfilService.js'), {
    defaultExport: { validarAccesoPerfil: (...a) => perfil.validar(...a) },
});

const { pendienteService } = await import('../../../src/modulos/curso/services/pendienteService.js');

beforeEach(() => {
    perfil.validar = async () => ({});
    repo.obtenerPendientes = async () => [];
    repo.posponer = async () => true;
});

test('listar: avisa recién con 3 lecciones y completa el motivo que falte', async () => {
    repo.obtenerPendientes = async () => [
        { leccionId: 1, motivo: null, leccionesDesdeAviso: 2 },
        { leccionId: 2, motivo: 'noMeSalio', leccionesDesdeAviso: 3 },
    ];
    assert.deepEqual(await pendienteService.listar('a', 5), [
        { leccionId: 1, motivo: 'salteada', avisar: false },
        { leccionId: 2, motivo: 'noMeSalio', avisar: true },
    ]);
});

test('posponer: devuelve la lección; si no estaba pendiente lanza 404', async () => {
    assert.deepEqual(await pendienteService.posponer('a', 5, 11), { leccionId: 11 });
    repo.posponer = async () => false;
    await assert.rejects(() => pendienteService.posponer('a', 5, 11), { message: 'La lección no está pendiente.', status: 404 });
});

test('un perfil ajeno no llega al repositorio', async () => {
    perfil.validar = async () => { throw new Error('Acceso denegado al perfil'); };
    repo.obtenerPendientes = repo.posponer = async () => assert.fail('no debe consultar');
    await assert.rejects(() => pendienteService.listar('a', 5), { message: 'Acceso denegado al perfil' });
    await assert.rejects(() => pendienteService.posponer('a', 5, 11), { message: 'Acceso denegado al perfil' });
});
