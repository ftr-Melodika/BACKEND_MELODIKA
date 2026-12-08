import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearPoolFalso } from '../_ayudas/poolFalso.js';
import { emparejarLecciones, sincronizarCursos } from '../../src/database/seeds/sincronizarCursos.js';
import { validarCursos, MENSAJE_FALTA_CLAVE } from '../../src/database/seeds/validarCursos.js';

// El cliente es falso: nada toca la base.
const leccion = (clave, nombre, extra = {}) => ({
    clave, nombre, descripcion: 'd', tipo: 'practica', texto_teoria: null, texto_destacado: null,
    instrucciones: ['i'], practica: null, xp: 50, ...extra,
});
const curso = (id, orden, lecciones) => ({ id, nombre: `Curso ${id}`, descripcion: 'd', nivel: 'principiante', orden, instrumento_id: 'g', lecciones });
const fila = (id, clave, nombre, cursoId = 'c1') => ({ id, clave, nombre, curso_id: cursoId });

const LEER_LECCIONES = /SELECT e\.id, e\.nombre, e\.curso_id, e\.clave/;
const CONTAR_PROGRESO = /FROM progreso_ejercicios WHERE ejercicio_id = ANY\(\$1\) GROUP BY/;

const prepararCliente = ({ filas = [], conProgreso = [] } = {}) => {
    const client = crearPoolFalso();
    client.responder(LEER_LECCIONES, { rows: filas });
    client.responder(CONTAR_PROGRESO, (sql, [ids]) => ({
        rows: conProgreso.filter((id) => ids.includes(id)).map((id) => ({ ejercicio_id: id, alumnos: 2 })),
    }));
    client.responder(/DELETE FROM progreso_cursos AS pc|INSERT INTO progreso_cursos/, { rows: [], rowCount: 0 });
    return client;
};
const escrituras = (client) => client.llamadas.filter((l) => /^\s*(INSERT|UPDATE|DELETE)/.test(l.sql));
const llamada = (client, patron) => client.llamadas.find((l) => patron.test(l.sql));
const enviadas = (client, patron) => JSON.parse(llamada(client, patron).params[0]);
const sincronizar = (client, cursos, opciones = {}) => sincronizarCursos(client, cursos, { log: () => {}, ...opciones });

test('emparejar: por clave aunque la lección se haya renombrado, movido o renumerado', () => {
    const cursos = [curso('c2', 2, [leccion('mim', '2.1 · Nombre nuevo')])];
    const { pares, sobrantes } = emparejarLecciones(cursos, [fila('e1', 'mim', '1.3 · Nombre viejo', 'c1')]);
    assert.equal(pares[0].fila.id, 'e1');
    assert.equal(sobrantes.length, 0);
});

test('emparejar: por nombre solo las filas que todavía no tienen clave (primera carga)', () => {
    const cursos = [curso('c1', 1, [leccion('a', '1.1 · A'), leccion('b', '1.2 · B')])];
    const { pares, sobrantes } = emparejarLecciones(cursos, [
        fila('e1', null, '1.1 · A'),
        fila('e2', 'otra', '1.2 · B'), // ya es de otra lección: el nombre no alcanza
    ]);
    assert.deepEqual(pares.map((p) => p.fila?.id ?? null), ['e1', null]);
    assert.deepEqual(sobrantes.map((f) => f.id), ['e2']);
});

test('intercalar una clase corre los números y no se borra nada', async () => {
    const cursos = [curso('c1', 1, [leccion('nueva', '1.1 · Nueva'), leccion('a', '1.2 · A')])];
    const client = prepararCliente({ filas: [fila('e1', 'a', '1.1 · A')], conProgreso: ['e1'] });
    await sincronizar(client, cursos);
    const actualizadas = enviadas(client, /UPDATE ejercicios AS e/);
    assert.deepEqual(actualizadas.map((f) => [f.id, f.clave, f.nombre, f.orden]), [['e1', 'a', '1.2 · A', 2]]);
    assert.deepEqual(enviadas(client, /INSERT INTO ejercicios/).map((f) => f.clave), ['nueva']);
    assert.equal(llamada(client, /DELETE FROM ejercicios/), undefined);
});

test('al reutilizar una lección se vacían las columnas que el archivo no usa', async () => {
    const client = prepararCliente({ filas: [fila('e1', 'a', '1.1 · A')] });
    await sincronizar(client, [curso('c1', 1, [leccion('a', '1.1 · A')])]);
    const { sql } = llamada(client, /UPDATE ejercicios AS e/);
    for (const columna of ['youtube_id', 'duracion_segundos', 'cuerda', 'traste_objetivo', 'nota_esperada', 'dot_left', 'dot_bottom']) {
        assert.match(sql, new RegExp(`${columna} = NULL`), columna);
    }
});

test('se lee en orden fijo y se guarda en lote, no fila por fila', async () => {
    const client = prepararCliente();
    await sincronizar(client, [curso('c1', 1, [leccion('a', '1.1 · A'), leccion('b', '1.2 · B')])]);
    assert.match(llamada(client, LEER_LECCIONES).sql, /ORDER BY c\.orden, e\.orden, e\.id/);
    assert.equal(client.llamadas.filter((l) => /INSERT INTO ejercicios/.test(l.sql)).length, 1);
    assert.equal(enviadas(client, /INSERT INTO ejercicios/).length, 2);
});

test('se niega a borrar una lección con progreso y no escribe nada', async () => {
    const client = prepararCliente({ filas: [fila('e1', 'vieja', '1.1 · Vieja')], conProgreso: ['e1'] });
    await assert.rejects(() => sincronizar(client, [curso('c1', 1, [leccion('a', '1.1 · A')])]), /Vieja.*--forzar/);
    assert.equal(escrituras(client).length, 0);
});

test('con --forzar la borra con su progreso', async () => {
    const client = prepararCliente({ filas: [fila('e1', 'vieja', '1.1 · Vieja')], conProgreso: ['e1'] });
    await sincronizar(client, [curso('c1', 1, [leccion('a', '1.1 · A')])], { forzar: true });
    assert.deepEqual(llamada(client, /DELETE FROM ejercicios/).params, [['e1']]);
});

test('--desde-cero tampoco borra progreso sin --forzar', async () => {
    const client = prepararCliente({ filas: [fila('e1', 'a', '1.1 · A')], conProgreso: ['e1'] });
    await assert.rejects(() => sincronizar(client, [curso('c1', 1, [leccion('a', '1.1 · A')])], { desdeCero: true }), /--forzar/);
    assert.equal(escrituras(client).length, 0);
});

test('al salir una lección se recalcula "curso completado" solo en el curso afectado', async () => {
    const cursos = [curso('c1', 1, [leccion('a', '1.1 · A')]), curso('c2', 2, [leccion('b', '2.1 · B')])];
    const client = prepararCliente({
        filas: [fila('e1', 'a', '1.1 · A'), fila('e2', 'b', '2.1 · B', 'c2'), fila('e3', 'vieja', '1.2 · Vieja')],
    });
    await sincronizar(client, cursos);
    assert.deepEqual(llamada(client, /DELETE FROM progreso_cursos AS pc/).params, [['c1']]);
    assert.deepEqual(llamada(client, /INSERT INTO progreso_cursos/).params, [['c1']]);
});

test('una lección movida: se quita lo que corresponda al curso que la perdió y se suma en los dos', async () => {
    const cursos = [curso('c1', 1, [leccion('a', '1.1 · A')]), curso('c2', 2, [leccion('b', '2.1 · B')])];
    const client = prepararCliente({ filas: [fila('e1', 'a', '1.1 · A'), fila('e2', 'b', '1.2 · B', 'c1')] });
    await sincronizar(client, cursos);
    assert.deepEqual(llamada(client, /DELETE FROM progreso_cursos AS pc/).params, [['c1']]);
    assert.deepEqual(llamada(client, /INSERT INTO progreso_cursos/).params, [['c1', 'c2']]);
});

test('sin lecciones que salgan o se muevan no se toca "curso completado"', async () => {
    const client = prepararCliente({ filas: [fila('e1', 'a', '1.1 · A')] });
    await sincronizar(client, [curso('c1', 1, [leccion('a', '1.1 · A'), leccion('b', '1.2 · B')])]);
    assert.equal(llamada(client, /progreso_cursos AS pc|INSERT INTO progreso_cursos/), undefined);
});

// ---------- validarCursos ----------
const clienteDeValidacion = ({ conClave = true, canciones = [], rechazadas = [] } = {}) => {
    const client = crearPoolFalso();
    client.responder(/information_schema/, { rows: conClave ? [{}] : [] });
    client.responder(/FROM canciones_practica/, { rows: canciones.map((id) => ({ id })) });
    client.responder(/practica_valida/, { rows: rechazadas.map((i) => ({ i })) });
    return client;
};

test('validar: sin la columna clave dice qué migración correr', async () => {
    const { errores } = await validarCursos(clienteDeValidacion({ conClave: false }), [curso('c1', 1, [leccion('a', '1.1 · A')])]);
    assert.deepEqual(errores, [MENSAJE_FALTA_CLAVE]);
    assert.match(errores[0], /018_ejercicios_clave\.sql/);
});

test('validar: canción que falta y práctica rechazada, con una sola consulta para todas las prácticas', async () => {
    const practica = { tipo: 'consignas', consignas: [{ tipo: 'cancion', cancionId: 'no-esta' }] };
    const client = clienteDeValidacion({ rechazadas: [1] });
    const { errores, total } = await validarCursos(client, [curso('c1', 1, [leccion('a', '1.1 · A'), leccion('b', '1.2 · B', { practica })])]);
    assert.equal(total, 2);
    assert.equal(errores.length, 2);
    assert.match(errores[0], /no-esta/);
    assert.match(errores[1], /1\.2 · B: la BD rechaza la práctica/);
    assert.equal(client.llamadas.filter((l) => /practica_valida/.test(l.sql)).length, 1);
});

test('validar solo lee', async () => {
    const client = clienteDeValidacion();
    await validarCursos(client, [curso('c1', 1, [leccion('a', '1.1 · A')])]);
    assert.ok(client.llamadas.every((l) => /^\s*SELECT/.test(l.sql)));
});
