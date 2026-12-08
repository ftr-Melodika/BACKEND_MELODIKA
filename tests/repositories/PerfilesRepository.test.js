import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

console.error = () => {}; // manejarErrorDB imprime el error real; acá lo silenciamos
const { instalarPoolFalso } = await import('../_ayudas/poolFalso.js');
const pool = instalarPoolFalso();
let liberados = 0;
const conectarOriginal = pool.connect;
pool.connect = async () => { const c = await conectarOriginal(); c.release = () => { liberados++; }; return c; };

const { default: PerfilRepository, DIAS_MAXIMOS_SIN_PRACTICAR, SQL_RACHA_VIGENTE } = await import('../../src/repositories/PerfilesRepository.js');
const { default: Perfil } = await import('../../src/entities/Perfiles.js');
const { MENSAJES_ERROR_DB } = await import('../../src/helpers/manejoErrores/mensajesErrorDB.js');

const repo = new PerfilRepository();
const errorBD = (code = '08006') => Object.assign(new Error('boom'), { code });
const sqls = () => pool.llamadas.map(l => l.sql.trim());
const verbos = () => sqls().map(s => s.split(/\s/)[0]);

const fila = (extra = {}) => ({
    id: 'p1', cuenta_id: 'c1', nombre: 'Ana', username: 'ana', avatar_url: 'a.png', pais: 'AR',
    fecha_nacimiento: '2000-01-01', genero: 'F', xp: 10, racha: 3, instrumento_actual_id: 'i1',
    activo: true, es_publico: true, es_zurdo: true, ...extra,
});

beforeEach(() => { pool.reiniciar(); liberados = 0; });

describe('Racha vigente (se calcula al leer, sin escribir en la tabla)', () => {
    test('SQL_RACHA_VIGENTE da 0 si pasaron más días de los permitidos y usa la zona horaria argentina', () => {
        assert.match(SQL_RACHA_VIGENTE, new RegExp(`> ${DIAS_MAXIMOS_SIN_PRACTICAR}`));
        assert.match(SQL_RACHA_VIGENTE, /THEN 0 ELSE COALESCE\(p\.racha, 0\)/);
        assert.match(SQL_RACHA_VIGENTE, /America\/Argentina\/Buenos_Aires/);
    });
    test('el repositorio ya no tiene el UPDATE que reinicia rachas', () => {
        assert.equal(repo.reiniciarRachasVencidas, undefined);
    });
});

describe('PerfilRepository.obtenerPorCuentaId', () => {
    test('mapea filas a entidades Perfil y pide la racha vigente sin escribir', async () => {
        pool.responder(/FROM perfiles p WHERE p\.cuenta_id/, { rows: [fila(), fila({ id: 'p2', es_publico: null, es_zurdo: null })] });
        const r = await repo.obtenerPorCuentaId('c1');
        assert.equal(r.length, 2);
        assert.ok(r[0] instanceof Perfil);
        assert.equal(r[0].cuentaId, 'c1');
        assert.equal(r[0].avatarUrl, 'a.png');
        assert.equal(r[0].instrumentoActualId, 'i1');
        assert.equal(r[0].esPublico, true);
        assert.equal(r[1].esPublico, false);
        assert.equal(r[1].esZurdo, false);
        assert.equal(pool.llamadas.length, 1);
        assert.match(sqls()[0], /^SELECT/);
        assert.match(sqls()[0], /AS racha_vigente/);
        assert.deepEqual(pool.llamadas[0].params, ['c1']);
    });
    test('sin filas devuelve arreglo vacío', async () => {
        assert.deepEqual(await repo.obtenerPorCuentaId('c1'), []);
    });
    test('traduce el error de BD', async () => {
        pool.responder(/FROM perfiles p/, errorBD());
        await assert.rejects(() => repo.obtenerPorCuentaId('c1'), { message: MENSAJES_ERROR_DB.BUSCAR_PERFILES });
    });
});

describe('PerfilRepository.crearSiHayLugar', () => {
    const datos = { nombre: 'Beto', username: 'beto', pais: 'AR' };

    test('alta exitosa: BEGIN, bloqueo de la cuenta, lectura, INSERT, COMMIT y libera el cliente', async () => {
        pool.responder(/SELECT nombre FROM perfiles/, { rows: [{ nombre: 'Ana' }] });
        pool.responder(/INSERT INTO perfiles/, { rows: [fila({ nombre: 'Beto' })] });
        const r = await repo.crearSiHayLugar('c1', datos, 4);
        assert.ok(r.perfil instanceof Perfil);
        assert.deepEqual(verbos(), ['BEGIN', 'SELECT', 'SELECT', 'INSERT', 'COMMIT']);
        assert.match(sqls()[1], /FROM cuentas WHERE id = \$1 FOR UPDATE/);
        assert.deepEqual(pool.llamadas[1].params, ['c1']);
        assert.deepEqual(pool.llamadas[3].params, ['c1', 'Beto', 'beto', null, 'AR', null, null, false]);
        assert.equal(liberados, 1);
    });
    test('límite alcanzado: no inserta', async () => {
        pool.responder(/SELECT nombre FROM perfiles/, { rows: [1, 2, 3, 4].map(n => ({ nombre: `P${n}` })) });
        assert.deepEqual(await repo.crearSiHayLugar('c1', datos, 4), { limiteAlcanzado: true });
        assert.ok(!verbos().includes('INSERT'));
        assert.equal(verbos().at(-1), 'COMMIT');
        assert.equal(liberados, 1);
    });
    test('con 3 perfiles todavía hay lugar', async () => {
        pool.responder(/SELECT nombre FROM perfiles/, { rows: [1, 2, 3].map(n => ({ nombre: `P${n}` })) });
        pool.responder(/INSERT INTO perfiles/, { rows: [fila()] });
        assert.ok((await repo.crearSiHayLugar('c1', datos, 4)).perfil);
    });
    test('nombre duplicado sin importar mayúsculas: no inserta', async () => {
        pool.responder(/SELECT nombre FROM perfiles/, { rows: [{ nombre: 'ANA' }] });
        assert.deepEqual(await repo.crearSiHayLugar('c1', { ...datos, nombre: 'ana' }, 4), { nombreDuplicado: true });
        assert.ok(!verbos().includes('INSERT'));
    });
    test('solo cuenta perfiles activos', async () => {
        await repo.crearSiHayLugar('c1', datos, 4).catch(() => {});
        assert.match(sqls()[2], /activo = true/);
    });
    test('si falla el INSERT: ROLLBACK, error traducido y cliente liberado', async () => {
        pool.responder(/INSERT INTO perfiles/, errorBD('23505'));
        await assert.rejects(() => repo.crearSiHayLugar('c1', datos, 4), e => e.message === MENSAJES_ERROR_DB.CREAR_PERFIL && e.code === '23505');
        assert.equal(verbos().at(-1), 'ROLLBACK');
        assert.equal(liberados, 1);
    });
});

describe('PerfilRepository.actualizarRachaDiaria', () => {
    const prepararInfo = (racha, dias_pasados) => pool.responder(/FOR UPDATE/, { rows: [{ racha, dias_pasados }] });

    test('perfil inexistente: BEGIN, COMMIT (solo lectura), devuelve undefined y libera el cliente', async () => {
        const r = await repo.actualizarRachaDiaria('x');
        assert.equal(r, undefined);
        assert.deepEqual(verbos(), ['BEGIN', 'SELECT', 'COMMIT']);
        assert.equal(liberados, 1);
    });
    test('ya sumó hoy (dias_pasados 0): COMMIT sin modificar nada', async () => {
        prepararInfo(4, 0);
        const r = await repo.actualizarRachaDiaria('p1');
        assert.deepEqual(r, { racha: 4, dias_pasados: 0 });
        assert.deepEqual(verbos(), ['BEGIN', 'SELECT', 'COMMIT']);
        assert.equal(liberados, 1);
    });
    test('ya sumó hoy con racha null devuelve 0', async () => {
        prepararInfo(null, 0);
        assert.deepEqual(await repo.actualizarRachaDiaria('p1'), { racha: 0, dias_pasados: 0 });
    });
    test('practicó ayer: suma 1, actualiza, registra evento y hace COMMIT', async () => {
        prepararInfo(4, 1);
        const r = await repo.actualizarRachaDiaria('p1');
        assert.deepEqual(r, { racha: 5, dias_pasados: 1 });
        assert.deepEqual(verbos(), ['BEGIN', 'SELECT', 'UPDATE', 'INSERT', 'COMMIT']);
        assert.deepEqual(pool.llamadas[2].params, [5, 'p1']);
        assert.deepEqual(pool.llamadas[3].params, ['p1', JSON.stringify({ racha: 5 })]);
        assert.equal(liberados, 1);
    });
    test('racha null practicando ayer arranca en 1', async () => {
        prepararInfo(null, 1);
        assert.equal((await repo.actualizarRachaDiaria('p1')).racha, 1);
    });
    test('pasaron 2 o más días: la racha vuelve a 1', async () => {
        prepararInfo(9, 2);
        assert.equal((await repo.actualizarRachaDiaria('p1')).racha, 1);
        assert.deepEqual(pool.llamadas[2].params, [1, 'p1']);
    });
    test('nunca practicó (999): racha 1', async () => {
        prepararInfo(0, 999);
        assert.equal((await repo.actualizarRachaDiaria('p1')).racha, 1);
    });
    test('error en el medio: ROLLBACK, libera el cliente y lanza el error traducido', async () => {
        prepararInfo(2, 1);
        pool.responder(/INSERT INTO eventos/, errorBD());
        await assert.rejects(() => repo.actualizarRachaDiaria('p1'), { message: MENSAJES_ERROR_DB.ACTUALIZAR_RACHA });
        assert.equal(verbos().at(-1), 'ROLLBACK');
        assert.ok(!verbos().includes('COMMIT'));
        assert.equal(liberados, 1);
    });
});

describe('PerfilRepository.eliminarPerfil', () => {
    const PERFIL_PROPIO = /SELECT id FROM perfiles WHERE id = \$1 AND cuenta_id = \$2/;

    test('true cuando alguna fila se actualizó, con parámetros (perfilId, cuentaId)', async () => {
        pool.responder(PERFIL_PROPIO, { rows: [{ id: 'p1' }] });
        assert.equal(await repo.eliminarPerfil('p1', 'c1'), true);
        const baja = pool.llamadas.find(l => /SET activo = false/.test(l.sql));
        assert.deepEqual(baja.params, ['p1', 'c1']);
        // bloqueo del perfil y de sus grupos, relevo de administradores, baja y rankings creados
        assert.deepEqual(verbos(), ['BEGIN', 'SELECT', 'SELECT', 'UPDATE', 'UPDATE', 'SELECT', 'COMMIT']);
        assert.equal(liberados, 1);
    });
    test('releva a los administradores antes de la baja', async () => {
        pool.responder(PERFIL_PROPIO, { rows: [{ id: 'p1' }] });
        await repo.eliminarPerfil('p1', 'c1');
        const relevo = pool.llamadas.findIndex(l => /UPDATE chat_participantes SET rol/.test(l.sql));
        const baja = pool.llamadas.findIndex(l => /SET activo = false/.test(l.sql));
        assert.ok(relevo > 0 && relevo < baja);
        assert.deepEqual(pool.llamadas[relevo].params[0], ['p1']);
        // Los grupos se bloquean antes de decidir quién queda como admin
        const bloqueo = pool.llamadas.findIndex(l => /FROM chats[^;]*FOR NO KEY UPDATE/.test(l.sql));
        assert.ok(bloqueo > 0 && bloqueo < relevo);
    });
    test('al darlo de baja lo retira del ranking de los grupos que creó', async () => {
        pool.responder(PERFIL_PROPIO, { rows: [{ id: 'p1' }] });
        pool.responder(/SELECT chat_id FROM grupo_rankings WHERE creador_id/, { rows: [{ chat_id: 'g1' }] });
        pool.responder(/FROM grupo_rankings WHERE chat_id = \$1 FOR UPDATE/, { rows: [{ es_privado: false }] });
        assert.equal(await repo.eliminarPerfil('p1', 'c1'), true);
        const retiro = pool.llamadas.find(l => /DELETE FROM ranking_participantes/.test(l.sql));
        assert.deepEqual(retiro.params, ['g1', 'p1']);
        assert.equal(verbos().at(-1), 'COMMIT');
    });
    test('false cuando no había nada que borrar (sin tocar grupos ni rankings)', async () => {
        assert.equal(await repo.eliminarPerfil('p1', 'c1'), false);
        assert.ok(!pool.llamadas.some(l => /grupo_rankings|chat_participantes/.test(l.sql)));
    });
    test('traduce el error de BD', async () => {
        pool.responder(PERFIL_PROPIO, errorBD());
        await assert.rejects(() => repo.eliminarPerfil('p1', 'c1'), { message: MENSAJES_ERROR_DB.ELIMINAR_PERFIL });
    });
});

describe('PerfilRepository.actualizarPerfil', () => {
    const base = { nombre: 'N', avatarUrl: 'u', pais: 'AR', fecha_nacimiento: '2000-01-01', genero: 'M' };
    test('sin privacidad ni zurdo: 7 parámetros y SQL sin es_publico/es_zurdo', async () => {
        pool.responder(/UPDATE perfiles/, { rows: [fila()] });
        const r = await repo.actualizarPerfil('p1', 'c1', base);
        assert.ok(r instanceof Perfil);
        assert.deepEqual(pool.llamadas[0].params, ['N', 'u', 'AR', '2000-01-01', 'M', 'p1', 'c1']);
        assert.doesNotMatch(pool.llamadas[0].sql, /es_publico|es_zurdo/);
    });
    test('con esPublico=false lo manda como $8 (false es válido)', async () => {
        pool.responder(/UPDATE perfiles/, { rows: [fila()] });
        await repo.actualizarPerfil('p1', 'c1', { ...base, esPublico: false });
        assert.match(pool.llamadas[0].sql, /es_publico = \$8,/);
        assert.equal(pool.llamadas[0].params[7], false);
        assert.equal(pool.llamadas[0].params.length, 8);
    });
    test('solo esZurdo usa la posición $8', async () => {
        pool.responder(/UPDATE perfiles/, { rows: [fila()] });
        await repo.actualizarPerfil('p1', 'c1', { ...base, esZurdo: true });
        assert.match(pool.llamadas[0].sql, /es_zurdo = \$8,/);
        assert.equal(pool.llamadas[0].params[7], true);
    });
    test('esPublico y esZurdo juntos usan $8 y $9', async () => {
        pool.responder(/UPDATE perfiles/, { rows: [fila()] });
        await repo.actualizarPerfil('p1', 'c1', { ...base, esPublico: true, esZurdo: false });
        assert.match(pool.llamadas[0].sql, /es_publico = \$8,/);
        assert.match(pool.llamadas[0].sql, /es_zurdo = \$9,/);
        assert.deepEqual(pool.llamadas[0].params.slice(7), [true, false]);
    });
    test('campos vacíos van como null (COALESCE conserva el valor)', async () => {
        pool.responder(/UPDATE perfiles/, { rows: [fila()] });
        await repo.actualizarPerfil('p1', 'c1', {});
        assert.deepEqual(pool.llamadas[0].params, [null, null, null, null, null, 'p1', 'c1']);
    });
    test('null, "" o ausente no borran nada', async () => {
        pool.responder(/UPDATE perfiles/, { rows: [fila()] });
        await repo.actualizarPerfil('p1', 'c1', { avatarUrl: null, genero: '', pais: null });
        for (const columna of ['avatar_url', 'pais', 'genero']) {
            assert.ok(pool.llamadas[0].sql.includes(`${columna} = COALESCE(`), columna);
        }
        assert.deepEqual(pool.llamadas[0].params, [null, null, null, null, null, 'p1', 'c1']);
    });
    test('quitar borra solo los campos pedidos, aunque llegue un valor para ellos', async () => {
        pool.responder(/UPDATE perfiles/, { rows: [fila()] });
        await repo.actualizarPerfil('p1', 'c1', { ...base, quitar: ['avatarUrl', 'pais'] });
        assert.ok(pool.llamadas[0].sql.includes('avatar_url = $2,'));
        assert.ok(pool.llamadas[0].sql.includes('pais = $3,'));
        assert.ok(pool.llamadas[0].sql.includes('genero = COALESCE($5, genero)'));
        assert.deepEqual(pool.llamadas[0].params, ['N', null, null, '2000-01-01', 'M', 'p1', 'c1']);
    });
    test('devuelve null si no es de esa cuenta / no existe', async () => {
        assert.equal(await repo.actualizarPerfil('p1', 'c1', base), null);
    });
    test('traduce el error de BD', async () => {
        pool.responder(/UPDATE perfiles/, errorBD());
        await assert.rejects(() => repo.actualizarPerfil('p1', 'c1', base), { message: MENSAJES_ERROR_DB.ACTUALIZAR_PERFIL });
    });
});

describe('PerfilRepository.obtenerPorId', () => {
    test('devuelve la entidad con la racha vigente, sin escribir', async () => {
        pool.responder(/FROM perfiles p WHERE p\.id/, { rows: [fila({ racha: 5, racha_vigente: 0 })] });
        const r = await repo.obtenerPorId('p1');
        assert.ok(r instanceof Perfil);
        assert.equal(r.username, 'ana');
        assert.equal(r.racha, 0);
        assert.equal(pool.llamadas.length, 1);
        assert.deepEqual(pool.llamadas[0].params, ['p1']);
    });
    test('null si no existe', async () => {
        assert.equal(await repo.obtenerPorId('zz'), null);
    });
    test('traduce el error de BD', async () => {
        pool.responder(/FROM perfiles p WHERE p\.id/, errorBD());
        await assert.rejects(() => repo.obtenerPorId('p1'), { message: MENSAJES_ERROR_DB.OBTENER_PERFIL_POR_ID });
    });
});

describe('PerfilRepository.obtenerParaAcceso y obtenerRacha', () => {
    test('obtenerParaAcceso no consulta eventos y conserva las columnas del perfil', async () => {
        pool.responder(/FROM perfiles WHERE id/, { rows: [fila()] });
        const r = await repo.obtenerParaAcceso('p1');
        assert.ok(r instanceof Perfil);
        assert.deepEqual([r.cuentaId, r.activo, r.xp, r.username, r.avatarUrl], ['c1', true, 10, 'ana', 'a.png']);
        assert.doesNotMatch(pool.llamadas[0].sql, /eventos/);
        assert.deepEqual(pool.llamadas[0].params, ['p1']);
    });
    test('obtenerParaAcceso devuelve null si no existe', async () => {
        assert.equal(await repo.obtenerParaAcceso('zz'), null);
    });
    test('obtenerRacha devuelve el número de la racha vigente (0 si no existe)', async () => {
        assert.equal(await repo.obtenerRacha('zz'), 0);
        pool.responder(/racha_vigente/, { rows: [{ racha_vigente: 7 }] });
        assert.equal(await repo.obtenerRacha('p1'), 7);
        assert.match(pool.llamadas[1].sql, /eventos/);
    });
    test('traducen el error de BD', async () => {
        pool.responder(/FROM perfiles/, errorBD());
        await assert.rejects(() => repo.obtenerParaAcceso('p1'), { message: MENSAJES_ERROR_DB.OBTENER_PERFIL_POR_ID });
        await assert.rejects(() => repo.obtenerRacha('p1'), { message: MENSAJES_ERROR_DB.OBTENER_PERFIL_POR_ID });
    });
});

describe('PerfilRepository.obtenerActivoPorUsername', () => {
    test('devuelve solo datos públicos de la fila y consulta parametrizada', async () => {
        const f = { id: 'p1', nombre: 'Ana', username: 'ana', avatar_url: 'a.png' };
        pool.responder(/lower\(username\)/, { rows: [f] });
        assert.deepEqual(await repo.obtenerActivoPorUsername('ANA'), f);
        assert.deepEqual(pool.llamadas[0].params, ['ANA']);
        assert.doesNotMatch(pool.llamadas[0].sql, /ANA/);
    });
    test('null si no hay coincidencias', async () => {
        assert.equal(await repo.obtenerActivoPorUsername('nadie'), null);
    });
    test('traduce el error de BD', async () => {
        pool.responder(/lower\(username\)/, errorBD());
        await assert.rejects(() => repo.obtenerActivoPorUsername('a'), { message: MENSAJES_ERROR_DB.BUSCAR_PERFILES });
    });
});

describe('PerfilRepository.actualizarRachaDiaria: si falla el ROLLBACK', () => {
    test('se propaga el error original traducido, no el del ROLLBACK', async () => {
        pool.responder(/FOR UPDATE/, { rows: [{ racha: 1, dias_pasados: 1 }] });
        pool.responder(/UPDATE perfiles SET racha/, errorBD('08006'));
        pool.responder(/^ROLLBACK/, errorBD('57P01'));
        await assert.rejects(() => repo.actualizarRachaDiaria('p1'), { message: MENSAJES_ERROR_DB.ACTUALIZAR_RACHA });
        assert.equal(liberados, 1);
    });
});
