import { test, mock, before, after } from 'node:test';
import assert from 'node:assert/strict';
import * as h from '../../_ayudas/appControlador.js';

const servicio = h.servicioFalso(['login', 'refrescarSesion', 'cerrarSesion', 'registrar', 'eliminarCuenta', 'cambiarPassword', 'solicitarEliminacion', 'confirmarEliminacion', 'solicitarRecuperacionPassword', 'restablecerPassword']);
servicio.tieneContraseña = mock.fn(() => true);
h.mockearModulo(mock, 'modulos/cuenta/services/cuentaService.js', { defaultExport: h.claseFalsa(servicio) });
const supabaseFalso = h.mockearSupabase(mock);
const router = (await import(h.rutaSrc('modulos/cuenta/controllers/cuentaController.js'))).default;
let app;
before(async () => { app = await h.levantarApp('/api/cuentas', router); });
after(() => app.cerrar());

const llamada = (metodo) => servicio[metodo].mock.calls.at(-1).arguments;
const fallar = (metodo, error) => servicio[metodo].mock.mockImplementationOnce(async () => { throw error; });
const registroOk = { email: 'ana@correo.com', password: 'Abcde!', nombre: 'Ana', fecha_nacimiento: '2000-01-31' };

test('GET /yo: devuelve la cuenta pública con proveedor y tienePassword', async () => {
    const r = await app.pedir('GET', '/api/cuentas/yo');
    assert.equal(r.status, 200);
    assert.deepEqual(r.json.data.cuenta, {
        id: h.USUARIO.id, email: h.USUARIO.email, metadata: h.USUARIO.user_metadata, proveedor: 'email', tienePassword: true,
    });
    assert.equal(r.json.message, 'Cuenta obtenida correctamente.');
});

test('GET /yo: sin token -> 401', async () => {
    assert.equal((await app.pedir('GET', '/api/cuentas/yo', { token: null })).status, 401);
});

test('DELETE /yo: pasa el usuario y la contraseña al service', async () => {
    const r = await app.pedir('DELETE', '/api/cuentas/yo', { body: { password: 'Abcde!' } });
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { success: true, message: 'Cuenta eliminada correctamente.', data: null });
    const [user, password] = llamada('eliminarCuenta');
    assert.equal(user.id, h.USUARIO.id);
    assert.equal(password, 'Abcde!');
});

test('DELETE /yo sin body: la contraseña llega undefined (cuentas de Google)', async () => {
    const r = await app.pedir('DELETE', '/api/cuentas/yo');
    assert.equal(r.status, 200);
    assert.equal(llamada('eliminarCuenta')[1], undefined);
});

test('DELETE /yo: olvida el token, así el siguiente pedido vuelve a consultar a Supabase', async () => {
    await app.pedir('GET', '/api/cuentas/yo');
    await app.pedir('DELETE', '/api/cuentas/yo');
    const antes = supabaseFalso.consultas.length;
    await app.pedir('GET', '/api/cuentas/yo');
    assert.equal(supabaseFalso.consultas.length, antes + 1);
});

test('DELETE /yo: sin token -> 401', async () => {
    assert.equal((await app.pedir('DELETE', '/api/cuentas/yo', { token: null })).status, 401);
});

test('DELETE /yo: errores del service salen por mapEliminarCuentaError', async () => {
    fallar('eliminarCuenta', new Error('Contraseña incorrecta'));
    let r = await app.pedir('DELETE', '/api/cuentas/yo', { body: { password: 'x' } });
    assert.equal(r.status, 403);
    assert.equal(r.json.message, 'La contraseña es incorrecta.');
    fallar('eliminarCuenta', new Error('Falta la contraseña para confirmar'));
    r = await app.pedir('DELETE', '/api/cuentas/yo');
    assert.equal(r.status, 400);
    fallar('eliminarCuenta', new Error('raro'));
    r = await app.pedir('DELETE', '/api/cuentas/yo');
    assert.equal(r.status, 500);
    assert.equal(r.json.message, 'No se pudo eliminar la cuenta. Intentá de nuevo más tarde.');
});

test('PUT /yo/password: válido -> 200 y el service recibe usuario, actual y nueva', async () => {
    const r = await app.pedir('PUT', '/api/cuentas/yo/password', { body: { passwordActual: 'Vieja1!', passwordNueva: 'Nueva1!' } });
    assert.equal(r.status, 200);
    assert.equal(r.json.message, 'Contraseña actualizada correctamente.');
    const [user, actual, nueva, token] = llamada('cambiarPassword');
    assert.deepEqual([user.id, actual, nueva, token], [h.USUARIO.id, 'Vieja1!', 'Nueva1!', h.TOKEN_OK]);
});

test('PUT /yo/password: validador corta con 400 sin llamar al service', async () => {
    const antes = servicio.cambiarPassword.mock.callCount();
    const r = await app.pedir('PUT', '/api/cuentas/yo/password', { body: { passwordActual: 'Vieja1!' } });
    assert.equal(r.status, 400);
    assert.equal(r.json.success, false);
    assert.equal(servicio.cambiarPassword.mock.callCount(), antes);
});

test('PUT /yo/password: sin token -> 401', async () => {
    assert.equal((await app.pedir('PUT', '/api/cuentas/yo/password', { token: null, body: {} })).status, 401);
});

test('PUT /yo/password: errores del service salen por mapCambiarPasswordError (no el de eliminar)', async () => {
    fallar('cambiarPassword', new Error('Contraseña incorrecta'));
    const r = await app.pedir('PUT', '/api/cuentas/yo/password', { body: { passwordActual: 'Vieja1!', passwordNueva: 'Nueva1!' } });
    assert.equal(r.status, 403);
    assert.equal(r.json.message, 'La contraseña actual es incorrecta.');
});

test('PUT /yo/password: si no se pudo confirmar el cambio -> 503 con su propio mensaje', async () => {
    fallar('cambiarPassword', Object.assign(new Error('Cambio de contraseña sin confirmar'), { status: 503 }));
    const r = await app.pedir('PUT', '/api/cuentas/yo/password', { body: { passwordActual: 'Vieja1!', passwordNueva: 'Nueva1!' } });
    assert.equal(r.status, 503);
    assert.equal(r.json.message, 'No pudimos confirmar el cambio. Probá entrar con la contraseña nueva antes de intentarlo otra vez.');
});

test('POST /login: válido -> 200 con token, refreshToken, expiresAt y cuenta pública', async () => {
    servicio.login.mock.mockImplementationOnce(async () => ({ token: 't', refreshToken: 'r', expiresAt: 123, user: h.USUARIO }));
    const r = await app.pedir('POST', '/api/cuentas/login', { token: null, body: { email: 'ana@correo.com', password: 'Abcde!' } });
    assert.equal(r.status, 200);
    assert.equal(r.json.message, 'logueado correctamente');
    assert.equal(r.json.data.token, 't');
    assert.equal(r.json.data.refreshToken, 'r');
    assert.equal(r.json.data.expiresAt, 123);
    assert.equal(r.json.data.cuenta.email, h.USUARIO.email);
    assert.equal(r.json.data.cuenta.tienePassword, true);
    assert.deepEqual(llamada('login'), ['ana@correo.com', 'Abcde!']);
});

test('POST /login: email o contraseña faltante -> 400 del validador', async () => {
    let r = await app.pedir('POST', '/api/cuentas/login', { token: null, body: { password: 'x' } });
    assert.equal(r.status, 400);
    assert.equal(r.json.message, 'Email mal ingresado');
    r = await app.pedir('POST', '/api/cuentas/login', { token: null, body: { email: 'a@b.com', password: '  ' } });
    assert.equal(r.status, 400);
    assert.equal(r.json.message, 'Contraseña mal ingresada');
});

test('POST /login sin body JSON: responde 400 (body ausente)', async () => {
    const r = await app.pedir('POST', '/api/cuentas/login', { token: null });
    assert.equal(r.status, 400);
    assert.equal(r.json.success, false);
});

test('POST /login: credenciales inválidas -> mapLoginError (400)', async () => {
    fallar('login', Object.assign(new Error('Invalid login credentials'), { status: 400 }));
    const r = await app.pedir('POST', '/api/cuentas/login', { token: null, body: { email: 'a@b.com', password: 'mala' } });
    assert.equal(r.status, 400);
    assert.equal(r.json.message, 'El correo electrónico o la contraseña son incorrectos.');
});

test('POST /refresh: recorta el token y responde con la sesión nueva (sin cuenta)', async () => {
    servicio.refrescarSesion.mock.mockImplementationOnce(async () => ({ token: 't2', refreshToken: 'r2', expiresAt: 9 }));
    const r = await app.pedir('POST', '/api/cuentas/refresh', { token: null, body: { refreshToken: '  abc  ' } });
    assert.equal(r.status, 200);
    assert.deepEqual(r.json.data, { token: 't2', refreshToken: 'r2', expiresAt: 9 });
    assert.equal(r.json.message, 'sesión renovada');
    assert.deepEqual(llamada('refrescarSesion'), ['abc']);
});

test('POST /refresh: falta refreshToken -> 400', async () => {
    const r = await app.pedir('POST', '/api/cuentas/refresh', { token: null, body: { refreshToken: '   ' } });
    assert.equal(r.status, 400);
    assert.equal(r.json.message, 'refreshToken requerido');
});

test('POST /refresh: un error inesperado no muestra su texto interno', async () => {
    fallar('refrescarSesion', new Error('detalle interno'));
    const r = await app.pedir('POST', '/api/cuentas/refresh', { token: null, body: { refreshToken: 'abc' } });
    assert.equal(r.status, 500);
    assert.equal(r.json.message, 'No se pudo renovar la sesión.');
});

test('POST /refresh: sin conexión con Supabase -> 503', async () => {
    fallar('refrescarSesion', Object.assign(new Error('Sin conexión con el servicio de cuentas'), { status: 503 }));
    const r = await app.pedir('POST', '/api/cuentas/refresh', { token: null, body: { refreshToken: 'abc' } });
    assert.equal(r.status, 503);
    assert.equal(r.json.message, 'No pudimos conectarnos. Probá de nuevo en un rato.');
});

test('POST /registrar: válido -> 201 con el usuario; el service recibe el body sin la fecha', async () => {
    servicio.registrar.mock.mockImplementationOnce(async () => ({ user: { id: 'u1', email: 'ana@correo.com', secreto: 'no' } }));
    const r = await app.pedir('POST', '/api/cuentas/registrar', { token: null, body: registroOk });
    assert.equal(r.status, 201);
    assert.deepEqual(r.json, {
        success: true, message: '¡Usuario registrado con éxito!',
        data: { usuario: { id: 'u1', email: 'ana@correo.com' } },
    });
    const { fecha_nacimiento, ...sinFecha } = registroOk;
    assert.deepEqual(llamada('registrar')[0], sinFecha);
});

test('POST /registrar: datos incompletos -> 400 sin llamar al service', async () => {
    const antes = servicio.registrar.mock.callCount();
    const r = await app.pedir('POST', '/api/cuentas/registrar', { token: null, body: { email: 'a@b.com' } });
    assert.equal(r.status, 400);
    assert.equal(servicio.registrar.mock.callCount(), antes);
});

test('POST /registrar: correo repetido -> mapRegisterError', async () => {
    fallar('registrar', Object.assign(new Error('User already registered'), { status: 400 }));
    const r = await app.pedir('POST', '/api/cuentas/registrar', { token: null, body: registroOk });
    assert.equal(r.status, 400);
    assert.equal(r.json.message, 'El correo electrónico ya está registrado.');
});

test('POST /registrar: rate limit -> 429', async () => {
    fallar('registrar', Object.assign(new Error('email rate limit exceeded'), { status: 429 }));
    const r = await app.pedir('POST', '/api/cuentas/registrar', { token: null, body: registroOk });
    assert.equal(r.status, 429);
});

test('registrar y login sin body o con tipos incorrectos -> 400 (nunca 500)', async () => {
    for (const [ruta, body] of [['/api/cuentas/registrar', undefined], ['/api/cuentas/registrar', { email: 123, password: 1, nombre: 2 }], ['/api/cuentas/login', undefined], ['/api/cuentas/login', { email: 123, password: 456 }]]) {
        const r = await app.pedir('POST', ruta, { token: null, body });
        assert.equal(r.status, 400, `${ruta} ${JSON.stringify(body)}`);
    }
});

test('POST /logout: con token de acceso y refreshToken -> 200 y el service los recibe', async () => {
    const r = await app.pedir('POST', '/api/cuentas/logout', { body: { refreshToken: '  rt  ' } });
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { success: true, message: 'Sesión cerrada correctamente.', data: null });
    const [accessToken, refreshToken] = llamada('cerrarSesion');
    assert.ok(accessToken);
    assert.equal(refreshToken, 'rt');
});

test('POST /logout: sin token ni body también responde 200 (idempotente)', async () => {
    const r = await app.pedir('POST', '/api/cuentas/logout', { token: null });
    assert.equal(r.status, 200);
    assert.equal(r.json.success, true);
    assert.deepEqual(llamada('cerrarSesion'), [null, null]);
});

test('POST /logout: con solo refreshToken (access vencido) -> 200', async () => {
    const r = await app.pedir('POST', '/api/cuentas/logout', { token: null, body: { refreshToken: 'rt' } });
    assert.equal(r.status, 200);
    assert.deepEqual(llamada('cerrarSesion'), [null, 'rt']);
});

test('POST /logout: refreshToken que no es texto -> 400', async () => {
    const r = await app.pedir('POST', '/api/cuentas/logout', { token: null, body: { refreshToken: 123 } });
    assert.equal(r.status, 400);
    assert.equal(r.json.success, false);
});

test('POST /password/recuperar: sin token -> 200 con mensaje neutro y el email recortado', async () => {
    const r = await app.pedir('POST', '/api/cuentas/password/recuperar', { token: null, body: { email: '  ana@correo.com  ' } });
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, {
        success: true,
        message: 'Si hay una cuenta con ese email, te mandamos un enlace para cambiar la contraseña. Revisá también el spam.',
        data: null,
    });
    assert.deepEqual(llamada('solicitarRecuperacionPassword'), ['ana@correo.com']);
});

test('POST /password/recuperar: email ausente o mal formado -> 400 sin llamar al service', async () => {
    const antes = servicio.solicitarRecuperacionPassword.mock.callCount();
    for (const body of [undefined, {}, { email: 'ana' }, { email: 123 }]) {
        const r = await app.pedir('POST', '/api/cuentas/password/recuperar', { token: null, body });
        assert.equal(r.status, 400, JSON.stringify(body));
        assert.equal(r.json.message, 'Ingresá un email válido.');
    }
    assert.equal(servicio.solicitarRecuperacionPassword.mock.callCount(), antes);
});

test('POST /password/recuperar: sin conexión -> 503 con su mensaje', async () => {
    fallar('solicitarRecuperacionPassword', Object.assign(new Error('Sin conexión con el servicio de cuentas'), { status: 503 }));
    const r = await app.pedir('POST', '/api/cuentas/password/recuperar', { token: null, body: { email: 'ana@correo.com' } });
    assert.equal(r.status, 503);
    assert.equal(r.json.message, 'No pudimos mandar el mail. Probá de nuevo en un rato.');
});

test('POST /eliminacion/solicitar: mensaje neutro; al cuarto pedido del mismo email -> 429', async () => {
    const pedir = (email) => app.pedir('POST', '/api/cuentas/eliminacion/solicitar', { token: null, body: { email } });
    assert.equal((await pedir('ana')).status, 400);
    const r = await pedir(' ana@correo.com ');
    assert.equal(r.status, 200);
    assert.match(r.json.message, /^Si hay una cuenta con ese email/);
    assert.deepEqual(llamada('solicitarEliminacion'), ['ana@correo.com']);
    await pedir('ANA@correo.com');
    await pedir('ana@correo.com');
    assert.equal((await pedir('ana@correo.com')).status, 429);
    assert.equal((await pedir('otra@correo.com')).status, 200);
});

test('POST /eliminacion/confirmar: con código borra; sin código -> 400; vencido -> su mensaje', async () => {
    const pedir = (body) => app.pedir('POST', '/api/cuentas/eliminacion/confirmar', { token: null, body });
    assert.equal((await pedir({})).status, 400);
    assert.equal((await pedir({ tokenHash: ' H ' })).status, 200);
    assert.deepEqual(llamada('confirmarEliminacion'), ['H']);
    fallar('confirmarEliminacion', Object.assign(new Error('Enlace de eliminación inválido'), { status: 400 }));
    const r = await pedir({ tokenHash: 'H' });
    assert.equal(r.status, 400);
    assert.equal(r.json.message, 'El enlace venció o ya se usó. Pedí uno nuevo.');
    fallar('confirmarEliminacion', Object.assign(new Error('Sin solicitud de eliminación vigente'), { status: 400 }));
    const sinPedido = await pedir({ tokenHash: 'H' });
    assert.equal(sinPedido.status, 400);
    assert.equal(sinPedido.json.message, 'Este enlace no sirve para eliminar la cuenta. Pedí uno nuevo desde la página de eliminación.');
});

const restablecerOk = { tokenHash: 'codigo', passwordNueva: 'Nueva1!' };

test('POST /password/restablecer: válido -> 200 y el service recibe código y contraseña', async () => {
    const r = await app.pedir('POST', '/api/cuentas/password/restablecer', { token: null, body: restablecerOk });
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { success: true, message: 'Contraseña actualizada correctamente.', data: null });
    assert.deepEqual(llamada('restablecerPassword'), ['codigo', 'Nueva1!']);
});

test('POST /password/restablecer: sin código o con contraseña inválida -> 400 sin gastar el código', async () => {
    const antes = servicio.restablecerPassword.mock.callCount();
    for (const body of [undefined, { passwordNueva: 'Nueva1!' }, { tokenHash: '  ', passwordNueva: 'Nueva1!' }, { tokenHash: 'c' }, { tokenHash: 'c', passwordNueva: 'abc' }]) {
        const r = await app.pedir('POST', '/api/cuentas/password/restablecer', { token: null, body });
        assert.equal(r.status, 400, JSON.stringify(body));
    }
    assert.equal(servicio.restablecerPassword.mock.callCount(), antes);
});

test('POST /password/restablecer: errores del service salen por su mapper', async () => {
    const casos = [
        ['Enlace de recuperación inválido', 400, 'El enlace venció o ya se usó. Pedí uno nuevo desde la app.'],
        ['Sin conexión con el servicio de cuentas', 503, 'No pudimos conectarnos. Probá de nuevo en un rato.'],
        ['x', 429, 'Demasiados intentos. Por favor, esperá unos minutos.'],
        ['x', 500, 'No pudimos cambiar la contraseña. Pedí un enlace nuevo desde la app.'],
    ];
    for (const [texto, codigo, mensaje] of casos) {
        fallar('restablecerPassword', Object.assign(new Error(texto), { status: codigo }));
        const r = await app.pedir('POST', '/api/cuentas/password/restablecer', { token: null, body: restablecerOk });
        assert.equal(r.status, codigo);
        assert.equal(r.json.message, mensaje);
    }
});
