import { test } from 'node:test';
import assert from 'node:assert/strict';
import { traducirErrorDB } from '../../src/compartido/errores/erroresComunes.js';
import { mapCambiarPasswordError } from '../../src/modulos/cuenta/errores/cuentaErrores.js';

test('un corte o una saturación de la base responde 503', () => {
    const cortes = [
        { code: 'ECONNRESET' },
        { code: '57P01' },
        { message: 'x', cause: new Error('Connection terminated unexpectedly') },
        { message: 'x', cause: new Error('timeout exceeded when trying to connect') },
        { message: 'x', cause: Object.assign(new Error('MaxClientsInSessionMode: max clients reached'), { code: 'XX000' }) },
    ];
    for (const error of cortes) assert.equal(traducirErrorDB(error)?.codigoEstado, 503);
    assert.equal(traducirErrorDB(new Error('cualquier otra cosa')), null);
});

test('una contraseña débil al cambiarla explica qué pasa', () => {
    const error = Object.assign(new Error('Password is known to be weak'), { status: 422, code: 'weak_password' });
    const { codigoEstado, mensajeUsuario } = mapCambiarPasswordError(error);
    assert.equal(codigoEstado, 400);
    assert.match(mensajeUsuario, /demasiado fácil/);
});
