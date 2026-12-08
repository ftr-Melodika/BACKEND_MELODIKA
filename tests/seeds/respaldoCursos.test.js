import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearPoolFalso } from '../_ayudas/poolFalso.js';
import { avancesPosteriores, restaurarCursos } from '../../src/database/seeds/respaldoCursos.js';
import { insertarFilas } from '../../src/database/seeds/respaldo.js';

// El cliente es falso: nada toca la base.
const progreso = (perfil, ejercicio, omitida = false) => ({ perfil_id: perfil, ejercicio_id: ejercicio, omitida });
const backup = (extra = {}) => ({
    fecha: '2026-01-01T00:00:00.000Z',
    cursos: [{ id: 'c1', nombre: 'C' }],
    ejercicios: [{ id: 'e1', curso_id: 'c1' }],
    curso_prerequisitos: [],
    progreso_cursos: [],
    progreso_ejercicios: [progreso('p1', 'e1')],
    ...extra,
});

const prepararCliente = ({ actuales = [], perfiles = ['p1'] } = {}) => {
    const client = crearPoolFalso();
    client.responder(/SELECT \* FROM cursos/, { rows: [{ id: 'c1' }] });
    client.responder(/SELECT \* FROM ejercicios/, { rows: [{ id: 'e1' }] });
    client.responder(/SELECT \* FROM progreso_ejercicios/, { rows: actuales });
    client.responder(/FROM perfiles/, { rows: perfiles.map((id) => ({ id })) });
    return client;
};
const escrituras = (client) => client.llamadas.filter((l) => /^\s*(INSERT|UPDATE|DELETE)/.test(l.sql));
const insertadas = (client, tabla) => {
    const llamada = client.llamadas.find((l) => l.sql.startsWith(`INSERT INTO ${tabla} (`));
    return llamada ? JSON.parse(llamada.params[0]) : [];
};
const restaurar = (client, datos, opciones = {}) => restaurarCursos(client, datos, { log: () => {}, ...opciones });

test('avances posteriores: filas nuevas y lecciones que pasaron de omitida a completada', () => {
    const antes = backup({ progreso_ejercicios: [progreso('p1', 'e1', true)] });
    const ahora = backup({ progreso_ejercicios: [progreso('p1', 'e1'), progreso('p1', 'e2')], progreso_cursos: [{ perfil_id: 'p1', curso_id: 'c1' }] });
    assert.deepEqual(avancesPosteriores(ahora, antes), { ejercicios: 2, cursos: 1 });
    assert.deepEqual(avancesPosteriores(antes, antes), { ejercicios: 0, cursos: 0 });
});

test('restaurar se niega si hay avances posteriores y no escribe nada', async () => {
    const client = prepararCliente({ actuales: [progreso('p1', 'e1'), progreso('p2', 'e1')] });
    await assert.rejects(() => restaurar(client, backup()), /--forzar/);
    assert.equal(escrituras(client).length, 0);
});

test('con --forzar restaura igual', async () => {
    const client = prepararCliente({ actuales: [progreso('p2', 'e1')] });
    await restaurar(client, backup(), { forzar: true });
    assert.deepEqual(insertadas(client, 'progreso_ejercicios'), [progreso('p1', 'e1')]);
});

test('el progreso de perfiles que ya no existen se saltea; el resto se carga en orden', async () => {
    const client = prepararCliente({ perfiles: ['p1'] });
    await restaurar(client, backup({ progreso_ejercicios: [progreso('p1', 'e1'), progreso('borrado', 'e1')] }));
    assert.deepEqual(insertadas(client, 'progreso_ejercicios'), [progreso('p1', 'e1')]);
    const tablas = client.llamadas.filter((l) => l.sql.startsWith('INSERT INTO')).map((l) => l.sql.split(' ')[2]);
    assert.deepEqual(tablas, ['cursos', 'ejercicios', 'progreso_ejercicios']);
});

test('insertarFilas rechaza nombres de columna raros del archivo', async () => {
    const client = crearPoolFalso();
    await assert.rejects(() => insertarFilas(client, 'cursos', [{ 'id) VALUES (1); --': 1 }]), /columnas inválidas/);
    assert.equal(client.llamadas.length, 0);
});
