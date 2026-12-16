import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

console.error = () => {};
const { instalarPoolFalso } = await import('../../_ayudas/poolFalso.js');
const pool = instalarPoolFalso();

const { default: SolicitudEliminacionRepository } = await import('../../../src/modulos/cuenta/repositories/solicitudEliminacionRepository.js');
const { MENSAJES_ERROR_DB } = await import('../../../src/compartido/errores/mensajesErrorDB.js');

const repo = new SolicitudEliminacionRepository();
const errorBD = () => Object.assign(new Error('boom'), { code: '08006' });

beforeEach(() => pool.reiniciar());

describe('SolicitudEliminacionRepository.registrar', () => {
    test('anota el hash con su vencimiento y borra los vencidos en la misma consulta', async () => {
        await repo.registrar('HASH', 70);
        assert.equal(pool.llamadas.length, 1);
        const { sql, params } = pool.llamadas[0];
        assert.match(sql, /DELETE FROM solicitudes_eliminacion WHERE vence_en <= now\(\)/);
        assert.match(sql, /INSERT INTO solicitudes_eliminacion \(email_hash, vence_en\)/);
        assert.deepEqual(params, ['HASH', 70]);
    });
    test('traduce el error de BD', async () => {
        pool.responder(/INSERT INTO solicitudes_eliminacion/, errorBD());
        await assert.rejects(() => repo.registrar('HASH', 70), { message: MENSAJES_ERROR_DB.SOLICITUD_ELIMINACION });
    });
});

describe('SolicitudEliminacionRepository.consumirVigente', () => {
    test('borra solo las vigentes de ese hash y avisa si había alguna', async () => {
        pool.responder(/DELETE FROM solicitudes_eliminacion/, { rows: [{ id: 1 }] });
        assert.equal(await repo.consumirVigente('HASH'), true);
        assert.match(pool.llamadas[0].sql, /WHERE email_hash = \$1 AND vence_en > now\(\)/);
        assert.deepEqual(pool.llamadas[0].params, ['HASH']);
    });
    test('false si no hay pedido vigente', async () => {
        assert.equal(await repo.consumirVigente('HASH'), false);
    });
    test('traduce el error de BD', async () => {
        pool.responder(/DELETE FROM solicitudes_eliminacion/, errorBD());
        await assert.rejects(() => repo.consumirVigente('HASH'), { message: MENSAJES_ERROR_DB.SOLICITUD_ELIMINACION });
    });
});
