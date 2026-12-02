import { test, mock, before, after } from 'node:test';
import assert from 'node:assert/strict';
import * as h from '../_ayudas/appControlador.js';

const servicio = h.servicioFalso(['denunciarMensaje', 'listarBloqueados', 'bloquear', 'desbloquear']);
h.mockearModulo(mock, 'services/moderacionService.js', { defaultExport: servicio });
h.mockearSupabase(mock);
const router = (await import(h.rutaSrc('controllers/moderacionController.js'))).default;
let app;
before(async () => { app = await h.levantarApp('/api/perfiles', router); });
after(() => app.cerrar());

const P = h.PERFIL_ID;
const O = h.OTRO_ID;
const G = h.GRUPO_ID;
const M = '44444444-4444-4444-8444-444444444444';
const llamada = (m) => servicio[m].mock.calls.at(-1).arguments;

test('POST denuncia: valida motivo y recorta el detalle', async () => {
    const ruta = `/api/perfiles/${P}/grupos/${G}/mensajes/${M}/denuncia`;
    let r = await app.pedir('POST', ruta, { body: { motivo: 'cualquiera' } });
    assert.equal(r.status, 400);
    r = await app.pedir('POST', ruta, { body: { motivo: 'spam', detalle: 'x'.repeat(501) } });
    assert.equal(r.status, 400);
    r = await app.pedir('POST', ruta, { body: { motivo: 'acoso', detalle: '  me insulta  ' } });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    assert.deepEqual(llamada('denunciarMensaje'), [h.USUARIO.id, P, G, M, { motivo: 'acoso', detalle: 'me insulta' }]);
});

test('POST denuncia con ID de mensaje inválido -> 400', async () => {
    const r = await app.pedir('POST', `/api/perfiles/${P}/grupos/${G}/mensajes/nope/denuncia`, { body: { motivo: 'spam' } });
    assert.equal(r.status, 400);
});

test('bloqueados: listar, bloquear y desbloquear', async () => {
    assert.equal((await app.pedir('GET', `/api/perfiles/${P}/bloqueados`)).status, 200);
    assert.deepEqual(llamada('listarBloqueados'), [h.USUARIO.id, P]);
    assert.equal((await app.pedir('PUT', `/api/perfiles/${P}/bloqueados/${O}`)).status, 200);
    assert.deepEqual(llamada('bloquear'), [h.USUARIO.id, P, O]);
    assert.equal((await app.pedir('DELETE', `/api/perfiles/${P}/bloqueados/${O}`)).status, 200);
    assert.deepEqual(llamada('desbloquear'), [h.USUARIO.id, P, O]);
    assert.equal((await app.pedir('PUT', `/api/perfiles/${P}/bloqueados/nope`)).status, 400);
});
