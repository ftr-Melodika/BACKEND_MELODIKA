import { test, mock, before, after } from 'node:test';
import assert from 'node:assert/strict';
import * as h from '../../_ayudas/appControlador.js';

const denuncias = h.servicioFalso(['denunciarMensaje', 'denunciarPerfil']);
const bloqueos = h.servicioFalso(['listarBloqueados', 'bloquear', 'desbloquear']);
h.mockearModulo(mock, 'modulos/moderacion/services/denunciaService.js', { defaultExport: denuncias });
h.mockearModulo(mock, 'modulos/moderacion/services/bloqueoService.js', { defaultExport: bloqueos });
h.mockearSupabase(mock);
const router = (await import(h.rutaSrc('modulos/moderacion/controllers/moderacionController.js'))).default;
let app;
before(async () => { app = await h.levantarApp('/api/perfiles', router); });
after(() => app.cerrar());

const P = h.PERFIL_ID;
const O = h.OTRO_ID;
const G = h.GRUPO_ID;
const M = '44444444-4444-4444-8444-444444444444';
const RUTA_MENSAJE = `/api/perfiles/${P}/grupos/${G}/mensajes/${M}/denuncia`;
const llamada = (servicio, metodo) => servicio[metodo].mock.calls.at(-1).arguments;

test('denunciar un mensaje: valida el motivo y limpia el detalle', async () => {
    for (const body of [{}, { motivo: 'cualquiera' }, { motivo: 'spam', detalle: 'x'.repeat(501) }, { motivo: 'spam', detalle: 5 }]) {
        assert.equal((await app.pedir('POST', RUTA_MENSAJE, { body })).status, 400);
    }
    const r = await app.pedir('POST', RUTA_MENSAJE, { body: { motivo: 'acoso', detalle: '  me insulta  ' } });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    assert.deepEqual(llamada(denuncias, 'denunciarMensaje'), [h.USUARIO.id, P, G, M, { motivo: 'acoso', detalle: 'me insulta' }]);
});

test('denunciar a una persona: el detalle es opcional', async () => {
    const r = await app.pedir('POST', `/api/perfiles/${P}/denuncias/${O}`, { body: { motivo: 'otro', detalle: null } });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    assert.deepEqual(llamada(denuncias, 'denunciarPerfil'), [h.USUARIO.id, P, O, { motivo: 'otro', detalle: null }]);
});

test('IDs con formato inválido -> 400', async () => {
    const body = { motivo: 'spam' };
    assert.equal((await app.pedir('POST', `/api/perfiles/${P}/grupos/${G}/mensajes/nope/denuncia`, { body })).status, 400);
    assert.equal((await app.pedir('POST', `/api/perfiles/${P}/denuncias/nope`, { body })).status, 400);
    assert.equal((await app.pedir('PUT', `/api/perfiles/${P}/bloqueados/nope`)).status, 400);
});

test('bloqueados: listar, bloquear y desbloquear', async () => {
    assert.equal((await app.pedir('GET', `/api/perfiles/${P}/bloqueados`)).status, 200);
    assert.deepEqual(llamada(bloqueos, 'listarBloqueados'), [h.USUARIO.id, P]);
    assert.equal((await app.pedir('PUT', `/api/perfiles/${P}/bloqueados/${O}`)).status, 200);
    assert.deepEqual(llamada(bloqueos, 'bloquear'), [h.USUARIO.id, P, O]);
    assert.equal((await app.pedir('DELETE', `/api/perfiles/${P}/bloqueados/${O}`)).status, 200);
    assert.deepEqual(llamada(bloqueos, 'desbloquear'), [h.USUARIO.id, P, O]);
});
