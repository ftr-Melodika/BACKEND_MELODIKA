import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// Cliente de Supabase falso: anota lo que se sube y se borra
const URL_BASE = 'https://x.supabase.co/storage/v1/object/public/fotos/';
const storage = { subidas: [], borradas: [], errorSubida: null, errorBorrado: null };
const bucketFalso = {
    upload: async (ruta, datos, opciones) => { storage.subidas.push({ ruta, datos, opciones }); return { error: storage.errorSubida }; },
    getPublicUrl: (ruta) => ({ data: { publicUrl: URL_BASE + ruta } }),
    remove: async (rutas) => { storage.borradas.push(...rutas); return { error: storage.errorBorrado }; },
};
mock.module(new URL('../../src/database/supabase.js', import.meta.url).href, {
    namedExports: { supabaseServicio: { storage: { from: (bucket) => { assert.equal(bucket, 'fotos'); return bucketFalso; } } } },
});

const { subirFoto, borrarFoto, deshacerFotoSiFalla, esFotoEnBase64 } = await import('../../src/compartido/fotosStorage.js');

beforeEach(() => {
    Object.assign(storage, { subidas: [], borradas: [], errorSubida: null, errorBorrado: null });
    mock.method(console, 'warn', () => {});
});

test('esFotoEnBase64 distingue una foto nueva de una URL guardada', () => {
    assert.equal(esFotoEnBase64('data:image/png;base64,AAAA'), true);
    for (const valor of [URL_BASE + 'perfiles/a.jpg', '', null, undefined, 5]) assert.equal(esFotoEnBase64(valor), false);
});

test('subirFoto guarda el archivo con nombre nuevo, su tipo y caché larga, y devuelve la URL pública', async () => {
    const url1 = await subirFoto('perfiles', 'data:image/jpeg;base64,/9j/AA==');
    const url2 = await subirFoto('grupos', 'data:image/webp;base64,UklGRg==');
    const [primera, segunda] = storage.subidas;
    assert.match(primera.ruta, /^perfiles\/[0-9a-f-]{36}\.jpg$/);
    assert.match(segunda.ruta, /^grupos\/[0-9a-f-]{36}\.webp$/);
    assert.deepEqual([...primera.datos], [0xff, 0xd8, 0xff, 0x00]);
    assert.equal(primera.opciones.contentType, 'image/jpeg');
    assert.equal(primera.opciones.upsert, false);
    assert.equal(primera.opciones.cacheControl, String(365 * 24 * 60 * 60));
    assert.equal(url1, URL_BASE + primera.ruta);
    assert.equal(url2, URL_BASE + segunda.ruta);
});

test('subirFoto lanza 503 "No se pudo guardar la foto" si Storage falla o el formato no es el esperado', async () => {
    storage.errorSubida = { statusCode: '500', name: 'StorageApiError' };
    await assert.rejects(() => subirFoto('perfiles', 'data:image/jpeg;base64,AAAA'), { status: 503, message: 'No se pudo guardar la foto' });
    storage.errorSubida = null;
    await assert.rejects(() => subirFoto('perfiles', 'data:image/gif;base64,AAAA'), { status: 503 });
});

test('borrarFoto solo borra archivos del bucket y nunca lanza', async () => {
    await borrarFoto(URL_BASE + 'perfiles/abc.jpg');
    await borrarFoto('data:image/jpeg;base64,AAAA');
    await borrarFoto('https://lh3.googleusercontent.com/foto');
    await borrarFoto(null);
    assert.deepEqual(storage.borradas, ['perfiles/abc.jpg']);

    storage.errorBorrado = { statusCode: '500' };
    await borrarFoto(URL_BASE + 'grupos/x.png');
    bucketFalso.remove = async () => { throw new Error('red caída'); };
    await borrarFoto(URL_BASE + 'grupos/y.png');
});

test('deshacerFotoSiFalla devuelve lo guardado, o borra la foto subida y relanza el error', async () => {
    bucketFalso.remove = async (rutas) => { storage.borradas.push(...rutas); return { error: null }; };
    assert.equal(await deshacerFotoSiFalla(URL_BASE + 'perfiles/a.jpg', async () => 'ok'), 'ok');
    assert.deepEqual(storage.borradas, []);
    await assert.rejects(() => deshacerFotoSiFalla(URL_BASE + 'perfiles/a.jpg', async () => { throw new Error('BD'); }), { message: 'BD' });
    assert.deepEqual(storage.borradas, ['perfiles/a.jpg']);
});
