import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

console.error = () => {};
const { instalarPoolFalso } = await import('../_ayudas/poolFalso.js');
const pool = instalarPoolFalso();

const { default: CuentaRepository } = await import('../../src/repositories/cuentaRepository.js');
const { default: Cuenta } = await import('../../src/entities/Cuenta.js');
const { MENSAJES_ERROR_DB } = await import('../../src/helpers/manejoErrores/mensajesErrorDB.js');

const repo = new CuentaRepository();
const errorBD = (code = '08006') => Object.assign(new Error('boom'), { code });

beforeEach(() => pool.reiniciar());

describe('CuentaRepository.encontrarPorAuthId', () => {
    test('mapea la fila a la entidad Cuenta y consulta con $1', async () => {
        pool.responder(/FROM cuentas/, { rows: [{ id: 'c1', auth_id: 'u1' }] });
        const r = await repo.encontrarPorAuthId('u1');
        assert.ok(r instanceof Cuenta);
        assert.deepEqual({ ...r }, { id: 'c1', authId: 'u1' });
        assert.deepEqual(pool.llamadas[0].params, ['u1']);
        assert.match(pool.llamadas[0].sql, /WHERE auth_id = \$1/);
    });
    test('null si no hay cuenta', async () => {
        assert.equal(await repo.encontrarPorAuthId('u1'), null);
    });
    test('traduce el error de BD', async () => {
        pool.responder(/FROM cuentas/, errorBD('XX'));
        await assert.rejects(() => repo.encontrarPorAuthId('u1'), e => {
            assert.equal(e.message, MENSAJES_ERROR_DB.BUSCAR_CUENTA_AUTH);
            assert.equal(e.code, 'XX');
            return true;
        });
    });
});

describe('CuentaRepository.eliminarPorAuthId', () => {
    const posicion = (patron) => pool.llamadas.findIndex((l) => patron.test(l.sql));

    test('borra de auth.users con $1 y no devuelve nada', async () => {
        assert.equal(await repo.eliminarPorAuthId('u1'), undefined);
        const baja = pool.llamadas[posicion(/DELETE FROM auth\.users WHERE id = \$1/)];
        assert.deepEqual(baja.params, ['u1']);
        assert.equal(pool.llamadas.at(-1).sql, 'COMMIT');
        assert.equal(posicion(/chat_participantes|ranking/), -1, 'sin perfiles no hay nada que entregar');
    });

    test('antes de borrar releva administradores y retira cada perfil de sus rankings, en una transacción', async () => {
        pool.responder(/FROM perfiles p\s+JOIN cuentas/, { rows: [{ id: 'p1' }, { id: 'p2' }] });
        pool.responder(/UNION/, { rows: [{ chat_id: 'g1', perfil_id: 'p1' }, { chat_id: 'g1', perfil_id: 'p2' }] });
        pool.responder(/FROM grupo_rankings WHERE chat_id = \$1 FOR UPDATE/, { rows: [{ es_privado: false }] });
        await repo.eliminarPorAuthId('u1');

        const relevo = posicion(/UPDATE chat_participantes SET rol/);
        const baja = posicion(/DELETE FROM auth\.users/);
        assert.deepEqual(pool.llamadas[relevo].params[0], ['p1', 'p2']);
        const retiros = pool.llamadas.filter((l) => /DELETE FROM ranking_participantes/.test(l.sql));
        assert.deepEqual(retiros.map((l) => l.params), [['g1', 'p1'], ['g1', 'p2']]);
        assert.equal(pool.llamadas[0].sql, 'BEGIN');
        assert.ok(relevo < baja && posicion(/DELETE FROM ranking_participantes/) < baja);
    });
    test('traduce el error de BD', async () => {
        pool.responder(/DELETE FROM auth\.users/, errorBD());
        await assert.rejects(() => repo.eliminarPorAuthId('u1'), { message: MENSAJES_ERROR_DB.ELIMINAR_CUENTA });
    });
});
