import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

console.error = () => {};
const { instalarPoolFalso } = await import('../../_ayudas/poolFalso.js');
const pool = instalarPoolFalso();

const { default: CuentaRepository } = await import('../../../src/modulos/cuenta/repositories/cuentaRepository.js');
const { default: Cuenta } = await import('../../../src/modulos/cuenta/entidades/Cuenta.js');
const { MENSAJES_ERROR_DB } = await import('../../../src/compartido/errores/mensajesErrorDB.js');

const repo = new CuentaRepository();
const errorBD = (code = '08006') => Object.assign(new Error('boom'), { code });

beforeEach(() => pool.reiniciar());

describe('CuentaRepository.encontrarPorAuthId', () => {
    test('mapea la fila a la entidad Cuenta y consulta con $1', async () => {
        pool.responder(/FROM cuentas/, { rows: [{
            id: 'c1', auth_id: 'u1', nombre: 'Ana', apellido: 'P', telefono: '123', plan_premium: true, rol: 'admin',
        }] });
        const r = await repo.encontrarPorAuthId('u1');
        assert.ok(r instanceof Cuenta);
        assert.deepEqual({ ...r }, {
            id: 'c1', authId: 'u1', nombre: 'Ana', apellido: 'P', telefono: '123', planPremium: true, rol: 'admin',
        });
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
    test('un error con el texto "No hay usuarios asignados" se relanza tal cual', async () => {
        const original = new Error('No hay usuarios asignados');
        pool.responder(/FROM cuentas/, original);
        await assert.rejects(() => repo.encontrarPorAuthId('u1'), e => e === original);
    });
});

describe('CuentaRepository.eliminarPorAuthId', () => {
    const sqls = () => pool.llamadas.map(l => l.sql);
    const posicion = (patron) => sqls().findIndex(sql => patron.test(sql));
    const conParticipaciones = (filas) => pool.responder(/SELECT chat_id, perfil_id FROM chat_participantes/, { rows: filas });

    const conPerfiles = (...ids) => pool.responder(/SELECT p\.id FROM perfiles/, { rows: ids.map(id => ({ id })) });

    test('en una transacción: vacía los mensajes y después el usuario de auth', async () => {
        conPerfiles('p1', 'p2');
        assert.equal(await repo.eliminarPorAuthId('u1'), undefined);
        assert.equal(sqls()[0], 'BEGIN');
        assert.equal(sqls().at(-1), 'COMMIT');
        const mensajes = posicion(/UPDATE mensajes SET contenido = \$2, remitente_id = NULL/);
        const usuario = posicion(/DELETE FROM auth\.users WHERE id = \$1/);
        assert.ok(mensajes > 0 && mensajes < usuario);
        assert.deepEqual(pool.llamadas[mensajes].params, [['p1', 'p2'], '']);
        assert.deepEqual(pool.llamadas[usuario].params, ['u1']);
    });
    test('incluye los perfiles dados de baja', async () => {
        await repo.eliminarPorAuthId('u1');
        assert.doesNotMatch(sqls()[posicion(/SELECT p\.id FROM perfiles/)], /activo/);
    });
    test('retira a cada perfil del ranking de sus grupos antes de borrar el usuario', async () => {
        conParticipaciones([{ chat_id: 'g1', perfil_id: 'p1' }, { chat_id: 'g2', perfil_id: 'p2' }]);
        pool.responder(/FROM grupo_rankings WHERE chat_id = \$1 FOR UPDATE/, { rows: [{ es_privado: false }] });
        await repo.eliminarPorAuthId('u1');
        const retiros = pool.llamadas.filter(l => /DELETE FROM ranking_participantes/.test(l.sql));
        assert.deepEqual(retiros.map(l => l.params), [['g1', 'p1'], ['g2', 'p2']]);
        assert.ok(posicion(/DELETE FROM grupo_rankings/) < posicion(/DELETE FROM auth\.users/));
    });
    test('antes de borrar, bloquea sus grupos y les deja otro admin', async () => {
        conPerfiles('p1', 'p2');
        await repo.eliminarPorAuthId('u1');
        const bloqueo = posicion(/FROM chats[\s\S]*FOR NO KEY UPDATE/);
        const herencia = posicion(/UPDATE chat_participantes cp\s+SET rol = 'admin'/);
        assert.ok(bloqueo > 0 && bloqueo < herencia && herencia < posicion(/DELETE FROM auth\.users/));
        assert.deepEqual(pool.llamadas[herencia].params, [['p1', 'p2']]);
    });
    test('no borra los grupos, aunque queden vacíos', async () => {
        conParticipaciones([{ chat_id: 'g1', perfil_id: 'p1' }]);
        await repo.eliminarPorAuthId('u1');
        assert.equal(posicion(/DELETE FROM chats/), -1);
    });
    test('si falla un paso previo, deshace todo y no borra el usuario', async () => {
        pool.responder(/UPDATE mensajes/, errorBD());
        await assert.rejects(() => repo.eliminarPorAuthId('u1'), { message: MENSAJES_ERROR_DB.ELIMINAR_CUENTA });
        assert.equal(sqls().at(-1), 'ROLLBACK');
        assert.equal(posicion(/DELETE FROM auth\.users/), -1);
    });
    test('traduce el error de BD', async () => {
        pool.responder(/DELETE FROM auth\.users/, errorBD());
        await assert.rejects(() => repo.eliminarPorAuthId('u1'), { message: MENSAJES_ERROR_DB.ELIMINAR_CUENTA });
        assert.equal(sqls().at(-1), 'ROLLBACK');
    });
});
