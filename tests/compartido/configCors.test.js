import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerOrigenesPermitidos, opcionesCors } from '../../src/compartido/configCors.js';

test('sin variable o vacía: queda abierto (sin lista de orígenes)', () => {
    assert.deepEqual(leerOrigenesPermitidos(undefined), []);
    assert.deepEqual(leerOrigenesPermitidos(''), []);
    assert.deepEqual(opcionesCors(undefined), {});
    assert.deepEqual(opcionesCors('  , '), {});
});

test('lista separada por coma: recorta espacios y descarta vacíos', () => {
    assert.deepEqual(leerOrigenesPermitidos(' https://a.com, http://localhost:8081 ,,'), ['https://a.com', 'http://localhost:8081']);
    assert.deepEqual(opcionesCors('https://a.com'), { origin: ['https://a.com'] });
});
