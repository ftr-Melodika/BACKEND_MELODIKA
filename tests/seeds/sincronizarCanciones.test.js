import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearPoolFalso } from '../_ayudas/poolFalso.js';
import { sincronizarCanciones } from '../../src/database/seeds/sincronizarCanciones.js';
import { validarCanciones } from '../../src/database/seeds/validarCanciones.js';
import { CANCIONES } from '../../src/database/seeds/canciones.js';
import { CURSOS } from '../../src/database/seeds/cursosGuitarra.js';

// El cliente es falso: nada toca la base.
const nueva = { id: 'queda', titulo: 'Queda', artista: 'X', bpm: 100, capo: 0, consejo: 'c', progresion: [{ acordes: 'Em', rasgueo: 'D-------' }] };
const cursoCon = (cancionId) => [{ lecciones: [{ nombre: '1.1 · Usa', practica: { tipo: 'consignas', consignas: [{ tipo: 'cancion', cancionId }] } }] }];

const prepararCliente = ({ enBase = ['queda', 'sale'], lecciones = [], favoritas = [], estrellas = [] } = {}) => {
    const client = crearPoolFalso();
    client.responder(/SELECT id, titulo FROM canciones_practica/, { rows: enBase.map((id) => ({ id, titulo: id })) });
    client.responder(/FROM ejercicios/, { rows: lecciones });
    client.responder(/FROM canciones_favoritas/, { rows: favoritas });
    client.responder(/FROM canciones_estrellas/, { rows: estrellas });
    return client;
};
const escrituras = (client) => client.llamadas.filter((l) => /^\s*(INSERT|UPDATE|DELETE)/.test(l.sql));
const borrado = (client) => client.llamadas.find((l) => /DELETE FROM canciones_practica/.test(l.sql));
const sincronizar = (client, cursos = [], opciones = {}) => sincronizarCanciones(client, [nueva], cursos, { log: () => {}, ...opciones });

test('sin canciones que sobren: guarda en una sola consulta y no borra', async () => {
    const client = prepararCliente({ enBase: ['queda'] });
    await sincronizar(client);
    assert.equal(escrituras(client).length, 1);
    const [guardada] = JSON.parse(escrituras(client)[0].params[0]);
    assert.equal(guardada.id, 'queda');
    assert.equal(guardada.orden, 1);
    assert.ok(Array.isArray(guardada.formas.Em));
});

test('una canción que nadie usa se borra', async () => {
    const client = prepararCliente();
    await sincronizar(client);
    assert.deepEqual(borrado(client).params, [['sale']]);
});

test('con favoritas o estrellas no se borra sin --forzar y no se escribe nada', async () => {
    for (const usos of [{ favoritas: [{ cancion_id: 'sale', total: 4 }] }, { estrellas: [{ cancion_id: 'sale', total: 1 }] }]) {
        const client = prepararCliente(usos);
        await assert.rejects(() => sincronizar(client), /datos de usuarios.*--forzar/);
        assert.equal(escrituras(client).length, 0);
    }
});

test('con --forzar sí se borra', async () => {
    const client = prepararCliente({ favoritas: [{ cancion_id: 'sale', total: 4 }] });
    await sincronizar(client, [], { forzar: true });
    assert.deepEqual(borrado(client).params, [['sale']]);
});

test('si una lección del archivo la usa, no se borra ni con --forzar', async () => {
    const client = prepararCliente();
    await assert.rejects(() => sincronizar(client, cursoCon('sale'), { forzar: true }), /1\.1 · Usa/);
    assert.equal(escrituras(client).length, 0);
});

test('si una lección de la base la usa, no se borra ni con --forzar', async () => {
    const client = prepararCliente({ lecciones: [{ nombre: '2.1 · En la base', practica: { tipo: 'cancion', cancionId: 'sale' } }] });
    await assert.rejects(() => sincronizar(client, [], { forzar: true }), /En la base/);
    assert.equal(escrituras(client).length, 0);
});

test('validar: el catálogo y los cursos reales no tienen errores', () => {
    assert.deepEqual(validarCanciones(CANCIONES, CURSOS), []);
});

test('validar: avisa si una lección usa una canción que no está en el catálogo', () => {
    const errores = validarCanciones(CANCIONES.filter((c) => c.id !== 'flaca'), CURSOS);
    assert.ok(errores.length > 0);
    assert.ok(errores.every((e) => e.includes('"flaca"')));
});
