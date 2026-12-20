import { test, mock, before, after } from 'node:test';
import assert from 'node:assert/strict';
import * as h from '../../_ayudas/appControlador.js';

const servicio = h.servicioFalso(['listarCursos', 'obtenerProgreso', 'obtenerDetalleCurso', 'completarLeccion', 'completarCurso']);
h.mockearModulo(mock, 'modulos/curso/services/cursoService.js', { defaultExport: h.claseFalsa(servicio), namedExports: { cursoService: servicio } });
const pendientes = h.servicioFalso(['listar', 'posponer']);
h.mockearModulo(mock, 'modulos/curso/services/pendienteService.js', { namedExports: { pendienteService: pendientes } });
h.mockearSupabase(mock);
const router = (await import(h.rutaSrc('modulos/curso/controllers/cursoController.js'))).default;
let app;
before(async () => { app = await h.levantarApp('/api/cursos', router); });
after(() => app.cerrar());

const llamada = (metodo) => servicio[metodo].mock.calls.at(-1).arguments;
const responder = (metodo, valor) => servicio[metodo].mock.mockImplementationOnce(async () => valor);
const fallar = (metodo, error) => servicio[metodo].mock.mockImplementationOnce(async () => { throw error; });
const P = h.PERFIL_ID;
const C = 'b0000000-0000-4000-a000-000000000071';
const L = 'b0000000-0000-4000-a000-000000000072'; // lección

test('GET /perfil/:perfilId: lista cursos con authId y perfilId', async () => {
    responder('listarCursos', [{ id: 1 }]);
    const r = await app.pedir('GET', `/api/cursos/perfil/${P}`);
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { success: true, message: 'Cursos obtenidos exitosamente.', data: [{ id: 1 }] });
    assert.deepEqual(llamada('listarCursos'), [h.USUARIO.id, P]);
});

test('GET /perfil/:perfilId/progreso: devuelve el progreso', async () => {
    responder('obtenerProgreso', { xp: 10 });
    const r = await app.pedir('GET', `/api/cursos/perfil/${P}/progreso`);
    assert.equal(r.status, 200);
    assert.deepEqual(r.json.data, { xp: 10 });
    assert.equal(r.json.message, 'Progreso obtenido exitosamente.');
    assert.deepEqual(llamada('obtenerProgreso'), [h.USUARIO.id, P]);
});

test('GET /perfil/:perfilId/curso/:cursoId: el service recibe (authId, cursoId, perfilId)', async () => {
    responder('obtenerDetalleCurso', { id: 3, lecciones: [] });
    const r = await app.pedir('GET', `/api/cursos/perfil/${P}/curso/${C}`);
    assert.equal(r.status, 200);
    assert.deepEqual(r.json.data, { id: 3, lecciones: [] });
    assert.deepEqual(llamada('obtenerDetalleCurso'), [h.USUARIO.id, C, P]);
});

test('GET detalle: si el service lanza el error 404 -> 404 "Curso no encontrado." por el mapper de cursos', async () => {
    fallar('obtenerDetalleCurso', Object.assign(new Error('Curso no encontrado.'), { status: 404 }));
    const r = await app.pedir('GET', `/api/cursos/perfil/${P}/curso/${C}`);
    assert.equal(r.status, 404);
    assert.deepEqual(r.json, { success: false, message: 'Curso no encontrado.' });
});

test('POST completar lección: sin body -> omitir=false y respuesta con XP', async () => {
    responder('completarLeccion', { xpGanada: 10, xpTotal: 50, cursoCompletado: false, omitida: false });
    const r = await app.pedir('POST', `/api/cursos/perfil/${P}/curso/${C}/lecciones/${L}/completar`);
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, {
        success: true, message: '¡Ejercicio completado!',
        data: { xpGanada: 10, xpTotal: 50, cursoCompletado: false, omitida: false },
    });
    assert.deepEqual(llamada('completarLeccion'), [h.USUARIO.id, P, C, L, { omitir: false }]);
});

test('POST completar lección con omitida:true -> omitir=true y mensaje "Lección omitida."', async () => {
    responder('completarLeccion', { xpGanada: 0, xpTotal: 40, cursoCompletado: false, omitida: true });
    const r = await app.pedir('POST', `/api/cursos/perfil/${P}/curso/${C}/lecciones/${L}/completar`, { body: { omitida: true } });
    assert.equal(r.status, 200);
    assert.equal(r.json.message, 'Lección omitida.');
    assert.deepEqual(llamada('completarLeccion').at(-1), { omitir: true });
});

test('POST omitir una lección que ya estaba hecha no dice que se completó; los campos no cambian', async () => {
    const data = { xpGanada: 0, xpTotal: 40, cursoCompletado: false, omitida: false };
    responder('completarLeccion', data);
    const r = await app.pedir('POST', `/api/cursos/perfil/${P}/curso/${C}/lecciones/${L}/completar`, { body: { omitida: true } });
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { success: true, message: 'Ya habías completado esta lección.', data });
});

test('POST completar lección ya reclamada -> 400 con codigo LECCION_YA_COMPLETADA', async () => {
    fallar('completarLeccion', Object.assign(new Error('Ya habías reclamado el XP de este ejercicio.'), { status: 400 }));
    const r = await app.pedir('POST', `/api/cursos/perfil/${P}/curso/${C}/lecciones/${L}/completar`);
    assert.equal(r.status, 400);
    assert.deepEqual(r.json, {
        success: false,
        message: 'El progreso de este ejercicio ya fue registrado previamente.',
        codigo: 'LECCION_YA_COMPLETADA',
    });
});

test('POST completar en un curso bloqueado -> 403', async () => {
    const rutas = [['completarLeccion', `curso/${C}/lecciones/${L}/completar`], ['completarCurso', `curso/${C}/completar`]];
    for (const [metodo, ruta] of rutas) {
        fallar(metodo, Object.assign(new Error('El curso todavía está bloqueado.'), { status: 403 }));
        const r = await app.pedir('POST', `/api/cursos/perfil/${P}/${ruta}`);
        assert.equal(r.status, 403);
        assert.deepEqual(r.json, { success: false, message: 'Completá los cursos anteriores antes de hacer este.' });
    }
});

test('POST completar lección con omitida inválida -> 400 del validador, sin llamar al service', async () => {
    const antes = servicio.completarLeccion.mock.callCount();
    const r = await app.pedir('POST', `/api/cursos/perfil/${P}/curso/${C}/lecciones/${L}/completar`, { body: { omitida: 'si' } });
    assert.equal(r.status, 400);
    assert.equal(r.json.message, 'El campo omitida debe ser true o false.');
    assert.equal(servicio.completarLeccion.mock.callCount(), antes);
});

test('POST completar lección: errores del service -> mapper de cursos (bloqueada 403, XP repetido 400)', async () => {
    fallar('completarLeccion', new Error('La lección todavía está bloqueada.'));
    let r = await app.pedir('POST', `/api/cursos/perfil/${P}/curso/${C}/lecciones/${L}/completar`);
    assert.equal(r.status, 403);
    assert.equal(r.json.message, 'Completá las lecciones anteriores antes de hacer esta.');
    fallar('completarLeccion', new Error('Ya habías reclamado el XP de este ejercicio.'));
    r = await app.pedir('POST', `/api/cursos/perfil/${P}/curso/${C}/lecciones/${L}/completar`);
    assert.equal(r.status, 400);
});

test('POST completar curso: responde con el mensaje del service y data null', async () => {
    responder('completarCurso', { mensaje: 'Curso completado' });
    const r = await app.pedir('POST', `/api/cursos/perfil/${P}/curso/${C}/completar`);
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { success: true, message: 'Curso completado', data: null });
    assert.deepEqual(llamada('completarCurso'), [h.USUARIO.id, P, C]);
});

test('POST completar curso: faltan ejercicios -> 403', async () => {
    fallar('completarCurso', new Error('No has completado todos los ejercicios del curso.'));
    const r = await app.pedir('POST', `/api/cursos/perfil/${P}/curso/${C}/completar`);
    assert.equal(r.status, 403);
});

test('acceso denegado al perfil (lanzado por el service) -> 403 con el mensaje común de acceso al perfil', async () => {
    fallar('listarCursos', new Error('Acceso denegado al perfil'));
    const r = await app.pedir('GET', `/api/cursos/perfil/${P}`);
    assert.equal(r.status, 403);
    assert.equal(r.json.message, 'No tenés permisos para modificar este perfil.');
});

test('error de conexión (ECONNREFUSED) -> 503', async () => {
    fallar('obtenerProgreso', Object.assign(new Error('x'), { code: 'ECONNREFUSED' }));
    const r = await app.pedir('GET', `/api/cursos/perfil/${P}/progreso`);
    assert.equal(r.status, 503);
});

test('GET pendientes y POST posponer: usan el perfil del token y responden con data', async () => {
    pendientes.listar.mock.mockImplementationOnce(async () => [{ leccionId: L, avisar: true }]);
    let r = await app.pedir('GET', `/api/cursos/perfil/${P}/pendientes`);
    assert.equal(r.status, 200);
    assert.deepEqual(r.json.data, [{ leccionId: L, avisar: true }]);
    assert.deepEqual(pendientes.listar.mock.calls.at(-1).arguments, [h.USUARIO.id, P]);

    pendientes.posponer.mock.mockImplementationOnce(async () => ({ leccionId: L }));
    r = await app.pedir('POST', `/api/cursos/perfil/${P}/pendientes/${L}/posponer`);
    assert.equal(r.status, 200);
    assert.deepEqual(r.json.data, { leccionId: L });
    assert.deepEqual(pendientes.posponer.mock.calls.at(-1).arguments, [h.USUARIO.id, P, L]);
});

test('posponer una lección que no está pendiente -> 404', async () => {
    pendientes.posponer.mock.mockImplementationOnce(async () => { throw Object.assign(new Error('La lección no está pendiente.'), { status: 404 }); });
    const r = await app.pedir('POST', `/api/cursos/perfil/${P}/pendientes/${L}/posponer`);
    assert.equal(r.status, 404);
    assert.deepEqual(r.json, { success: false, message: 'La lección no está pendiente.' });
});

test('motivo: se pasa al service con omitida:true; inválido o sin omitida -> 400', async () => {
    const ruta = `/api/cursos/perfil/${P}/curso/${C}/lecciones/${L}/completar`;
    responder('completarLeccion', { omitida: true });
    await app.pedir('POST', ruta, { body: { omitida: true, motivo: 'noMeSalio' } });
    assert.deepEqual(llamada('completarLeccion').at(-1), { omitir: true, motivo: 'noMeSalio' });
    for (const body of [{ omitida: true, motivo: 'otro' }, { motivo: 'noMeSalio' }]) {
        assert.equal((await app.pedir('POST', ruta, { body })).status, 400);
    }
});

test('todas las rutas piden token: sin él -> 401 y el service no se llama', async () => {
    const rutas = [
        ['GET', `/api/cursos/perfil/${P}`],
        ['GET', `/api/cursos/perfil/${P}/progreso`],
        ['GET', `/api/cursos/perfil/${P}/curso/${C}`],
        ['POST', `/api/cursos/perfil/${P}/curso/${C}/lecciones/${L}/completar`],
        ['POST', `/api/cursos/perfil/${P}/curso/${C}/completar`],
    ];
    const total = () => Object.values(servicio).reduce((n, f) => n + f.mock.callCount(), 0);
    const antes = total();
    for (const [m, ruta] of rutas) {
        const r = await app.pedir(m, ruta, { token: null });
        assert.equal(r.status, 401, `${m} ${ruta}`);
    }
    assert.equal(total(), antes);
});

test('IDs mal formados en las rutas de cursos -> 400 y el service no se llama', async () => {
    const total = () => Object.values(servicio).reduce((n, f) => n + f.mock.callCount(), 0);
    const antes = total();
    const casos = [
        ['GET', `/api/cursos/perfil/abc`, 'El formato del ID del perfil no es válido.'],
        ['GET', `/api/cursos/perfil/abc/progreso`, 'El formato del ID del perfil no es válido.'],
        ['GET', `/api/cursos/perfil/${P}/curso/abc`, 'El formato del ID del curso no es válido.'],
        ['POST', `/api/cursos/perfil/abc/curso/${C}/completar`, 'El formato del ID del perfil no es válido.'],
        ['POST', `/api/cursos/perfil/${P}/curso/3/completar`, 'El formato del ID del curso no es válido.'],
        ['POST', `/api/cursos/perfil/${P}/curso/${C}/lecciones/xyz/completar`, 'El formato del ID de la lección no es válido.'],
    ];
    for (const [m, ruta, mensaje] of casos) {
        const r = await app.pedir(m, ruta);
        assert.equal(r.status, 400, ruta);
        assert.deepEqual(r.json, { success: false, message: mensaje }, ruta);
    }
    assert.equal(total(), antes);
});
