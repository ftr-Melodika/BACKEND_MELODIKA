import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarDatosAgregarMiembros } from '../../../src/modulos/grupo/validadores/validarDatosGrupo.js';

test('miembroIds con un objeto responde 400 y no rompe', () => {
    let codigo;
    const res = { status(c) { codigo = c; return this; }, json() {} };
    validarDatosAgregarMiembros({ params: { id: 'a' }, body: { miembroIds: [{ toString: 1 }] } }, res, () => assert.fail('no debía seguir'));
    assert.equal(codigo, 400);
});
