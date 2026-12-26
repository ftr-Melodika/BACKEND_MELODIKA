import { test } from 'node:test';
import assert from 'node:assert/strict';
import { documentacionHabilitada } from '../../src/compartido/configDocumentacion.js';

test('en producción la documentación queda cerrada', () => {
    assert.equal(documentacionHabilitada('production'), false);
});

test('en desarrollo (con o sin la variable) la documentación se muestra', () => {
    assert.equal(documentacionHabilitada(undefined), true);
    assert.equal(documentacionHabilitada('development'), true);
});
