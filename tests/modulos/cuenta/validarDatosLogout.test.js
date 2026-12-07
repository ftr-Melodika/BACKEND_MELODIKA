import { test } from 'node:test';
import assert from 'node:assert/strict';
import validarDatosLogout from '../../../src/modulos/cuenta/validadores/validarDatosLogout.js';

function ejecutar(req) {
    let resultado = 'next';
    const res = { status: (codigo) => ({ json: (cuerpo) => { resultado = { codigo, ...cuerpo }; } }) };
    validarDatosLogout(req, res, () => {});
    return resultado;
}

test('logout: sin body, sin refreshToken o con texto pasan', () => {
    assert.equal(ejecutar({}), 'next');
    assert.equal(ejecutar({ body: {} }), 'next');
    assert.equal(ejecutar({ body: { refreshToken: null } }), 'next');
    assert.equal(ejecutar({ body: { refreshToken: 'abc' } }), 'next');
});

test('logout: refreshToken que no es texto -> 400', () => {
    for (const refreshToken of [123, true, {}, []]) {
        assert.deepEqual(ejecutar({ body: { refreshToken } }), { codigo: 400, success: false, message: 'refreshToken debe ser texto.' });
    }
});
