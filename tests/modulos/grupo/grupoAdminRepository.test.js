import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

console.error = () => {};
const { instalarPoolFalso } = await import('../../_ayudas/poolFalso.js');
const pool = instalarPoolFalso();

const { default: GrupoAdminRepository } = await import('../../../src/modulos/grupo/repositories/grupoAdminRepository.js');
const { MENSAJES_ERROR_DB } = await import('../../../src/compartido/errores/mensajesErrorDB.js');

const repo = new GrupoAdminRepository();
const hayLugares = (actuales, nuevos) => pool.responder(/AS nuevos/, { rows: [{ actuales, nuevos }] });
const escribio = () => pool.llamadas.some(l => /^\s*(INSERT|DELETE)/.test(l.sql));

beforeEach(() => pool.reiniciar());

describe('GrupoAdminRepository.agregarMiembros', () => {
    test('justo 50 en total: agrega', async () => {
        hayLugares(48, 2);
        assert.deepEqual(await repo.agregarMiembros('g1', ['p2', 'p3']), { lleno: false });
        const alta = pool.llamadas.find(l => /INSERT INTO chat_participantes/.test(l.sql));
        assert.deepEqual(alta.params, ['g1', ['p2', 'p3']]);
    });
    test('si pasa de 50 en total, no agrega a nadie ni levanta expulsiones', async () => {
        hayLugares(49, 2);
        assert.deepEqual(await repo.agregarMiembros('g1', ['p2', 'p3']), { lleno: true });
        assert.equal(escribio(), false);
    });
    test('un grupo que ya pasaba de 50 no suma gente nueva, pero repetir a quien ya está no falla', async () => {
        hayLugares(60, 0);
        assert.deepEqual(await repo.agregarMiembros('g1', ['p2']), { lleno: false });
        pool.reiniciar();
        hayLugares(60, 1);
        assert.deepEqual(await repo.agregarMiembros('g1', ['p2']), { lleno: true });
    });
    test('bloquea el grupo antes de contar, para que dos a la vez no se pasen', async () => {
        hayLugares(1, 1);
        await repo.agregarMiembros('g1', ['p2']);
        const sqls = pool.llamadas.map(l => l.sql);
        const iBloqueo = sqls.findIndex(s => /FROM chats WHERE id = \$1 FOR UPDATE/.test(s));
        assert.ok(iBloqueo > 0 && iBloqueo < sqls.findIndex(s => /AS nuevos/.test(s)));
    });
    test('traduce el error de BD', async () => {
        pool.responder(/AS nuevos/, Object.assign(new Error('boom'), { code: '08006' }));
        await assert.rejects(() => repo.agregarMiembros('g1', ['p2']), { message: MENSAJES_ERROR_DB.GESTIONAR_GRUPOS });
    });
});
