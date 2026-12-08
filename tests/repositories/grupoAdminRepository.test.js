import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

console.error = () => {};
const { instalarPoolFalso } = await import('../_ayudas/poolFalso.js');
const pool = instalarPoolFalso();

const { default: GrupoAdminRepository } = await import('../../src/repositories/grupoAdminRepository.js');
const { MENSAJES_ERROR_DB } = await import('../../src/helpers/manejoErrores/mensajesErrorDB.js');

const repo = new GrupoAdminRepository();
const errorBD = () => Object.assign(new Error('boom'), { code: '08006' });
const verbos = () => pool.llamadas.map(l => l.sql.trim().split(/\s/)[0]);
const escribio = () => pool.llamadas.some(l => /^\s*(INSERT|UPDATE|DELETE)/.test(l.sql));
const MSG = MENSAJES_ERROR_DB.GESTIONAR_GRUPOS;

const sigueSiendoAdmin = () => pool.responder(/AND rol = 'admin'/, { rows: [{}] });
const cupo = (total, yaEstan) => pool.responder(/AS ya_estan/, { rows: [{ total, ya_estan: yaEstan }] });

beforeEach(() => pool.reiniciar());

describe('GrupoAdminRepository: quitar admin y expulsar', () => {
    test('quitarAdmin: bloquea el grupo, revisa que siga siendo admin y recién ahí cambia el rol', async () => {
        sigueSiendoAdmin();
        assert.equal(await repo.quitarAdmin('g1', 'a1', 'p2'), true);
        assert.deepEqual(verbos(), ['BEGIN', 'SELECT', 'SELECT', 'UPDATE', 'COMMIT']);
        assert.match(pool.llamadas[1].sql, /FOR NO KEY UPDATE/);
        assert.deepEqual(pool.llamadas[2].params, ['g1', 'a1']);
        assert.deepEqual(pool.llamadas[3].params, ['g1', 'p2', 'miembro']);
    });
    test('si quien pide ya no es admin, no toca nada y devuelve false', async () => {
        assert.equal(await repo.quitarAdmin('g1', 'a1', 'p2'), false);
        assert.equal(await repo.expulsar('g1', 'a1', 'p2'), false);
        assert.ok(!escribio());
    });
    test('expulsar: saca del grupo y anota la expulsión dentro de la transacción', async () => {
        sigueSiendoAdmin();
        assert.equal(await repo.expulsar('g1', 'a1', 'p2'), true);
        const borrado = pool.llamadas.find(l => /DELETE FROM chat_participantes/.test(l.sql));
        assert.deepEqual(borrado.params, ['g1', 'p2']);
        assert.ok(pool.llamadas.some(l => /INSERT INTO chat_expulsados/.test(l.sql)));
        assert.equal(verbos().at(-1), 'COMMIT');
    });
    test('traducen el error de BD', async () => {
        pool.responder(/FOR NO KEY UPDATE/, errorBD());
        await assert.rejects(() => repo.quitarAdmin('g1', 'a1', 'p2'), { message: MSG });
        await assert.rejects(() => repo.expulsar('g1', 'a1', 'p2'), { message: MSG });
    });
});

describe('GrupoAdminRepository.agregarMiembros: tope de integrantes', () => {
    test('con lugar: cuenta con el grupo bloqueado y después inserta', async () => {
        cupo(48, 0);
        assert.deepEqual(await repo.agregarMiembros('g1', ['p2', 'p3'], 50), { lleno: false });
        assert.deepEqual(verbos(), ['BEGIN', 'SELECT', 'SELECT', 'DELETE', 'INSERT', 'COMMIT']);
        assert.match(pool.llamadas[1].sql, /FOR NO KEY UPDATE/);
        assert.match(pool.llamadas[2].sql, /p\.activo = true/);
    });
    test('si los nuevos no entran, no escribe nada', async () => {
        cupo(49, 0);
        assert.deepEqual(await repo.agregarMiembros('g1', ['p2', 'p3'], 50), { lleno: true });
        assert.ok(!escribio());
    });
    test('quien ya está no cuenta dos veces', async () => {
        cupo(49, 1);
        assert.deepEqual(await repo.agregarMiembros('g1', ['p2', 'p3'], 50), { lleno: false });
    });
    test('repetir a quienes ya están no falla aunque el grupo ya pase el tope', async () => {
        cupo(60, 2);
        assert.deepEqual(await repo.agregarMiembros('g1', ['p2', 'p3'], 50), { lleno: false });
    });
});
