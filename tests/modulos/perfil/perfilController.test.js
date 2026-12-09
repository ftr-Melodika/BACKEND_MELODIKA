import { test, mock, before, after } from 'node:test';
import assert from 'node:assert/strict';
import * as h from '../../_ayudas/appControlador.js';

const servicio = h.servicioFalso(['chequearRacha', 'registrarMensaje', 'obtenerPerfiles', 'obtenerPerfil', 'crearPerfil', 'eliminarPerfil', 'actualizarPerfil']);
h.mockearModulo(mock, 'modulos/perfil/services/perfilService.js', { defaultExport: servicio });
h.mockearSupabase(mock);
const router = (await import(h.rutaSrc('modulos/perfil/controllers/perfilController.js'))).default;
let app;
before(async () => { app = await h.levantarApp('/api/perfiles', router); });
after(() => app.cerrar());

const P = h.PERFIL_ID;
const llamada = (m) => servicio[m].mock.calls.at(-1).arguments;
const responder = (m, v) => servicio[m].mock.mockImplementationOnce(async () => v);
const fallar = (m, e) => servicio[m].mock.mockImplementationOnce(async () => { throw e; });
const perfilOk = { nombre: '  Ana María ', username: ' Ana_1 ', fecha_nacimiento: '2000-01-31', genero: 'Femenino', pais: ' Argentina ', avatarUrl: 'data:image/jpeg;base64,AAAA', esZurdo: true, extra: 'ignorado' };

test('POST :id/racha: devuelve message y el resultado', async () => {
    responder('chequearRacha', { racha: 3 });
    const r = await app.pedir('POST', `/api/perfiles/${P}/racha`);
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { success: true, message: 'Racha actualizada correctamente.', data: { racha: 3 } });
    assert.deepEqual(llamada('chequearRacha'), [h.USUARIO.id, P]);
});

test('POST :id/racha: perfil sin racha -> 404 por mapPerfilError', async () => {
    fallar('chequearRacha', new Error('Perfil no encontrado para racha'));
    const r = await app.pedir('POST', `/api/perfiles/${P}/racha`);
    assert.equal(r.status, 404);
    assert.equal(r.json.message, 'No se encontró el perfil para actualizar la racha.');
});

test('POST :id/mensajes: 201 y el service recibe tipo y datos recortados', async () => {
    responder('registrarMensaje', { enviado: true });
    const r = await app.pedir('POST', `/api/perfiles/${P}/mensajes`, {
        body: { tipo: 'feedback', categoria: 'ui', mensaje: '  Muy buena la app!  ', nombre: ' Ana ', email: ' ana@correo.com ' },
    });
    assert.equal(r.status, 201);
    assert.deepEqual(r.json, { success: true, message: 'Mensaje recibido.', data: { enviado: true } });
    assert.deepEqual(llamada('registrarMensaje'), [h.USUARIO.id, P, 'feedback', { categoria: 'ui', mensaje: 'Muy buena la app!', nombre: 'Ana', email: 'ana@correo.com' }]);
});

test('POST :id/mensajes: el email de contacto admite dominios cortos', async () => {
    const r = await app.pedir('POST', `/api/perfiles/${P}/mensajes`, { body: { tipo: 'contacto', mensaje: 'mensaje largo ok', email: 'ana@q.com' } });
    assert.equal(r.status, 201);
});

test('POST y PUT: un nombre o username ofensivo -> 400, junto con las demás validaciones', async () => {
    const casos = [
        ['POST', '/api/perfiles/', { nombre: 'Puta', username: 'ana' }, 'El nombre tiene palabras que no están permitidas.'],
        ['POST', '/api/perfiles/', { nombre: 'Ana', username: 'puta' }, 'El username tiene palabras que no están permitidas.'],
        ['PUT', `/api/perfiles/${P}`, { nombre: 'Puta', quitar: ['pais'] }, 'El nombre tiene palabras que no están permitidas.'],
    ];
    for (const [metodo, ruta, body, mensaje] of casos) {
        const r = await app.pedir(metodo, ruta, { body });
        assert.equal(r.status, 400, mensaje);
        assert.equal(r.json.message, mensaje);
    }
});

test('POST :id/mensajes: validaciones -> 400 sin llamar al service', async () => {
    const antes = servicio.registrarMensaje.mock.callCount();
    const casos = [
        [{ tipo: 'otro', mensaje: 'mensaje largo ok' }, 'Tipo de mensaje no válido.'],
        [{ tipo: 'contacto', mensaje: 'corto' }, 'El mensaje debe tener entre 10 y 2000 caracteres.'],
        [{ tipo: 'contacto', mensaje: 'x'.repeat(2001) }, 'El mensaje debe tener entre 10 y 2000 caracteres.'],
        [{ tipo: 'contacto', mensaje: 'mensaje largo ok', categoria: 'c'.repeat(51) }, 'La categoría no es válida.'],
        [{ tipo: 'contacto', mensaje: 'mensaje largo ok', nombre: '   ' }, 'El nombre no es válido.'],
        [{ tipo: 'contacto', mensaje: 'mensaje largo ok', email: 'x' }, 'El email no es válido.'],
    ];
    for (const [body, mensaje] of casos) {
        const r = await app.pedir('POST', `/api/perfiles/${P}/mensajes`, { body });
        assert.equal(r.status, 400, mensaje);
        assert.equal(r.json.message, mensaje);
    }
    assert.equal(servicio.registrarMensaje.mock.callCount(), antes);
});

test('POST :id/mensajes: falla el envío -> 500; límite alcanzado -> 429', async () => {
    const body = { tipo: 'contacto', mensaje: 'mensaje largo ok' };
    fallar('registrarMensaje', new Error('No se pudo enviar el mensaje. Probá de nuevo en unos minutos.'));
    let r = await app.pedir('POST', `/api/perfiles/${P}/mensajes`, { body });
    assert.equal(r.status, 500);
    assert.equal(r.json.message, 'No se pudo enviar el mensaje. Probá de nuevo en unos minutos.');
    fallar('registrarMensaje', Object.assign(new Error('Límite de mensajes alcanzado'), { status: 429 }));
    r = await app.pedir('POST', `/api/perfiles/${P}/mensajes`, { body });
    assert.equal(r.status, 429);
    assert.deepEqual(r.json, { success: false, message: 'Ya mandaste varios mensajes. Probá de nuevo en un rato.' });
});

test('GET /: lista perfiles con mensaje "Tiene perfiles"', async () => {
    responder('obtenerPerfiles', [{ id: P }]);
    const r = await app.pedir('GET', '/api/perfiles/');
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { success: true, message: 'Tiene perfiles', data: [{ id: P }] });
    assert.deepEqual(llamada('obtenerPerfiles'), [h.USUARIO.id]);
});

test('GET /: si el service devuelve null -> mensaje "No tenes perfiles creados"', async () => {
    responder('obtenerPerfiles', null);
    const r = await app.pedir('GET', '/api/perfiles/');
    assert.equal(r.status, 200);
    assert.equal(r.json.message, 'No tenes perfiles creados');
    assert.equal(r.json.data, null);
});

test('GET /:id: perfil por ID', async () => {
    responder('obtenerPerfil', { id: P });
    const r = await app.pedir('GET', `/api/perfiles/${P}`);
    assert.equal(r.status, 200);
    assert.equal(r.json.message, 'Perfil obtenido correctamente.');
    assert.deepEqual(llamada('obtenerPerfil'), [h.USUARIO.id, P]);
});

test('GET /:id: ID inválido -> 400; perfil ajeno -> 403; inexistente -> 404', async () => {
    let r = await app.pedir('GET', '/api/perfiles/abc');
    assert.equal(r.status, 400);
    assert.equal(r.json.message, 'El formato del ID no es válido.');
    fallar('obtenerPerfil', new Error('Acceso denegado al perfil'));
    r = await app.pedir('GET', `/api/perfiles/${P}`);
    assert.equal(r.status, 403);
    fallar('obtenerPerfil', new Error('El perfil no existe'));
    r = await app.pedir('GET', `/api/perfiles/${P}`);
    assert.equal(r.status, 404);
});

test('POST /: crea (201); el service recibe solo los campos permitidos y normalizados', async () => {
    responder('crearPerfil', { id: P });
    const r = await app.pedir('POST', '/api/perfiles/', { body: perfilOk });
    assert.equal(r.status, 201);
    assert.deepEqual(r.json, { success: true, message: 'Perfil creado exitosamente', data: { id: P } });
    const [authId, datos] = llamada('crearPerfil');
    assert.equal(authId, h.USUARIO.id);
    assert.deepEqual(datos, {
        nombre: 'Ana María', username: 'ana_1', fecha_nacimiento: '2000-01-31', genero: 'Femenino',
        pais: 'Argentina', avatarUrl: 'data:image/jpeg;base64,AAAA', esZurdo: true,
    });
});

test('POST /: validaciones -> 400', async () => {
    const antes = servicio.crearPerfil.mock.callCount();
    const casos = [
        [{ username: 'ana' }, 'El nombre es obligatorio.'],
        [{ nombre: 'Ana' }, 'El username es obligatorio.'],
        [{ nombre: 'A1', username: 'ana' }, 'El nombre debe tener al menos 3 letras y no contener números ni símbolos.'],
        [{ nombre: 'Ana', username: 'a b' }, 'El username debe tener entre 3 y 20 caracteres. Solo letras, números o guiones bajos.'],
        [{ nombre: 'Ana', username: 'ana', pais: '1' }, 'El formato del país no es válido.'],
        [{ nombre: 'Ana', username: 'ana', fecha_nacimiento: '31/01/2000' }, 'Formato de fecha inválido (debe ser AAAA-MM-DD).'],
        [{ nombre: 'Ana', username: 'ana', genero: 'X' }, 'Género no válido.'],
        [{ nombre: 'Ana', username: 'ana', esZurdo: 'si' }, 'esZurdo debe ser verdadero o falso.'],
        [{ nombre: 'Ana', username: 'ana' }, 'La fecha de nacimiento es obligatoria.'],
        [{ nombre: 'Ana', username: 'ana', fecha_nacimiento: new Date().toISOString().slice(0, 10) }, 'Melodika es para personas de 13 años o más. No podés usar esta fecha de nacimiento.'],
    ];
    for (const [body, mensaje] of casos) {
        const r = await app.pedir('POST', '/api/perfiles/', { body });
        assert.equal(r.status, 400, mensaje);
        assert.equal(r.json.message, mensaje);
    }
    assert.equal(servicio.crearPerfil.mock.callCount(), antes);
});

test('POST / sin body JSON: responde 400 (body ausente)', async () => {
    const r = await app.pedir('POST', '/api/perfiles/');
    assert.equal(r.status, 400);
    assert.equal(r.json.success, false);
});

test('POST /: errores del service -> límite 400, username repetido 409, nombre repetido 409', async () => {
    fallar('crearPerfil', new Error('Límite de perfiles alcanzado'));
    let r = await app.pedir('POST', '/api/perfiles/', { body: perfilOk });
    assert.equal(r.status, 400);
    assert.equal(r.json.message, 'Ya tenés el máximo de 4 perfiles permitidos.');
    fallar('crearPerfil', Object.assign(new Error('dup'), { code: '23505' }));
    r = await app.pedir('POST', '/api/perfiles/', { body: perfilOk });
    assert.equal(r.status, 409);
    assert.equal(r.json.message, 'El nombre de usuario ya está en uso.');
    fallar('crearPerfil', new Error('Ya tienes un perfil con este nombre'));
    r = await app.pedir('POST', '/api/perfiles/', { body: perfilOk });
    assert.equal(r.status, 409);
});

test('DELETE /:id: 200 con data null', async () => {
    const r = await app.pedir('DELETE', `/api/perfiles/${P}`);
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { success: true, message: 'Perfil eliminado exitosamente.', data: null });
    assert.deepEqual(llamada('eliminarPerfil'), [h.USUARIO.id, P]);
});

test('PUT /:id: null en foto y género llega al service; ausente no llega', async () => {
    await app.pedir('PUT', `/api/perfiles/${P}`, { body: { avatarUrl: null, genero: null } });
    let datos = llamada('actualizarPerfil')[2];
    assert.deepEqual([datos.avatarUrl, datos.genero], [null, null]);
    await app.pedir('PUT', `/api/perfiles/${P}`, { body: {} });
    datos = llamada('actualizarPerfil')[2];
    assert.deepEqual([datos.avatarUrl, datos.genero], [undefined, undefined]);
});

test('PUT /:id: la foto guardada (aunque sea una URL) pasa el validador; tipos raros o NUL no', async () => {
    let r = await app.pedir('PUT', `/api/perfiles/${P}`, { body: { avatarUrl: 'https://vieja.test/a.png' } });
    assert.equal(r.status, 200);
    for (const avatarUrl of [123, false, {}, ['x'], 'data:\u0000']) {
        r = await app.pedir('PUT', `/api/perfiles/${P}`, { body: { avatarUrl } });
        assert.equal(r.status, 400, JSON.stringify(avatarUrl));
        assert.equal(r.json.message, 'La foto de perfil no es válida o es demasiado grande.');
    }
});

test('POST /: foto nueva solo JPEG o PNG en base64; null o "" se aceptan', async () => {
    const crear = (avatarUrl) => app.pedir('POST', '/api/perfiles/', { body: { nombre: 'Ana', username: 'ana', fecha_nacimiento: '2000-01-31', avatarUrl } });
    for (const buena of [null, '', 'data:image/png;base64,AAAA']) {
        assert.equal((await crear(buena)).status, 201, String(buena));
    }
    for (const mala of ['https://x.test/a.png', 'javascript:alert(1)', 'data:image/jpeg;base64,AA\u0000', 7]) {
        assert.equal((await crear(mala)).status, 400, String(mala));
    }
});

test('PUT /:id: actualiza con solo los campos permitidos (username no se puede cambiar)', async () => {
    responder('actualizarPerfil', { id: P });
    const r = await app.pedir('PUT', `/api/perfiles/${P}`, { body: { nombre: ' Beto ', username: 'otro', esPublico: true, pais: 'Chile' } });
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { success: true, message: 'Perfil actualizado correctamente.', data: { id: P } });
    const [authId, id, datos] = llamada('actualizarPerfil');
    assert.deepEqual([authId, id], [h.USUARIO.id, P]);
    assert.equal(datos.nombre, 'Beto');
    assert.equal(datos.esPublico, true);
    assert.equal(datos.pais, 'Chile');
    assert.ok(!('username' in datos));
});

test('PUT /:id: validaciones -> 400', async () => {
    const casos = [
        [{ esPublico: 'si' }, 'esPublico debe ser verdadero o falso.'],
        [{ esZurdo: 1 }, 'esZurdo debe ser verdadero o falso.'],
        [{ nombre: '1' }, 'El nombre debe tener al menos 3 letras y no contener números ni símbolos.'],
        [{ genero: 'Z' }, 'Género no válido.'],
        [{ fecha_nacimiento: new Date().toISOString().slice(0, 10) }, 'Melodika es para personas de 13 años o más. No podés usar esta fecha de nacimiento.'],
    ];
    for (const [body, mensaje] of casos) {
        const r = await app.pedir('PUT', `/api/perfiles/${P}`, { body });
        assert.equal(r.status, 400, mensaje);
        assert.equal(r.json.message, mensaje);
    }
});

test('ID de perfil inválido en rutas con :id -> 400', async () => {
    for (const [m, ruta] of [['POST', '/x/racha'], ['POST', '/x/mensajes'], ['DELETE', '/x'], ['PUT', '/x']]) {
        const r = await app.pedir(m, `/api/perfiles${ruta}`, { body: {} });
        assert.equal(r.status, 400, `${m} ${ruta}`);
    }
});

test('error de conexión -> 503 con mensaje de perfiles', async () => {
    fallar('obtenerPerfiles', Object.assign(new Error('x'), { code: 'ETIMEDOUT' }));
    const r = await app.pedir('GET', '/api/perfiles/');
    assert.equal(r.status, 503);
});

test('todas las rutas piden token -> 401', async () => {
    const rutas = [
        ['POST', `/${P}/racha`], ['POST', `/${P}/mensajes`], ['GET', '/'], ['GET', `/${P}`],
        ['POST', '/'], ['DELETE', `/${P}`], ['PUT', `/${P}`],
    ];
    for (const [m, ruta] of rutas) {
        const r = await app.pedir(m, `/api/perfiles${ruta}`, { token: null, body: m === 'GET' || m === 'DELETE' ? undefined : {} });
        assert.equal(r.status, 401, `${m} ${ruta}`);
    }
});

test('body ausente o con tipos incorrectos -> 400 (nunca 500) y el service no se llama', async () => {
    const casos = [
        ['POST', '/api/perfiles', undefined],
        ['POST', '/api/perfiles', { nombre: 123, username: 'ana_1' }],
        ['POST', '/api/perfiles', { nombre: 'Ana', username: 456 }],
        ['PUT', `/api/perfiles/${P}`, { nombre: 123 }],
        ['POST', `/api/perfiles/${P}/mensajes`, undefined],
        ['POST', `/api/perfiles/${P}/mensajes`, { tipo: 'feedback', mensaje: 'Un mensaje largo', nombre: 123 }],
    ];
    for (const [m, ruta, body] of casos) {
        const r = await app.pedir(m, ruta, { body });
        assert.equal(r.status, 400, `${m} ${ruta} ${JSON.stringify(body)}`);
        assert.equal(r.json.success, false);
    }
});

test('PUT /:id: quitar llega al service; un campo que no se puede borrar -> 400', async () => {
    await app.pedir('PUT', `/api/perfiles/${P}`, { body: { quitar: ['avatarUrl', 'genero', 'pais'] } });
    assert.deepEqual(llamada('actualizarPerfil')[2].quitar, ['avatarUrl', 'genero', 'pais']);
    for (const quitar of ['avatarUrl', ['nombre'], [null], {}]) {
        const r = await app.pedir('PUT', `/api/perfiles/${P}`, { body: { quitar } });
        assert.equal(r.status, 400, JSON.stringify(quitar));
        assert.equal(r.json.message, 'quitar solo admite estos campos: avatarUrl, genero, pais.');
    }
});
