import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

console.error = () => {};
const { instalarPoolFalso } = await import('../../_ayudas/poolFalso.js');
const pool = instalarPoolFalso();
let liberados = 0;
const conectarOriginal = pool.connect;
pool.connect = async () => { const c = await conectarOriginal(); c.release = () => { liberados++; }; return c; };

const { default: GrupoRepository } = await import('../../../src/modulos/grupo/repositories/grupoRepository.js');
const { MENSAJES_ERROR_DB } = await import('../../../src/compartido/errores/mensajesErrorDB.js');

const repo = new GrupoRepository();
const errorBD = (code = '08006', extra = {}) => Object.assign(new Error('boom'), { code, ...extra });
const verbos = () => pool.llamadas.map(l => l.sql.trim().split(/\s/)[0]);
const MSG = MENSAJES_ERROR_DB.GESTIONAR_GRUPOS;

beforeEach(() => { pool.reiniciar(); liberados = 0; });

describe('GrupoRepository.listarDePerfil', () => {
    test('devuelve las filas con $1 = perfil y sin filtro', async () => {
        const rows = [{ id: 'g1', nombre: 'G', total_miembros: 2 }];
        pool.responder(/FROM chat_participantes yo/, { rows });
        assert.deepEqual(await repo.listarDePerfil('p1'), rows);
        assert.deepEqual(pool.llamadas[0].params, ['p1', null]);
    });
    test('con texto manda el patrón como parámetro, con los comodines escapados', async () => {
        await repo.listarDePerfil('p1', '50%_a');
        assert.deepEqual(pool.llamadas[0].params, ['p1', '%50\\%\\_a%']);
        assert.doesNotMatch(pool.llamadas[0].sql, /50/);
    });
    test('el total de miembros ignora perfiles dados de baja', async () => {
        await repo.listarDePerfil('p1');
        assert.match(pool.llamadas[0].sql, /p\.activo = true/);
    });
    test('traduce el error de BD', async () => {
        pool.responder(/chat_participantes/, errorBD());
        await assert.rejects(() => repo.listarDePerfil('p1'), { message: MSG });
    });
});

describe('GrupoRepository.crear', () => {
    const chatCreado = () => pool.responder(/INSERT INTO chats/, { rows: [{ id: 'g1' }] });

    test('sin miembros: BEGIN, chat, admin, COMMIT; devuelve el id', async () => {
        chatCreado();
        assert.equal(await repo.crear('p1', 'Nom', 'Desc'), 'g1');
        assert.deepEqual(verbos(), ['BEGIN', 'INSERT', 'INSERT', 'COMMIT']);
        assert.deepEqual(pool.llamadas[1].params, ['Nom', 'Desc', 'p1']);
        assert.deepEqual(pool.llamadas[2].params, ['g1', 'p1']);
        assert.match(pool.llamadas[2].sql, /'admin'/);
        assert.equal(liberados, 1);
    });
    test('con miembros hace un INSERT extra con unnest y la lista como parámetro', async () => {
        chatCreado();
        await repo.crear('p1', 'Nom', 'Desc', ['p2', 'p3']);
        assert.deepEqual(verbos(), ['BEGIN', 'INSERT', 'INSERT', 'INSERT', 'COMMIT']);
        assert.match(pool.llamadas[3].sql, /unnest\(\$2::uuid\[\]\)/);
        assert.match(pool.llamadas[3].sql, /'miembro'/);
        assert.deepEqual(pool.llamadas[3].params, ['g1', ['p2', 'p3']]);
    });
    test('otro error: ROLLBACK, libera y lanza el error traducido', async () => {
        chatCreado();
        pool.responder(/INSERT INTO chat_participantes/, errorBD());
        await assert.rejects(() => repo.crear('p1', 'N', 'D'), { message: MSG });
        assert.equal(verbos().at(-1), 'ROLLBACK');
        assert.ok(!verbos().includes('COMMIT'));
        assert.equal(liberados, 1);
    });
});

describe('GrupoRepository.obtenerPorId', () => {
    test('devuelve la fila con ($1 grupo, $2 perfil)', async () => {
        const f = { id: 'g1', unido: true };
        pool.responder(/c\.es_grupo = true/, { rows: [f] });
        assert.deepEqual(await repo.obtenerPorId('g1', 'p1'), f);
        assert.deepEqual(pool.llamadas[0].params, ['g1', 'p1']);
    });
    test('"solo admins envían" solo vale si queda algún admin activo', async () => {
        await repo.obtenerPorId('g1', 'p1');
        assert.match(pool.llamadas[0].sql, /c\.solo_admins_envian AND EXISTS[\s\S]*p\.activo = true[\s\S]*cp\.rol = 'admin'[\s\S]*AS solo_admins_envian/);
    });
    test('null si no existe o no es grupo', async () => {
        assert.equal(await repo.obtenerPorId('g1', 'p1'), null);
    });
    test('traduce el error de BD', async () => {
        pool.responder(/FROM chats c/, errorBD());
        await assert.rejects(() => repo.obtenerPorId('g1', 'p1'), { message: MSG });
    });
});

describe('GrupoRepository.listarMiembros', () => {
    test('devuelve las filas, solo perfiles activos, con $1 = grupo y $2 = quien mira', async () => {
        const rows = [{ id: 'p1', nombre: 'A', username: 'a', rol: 'admin', bloqueado: false }];
        pool.responder(/FROM chat_participantes cp/, { rows });
        assert.deepEqual(await repo.listarMiembros('g1', 'yo'), rows);
        assert.deepEqual(pool.llamadas[0].params, ['g1', 'yo']);
        assert.match(pool.llamadas[0].sql, /p\.activo = true/);
    });
    test('traduce el error de BD', async () => {
        pool.responder(/chat_participantes/, errorBD());
        await assert.rejects(() => repo.listarMiembros('g1'), { message: MSG });
    });
});

describe('GrupoRepository.quitarMiembro', () => {
    test('bloquea el grupo sin frenar a quien solo lo referencia (FOR NO KEY UPDATE)', async () => {
        await repo.quitarMiembro('g1', 'p1');
        assert.match(pool.llamadas[1].sql, /FROM chats WHERE id = \$1 FOR NO KEY UPDATE/);
        assert.deepEqual(pool.llamadas[1].params, ['g1']);
    });
    test('quitar borra con ($1 grupo, $2 perfil) dentro de una transacción', async () => {
        assert.deepEqual(await repo.quitarMiembro('g1', 'p1'), { unicoAdmin: false });
        const borrado = pool.llamadas.find(l => /DELETE FROM chat_participantes/.test(l.sql));
        assert.deepEqual(borrado.params, ['g1', 'p1']);
        assert.equal(verbos()[0], 'BEGIN');
        assert.equal(verbos().at(-1), 'COMMIT');
        assert.equal(liberados, 1);
    });
    test('el único admin con otros integrantes: no borra nada y avisa', async () => {
        pool.responder(/AS es_unico_admin/, { rows: [{ es_unico_admin: true }] });
        assert.deepEqual(await repo.quitarMiembro('g1', 'p1'), { unicoAdmin: true });
        assert.ok(!pool.llamadas.some(l => /DELETE/.test(l.sql)));
        assert.equal(liberados, 1);
    });
    test('quitar también lo retira del ranking del grupo si hay uno', async () => {
        pool.responder(/FROM grupo_rankings WHERE chat_id = \$1 FOR UPDATE/, { rows: [{ es_privado: false }] });
        await repo.quitarMiembro('g1', 'p1');
        const sqls = pool.llamadas.map(l => l.sql);
        const iBorrado = sqls.findIndex(s => /DELETE FROM chat_participantes/.test(s));
        const iRanking = sqls.findIndex(s => /DELETE FROM ranking_participantes/.test(s));
        assert.ok(iBorrado >= 0 && iRanking > iBorrado);
        assert.deepEqual(pool.llamadas[iRanking].params, ['g1', 'p1']);
    });
    test('quitar sin ranking en el grupo no toca las tablas del ranking', async () => {
        await repo.quitarMiembro('g1', 'p1');
        assert.ok(!pool.llamadas.some(l => /ranking_participantes/.test(l.sql)));
    });
    test('traduce el error de BD', async () => {
        pool.responder(/chat_participantes/, errorBD());
        await assert.rejects(() => repo.quitarMiembro('g1', 'p1'), { message: MSG });
    });
});

describe('GrupoRepository.filtrarExpulsados', () => {
    test('devuelve los ids sacados, con ($1 grupo, $2 lista)', async () => {
        pool.responder(/FROM chat_expulsados/, { rows: [{ perfil_id: 'p2' }] });
        assert.deepEqual(await repo.filtrarExpulsados('g1', ['p2', 'p3']), ['p2']);
        assert.deepEqual(pool.llamadas[0].params, ['g1', ['p2', 'p3']]);
    });
});

describe('GrupoRepository.existeMensaje', () => {
    test('filtra por mensaje y por chat: params (mensajeId, grupoId)', async () => {
        pool.responder(/FROM mensajes WHERE id = \$1 AND chat_id = \$2/, { rows: [{ '?column?': 1 }] });
        assert.equal(await repo.existeMensaje('g1', 'm1'), true);
        assert.deepEqual(pool.llamadas[0].params, ['m1', 'g1']);
    });
    test('false si no existe', async () => {
        assert.equal(await repo.existeMensaje('g1', 'm1'), false);
    });
    test('traduce el error de BD', async () => {
        pool.responder(/FROM mensajes/, errorBD());
        await assert.rejects(() => repo.existeMensaje('g1', 'm1'), { message: MSG });
    });
});

describe('GrupoRepository mensajes', () => {
    test('listarMensajesRecientes usa ($1 grupo, $2 límite, $3 cursor, $4 lector) y orden descendente', async () => {
        const rows = [{ id: 'm2' }, { id: 'm1' }];
        pool.responder(/FROM mensajes m/, { rows });
        assert.deepEqual(await repo.listarMensajesRecientes('g1', 'yo', 20, 'm5'), rows);
        assert.deepEqual(pool.llamadas[0].params, ['g1', 20, 'm5', 'yo']);
        assert.match(pool.llamadas[0].sql, /ORDER BY m\.created_at DESC, m\.id DESC/);
    });
    test('listarMensajesRecientes sin cursor manda null', async () => {
        await repo.listarMensajesRecientes('g1', 'yo', 20);
        assert.deepEqual(pool.llamadas[0].params, ['g1', 20, null, 'yo']);
    });
    test('listarMensajesPosteriores usa ($1, $2, $3, $4), orden ascendente y una sola consulta', async () => {
        pool.responder(/FROM mensajes m/, { rows: [{ id: 'm6', hay_anteriores: true }] });
        assert.deepEqual(await repo.listarMensajesPosteriores('g1', 'yo', 10, 'm5'),
            { filas: [{ id: 'm6', hay_anteriores: true }], hayAnteriores: true });
        assert.equal(pool.llamadas.length, 1);
        assert.deepEqual(pool.llamadas[0].params, ['g1', 10, 'm5', 'yo']);
        assert.match(pool.llamadas[0].sql, /ORDER BY m\.created_at ASC, m\.id ASC/);
        assert.match(pool.llamadas[0].sql, /WHERE id = \$3 AND chat_id = \$1/);
    });
    test('listarMensajesPosteriores saltea bloqueados en los nuevos y al mirar si hay anteriores', async () => {
        await repo.listarMensajesPosteriores('g1', 'yo', 10, 'm5');
        const { sql } = pool.llamadas[0];
        assert.equal(sql.match(/lector\.id = \$4/g).length, 2);
        assert.match(sql, /otro\.id = a\.remitente_id[\s\S]*AS hay_anteriores[\s\S]*otro\.id = m\.remitente_id/);
    });
    test('listarMensajesPosteriores sin mensajes nuevos devuelve lista vacía', async () => {
        pool.responder(/FROM mensajes m/, { rows: [{ id: null, hay_anteriores: false }] });
        assert.deepEqual(await repo.listarMensajesPosteriores('g1', 'yo', 10, 'm5'), { filas: [], hayAnteriores: false });
    });
    test('listarMensajesPosteriores devuelve null si la referencia no es de este chat', async () => {
        assert.equal(await repo.listarMensajesPosteriores('g1', 'yo', 10, 'ajeno'), null);
    });
    test('crearMensaje toma turno en el chat, pone la hora al insertar y devuelve la fila creada', async () => {
        const f = { id: 'm1', tipo: 'texto', contenido: 'hola', created_at: 'x', remitente_id: 'p1' };
        pool.responder(/INSERT INTO mensajes/, { rows: [f] });
        assert.deepEqual(await repo.crearMensaje('g1', 'p1', 'hola'), f);
        assert.deepEqual(pool.llamadas[0].params, ['g1', 'p1', 'hola', 'texto']);
        assert.match(pool.llamadas[0].sql, /FOR NO KEY UPDATE[\s\S]*INSERT INTO mensajes[\s\S]*clock_timestamp\(\)/);
        assert.doesNotMatch(pool.llamadas[0].sql, /hola/);
    });
    test('los tres traducen el error de BD', async () => {
        pool.responder(/mensajes/, errorBD());
        await assert.rejects(() => repo.listarMensajesRecientes('g', 'yo', 1), { message: MSG });
        await assert.rejects(() => repo.listarMensajesPosteriores('g', 'yo', 1, 'm'), { message: MSG });
        await assert.rejects(() => repo.crearMensaje('g', 'p', 'c'), { message: MSG });
    });
});

describe('GrupoRepository.crear: si falla el ROLLBACK', () => {
    test('se propaga el error original traducido, no el del ROLLBACK', async () => {
        pool.responder(/INSERT INTO chats/, errorBD('08006'));
        pool.responder(/^ROLLBACK/, errorBD('57P01'));
        await assert.rejects(() => repo.crear('p1', 'n', 'd'), { message: MSG });
        assert.equal(liberados, 1);
    });
});
