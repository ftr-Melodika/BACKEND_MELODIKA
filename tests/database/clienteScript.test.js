import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { enTransaccionScript, esNombreMigracionValido, leerFlags } from '../../src/database/clienteScript.js';
import { crearPoolFalso } from '../_ayudas/poolFalso.js';

const verbos = (client) => client.llamadas.map((l) => l.sql);

test('migraciones: todas las de la carpeta son nombres válidos', () => {
    const archivos = readdirSync(new URL('../../src/database/migrations/', import.meta.url)).filter((f) => f.endsWith('.sql'));
    assert.ok(archivos.includes('018_ejercicios_clave.sql'));
    for (const archivo of archivos) assert.ok(esNombreMigracionValido(archivo), archivo);
});

test('migraciones: no se aceptan rutas ni otros archivos', () => {
    for (const malo of [undefined, '', '../001_x.sql', '001_x.sql/../../db.js', 'a/001_x.sql', '001_..\\x.sql', '1_x.sql', '001_x.js', '001-x.sql']) {
        assert.equal(esNombreMigracionValido(malo), false, String(malo));
    }
});

test('flags: presencia y valor', () => {
    const flags = leerFlags(['--simular', '--migracion', '018_x.sql', '--restaurar']);
    assert.equal(flags.tiene('simular'), true);
    assert.equal(flags.tiene('forzar'), false);
    assert.equal(flags.valor('migracion'), '018_x.sql');
    assert.equal(flags.valor('restaurar'), null);
    assert.equal(flags.valor('forzar'), null);
});

test('transacción: COMMIT si todo sale bien y ROLLBACK si es una simulación', async () => {
    for (const [simular, cierre] of [[false, 'COMMIT'], [true, 'ROLLBACK']]) {
        const client = crearPoolFalso();
        assert.equal(await enTransaccionScript(client, async () => 7, { simular }), 7);
        assert.deepEqual(verbos(client), ['BEGIN', cierre]);
    }
});

test('transacción: ante un error deshace y propaga el original', async () => {
    const client = crearPoolFalso();
    await assert.rejects(() => enTransaccionScript(client, async () => { throw new Error('falló'); }), { message: 'falló' });
    assert.deepEqual(verbos(client), ['BEGIN', 'ROLLBACK']);
});
