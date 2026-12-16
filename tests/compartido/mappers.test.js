import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapCursoError } from '../../src/modulos/curso/errores/cursoErrores.js';
import { mapCancionError } from '../../src/modulos/cancion/errores/cancionErrores.js';
import { mapPerfilError } from '../../src/modulos/perfil/errores/perfilErrores.js';
import { mapRankingError } from '../../src/modulos/ranking/errores/rankingErrores.js';
import { mapGrupoError } from '../../src/modulos/grupo/errores/grupoErrores.js';
import { mapLoginError, mapEliminarCuentaError, mapCambiarPasswordError, mapRefrescarError, mapRegisterError, mapConfirmarEliminacionError } from '../../src/modulos/cuenta/errores/cuentaErrores.js';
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

test('cursos: curso bloqueado 403, y la lección ya completada lleva su código fijo', () => {
    assert.deepEqual(mapCursoError(new Error('El curso todavía está bloqueado.')),
        { codigoEstado: 403, mensajeUsuario: 'Completá los cursos anteriores antes de hacer este.' });
    assert.deepEqual(mapCursoError(new Error('Ya habías reclamado el XP de este ejercicio.')), {
        codigoEstado: 400,
        mensajeUsuario: 'El progreso de este ejercicio ya fue registrado previamente.',
        codigo: 'LECCION_YA_COMPLETADA',
    });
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

test('eliminar desde la web: código válido sin pedido vigente -> 400 con su mensaje; el resto como antes', () => {
    assert.deepEqual(mapConfirmarEliminacionError(Object.assign(new Error('Sin solicitud de eliminación vigente'), { status: 400 })),
        { codigoEstado: 400, mensajeUsuario: 'Este enlace no sirve para eliminar la cuenta. Pedí uno nuevo desde la página de eliminación.' });
    assert.equal(mapConfirmarEliminacionError(Object.assign(new Error('Enlace de eliminación inválido'), { status: 400 })).mensajeUsuario,
        'El enlace venció o ya se usó. Pedí uno nuevo.');
    assert.equal(mapConfirmarEliminacionError(new Error('No se pudo registrar o revisar el pedido de eliminación de la cuenta')).codigoEstado, 500);
});

test('perfil y grupo: foto que no se pudo guardar -> 503 con el mismo mensaje', () => {
    const error = Object.assign(new Error('No se pudo guardar la foto'), { status: 503 });
    const esperado = { codigoEstado: 503, mensajeUsuario: 'No pudimos guardar la foto. Probá de nuevo en un rato.' };
    assert.deepEqual(mapPerfilError(error), esperado);
    assert.deepEqual(mapGrupoError(error), esperado);
});

test('perfil: nombre nuevo ofensivo -> 400 con el mismo mensaje que el filtro', () => {
    assert.deepEqual(mapPerfilError(Object.assign(new Error('Nombre de perfil ofensivo'), { status: 400 })),
        { codigoEstado: 400, mensajeUsuario: 'El nombre tiene palabras que no están permitidas.' });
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
    const sinConexion = Object.assign(new Error('Sin conexión con el servicio de cuentas'), { status: 503 });
    for (const mapper of [mapLoginError, mapRegisterError]) {
        assert.equal(mapper(sinConexion).codigoEstado, 503);
        assert.equal(mapper(sinConexion).mensajeUsuario, 'No pudimos conectarnos. Probá de nuevo en un rato.');
    }
    assert.deepEqual(mapRefrescarError(sinConexion),
        { codigoEstado: 503, mensajeUsuario: 'No pudimos conectarnos. Probá de nuevo en un rato.' });
});

test('perfiles: los fallos de la base al editar o eliminar dan 503, no un 500 genérico', () => {
    for (const texto of ['No se pudo eliminar el perfil en la base de datos', 'No se pudo actualizar el perfil en la base de datos']) {
        assert.equal(mapPerfilError(new Error(texto)).codigoEstado, 503, texto);
    }
});

test('perfil: username repetido con el índice de la 019 sigue siendo "usuario en uso"', () => {
    const r = mapPerfilError({ code: '23505', constraint: 'perfiles_username_activo_unico', message: 'x' });
    assert.deepEqual(r, { codigoEstado: 409, mensajeUsuario: 'El nombre de usuario ya está en uso.' });
});

test('registro: reconoce el status 422 y los códigos de Supabase', () => {
    const registrado = 'El correo electrónico ya está registrado.';
    assert.equal(mapRegisterError({ status: 422, message: 'User already registered' }).mensajeUsuario, registrado);
    assert.deepEqual(mapRegisterError({ status: 422, message: 'x', code: 'user_already_exists' }),
        { codigoEstado: 422, mensajeUsuario: registrado });
    assert.match(mapRegisterError({ status: 422, message: 'x', code: 'weak_password' }).mensajeUsuario, /contraseña/);
});

test('contraseña: sin conexión -> 503 y demasiados intentos -> 429, al cambiarla y al eliminar la cuenta', () => {
    for (const mapper of [mapCambiarPasswordError, mapEliminarCuentaError]) {
        assert.deepEqual(mapper(new Error('Sin conexión con el servicio de cuentas')),
            { codigoEstado: 503, mensajeUsuario: 'No pudimos conectarnos. Probá de nuevo en un rato.' });
        assert.deepEqual(mapper(new Error('Demasiados intentos con la contraseña')),
            { codigoEstado: 429, mensajeUsuario: 'Demasiados intentos. Por favor, esperá unos minutos.' });
    }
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
