import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

console.error = () => {};
const { instalarPoolFalso } = await import('../_ayudas/poolFalso.js');
const pool = instalarPoolFalso();

const { default: ModeracionRepository, DENUNCIA_REPETIDA } = await import('../../src/repositories/moderacionRepository.js');
const { MENSAJES_ERROR_DB } = await import('../../src/helpers/manejoErrores/mensajesErrorDB.js');

const repo = new ModeracionRepository();
const errorBD = (code = '08006') => Object.assign(new Error('boom'), { code });
const MSG = MENSAJES_ERROR_DB.GESTIONAR_MODERACION;

beforeEach(() => pool.reiniciar());

describe('ModeracionRepository', () => {
    test('obtenerMensaje filtra por mensaje y por chat: ($1 mensaje, $2 grupo)', async () => {
        pool.responder(/FROM mensajes m/, { rows: [{ id: 'm1' }] });
        assert.deepEqual(await repo.obtenerMensaje('g1', 'm1'), { id: 'm1' });
        assert.deepEqual(pool.llamadas[0].params, ['m1', 'g1']);
        pool.responder(/FROM mensajes m/, { rows: [] });
        assert.equal(await repo.obtenerMensaje('g1', 'm1'), null);
    });
    test('crearDenuncia inserta parametrizado y devuelve la fila', async () => {
        pool.responder(/INSERT INTO denuncias/, { rows: [{ id: 'd1', created_at: 'x' }] });
        const r = await repo.crearDenuncia({ denuncianteId: 'a', denunciadoId: 'b', grupoId: 'g', mensajeId: 'm', contenido: 'feo', motivo: 'spam', detalle: null });
        assert.deepEqual(r, { id: 'd1', created_at: 'x' });
        assert.deepEqual(pool.llamadas[0].params, ['a', 'b', 'g', 'm', 'feo', 'spam', null]);
        assert.doesNotMatch(pool.llamadas[0].sql, /feo/);
    });
    test('crearDenuncia repetida -> DENUNCIA_REPETIDA', async () => {
        pool.responder(/INSERT INTO denuncias/, errorBD('23505'));
        assert.equal(await repo.crearDenuncia({}), DENUNCIA_REPETIDA);
    });
    test('bloquear es idempotente y desbloquear borra con ($1, $2)', async () => {
        await repo.bloquear('a', 'b');
        assert.match(pool.llamadas[0].sql, /ON CONFLICT \(bloqueador_id, bloqueado_id\) DO NOTHING/);
        assert.deepEqual(pool.llamadas[0].params, ['a', 'b']);
        await repo.desbloquear('a', 'b');
        assert.match(pool.llamadas[1].sql, /DELETE FROM bloqueos/);
        assert.deepEqual(pool.llamadas[1].params, ['a', 'b']);
    });
    test('listarBloqueados solo perfiles activos', async () => {
        await repo.listarBloqueados('a');
        assert.match(pool.llamadas[0].sql, /p\.activo = true/);
        assert.deepEqual(pool.llamadas[0].params, ['a']);
    });
    test('todos traducen el error de BD', async () => {
        pool.responder(/./, errorBD());
        await assert.rejects(() => repo.obtenerMensaje('g', 'm'), { message: MSG });
        await assert.rejects(() => repo.crearDenuncia({}), { message: MSG });
        await assert.rejects(() => repo.bloquear('a', 'b'), { message: MSG });
        await assert.rejects(() => repo.desbloquear('a', 'b'), { message: MSG });
        await assert.rejects(() => repo.listarBloqueados('a'), { message: MSG });
    });
});
