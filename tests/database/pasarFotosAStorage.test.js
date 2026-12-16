import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

// El script importa Storage; acá se reemplaza por subir/borrar falsos que se le pasan a pasarFotos
mock.module(new URL('../../src/compartido/fotosStorage.js', import.meta.url).href, {
    namedExports: { subirFoto: async () => { throw new Error('no usar'); }, borrarFoto: async () => {}, CARPETA_PERFILES: 'perfiles', CARPETA_GRUPOS: 'grupos' },
});
const { pasarFotos } = await import('../../src/database/migrations/pasarFotosAStorage.js');

// Base falsa: perfiles con 3 fotos en base64 (una cambia en el medio, otra no se puede subir), un grupo con 1
const crearClient = () => {
    const llamadas = [];
    return {
        llamadas,
        async query(sql, params = []) {
            llamadas.push({ sql, params });
            if (/FROM perfiles/.test(sql)) return { rows: [{ id: 'p1', foto: 'data:a' }, { id: 'p2', foto: 'data:b' }, { id: 'p3', foto: 'data:mala' }] };
            if (/FROM chats/.test(sql)) return { rows: [{ id: 'g1', foto: 'data:c' }] };
            if (/^UPDATE/.test(sql)) return { rowCount: params[1] === 'p2' ? 0 : 1 };
            return { rows: [] };
        },
    };
};

test('pasa cada foto en base64, guarda la URL solo si la foto no cambió y sigue si una falla', async () => {
    mock.method(console, 'warn', () => {});
    const client = crearClient();
    const borradas = [];
    const subir = async (carpeta, foto) => { if (foto === 'data:mala') throw new Error('x'); return `https://f/${carpeta}/${foto.slice(5)}.jpg`; };
    const resumen = await pasarFotos(client, { subir, borrar: async (u) => borradas.push(u) });

    assert.deepEqual(resumen, {
        perfiles: { encontradas: 3, pasada: 1, cambiada: 1, fallida: 1 },
        chats: { encontradas: 1, pasada: 1, cambiada: 0, fallida: 0 },
    });
    const updates = client.llamadas.filter(l => /^UPDATE/.test(l.sql));
    assert.match(updates[0].sql, /UPDATE perfiles SET avatar_url = \$1 WHERE id = \$2 AND avatar_url = \$3/);
    assert.deepEqual(updates[0].params, ['https://f/perfiles/a.jpg', 'p1', 'data:a']);
    assert.match(updates.at(-1).sql, /UPDATE chats SET foto_url = \$1/);
    assert.deepEqual(borradas, ['https://f/perfiles/b.jpg'], 'la de p2 cambió en el medio: se borra lo subido');
});

test('con simular solo cuenta: no sube ni cambia nada', async () => {
    const client = crearClient();
    const resumen = await pasarFotos(client, { simular: true, subir: async () => { throw new Error('no debe subir'); } });
    assert.equal(resumen.perfiles.encontradas, 3);
    assert.equal(resumen.chats.encontradas, 1);
    assert.equal(client.llamadas.filter(l => /^UPDATE/.test(l.sql)).length, 0);
});
