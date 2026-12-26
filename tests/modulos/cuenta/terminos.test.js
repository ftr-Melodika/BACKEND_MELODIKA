import { test, mock, before, after } from 'node:test';
import assert from 'node:assert/strict';
import * as h from '../../_ayudas/appControlador.js';
import { instalarPoolFalso } from '../../_ayudas/poolFalso.js';

const pool = instalarPoolFalso(mock);
h.mockearSupabase(mock);

let fila = { terminos_version: null, terminos_aceptados_en: null };
pool.responder(/FROM cuentas WHERE auth_id/, () => ({ rows: fila ? [fila] : [] }));
pool.responder(/UPDATE cuentas/, () => ({ rows: [{ terminos_version: '2026-12-02', terminos_aceptados_en: '2026-12-25T00:00:00.000Z' }] }));

let app;
before(async () => {
    const router = (await import(h.rutaSrc('modulos/cuenta/controllers/cuentaController.js'))).default;
    app = await h.levantarApp('/api/cuentas', router);
});
after(() => app.cerrar());

test('sin aceptar: avisa y dice cuál es la versión vigente', async () => {
    const r = await app.pedir('GET', '/api/cuentas/terminos');
    assert.equal(r.status, 200);
    assert.deepEqual(r.json.data, { aceptados: false, versionVigente: '2026-12-02', aceptadosEn: null });
});

test('una versión vieja aceptada no cuenta', async () => {
    fila = { terminos_version: '2025-01-01', terminos_aceptados_en: '2025-01-02T00:00:00.000Z' };
    const r = await app.pedir('GET', '/api/cuentas/terminos');
    assert.equal(r.json.data.aceptados, false);
});

test('aceptar la versión vigente la guarda para la cuenta del token', async () => {
    const r = await app.pedir('POST', '/api/cuentas/terminos', { body: { version: '2026-12-02' } });
    assert.equal(r.status, 200);
    assert.equal(r.json.data.aceptados, true);
    assert.deepEqual(pool.llamadas.at(-1).params, [h.USUARIO.id, '2026-12-02']);
});

test('errores: sin versión, versión vieja, sin token y cuenta inexistente', async () => {
    assert.equal((await app.pedir('POST', '/api/cuentas/terminos', { body: {} })).status, 400);
    const vieja = await app.pedir('POST', '/api/cuentas/terminos', { body: { version: '2025-01-01' } });
    assert.equal(vieja.status, 409);
    assert.match(vieja.json.message, /términos cambiaron/);
    assert.equal((await app.pedir('GET', '/api/cuentas/terminos', { token: null })).status, 401);
    fila = null;
    assert.equal((await app.pedir('GET', '/api/cuentas/terminos')).status, 404);
});
