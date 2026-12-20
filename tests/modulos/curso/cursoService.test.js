import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// Repositorio y perfilService falsos: nada toca la base.
const repo = {};
const llamadas = [];
const perfil = {};
// La racha de perfilExistente es la guardada (puede estar vencida): la vigente sale de obtenerRacha
const resetPerfil = () => Object.assign(perfil, {
    validar: async () => ({ cuenta: { id: 10 }, perfilExistente: { id: 5, xp: 100, racha: 99 } }),
    racha: async () => 3,
});

const resetRepo = () => {
    llamadas.length = 0;
    Object.assign(repo, {
        obtenerCursos: async () => [],
        obtenerProgresoCursos: async () => [],
        obtenerTodosLosEjerciciosConCurso: async () => [],
        obtenerTodosLosEjerciciosCompletados: async () => [],
        obtenerEjerciciosDeCurso: async () => [],
        obtenerEjerciciosCompletados: async () => [],
        registrarProgresoLeccion: async () => ({ xpTotal: undefined, cursoCompletado: false }),
        registrarCursoCompletado: async () => {},
    });
    resetPerfil();
};
resetRepo();

const metodos = [
    'obtenerCursos', 'obtenerProgresoCursos', 'obtenerTodosLosEjerciciosConCurso', 'obtenerTodosLosEjerciciosCompletados',
    'obtenerEjerciciosDeCurso', 'obtenerEjerciciosCompletados',
    'registrarProgresoLeccion', 'registrarCursoCompletado',
];
class CursoRepositoryFalso {}
for (const m of metodos) {
    CursoRepositoryFalso.prototype[m] = function (...args) { llamadas.push([m, ...args]); return repo[m](...args); };
}
const url = (p) => new URL(p, import.meta.url).href;
const ACCION_LECCION = { COMPLETAR: 'completar', RECUPERAR: 'recuperar', OMITIR: 'omitir', REOMITIR: 'reomitir', NINGUNA: 'ninguna' };
mock.module(url('../../../src/modulos/curso/repositories/cursoRepository.js'), {
    defaultExport: CursoRepositoryFalso,
    namedExports: { ACCION_LECCION },
});
mock.module(url('../../../src/modulos/perfil/services/perfilService.js'), {
    defaultExport: { validarAccesoPerfil: (...a) => perfil.validar(...a), obtenerRacha: (...a) => perfil.racha(...a) },
});

const CursoService = (await import('../../../src/modulos/curso/services/cursoService.js')).default;
const servicio = new CursoService();

beforeEach(resetRepo);

const cursos3 = [
    { id: 1, nombre: 'C1', nivel: 'Basico', orden: 1 },
    { id: 2, nombre: 'C2', nivel: 'Basico', orden: 2 },
    { id: 3, nombre: 'C3', nivel: 'Medio', orden: 3 },
];
const lecciones4 = [
    { id: 11, orden: 1, titulo: 'L1', xpRecompensa: 10 },
    { id: 12, orden: 2, titulo: 'L2', xpRecompensa: 20 },
    { id: 13, orden: 3, titulo: 'L3', xpRecompensa: 30 },
    { id: 14, orden: 4, titulo: 'L4', xpRecompensa: 40 },
];
const hechos = (...ids) => ids.map((id) => ({ ejercicio_id: id, omitida: false }));

// ---------- validación de acceso ----------
test('todas las operaciones validan el acceso al perfil primero y propagan su error', async () => {
    perfil.validar = async () => { throw new Error('Acceso denegado al perfil'); };
    const intentos = [
        () => servicio.listarCursos('a', 5),
        () => servicio.obtenerDetalleCurso('a', 1, 5),
        () => servicio.completarLeccion('a', 5, 1, 11),
        () => servicio.completarCurso('a', 5, 1),
        () => servicio.obtenerProgreso('a', 5),
    ];
    for (const intento of intentos) {
        await assert.rejects(intento, { message: 'Acceso denegado al perfil' });
    }
    assert.equal(llamadas.length, 0, 'no debe consultar datos si no hay acceso');
});

test('validarAccesoPerfil se llama con authId y perfilId', async () => {
    let args;
    perfil.validar = async (...a) => { args = a; return { perfilExistente: {} }; };
    await servicio.listarCursos('auth-x', 7);
    assert.deepEqual(args, ['auth-x', 7]);
});

// ---------- listarCursos ----------
test('listarCursos: sin progreso solo el primer curso está desbloqueado', async () => {
    repo.obtenerCursos = async () => cursos3;
    const r = await servicio.listarCursos('a', 5);
    assert.equal(r.perfilId, 5);
    assert.equal(r.totalCursos, 3);
    assert.deepEqual(r.cursos.map((c) => [c.completado, c.desbloqueado]), [[false, true], [false, false], [false, false]]);
});

test('listarCursos: completar un curso desbloquea el siguiente (y solo ese)', async () => {
    repo.obtenerCursos = async () => cursos3;
    repo.obtenerProgresoCursos = async () => [{ curso_id: 1 }];
    const r = await servicio.listarCursos('a', 5);
    assert.deepEqual(r.cursos.map((c) => [c.completado, c.desbloqueado]), [[true, true], [false, true], [false, false]]);
});

test('listarCursos: los ids como string también cuentan (mismoId)', async () => {
    repo.obtenerCursos = async () => cursos3;
    repo.obtenerProgresoCursos = async () => [{ curso_id: '2' }];
    const r = await servicio.listarCursos('a', 5);
    assert.equal(r.cursos[1].completado, true);
    assert.equal(r.cursos[2].desbloqueado, true);
});

test('listarCursos: calcula totalLecciones y leccionesCompletadas por curso', async () => {
    repo.obtenerCursos = async () => cursos3;
    repo.obtenerTodosLosEjerciciosConCurso = async () => [
        { id: 11, cursoId: 1 }, { id: 12, cursoId: 1 }, { id: 13, cursoId: 1 },
        { id: 21, cursoId: '2' },
    ];
    repo.obtenerTodosLosEjerciciosCompletados = async () => hechos(11, 12, 21);
    const r = await servicio.listarCursos('a', 5);
    assert.deepEqual(r.cursos.map((c) => [c.totalLecciones, c.leccionesCompletadas]), [[3, 2], [1, 1], [0, 0]]);
});

test('listarCursos: un curso con lecciones hechas se ve abierto aunque el anterior no esté completado', async () => {
    repo.obtenerCursos = async () => cursos3;
    repo.obtenerTodosLosEjerciciosConCurso = async () => [{ id: 31, cursoId: 3, orden: 1, titulo: 'L1' }];
    repo.obtenerTodosLosEjerciciosCompletados = async () => [{ ejercicio_id: 31 }];
    const r = await servicio.listarCursos('a', 5);
    assert.deepEqual(r.cursos.map((c) => c.desbloqueado), [true, false, true]);
});

test('listarCursos: pide el progreso del perfil indicado', async () => {
    await servicio.listarCursos('a', 5);
    assert.deepEqual(llamadas.find((l) => l[0] === 'obtenerProgresoCursos'), ['obtenerProgresoCursos', 5]);
    assert.deepEqual(llamadas.find((l) => l[0] === 'obtenerTodosLosEjerciciosCompletados'), ['obtenerTodosLosEjerciciosCompletados', 5]);
});

// ---------- obtenerDetalleCurso ----------
test('obtenerDetalleCurso lanza 404 si el curso no existe', async () => {
    repo.obtenerCursos = async () => cursos3;
    await assert.rejects(
        () => servicio.obtenerDetalleCurso('a', 99, 5),
        (e) => e.message === 'Curso no encontrado.' && e.status === 404
    );
});

test('obtenerDetalleCurso: estados de lecciones, omitidas, totales y curso completado', async () => {
    repo.obtenerCursos = async () => cursos3;
    repo.obtenerProgresoCursos = async () => [{ curso_id: 1 }];
    repo.obtenerEjerciciosDeCurso = async () => lecciones4;
    repo.obtenerEjerciciosCompletados = async () => [
        { ejercicio_id: 11, omitida: false },
        { ejercicio_id: 12, omitida: true },
    ];
    const r = await servicio.obtenerDetalleCurso('a', 1, 5);
    assert.equal(r.nombre, 'C1');
    assert.deepEqual([r.aprobado, r.completado, r.pendientes], [true, false, 1]);
    assert.equal(r.totalLecciones, 4);
    assert.equal(r.leccionesCompletadas, 2);
    assert.deepEqual(r.lecciones.map((l) => [l.completado, l.desbloqueado, l.omitida]), [
        [true, true, false],
        [true, true, true],
        [false, true, false],   // la siguiente a la última completada
        [false, false, false],
    ]);
    // La respuesta del curso no suma campos
    assert.equal('desbloqueado' in r, false);
});

test('obtenerDetalleCurso: sin progreso solo la primera lección está desbloqueada', async () => {
    repo.obtenerCursos = async () => cursos3;
    repo.obtenerEjerciciosDeCurso = async () => lecciones4;
    const r = await servicio.obtenerDetalleCurso('a', 1, 5);
    assert.deepEqual(r.lecciones.map((l) => l.desbloqueado), [true, false, false, false]);
    assert.equal(r.completado, false);
    assert.equal(r.leccionesCompletadas, 0);
});

test('obtenerDetalleCurso: completar una lección posterior desbloquea hasta la siguiente a esa', async () => {
    repo.obtenerCursos = async () => cursos3;
    repo.obtenerEjerciciosDeCurso = async () => lecciones4;
    repo.obtenerEjerciciosCompletados = async () => hechos(13); // se completó la 3 (caso raro) sin la 1 y 2
    const r = await servicio.obtenerDetalleCurso('a', 1, 5);
    assert.deepEqual(r.lecciones.map((l) => l.desbloqueado), [true, true, true, true]);
});

test('obtenerDetalleCurso: en un curso bloqueado no hay lecciones desbloqueadas', async () => {
    repo.obtenerCursos = async () => cursos3;
    repo.obtenerEjerciciosDeCurso = async () => lecciones4;
    const r = await servicio.obtenerDetalleCurso('a', 3, 5);
    assert.deepEqual(r.lecciones.map((l) => l.desbloqueado), [false, false, false, false]);
    assert.equal(r.totalLecciones, 4);
});

test('obtenerDetalleCurso: quien ya tiene progreso en un curso "bloqueado" puede seguir', async () => {
    repo.obtenerCursos = async () => cursos3;
    repo.obtenerEjerciciosDeCurso = async () => lecciones4;
    repo.obtenerEjerciciosCompletados = async () => hechos(11);
    const r = await servicio.obtenerDetalleCurso('a', 3, 5);
    assert.deepEqual(r.lecciones.map((l) => l.desbloqueado), [true, true, false, false]);
});

// ---------- completarLeccion ----------
const prepararCurso = ({ completados = [] } = {}) => {
    repo.obtenerCursos = async () => cursos3;
    repo.obtenerEjerciciosDeCurso = async () => lecciones4;
    repo.obtenerEjerciciosCompletados = async () => completados;
};
const guardado = () => llamadas.find((l) => l[0] === 'registrarProgresoLeccion')?.[1];
const sinGuardar = () => llamadas.some((l) => l[0] === 'registrarProgresoLeccion');

test('completarLeccion: lección inexistente lanza "Ejercicio no encontrado."', async () => {
    prepararCurso();
    await assert.rejects(() => servicio.completarLeccion('a', 5, 1, 999), { message: 'Ejercicio no encontrado.' });
    assert.equal(sinGuardar(), false);
});

test('completarLeccion: la primera lección da XP y devuelve el XP total nuevo', async () => {
    prepararCurso();
    repo.registrarProgresoLeccion = async () => ({ xpTotal: 110, cursoCompletado: false });
    const r = await servicio.completarLeccion('a', 5, 1, 11);
    assert.deepEqual(r, { xpGanada: 10, xpTotal: 110, cursoCompletado: false, cursoAprobado: undefined, omitida: false });
    assert.deepEqual(guardado(), { perfilId: 5, cursoId: 1, ejercicioId: 11, accion: 'completar', xpGanada: 10 });
});

test('completarLeccion: acepta el id de lección como string', async () => {
    prepararCurso();
    repo.registrarProgresoLeccion = async () => ({ xpTotal: 110, cursoCompletado: false });
    const r = await servicio.completarLeccion('a', 5, 1, '11');
    assert.equal(r.xpGanada, 10);
});

test('completarLeccion: una lección bloqueada lanza error y no guarda nada', async () => {
    prepararCurso();
    await assert.rejects(() => servicio.completarLeccion('a', 5, 1, 13), { message: 'La lección todavía está bloqueada.' });
    assert.equal(sinGuardar(), false);
});

test('completarLeccion: la siguiente a la última completada sí está desbloqueada', async () => {
    prepararCurso({ completados: hechos(11) });
    repo.registrarProgresoLeccion = async () => ({ xpTotal: 120, cursoCompletado: false });
    const r = await servicio.completarLeccion('a', 5, 1, 12);
    assert.equal(r.xpGanada, 20);
    assert.equal(r.xpTotal, 120);
});

test('completarLeccion: reclamar una lección ya completada lanza "Ya habías reclamado..."', async () => {
    prepararCurso({ completados: hechos(11) });
    await assert.rejects(() => servicio.completarLeccion('a', 5, 1, 11), { message: 'Ya habías reclamado el XP de este ejercicio.' });
    assert.equal(sinGuardar(), false);
});

test('completarLeccion: omitir una lección nueva registra la omisión sin XP', async () => {
    prepararCurso();
    const r = await servicio.completarLeccion('a', 5, 1, 11, { omitir: true });
    assert.deepEqual(r, { xpGanada: 0, xpTotal: 100, cursoCompletado: false, cursoAprobado: undefined, omitida: true });
    assert.equal(guardado().accion, 'omitir');
    assert.equal(guardado().ejercicioId, 11);
});

test('completarLeccion: omitir una bloqueada también lanza bloqueada', async () => {
    prepararCurso();
    await assert.rejects(() => servicio.completarLeccion('a', 5, 1, 14, { omitir: true }), { message: 'La lección todavía está bloqueada.' });
    assert.equal(sinGuardar(), false);
});

test('completarLeccion: omitir una ya completada no cambia nada (conserva omitida del registro)', async () => {
    prepararCurso({ completados: hechos(11) });
    const r = await servicio.completarLeccion('a', 5, 1, 11, { omitir: true });
    assert.equal(r.omitida, false);
    assert.equal(r.xpGanada, 0);
    assert.equal(guardado().accion, 'ninguna');
});

test('completarLeccion: omitir una ya omitida devuelve omitida true y no escribe la lección', async () => {
    prepararCurso({ completados: [{ ejercicio_id: 11, omitida: true }] });
    const r = await servicio.completarLeccion('a', 5, 1, 11, { omitir: true });
    assert.equal(r.omitida, true);
    assert.equal(guardado().accion, 'reomitir');
});

test('completarLeccion: completar una omitida recupera el XP una sola vez', async () => {
    prepararCurso({ completados: [{ ejercicio_id: 11, omitida: true }] });
    repo.registrarProgresoLeccion = async () => ({ xpTotal: 110, cursoCompletado: false });
    const r = await servicio.completarLeccion('a', 5, 1, 11);
    assert.deepEqual(r, { xpGanada: 10, xpTotal: 110, cursoCompletado: false, cursoAprobado: undefined, omitida: false });
    assert.deepEqual(guardado(), { perfilId: 5, cursoId: 1, ejercicioId: 11, accion: 'recuperar', xpGanada: 10 });
});

test('completarLeccion: si el repositorio devuelve xpTotal null (carrera) lanza "Ya habías reclamado..."', async () => {
    prepararCurso({ completados: [{ ejercicio_id: 11, omitida: true }] });
    repo.registrarProgresoLeccion = async () => ({ xpTotal: null, cursoCompletado: false });
    await assert.rejects(() => servicio.completarLeccion('a', 5, 1, 11), { message: 'Ya habías reclamado el XP de este ejercicio.' });
});

test('completarLeccion: lección sin xpRecompensa da 0 XP', async () => {
    repo.obtenerCursos = async () => cursos3;
    repo.obtenerEjerciciosDeCurso = async () => [{ id: 11, orden: 1 }, { id: 12, orden: 2 }];
    repo.obtenerEjerciciosCompletados = async () => [];
    repo.registrarProgresoLeccion = async () => ({ xpTotal: 100, cursoCompletado: false });
    const r = await servicio.completarLeccion('a', 5, 1, 11);
    assert.equal(r.xpGanada, 0);
    assert.equal(guardado().xpGanada, 0);
});

test('completarLeccion: usa xp 0 si el perfil no tiene xp al omitir', async () => {
    perfil.validar = async () => ({ perfilExistente: {} });
    prepararCurso();
    const r = await servicio.completarLeccion('a', 5, 1, 11, { omitir: true });
    assert.equal(r.xpTotal, 0);
});

test('completarLeccion: el cierre del curso lo decide el repositorio, dentro de la escritura', async () => {
    // Según lo leído antes de escribir faltaban lecciones: manda lo que contó la transacción
    prepararCurso({ completados: hechos(11) });
    repo.registrarProgresoLeccion = async () => ({ xpTotal: 120, cursoCompletado: true });
    const r = await servicio.completarLeccion('a', 5, 1, 12);
    assert.deepEqual(r, { xpGanada: 20, xpTotal: 120, cursoCompletado: true, cursoAprobado: undefined, omitida: false });
    assert.equal(llamadas.some((l) => l[0] === 'registrarCursoCompletado'), false, 'no hay una segunda escritura aparte');
});

test('completarLeccion: omitir la última también completa el curso pero no da XP', async () => {
    prepararCurso({ completados: hechos(11, 12, 13) });
    repo.registrarProgresoLeccion = async () => ({ xpTotal: undefined, cursoCompletado: true });
    const r = await servicio.completarLeccion('a', 5, 1, 14, { omitir: true });
    assert.equal(r.cursoCompletado, true);
    assert.equal(r.xpGanada, 0);
    assert.equal(guardado().accion, 'omitir');
});

test('completarLeccion: en un curso bloqueado lanza 403 y no guarda nada', async () => {
    prepararCurso();
    for (const omitir of [false, true]) {
        await assert.rejects(
            () => servicio.completarLeccion('a', 5, 3, 11, { omitir }),
            (e) => e.message === 'El curso todavía está bloqueado.' && e.status === 403
        );
    }
    assert.equal(sinGuardar(), false);
});

test('completarLeccion: con el curso anterior completado ya se puede', async () => {
    prepararCurso();
    repo.obtenerProgresoCursos = async () => [{ curso_id: 2 }];
    repo.registrarProgresoLeccion = async () => ({ xpTotal: 110, cursoCompletado: false });
    assert.equal((await servicio.completarLeccion('a', 5, 3, 11)).xpGanada, 10);
});

test('completarLeccion: con progreso en el curso no se lo bloquea', async () => {
    prepararCurso({ completados: hechos(11) });
    repo.registrarProgresoLeccion = async () => ({ xpTotal: 120, cursoCompletado: false });
    assert.equal((await servicio.completarLeccion('a', 5, 3, 12)).xpGanada, 20);
});

// ---------- pendientes ----------
test('completarLeccion: al omitir pasa el motivo al repositorio', async () => {
    prepararCurso();
    await servicio.completarLeccion('a', 5, 1, 11, { omitir: true, motivo: 'noMeSalio' });
    assert.equal(guardado().motivo, 'noMeSalio');
});

test('un curso aprobado con omitidas no está completado, desbloquea el siguiente y no vuelve a ser el actual', async () => {
    repo.obtenerCursos = async () => cursos3;
    repo.obtenerProgresoCursos = async () => [{ curso_id: 1 }];
    repo.obtenerTodosLosEjerciciosConCurso = async () => [{ id: 11, cursoId: 1, titulo: 'A' }];
    repo.obtenerTodosLosEjerciciosCompletados = async () => [{ ejercicio_id: 11, omitida: true }];
    const r = await servicio.resumirProgreso(5);
    assert.deepEqual([r.cursos[0].aprobado, r.cursos[0].completado, r.cursos[0].pendientes], [true, false, 1]);
    assert.equal(r.cursos[1].desbloqueado, true);
    assert.equal(r.cursoActual.id, 2);
    assert.equal(r.cursosCompletados, 0);
});

// ---------- completarCurso ----------
test('completarCurso: curso inexistente lanza "Curso no encontrado."', async () => {
    await assert.rejects(() => servicio.completarCurso('a', 5, 1), { message: 'Curso no encontrado.' });
});

test('completarCurso: un curso bloqueado se rechaza, incluso si no tiene lecciones', async () => {
    repo.obtenerCursos = async () => cursos3;
    await assert.rejects(() => servicio.completarCurso('a', 5, 3), { message: 'El curso todavía está bloqueado.' });
    assert.equal(llamadas.some((l) => l[0] === 'registrarCursoCompletado'), false);
});

test('completarCurso: con ejercicios pendientes lanza error y no registra', async () => {
    prepararCurso({ completados: hechos(11, 12) });
    await assert.rejects(() => servicio.completarCurso('a', 5, 1), { message: 'No has completado todos los ejercicios del curso.' });
    assert.equal(llamadas.some((l) => l[0] === 'registrarCursoCompletado'), false);
});

test('completarCurso: con todo completado registra el curso (el INSERT ya es idempotente)', async () => {
    prepararCurso({ completados: hechos(11, 12, 13, 14) });
    repo.obtenerProgresoCursos = async () => [{ curso_id: 1 }];
    const r = await servicio.completarCurso('a', 5, 1);
    assert.deepEqual(r, { mensaje: 'Curso completado con éxito.' });
    assert.deepEqual(llamadas.find((l) => l[0] === 'registrarCursoCompletado'), ['registrarCursoCompletado', 5, 1]);
});

// ---------- obtenerProgreso / resumirProgreso ----------
const escenarioProgreso = () => {
    repo.obtenerCursos = async () => cursos3;
    repo.obtenerProgresoCursos = async () => [{ curso_id: 1 }];
    repo.obtenerTodosLosEjerciciosConCurso = async () => [
        { id: 11, cursoId: 1, titulo: 'A' }, { id: 12, cursoId: 1, titulo: 'B' },
        { id: 21, cursoId: 2, titulo: 'C' }, { id: 22, cursoId: 2, titulo: 'D' }, { id: 23, cursoId: 2, titulo: 'E' }, { id: 24, cursoId: 2, titulo: 'F' },
    ];
    repo.obtenerTodosLosEjerciciosCompletados = async () => hechos(11, 12, 21);
};

test('resumirProgreso calcula totales, porcentaje, próxima lección y curso actual', async () => {
    escenarioProgreso();
    const r = await servicio.resumirProgreso(5);
    assert.equal(r.leccionesCompletadas, 3);
    assert.equal(r.totalLecciones, 6);
    assert.equal(r.cursosCompletados, 1);
    assert.equal(r.totalCursos, 3);
    const [c1, c2, c3] = r.cursos;
    assert.deepEqual(c1, {
        id: 1, nombre: 'C1', nivel: 'Basico', completado: true, aprobado: true, pendientes: 0, desbloqueado: true,
        totalLecciones: 2, leccionesCompletadas: 2, porcentaje: 100, proximaLeccion: null,
    });
    assert.equal(c2.porcentaje, 25);
    assert.equal(c2.proximaLeccion, 'D');
    assert.equal(c2.desbloqueado, true);
    assert.equal(c3.totalLecciones, 0);
    assert.equal(c3.porcentaje, 0, 'curso sin lecciones no divide por cero');
    assert.equal(c3.desbloqueado, false);
    assert.equal(r.cursoActual.id, 2);
});

test('resumirProgreso: si todo está completado el curso actual es el último', async () => {
    repo.obtenerCursos = async () => cursos3;
    repo.obtenerProgresoCursos = async () => [{ curso_id: 1 }, { curso_id: 2 }, { curso_id: 3 }];
    const r = await servicio.resumirProgreso(5);
    assert.equal(r.cursoActual.id, 3);
});

test('resumirProgreso: sin cursos el curso actual es null', async () => {
    const r = await servicio.resumirProgreso(5);
    assert.equal(r.cursoActual, null);
    assert.deepEqual(r.cursos, []);
    assert.equal(r.totalCursos, 0);
});

test('resumirProgreso redondea el porcentaje', async () => {
    repo.obtenerCursos = async () => [cursos3[0]];
    repo.obtenerTodosLosEjerciciosConCurso = async () => [{ id: 1, cursoId: 1 }, { id: 2, cursoId: 1 }, { id: 3, cursoId: 1 }];
    repo.obtenerTodosLosEjerciciosCompletados = async () => hechos(1);
    const r = await servicio.resumirProgreso(5);
    assert.equal(r.cursos[0].porcentaje, 33);
});

test('obtenerProgreso suma xp y la racha vigente del perfil al resumen', async () => {
    escenarioProgreso();
    let idRacha;
    perfil.racha = async (id) => { idRacha = id; return 3; };
    const r = await servicio.obtenerProgreso('a', 5);
    assert.equal(r.perfilId, 5);
    assert.equal(r.xp, 100);
    assert.equal(r.racha, 3);
    assert.equal(idRacha, 5);
    assert.equal(r.totalLecciones, 6);
    assert.equal(r.cursoActual.id, 2);
});

test('obtenerProgreso usa 0 si el perfil no tiene xp ni racha', async () => {
    perfil.validar = async () => ({ perfilExistente: {} });
    perfil.racha = async () => 0;
    const r = await servicio.obtenerProgreso('a', 5);
    assert.equal(r.xp, 0);
    assert.equal(r.racha, 0);
});
