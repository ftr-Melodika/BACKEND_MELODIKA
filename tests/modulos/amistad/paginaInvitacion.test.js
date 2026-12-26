import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import paginaInvitacionController from '../../../src/modulos/amistad/controllers/paginaInvitacionController.js';

const TOKEN_INV = 'abcdefghijklmnopqrstuv'; // 22 caracteres

let servidor;
before(async () => {
    const app = express().use(paginaInvitacionController);
    servidor = await new Promise((ok) => { const s = app.listen(0, () => ok(s)); });
});
after(() => { servidor.close(); servidor.closeAllConnections(); });

test('GET /invitar/:token: devuelve la página sin pedir sesión y sin guardarla en caché', async () => {
    const r = await fetch(`http://127.0.0.1:${servidor.address().port}/invitar/${TOKEN_INV}`);
    const html = await r.text();
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type'), /text\/html/);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.equal(r.headers.get('referrer-policy'), 'no-referrer');
    assert.match(html, /Abrir en Melodika/);
    assert.match(html, /melodika:\/\/invitar\//);
});
