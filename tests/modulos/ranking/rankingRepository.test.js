import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

console.error = () => {};
const { instalarPoolFalso } = await import('../../_ayudas/poolFalso.js');
const pool = instalarPoolFalso();
let liberados = 0;
const conectarOriginal = pool.connect;
pool.connect = async () => { const c = await conectarOriginal(); c.release = () => { liberados++; }; return c; };

const { default: RankingRepository } = await import('../../../src/modulos/ranking/repositories/rankingRepository.js');
const { MENSAJES_ERROR_DB } = await import('../../../src/compartido/errores/mensajesErrorDB.js');

const repo = new RankingRepository();
const errorBD = (code = '08006') => Object.assign(new Error('boom'), { code });
const verbos = () => pool.llamadas.map(l => l.sql.trim().split(/\s/)[0]);
const MSG = MENSAJES_ERROR_DB.GESTIONAR_RANKING_GRUPO;

beforeEach(() => { pool.reiniciar(); liberados = 0; });

describe('RankingRepository.listarDePerfil', () => {
    test('devuelve las filas y pasa el perfil como $1', async () => {
        const rows = [{ grupo_id: 'g1', grupo_nombre: 'G', total_participantes: 3, mi_posicion: 2 }];
        pool.responder(/WITH posiciones/, { rows });
        assert.deepEqual(await repo.listarDePerfil('p1'), rows);
        assert.deepEqual(pool.llamadas[0].params, ['p1']);
    });
    test('solo numera los rankings donde participa el perfil (filtro dentro del CTE)', async () => {
        await repo.listarDePerfil('p1');
        assert.match(pool.llamadas[0].sql,
            /rp\.chat_id IN \(SELECT chat_id FROM ranking_participantes WHERE perfil_id = \$1\)\s*\)\s*SELECT c\.id/);
    });
    test('el SQL solo cuenta perfiles activos y desempata por xp, racha y antigüedad', async () => {
        await repo.listarDePerfil('p1');
        assert.match(pool.llamadas[0].sql, /p\.activo = true/);
        assert.match(pool.llamadas[0].sql, /ORDER BY COALESCE\(p\.xp, 0\) DESC,\s*\(CASE WHEN[\s\S]*THEN 0 ELSE COALESCE\(p\.racha, 0\) END\) DESC, p\.created_at ASC/);
    });
    test('sin filas devuelve []', async () => {
        assert.deepEqual(await repo.listarDePerfil('p1'), []);
    });
    test('traduce el error de BD', async () => {
        pool.responder(/WITH posiciones/, errorBD());
        await assert.rejects(() => repo.listarDePerfil('p1'), { message: MSG });
    });
});

describe('RankingRepository.obtener', () => {
    test('devuelve la fila con $1 = grupo y $2 = perfil', async () => {
        const fila = { nombre: 'Liga', es_privado: false, creador_id: 'p1', solicitud_pendiente: false };
        pool.responder(/FROM grupo_rankings/, { rows: [fila] });
        assert.deepEqual(await repo.obtener('g1', 'p1'), fila);
        assert.deepEqual(pool.llamadas[0].params, ['g1', 'p1']);
        assert.match(pool.llamadas[0].sql, /COALESCE\(gr\.nombre, c\.nombre\)/);
    });
    test('null si el grupo no tiene ranking', async () => {
        assert.equal(await repo.obtener('g1', 'p1'), null);
    });
    test('traduce el error de BD', async () => {
        pool.responder(/grupo_rankings/, errorBD());
        await assert.rejects(() => repo.obtener('g1', 'p1'), { message: MSG });
    });
});

describe('RankingRepository.listarParticipantes', () => {
    test('devuelve las filas ordenadas por posición con $1 = grupo', async () => {
        const rows = [{ id: 'p1', username: 'a', avatar_url: null, xp: 10, racha: 1, posicion: 1 }];
        pool.responder(/WITH posiciones/, { rows });
        assert.deepEqual(await repo.listarParticipantes('g1'), rows);
        assert.deepEqual(pool.llamadas[0].params, ['g1']);
        assert.match(pool.llamadas[0].sql, /ORDER BY posicion ASC/);
    });
    test('traduce el error de BD', async () => {
        pool.responder(/WITH posiciones/, errorBD());
        await assert.rejects(() => repo.listarParticipantes('g1'), { message: MSG });
    });
});

describe('RankingRepository.crearConInvitacion', () => {
    test('crea ranking, suma al creador y deja el mensaje; COMMIT y libera', async () => {
        pool.responder(/INSERT INTO grupo_rankings/, { rows: [{ chat_id: 'g1' }] });
        assert.equal(await repo.crearConInvitacion('g1', 'p1'), true);
        assert.deepEqual(verbos(), ['BEGIN', 'SELECT', 'INSERT', 'INSERT', 'WITH', 'COMMIT']);
        assert.match(pool.llamadas[1].sql, /FOR NO KEY UPDATE/);
        assert.deepEqual(pool.llamadas[2].params, ['g1', 'p1']);
        assert.deepEqual(pool.llamadas[3].params, ['g1', 'p1']);
        assert.match(pool.llamadas[4].sql, /clock_timestamp\(\)/);
        assert.deepEqual(pool.llamadas[4].params, ['g1', 'p1', 'Invitó al grupo a un ranking', 'invitacion_ranking']);
        assert.equal(liberados, 1);
    });
    test('si el grupo ya tenía ranking: COMMIT sin escrituras, false y no inserta nada más', async () => {
        assert.equal(await repo.crearConInvitacion('g1', 'p1'), false);
        assert.deepEqual(verbos(), ['BEGIN', 'SELECT', 'INSERT', 'COMMIT']);
        assert.equal(liberados, 1);
    });
    test('error en un paso intermedio: ROLLBACK, libera y lanza el error traducido', async () => {
        pool.responder(/INSERT INTO grupo_rankings/, { rows: [{ chat_id: 'g1' }] });
        pool.responder(/INSERT INTO mensajes/, errorBD());
        await assert.rejects(() => repo.crearConInvitacion('g1', 'p1'), { message: MSG });
        assert.equal(verbos().at(-1), 'ROLLBACK');
        assert.ok(!verbos().includes('COMMIT'));
        assert.equal(liberados, 1);
    });
});

describe('RankingRepository.entrarOSolicitar', () => {
    test('sin ranking: devuelve false y no escribe nada', async () => {
        assert.equal(await repo.entrarOSolicitar('g1', 'p1'), false);
        assert.deepEqual(verbos(), ['BEGIN', 'SELECT', 'COMMIT']);
        assert.match(pool.llamadas[1].sql, /FOR UPDATE/);
        assert.deepEqual(pool.llamadas[1].params, ['g1']);
        assert.equal(liberados, 1);
    });
    test('ranking público: entra directo con ON CONFLICT DO NOTHING y ($1 grupo, $2 perfil)', async () => {
        pool.responder(/FOR UPDATE/, { rows: [{ es_privado: false }] });
        assert.equal(await repo.entrarOSolicitar('g1', 'p1'), true);
        assert.deepEqual(verbos(), ['BEGIN', 'SELECT', 'INSERT', 'COMMIT']);
        assert.match(pool.llamadas[2].sql, /INSERT INTO ranking_participantes/);
        assert.match(pool.llamadas[2].sql, /ON CONFLICT \(chat_id, perfil_id\) DO NOTHING/);
        assert.deepEqual(pool.llamadas[2].params, ['g1', 'p1']);
    });
    test('ranking privado: deja una solicitud (si no participa ya) en vez de entrar', async () => {
        pool.responder(/FOR UPDATE/, { rows: [{ es_privado: true }] });
        assert.equal(await repo.entrarOSolicitar('g1', 'p1'), true);
        assert.match(pool.llamadas[2].sql, /INSERT INTO ranking_solicitudes/);
        assert.match(pool.llamadas[2].sql, /WHERE NOT EXISTS/);
        assert.match(pool.llamadas[2].sql, /ON CONFLICT \(chat_id, perfil_id\) DO NOTHING/);
        assert.deepEqual(pool.llamadas[2].params, ['g1', 'p1']);
        assert.ok(!pool.llamadas.some(l => /INSERT INTO ranking_participantes/.test(l.sql)));
    });
    test('error: ROLLBACK, libera y lanza el error traducido', async () => {
        pool.responder(/FOR UPDATE/, errorBD());
        await assert.rejects(() => repo.entrarOSolicitar('g1', 'p1'), { message: MSG });
        assert.equal(verbos().at(-1), 'ROLLBACK');
        assert.equal(liberados, 1);
    });
});

describe('RankingRepository.actualizar', () => {
    const admitio = () => pool.llamadas.some(l => /INSERT INTO ranking_participantes/.test(l.sql));

    test('cambiar solo el nombre no admite pendientes', async () => {
        await repo.actualizar('g1', { nombre: 'Liga' });
        assert.deepEqual(verbos(), ['BEGIN', 'UPDATE', 'COMMIT']);
    });
    test('pasar a privado tampoco', async () => {
        await repo.actualizar('g1', { esPrivado: true });
        assert.ok(!admitio());
    });
    test('pasar a público admite las solicitudes pendientes y las borra', async () => {
        await repo.actualizar('g1', { esPrivado: false });
        assert.ok(admitio());
        assert.ok(pool.llamadas.some(l => /DELETE FROM ranking_solicitudes/.test(l.sql)));
    });
});

describe('RankingRepository.quitarParticipante', () => {
    test('borra con ($1 grupo, $2 perfil) y devuelve true si había fila', async () => {
        pool.responder(/DELETE FROM ranking_participantes/, { rows: [], rowCount: 1 });
        assert.equal(await repo.quitarParticipante('g1', 'p1'), true);
        assert.match(pool.llamadas[0].sql, /DELETE FROM ranking_participantes/);
        assert.deepEqual(pool.llamadas[0].params, ['g1', 'p1']);
    });
    test('devuelve false si no participaba', async () => {
        assert.equal(await repo.quitarParticipante('g1', 'p1'), false);
    });
    test('traduce el error de BD', async () => {
        pool.responder(/ranking_participantes/, errorBD());
        await assert.rejects(() => repo.quitarParticipante('g1', 'p1'), { message: MSG });
    });
});

describe('RankingRepository.salir', () => {
    test('sin ranking: solo bloquea y confirma', async () => {
        assert.equal(await repo.salir('g1', 'p1'), undefined);
        assert.deepEqual(verbos(), ['BEGIN', 'SELECT', 'COMMIT']);
    });
    test('con ranking: quita solicitud y participación, traspasa o borra el ranking, todo en una transacción', async () => {
        pool.responder(/FOR UPDATE/, { rows: [{ es_privado: false }] });
        await repo.salir('g1', 'p1');
        assert.deepEqual(verbos(), ['BEGIN', 'SELECT', 'DELETE', 'DELETE', 'WITH', 'DELETE', 'COMMIT']);
        assert.match(pool.llamadas[2].sql, /DELETE FROM ranking_solicitudes/);
        assert.deepEqual(pool.llamadas[2].params, ['g1', 'p1']);
        assert.match(pool.llamadas[3].sql, /DELETE FROM ranking_participantes/);
        assert.deepEqual(pool.llamadas[3].params, ['g1', 'p1']);
        assert.match(pool.llamadas[4].sql, /UPDATE grupo_rankings/);
        assert.match(pool.llamadas[5].sql, /DELETE FROM grupo_rankings/);
        assert.equal(liberados, 1);
    });
    test('error: ROLLBACK y error traducido', async () => {
        pool.responder(/FOR UPDATE/, errorBD());
        await assert.rejects(() => repo.salir('g1', 'p1'), { message: MSG });
        assert.equal(verbos().at(-1), 'ROLLBACK');
    });
});

describe('RankingRepository.crearConInvitacion: si falla el ROLLBACK', () => {
    test('se propaga el error original traducido, no el del ROLLBACK', async () => {
        pool.responder(/INSERT INTO grupo_rankings/, errorBD('08006'));
        pool.responder(/^ROLLBACK/, errorBD('57P01'));
        await assert.rejects(() => repo.crearConInvitacion('g1', 'p1'), { message: MSG });
        assert.equal(liberados, 1);
    });
});
