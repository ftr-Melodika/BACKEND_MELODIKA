import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

console.error = () => {};
const { instalarPoolFalso } = await import('../../_ayudas/poolFalso.js');
const pool = instalarPoolFalso();

const { default: GrupoAdminRepository } = await import('../../../src/modulos/grupo/repositories/grupoAdminRepository.js');
const { MENSAJES_ERROR_DB } = await import('../../../src/compartido/errores/mensajesErrorDB.js');

const repo = new GrupoAdminRepository();
const quienAgrega = (rol, todosAgregan = false) => pool.responder(/c\.todos_agregan/, { rows: [{ rol, todos_agregan: todosAgregan }] });
const hayLugares = (actuales, nuevos) => pool.responder(/AS nuevos/, { rows: [{ actuales, nuevos }] });
const escribio = () => pool.llamadas.some(l => /^\s*(INSERT|UPDATE|DELETE)/.test(l.sql));
const verbos = () => pool.llamadas.map(l => l.sql.trim().split(/\s/)[0]);
const sigueSiendoAdmin = () => pool.responder(/AND rol = 'admin'/, { rows: [{}] });
const errorBD = () => Object.assign(new Error('boom'), { code: '08006' });
const agregar = (ids) => repo.agregarMiembros('g1', 'a1', ids);

// Por defecto, quien agrega es admin
beforeEach(() => { pool.reiniciar(); quienAgrega('admin'); });

describe('GrupoAdminRepository.agregarMiembros', () => {
    test('justo 50 en total: agrega', async () => {
        hayLugares(48, 2);
        assert.deepEqual(await agregar(['p2', 'p3']), { lleno: false });
        const alta = pool.llamadas.find(l => /INSERT INTO chat_participantes/.test(l.sql));
        assert.deepEqual(alta.params, ['g1', ['p2', 'p3']]);
    });
    test('si pasa de 50 en total, no agrega a nadie ni levanta expulsiones', async () => {
        hayLugares(49, 2);
        assert.deepEqual(await agregar(['p2', 'p3']), { lleno: true });
        assert.equal(escribio(), false);
    });
    test('un grupo que ya pasaba de 50 no suma gente nueva, pero repetir a quien ya está no falla', async () => {
        hayLugares(60, 0);
        assert.deepEqual(await agregar(['p2']), { lleno: false });
        pool.reiniciar();
        quienAgrega('admin');
        hayLugares(60, 1);
        assert.deepEqual(await agregar(['p2']), { lleno: true });
    });
    test('bloquea el grupo antes de contar, para que dos a la vez no se pasen', async () => {
        hayLugares(1, 1);
        await agregar(['p2']);
        assert.deepEqual(verbos(), ['BEGIN', 'SELECT', 'SELECT', 'SELECT', 'DELETE', 'INSERT', 'COMMIT']);
        assert.match(pool.llamadas[1].sql, /FROM chats WHERE id = \$1 FOR NO KEY UPDATE/);
        const conteo = pool.llamadas.find(l => /AS nuevos/.test(l.sql));
        assert.match(conteo.sql, /p\.activo = true/);
    });
    test('traduce el error de BD', async () => {
        pool.responder(/AS nuevos/, Object.assign(new Error('boom'), { code: '08006' }));
        await assert.rejects(() => agregar(['p2']), { message: MENSAJES_ERROR_DB.GESTIONAR_GRUPOS });
    });
});

describe('GrupoAdminRepository.agregarMiembros: se vuelve a revisar con el grupo bloqueado', () => {
    const expulsado = () => pool.responder(/FROM chat_expulsados WHERE/, { rows: [{ perfil_id: 'p2' }] });
    const rechaza = async (esperado) => {
        assert.deepEqual(await agregar(['p2']), esperado);
        assert.equal(escribio(), false);
        assert.match(pool.llamadas[1].sql, /FOR NO KEY UPDATE/);
    };

    test('quien agrega ya no está en el grupo', async () => {
        pool.responder(/c\.todos_agregan/, { rows: [] });
        await rechaza({ noEsMiembro: true });
    });
    test('quien agrega ya no es admin y el grupo no deja agregar a todos', async () => {
        quienAgrega('miembro', false);
        await rechaza({ sinPermiso: true });
    });
    test('un miembro común no vuelve a meter a quien acaban de expulsar', async () => {
        quienAgrega('miembro', true);
        expulsado();
        await rechaza({ hayExpulsados: true });
    });
    test('un miembro común agrega si el grupo lo permite y nadie de la lista fue expulsado', async () => {
        quienAgrega('miembro', true);
        hayLugares(2, 1);
        assert.deepEqual(await agregar(['p2']), { lleno: false });
    });
    test('un admin puede volver a agregar a alguien expulsado', async () => {
        expulsado();
        hayLugares(2, 1);
        assert.deepEqual(await agregar(['p2']), { lleno: false });
    });
});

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
        await assert.rejects(() => repo.quitarAdmin('g1', 'a1', 'p2'), { message: MENSAJES_ERROR_DB.GESTIONAR_GRUPOS });
        await assert.rejects(() => repo.expulsar('g1', 'a1', 'p2'), { message: MENSAJES_ERROR_DB.GESTIONAR_GRUPOS });
    });
});
