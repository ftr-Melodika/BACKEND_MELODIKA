import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapCursoError } from '../../src/modulos/curso/errores/cursoErrores.js';
import { mapCancionError } from '../../src/modulos/cancion/errores/cancionErrores.js';
import { mapPerfilError } from '../../src/modulos/perfil/errores/perfilErrores.js';
import { mapRankingError } from '../../src/modulos/ranking/errores/rankingErrores.js';
import { mapLoginError, mapEliminarCuentaError, mapCambiarPasswordError, mapRefrescarError } from '../../src/modulos/cuenta/errores/cuentaErrores.js';
import { traducirErrorDB } from '../../src/compartido/errores/erroresComunes.js';

test('errores comunes de la base: conexión caída, ID inválido, sin código conocido', () => {
    assert.equal(traducirErrorDB({ code: 'ECONNREFUSED' }).codigoEstado, 503);
    assert.equal(traducirErrorDB({ cause: { code: 'ETIMEDOUT' } }).codigoEstado, 503);
    assert.equal(traducirErrorDB({ code: '22P02' }).codigoEstado, 400);
    assert.equal(traducirErrorDB({ code: '22P02' }, { mensajeIdInvalido: 'X' }).mensajeUsuario, 'X');
    assert.equal(traducirErrorDB({ code: '99999' }), null);
});

test('cursos: lección bloqueada, curso no encontrado y XP ya reclamado', () => {
    assert.deepEqual(mapCursoError(new Error('La lección todavía está bloqueada.')),
        { codigoEstado: 403, mensajeUsuario: 'Completá las lecciones anteriores antes de hacer esta.' });
    assert.equal(mapCursoError(new Error('Curso no encontrado.')).codigoEstado, 404);
    assert.equal(mapCursoError(new Error('Ya habías reclamado el XP de este ejercicio.')).codigoEstado, 400);
});

test('cursos: error desconocido sin status -> 500 con mensaje genérico (no expone el texto interno)', () => {
    const r = mapCursoError(new Error('algo interno raro'));
    assert.equal(r.codigoEstado, 500);
    assert.ok(!r.mensajeUsuario.includes('interno raro'));
});

test('canciones: no encontrada y error interno', () => {
    assert.equal(mapCancionError(Object.assign(new Error('Canción no encontrada.'), { status: 404 })).codigoEstado, 404);
    assert.equal(mapCancionError(new Error('boom')).codigoEstado, 500);
});

test('perfiles: acceso denegado y nombre de usuario repetido (23505)', () => {
    assert.equal(mapPerfilError(new Error('Acceso denegado al perfil')).codigoEstado, 403);
    assert.deepEqual(mapPerfilError({ code: '23505', message: 'x' }),
        { codigoEstado: 409, mensajeUsuario: 'El nombre de usuario ya está en uso.' });
});

test('perfil: nombre repetido en la cuenta (índice de la 012) -> 409 con el mensaje del nombre, no del username', () => {
    const porIndice = mapPerfilError({ code: '23505', constraint: 'perfiles_cuenta_nombre_unico', message: 'x' });
    assert.deepEqual(porIndice, mapPerfilError(new Error('Ya tienes un perfil con este nombre')));
    assert.equal(porIndice.codigoEstado, 409);
});

test('ranking: reglas propias y pertenencia al grupo', () => {
    assert.equal(mapRankingError(new Error('El grupo ya tiene un ranking')).codigoEstado, 409);
    assert.equal(mapRankingError(new Error('No sos miembro de este grupo')).codigoEstado, 403);
    assert.equal(mapRankingError({ code: '23503', message: 'x' }).codigoEstado, 400);
});

test('login: credenciales incorrectas', () => {
    const r = mapLoginError(Object.assign(new Error('Invalid login credentials'), { status: 400 }));
    assert.equal(r.codigoEstado, 400);
    assert.equal(r.mensajeUsuario, 'El correo electrónico o la contraseña son incorrectos.');
});

test('eliminar cuenta y cambiar contraseña: faltante, incorrecta y sin contraseña (Google)', () => {
    assert.equal(mapEliminarCuentaError(new Error('Falta la contraseña para confirmar')).codigoEstado, 400);
    assert.equal(mapEliminarCuentaError(new Error('Contraseña incorrecta')).codigoEstado, 403);
    assert.equal(mapCambiarPasswordError(new Error('Contraseña incorrecta')).mensajeUsuario, 'La contraseña actual es incorrecta.');
    assert.equal(mapCambiarPasswordError(new Error('La cuenta no usa contraseña')).codigoEstado, 400);
    assert.equal(mapCambiarPasswordError(new Error('otra cosa')).codigoEstado, 500);
});

test('perfiles: operación fallida de perfiles se traduce a 500 con texto propio', () => {
    const r = mapPerfilError(new Error('No se pudo completar la operación con los perfiles.'));
    assert.equal(r.codigoEstado, 500);
    assert.equal(r.mensajeUsuario, 'Hubo un problema al procesar la solicitud. Intentá de nuevo más tarde.');
});

test('refresh: sesión inválida -> 401 con el mismo texto de siempre', () => {
    const r = mapRefrescarError(Object.assign(new Error('Sesión inválida, iniciá sesión de nuevo'), { status: 401 }));
    assert.deepEqual(r, { codigoEstado: 401, mensajeUsuario: 'Sesión inválida, iniciá sesión de nuevo' });
    assert.equal(mapRefrescarError(new Error('boom')).codigoEstado, 500);
});

test('cursos: errores de acceso al perfil se traducen por erroresComunes', () => {
    assert.equal(mapCursoError(new Error('El perfil no existe')).codigoEstado, 404);
    assert.equal(mapCursoError(new Error('Acceso denegado al perfil')).codigoEstado, 403);
    assert.equal(mapCursoError(new Error('El perfil se encuentra eliminado')).codigoEstado, 400);
    assert.equal(mapCursoError(new Error('Cuenta no encontrada')).codigoEstado, 404);
});

test('mapRankingError: cambios inválidos -> 400 con mensaje claro', () => {
    const r = mapRankingError(Object.assign(new Error('Los cambios del ranking no son válidos'), { status: 400 }));
    assert.equal(r.codigoEstado, 400);
    assert.match(r.mensajeUsuario, /nombre/);
});
