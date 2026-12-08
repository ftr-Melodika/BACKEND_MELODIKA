import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const url = (ruta) => new URL(`../../../src/${ruta}`, import.meta.url).href;

const rankingFalso = {};
const perfilServiceFalso = {};
const grupoServiceFalso = {};

mock.module(url('modulos/ranking/repositories/rankingRepository.js'), {
    defaultExport: class { constructor() { return rankingFalso; } },
});
mock.module(url('modulos/perfil/services/perfilService.js'), { defaultExport: perfilServiceFalso });
mock.module(url('modulos/grupo/services/grupoService.js'), { defaultExport: grupoServiceFalso });

const { default: servicio } = await import(url('modulos/ranking/services/rankingService.js'));

let llamadas;
beforeEach(() => {
    llamadas = [];
    for (const o of [rankingFalso, perfilServiceFalso, grupoServiceFalso]) {
        for (const k of Object.keys(o)) delete o[k];
    }
    perfilServiceFalso.validarAccesoPerfil = async (...a) => { llamadas.push(['acceso', ...a]); };
    grupoServiceFalso.exigirMembresia = async (...a) => { llamadas.push(['membresia', ...a]); return { mi_rol: 'miembro' }; };
});

const rechazaConEstado = (promesa, mensaje, estado) =>
    assert.rejects(promesa, (e) => { assert.equal(e.message, mensaje); assert.equal(e.status, estado); return true; });

test('listarMisRankings: da formato a las filas', async () => {
    rankingFalso.listarDePerfil = async (p) => { llamadas.push(['listar', p]); return [{ grupo_id: 'G1', grupo_nombre: 'Grupo', ranking_nombre: 'Liga', total_participantes: 4, mi_posicion: 2, otro: 'x' }]; };
    const r = await servicio.listarMisRankings('auth', 'P1');
    assert.deepEqual(r, [{ grupoId: 'G1', grupoNombre: 'Grupo', rankingNombre: 'Liga', totalParticipantes: 4, miPosicion: 2 }]);
    assert.deepEqual(llamadas[0], ['acceso', 'auth', 'P1']);
});

const rankingDe = (extra = {}) => ({ nombre: 'Liga', es_privado: false, creador_id: 'P2', solicitud_pendiente: false, ...extra });

test('obtenerRankingGrupo: exige membresía y, si no hay ranking, responde inactivo sin tocar rachas', async () => {
    rankingFalso.obtener = async () => null;
    const r = await servicio.obtenerRankingGrupo('auth', 'P1', 'G1');
    assert.deepEqual(r, { activo: false, unido: false, participantes: [], nombre: null, esPrivado: false, esCreador: false, solicitudPendiente: false, solicitudes: [] });
    assert.deepEqual(llamadas.find(l => l[0] === 'membresia'), ['membresia', 'G1', 'P1']);
});

test('obtenerRankingGrupo: con ranking reinicia rachas vencidas y marca si estoy unido', async () => {
    rankingFalso.obtener = async (g, p) => { llamadas.push(['obtener', g, p]); return rankingDe(); };
    rankingFalso.listarParticipantes = async () => { llamadas.push(['participantes']); return [{ id: 'p1' }, { id: 'P2' }]; };
    rankingFalso.listarSolicitudes = async () => { throw new Error('no debe llamarse: no es el creador'); };
    const r = await servicio.obtenerRankingGrupo('auth', 'P1', 'G1');
    assert.equal(r.activo, true);
    assert.equal(r.unido, true); // p1 vs P1 sin distinguir mayúsculas
    assert.equal(r.participantes.length, 2);
    assert.equal(r.nombre, 'Liga');
    assert.equal(r.esPrivado, false);
    assert.equal(r.esCreador, false);
    assert.deepEqual(r.solicitudes, []);
    assert.deepEqual(llamadas.find(l => l[0] === 'obtener'), ['obtener', 'G1', 'P1']);
    assert.ok(!llamadas.some(l => l[0] === 'reiniciarRachas'));
});

test('obtenerRankingGrupo: invitado que aún no aceptó aparece como no unido', async () => {
    rankingFalso.obtener = async () => rankingDe();
    rankingFalso.listarParticipantes = async () => [{ id: 'P2' }];
    assert.equal((await servicio.obtenerRankingGrupo('auth', 'P1', 'G1')).unido, false);
});

test('obtenerRankingGrupo: el creador también recibe las solicitudes pendientes', async () => {
    rankingFalso.obtener = async () => rankingDe({ es_privado: true, creador_id: 'p1' });
    rankingFalso.listarParticipantes = async () => [{ id: 'P1' }];
    rankingFalso.listarSolicitudes = async () => [{ id: 'P3', username: 'x' }];
    const r = await servicio.obtenerRankingGrupo('auth', 'P1', 'G1');
    assert.equal(r.esCreador, true);
    assert.equal(r.esPrivado, true);
    assert.deepEqual(r.solicitudes, [{ id: 'P3', username: 'x' }]);
});

test('obtenerRankingGrupo: en un ranking privado informa si ya pedí entrar', async () => {
    rankingFalso.obtener = async () => rankingDe({ es_privado: true, solicitud_pendiente: true });
    rankingFalso.listarParticipantes = async () => [{ id: 'P2' }];
    const r = await servicio.obtenerRankingGrupo('auth', 'P1', 'G1');
    assert.equal(r.solicitudPendiente, true);
    assert.equal(r.unido, false);
});

test('obtenerRankingGrupo: si no es miembro del grupo, el error de membresía se propaga', async () => {
    grupoServiceFalso.exigirMembresia = async () => { throw new Error('No sos miembro de este grupo'); };
    rankingFalso.obtener = async () => { throw new Error('no debe llamarse'); };
    await assert.rejects(servicio.obtenerRankingGrupo('auth', 'P1', 'G1'), { message: 'No sos miembro de este grupo' });
});

test('invitar: crea el ranking y devuelve el detalle', async () => {
    rankingFalso.crearConInvitacion = async (g, p) => { llamadas.push(['crear', g, p]); return true; };
    rankingFalso.obtener = async () => rankingDe({ creador_id: 'P1' });
    rankingFalso.listarParticipantes = async () => [{ id: 'P1' }];
    rankingFalso.listarSolicitudes = async () => [];
    const r = await servicio.invitar('auth', 'P1', 'G1');
    assert.deepEqual(llamadas.find(l => l[0] === 'crear'), ['crear', 'G1', 'P1']);
    assert.equal(r.activo, true);
});

test('invitar: si el grupo ya tiene ranking responde 409', async () => {
    rankingFalso.crearConInvitacion = async () => false;
    await rechazaConEstado(servicio.invitar('auth', 'P1', 'G1'), 'El grupo ya tiene un ranking', 409);
});

test('invitar: si solo envían los admins, un miembro común no puede y el ranking no se crea', async () => {
    grupoServiceFalso.exigirMembresia = async () => ({ solo_admins_envian: true, mi_rol: 'miembro' });
    rankingFalso.crearConInvitacion = async () => { throw new Error('no debe crear'); };
    await rechazaConEstado(servicio.invitar('auth', 'P1', 'G1'), 'Solo los admins pueden invitar al ranking', 403);
});

test('invitar: en un grupo de solo admins, un admin sí puede', async () => {
    grupoServiceFalso.exigirMembresia = async () => ({ solo_admins_envian: true, mi_rol: 'admin' });
    rankingFalso.crearConInvitacion = async () => { llamadas.push(['crear']); return true; };
    rankingFalso.obtener = async () => null;
    await servicio.invitar('auth', 'P1', 'G1');
    assert.ok(llamadas.some(l => l[0] === 'crear'));
});

test('aceptar: sin ranking responde 404', async () => {
    rankingFalso.entrarOSolicitar = async () => false;
    rankingFalso.obtener = async () => { throw new Error('no debe llamarse'); };
    await rechazaConEstado(servicio.aceptar('auth', 'P1', 'G1'), 'El grupo todavía no tiene un ranking', 404);
});

test('aceptar: en ranking público entra y devuelve el detalle', async () => {
    rankingFalso.entrarOSolicitar = async (g, p) => { llamadas.push(['entrar', g, p]); return true; };
    rankingFalso.obtener = async () => rankingDe();
    rankingFalso.listarParticipantes = async () => [{ id: 'P1' }];
    const r = await servicio.aceptar('auth', 'P1', 'G1');
    assert.deepEqual(llamadas.find(l => l[0] === 'entrar'), ['entrar', 'G1', 'P1']);
    assert.equal(r.unido, true);
    assert.equal(r.solicitudPendiente, false);
});

test('aceptar: en ranking privado queda como solicitud pendiente y no unido', async () => {
    rankingFalso.entrarOSolicitar = async () => true;
    rankingFalso.obtener = async () => rankingDe({ es_privado: true, solicitud_pendiente: true });
    rankingFalso.listarParticipantes = async () => [{ id: 'P2' }];
    const r = await servicio.aceptar('auth', 'P1', 'G1');
    assert.equal(r.unido, false);
    assert.equal(r.solicitudPendiente, true);
});

test('salir: exige membresía y delega la salida al repository', async () => {
    rankingFalso.salir = async (g, p) => { llamadas.push(['salir', g, p]); };
    assert.deepEqual(await servicio.salir('auth', 'P1', 'G1'), { grupoId: 'G1', unido: false });
    assert.deepEqual(llamadas.find(l => l[0] === 'salir'), ['salir', 'G1', 'P1']);
    assert.deepEqual(llamadas.find(l => l[0] === 'membresia'), ['membresia', 'G1', 'P1']);
});

test('todas las operaciones validan primero el acceso al perfil', async () => {
    perfilServiceFalso.validarAccesoPerfil = async () => { throw new Error('Acceso denegado al perfil'); };
    for (const op of ['listarMisRankings', 'obtenerRankingGrupo', 'invitar', 'aceptar', 'salir']) {
        await assert.rejects(servicio[op]('auth', 'P1', 'G1'), { message: 'Acceso denegado al perfil' }, op);
    }
});

test('editar: sin cambios o con tipos incorrectos -> 400 y no toca la base ni valida acceso', async () => {
    rankingFalso.actualizar = async () => { llamadas.push(['actualizar']); };
    const MENSAJE = 'Los cambios del ranking no son válidos';
    for (const cambios of [undefined, null, {}, { nombre: 5 }, { esPrivado: 'si' }]) {
        await rechazaConEstado(servicio.editar('auth', 'P1', 'G1', cambios), MENSAJE, 400);
    }
    assert.ok(!llamadas.some(l => l[0] === 'actualizar'));
});
