import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

console.error = () => {};
const { instalarPoolFalso } = await import('../../_ayudas/poolFalso.js');
const pool = instalarPoolFalso();
let liberados = 0;
const conectarOriginal = pool.connect;
pool.connect = async () => { const c = await conectarOriginal(); c.release = () => { liberados++; }; return c; };

const { default: CursoRepository } = await import('../../../src/modulos/curso/repositories/cursoRepository.js');
const { default: Curso } = await import('../../../src/modulos/curso/entidades/Curso.js');
const { default: Ejercicio } = await import('../../../src/modulos/curso/entidades/Ejercicio.js');
const { MENSAJES_ERROR_DB: M } = await import('../../../src/compartido/errores/mensajesErrorDB.js');

const repo = new CursoRepository();
const errorBD = (code = '08006') => Object.assign(new Error('boom'), { code });
const verbos = () => pool.llamadas.map(l => l.sql.trim().split(/\s/)[0]);

const filaCurso = () => ({
    id: 'c1', nombre: 'Intro', descripcion: 'd', instrumento_id: 'i1', camino_id: 'k1', nivel: 1, orden: 2, obligatorio: true,
});
const filaEjercicio = (extra = {}) => ({
    id: 'e1', curso_id: 'c1', titulo: 'Ej', descripcion: 'd', tipo: 'video', orden: 1, xp_recompensa: 20,
    youtube_id: 'yt', duracion_segundos: 60, cuerda: 1, traste_objetivo: 3, nota_esperada: 'C',
    dot_left: '10%', dot_bottom: '5%', texto_teoria: 't', texto_destacado: 'td', instrucciones: 'ins', practica: { a: 1 }, ...extra,
});

beforeEach(() => { pool.reiniciar(); liberados = 0; });

describe('CursoRepository.obtenerCursos', () => {
    test('mapea filas a entidades Curso', async () => {
        pool.responder(/FROM cursos/, { rows: [filaCurso()] });
        const r = await repo.obtenerCursos();
        assert.ok(r[0] instanceof Curso);
        assert.deepEqual({ ...r[0] }, {
            id: 'c1', nombre: 'Intro', descripcion: 'd', instrumentoId: 'i1', caminoId: 'k1', nivel: 1, orden: 2, obligatorio: true,
        });
        assert.match(pool.llamadas[0].sql, /ORDER BY orden ASC, nombre ASC/);
    });
    test('traduce el error de BD', async () => {
        pool.responder(/FROM cursos/, errorBD());
        await assert.rejects(() => repo.obtenerCursos(), { message: M.OBTENER_CURSOS });
    });
});

describe('CursoRepository.obtenerEjerciciosDeCurso', () => {
    test('mapea a entidades Ejercicio (nombre AS titulo) y consulta por curso_id', async () => {
        pool.responder(/FROM ejercicios/, { rows: [filaEjercicio()] });
        const r = await repo.obtenerEjerciciosDeCurso('c1');
        assert.ok(r[0] instanceof Ejercicio);
        assert.equal(r[0].titulo, 'Ej');
        assert.equal(r[0].cursoId, 'c1');
        assert.equal(r[0].xpRecompensa, 20);
        assert.equal(r[0].youtubeId, 'yt');
        assert.equal(r[0].duracionSegundos, 60);
        assert.equal(r[0].trasteObjetivo, 3);
        assert.equal(r[0].notaEsperada, 'C');
        assert.equal(r[0].dotLeft, '10%');
        assert.equal(r[0].dotBottom, '5%');
        assert.equal(r[0].textoTeoria, 't');
        assert.equal(r[0].textoDestacado, 'td');
        assert.deepEqual(r[0].practica, { a: 1 });
        assert.deepEqual(pool.llamadas[0].params, ['c1']);
        assert.match(pool.llamadas[0].sql, /nombre AS titulo/);
    });
    test('traduce el error de BD', async () => {
        pool.responder(/FROM ejercicios/, errorBD());
        await assert.rejects(() => repo.obtenerEjerciciosDeCurso('c1'), { message: M.OBTENER_EJERCICIOS });
    });
});

describe('CursoRepository.obtenerTodosLosEjerciciosConCurso', () => {
    test('trae solo id, cursoId y título: nada de textos ni práctica', async () => {
        pool.responder(/FROM ejercicios/, { rows: [{ id: 'e1', curso_id: 'c1', titulo: 'Ej' }] });
        assert.deepEqual(await repo.obtenerTodosLosEjerciciosConCurso(), [{ id: 'e1', cursoId: 'c1', titulo: 'Ej' }]);
        assert.match(pool.llamadas[0].sql, /SELECT id, curso_id, nombre AS titulo FROM ejercicios ORDER BY orden ASC/);
        assert.doesNotMatch(pool.llamadas[0].sql, /practica|texto|instrucciones/);
    });
    test('traduce el error de BD', async () => {
        pool.responder(/FROM ejercicios/, errorBD());
        await assert.rejects(() => repo.obtenerTodosLosEjerciciosConCurso(), { message: M.OBTENER_TODOS_EJERCICIOS });
    });
});

describe('CursoRepository consultas de progreso', () => {
    test('obtenerProgresoCursos devuelve las filas crudas con $1 = perfil', async () => {
        pool.responder(/FROM progreso_cursos/, { rows: [{ curso_id: 'c1' }] });
        assert.deepEqual(await repo.obtenerProgresoCursos('p1'), [{ curso_id: 'c1' }]);
        assert.deepEqual(pool.llamadas[0].params, ['p1']);
    });
    test('obtenerEjerciciosCompletados usa ($1 perfil, $2 curso)', async () => {
        pool.responder(/JOIN ejercicios/, { rows: [{ ejercicio_id: 'e1', omitida: false }] });
        assert.deepEqual(await repo.obtenerEjerciciosCompletados('p1', 'c1'), [{ ejercicio_id: 'e1', omitida: false }]);
        assert.deepEqual(pool.llamadas[0].params, ['p1', 'c1']);
    });
    test('obtenerTodosLosEjerciciosCompletados usa $1 = perfil', async () => {
        pool.responder(/FROM progreso_ejercicios/, { rows: [{ ejercicio_id: 'e1' }] });
        assert.deepEqual(await repo.obtenerTodosLosEjerciciosCompletados('p1'), [{ ejercicio_id: 'e1' }]);
        assert.deepEqual(pool.llamadas[0].params, ['p1']);
    });
    test('registrarCursoCompletado inserta y devuelve true', async () => {
        assert.equal(await repo.registrarCursoCompletado('p1', 'c1'), true);
        assert.match(pool.llamadas[0].sql, /INSERT INTO progreso_cursos/);
        assert.deepEqual(pool.llamadas[0].params, ['p1', 'c1']);
    });
    test('registrarCursoCompletado tolera el doble pedido: ON CONFLICT (perfil_id, curso_id) DO NOTHING', async () => {
        await repo.registrarCursoCompletado('p1', 'c1');
        assert.match(pool.llamadas[0].sql, /ON CONFLICT \(perfil_id, curso_id\) DO NOTHING/);
    });
    test('cada consulta traduce su error de BD', async () => {
        pool.responder(/progreso_cursos|progreso_ejercicios/, errorBD());
        await assert.rejects(() => repo.obtenerProgresoCursos('p'), { message: M.OBTENER_PROGRESO_CURSOS });
        await assert.rejects(() => repo.obtenerEjerciciosCompletados('p', 'c'), { message: M.OBTENER_EJERCICIOS_COMPLETADOS });
        await assert.rejects(() => repo.obtenerTodosLosEjerciciosCompletados('p'), { message: M.OBTENER_TODOS_EJERCICIOS_COMPLETADOS });
        await assert.rejects(() => repo.registrarCursoCompletado('p', 'c'), { message: M.REGISTRAR_CURSO_COMPLETADO });
    });
});

describe('CursoRepository.registrarProgresoLeccion', () => {
    const base = { perfilId: 'p1', cursoId: 'c1', ejercicioId: 'e1', xpGanada: 50 };
    const registrar = (accion) => repo.registrarProgresoLeccion({ ...base, accion });
    const quedanSinHacer = (sinHacer, omitidas = 0) => pool.responder(/AS sin_hacer/, { rows: [{ sin_hacer: sinHacer, omitidas }] });
    const lecciónNueva = () => pool.responder(/INSERT INTO progreso_ejercicios/, { rows: [{ perfil_id: 'p1' }], rowCount: 1 });
    const llamada = (patron) => pool.llamadas.find((l) => patron.test(l.sql));

    beforeEach(() => quedanSinHacer(1));

    test('primero bloquea el perfil y cuenta las pendientes DESPUÉS de escribir la lección', async () => {
        lecciónNueva();
        pool.responder(/UPDATE perfiles/, { rows: [{ xp: 150 }] });
        const r = await registrar('completar');
        assert.deepEqual(r, { xpTotal: 150, cursoAprobado: false, cursoCompletado: false });
        assert.deepEqual(verbos(), ['BEGIN', 'SELECT', 'INSERT', 'UPDATE', 'UPDATE', 'SELECT', 'COMMIT']);
        assert.match(pool.llamadas[1].sql, /FROM perfiles WHERE id = \$1 FOR NO KEY UPDATE/);
        assert.deepEqual(pool.llamadas[1].params, ['p1']);
        assert.deepEqual(pool.llamadas[2].params, ['p1', 'e1']);
        assert.deepEqual(pool.llamadas[3].params, [50, 'p1']);
        assert.match(pool.llamadas[4].sql, /clases_desde_aviso \+ 1/);
        assert.deepEqual(pool.llamadas[5].params, ['p1', 'c1']);
        assert.equal(llamada(/INSERT INTO progreso_cursos/), undefined);
        assert.equal(liberados, 1);
    });
    test('sin pendientes cierra el curso en la misma transacción', async () => {
        lecciónNueva();
        pool.responder(/UPDATE perfiles/, { rows: [{ xp: 150 }] });
        quedanSinHacer(0);
        assert.deepEqual(await registrar('completar'), { xpTotal: 150, cursoAprobado: true, cursoCompletado: true });
        assert.deepEqual(verbos(), ['BEGIN', 'SELECT', 'INSERT', 'UPDATE', 'UPDATE', 'SELECT', 'INSERT', 'COMMIT']);
        assert.deepEqual(llamada(/INSERT INTO progreso_cursos/).params, ['p1', 'c1']);
        assert.match(llamada(/INSERT INTO progreso_cursos/).sql, /ON CONFLICT \(perfil_id, curso_id\) DO NOTHING/);
    });
    test('si el UPDATE de xp no devuelve fila, devuelve el xp ganado', async () => {
        lecciónNueva();
        assert.equal((await registrar('completar')).xpTotal, 50);
    });
    test('recuperar XP de una omitida y cerrar el curso', async () => {
        pool.responder(/SET omitida = false/, { rows: [{ id: 'x' }] });
        pool.responder(/UPDATE perfiles/, { rows: [{ xp: 80 }] });
        quedanSinHacer(0);
        assert.deepEqual(await registrar('recuperar'), { xpTotal: 80, cursoAprobado: true, cursoCompletado: true });
        assert.deepEqual(verbos(), ['BEGIN', 'SELECT', 'UPDATE', 'UPDATE', 'UPDATE', 'SELECT', 'INSERT', 'COMMIT']);
    });
    test('omitir: inserta la omisión (sin XP) y cierra el curso', async () => {
        quedanSinHacer(0, 1);
        assert.deepEqual(await registrar('omitir'), { xpTotal: undefined, cursoAprobado: true, cursoCompletado: false });
        assert.deepEqual(verbos(), ['BEGIN', 'SELECT', 'INSERT', 'SELECT', 'INSERT', 'COMMIT']);
        assert.match(pool.llamadas[2].sql, /VALUES \(\$1, \$2, true, true, \$3, now\(\)\)/);
        assert.deepEqual(pool.llamadas[2].params, ['p1', 'e1', 'salteada']);
    });
    test('reomitir: reinicia el contador y guarda el motivo nuevo, sin contar como lección hecha', async () => {
        await repo.registrarProgresoLeccion({ ...base, accion: 'reomitir', motivo: 'noMeSalio' });
        assert.match(pool.llamadas[2].sql, /SET clases_desde_aviso = 0/);
        assert.deepEqual(pool.llamadas[2].params, ['p1', 'e1', 'noMeSalio']);
        assert.equal(llamada(/clases_desde_aviso \+ 1/), undefined);
    });
    test('acción ninguna: no escribe la lección, pero cierra un curso que había quedado abierto', async () => {
        quedanSinHacer(0);
        await registrar('ninguna');
        assert.deepEqual(verbos(), ['BEGIN', 'SELECT', 'SELECT', 'INSERT', 'COMMIT']);
        assert.equal(llamada(/progreso_ejercicios \(/), undefined);
    });
    test('si el XP ya estaba reclamado: xpTotal null, no suma XP ni cierra el curso', async () => {
        for (const accion of ['completar', 'recuperar']) {
            pool.llamadas.length = 0;
            assert.deepEqual(await registrar(accion), { xpTotal: null, cursoAprobado: false, cursoCompletado: false });
            assert.equal(llamada(/UPDATE perfiles SET xp|AS sin_hacer|progreso_cursos|clases_desde_aviso/), undefined);
            assert.equal(verbos().at(-1), 'COMMIT');
        }
    });
    test('si falla el cierre del curso: ROLLBACK, libera el cliente y lanza el error traducido', async () => {
        lecciónNueva();
        quedanSinHacer(0);
        pool.responder(/INSERT INTO progreso_cursos/, errorBD('08006'));
        await assert.rejects(() => registrar('completar'), { message: M.REGISTRAR_PROGRESO_XP });
        assert.equal(verbos().at(-1), 'ROLLBACK');
        assert.ok(!verbos().includes('COMMIT'));
        assert.equal(liberados, 1);
    });
    test('si falla el ROLLBACK se propaga el error original traducido, con su código', async () => {
        pool.responder(/INSERT INTO progreso_ejercicios/, errorBD('23505'));
        pool.responder(/^ROLLBACK/, errorBD('57P01'));
        await assert.rejects(() => registrar('completar'), (e) => e.message === M.REGISTRAR_PROGRESO_XP && e.code === '23505');
        assert.equal(liberados, 1);
    });
});
