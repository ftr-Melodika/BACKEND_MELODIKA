import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const url = (ruta) => new URL(`../../../src/${ruta}`, import.meta.url).href;

const grupoFalso = {};
const amistadFalso = {};
const perfilServiceFalso = {};

mock.module(url('modulos/grupo/repositories/grupoRepository.js'), {
    defaultExport: class { constructor() { return grupoFalso; } },
});
mock.module(url('modulos/amistad/services/amistadService.js'), { defaultExport: amistadFalso });
mock.module(url('modulos/perfil/services/perfilService.js'), { defaultExport: perfilServiceFalso });

const { default: servicio } = await import(url('modulos/grupo/services/grupoService.js'));

let llamadas;
beforeEach(() => {
    llamadas = [];
    for (const o of [grupoFalso, amistadFalso, perfilServiceFalso]) {
        for (const k of Object.keys(o)) delete o[k];
    }
    perfilServiceFalso.validarAccesoPerfil = async (...a) => { llamadas.push(['acceso', ...a]); return { perfilExistente: { nombre: 'Yo', username: 'yo' } }; };
});

const rechaza = (promesa, mensaje) => assert.rejects(promesa, (e) => { assert.equal(e.message, mensaje); return true; });

const filaGrupo = (extra = {}) => ({
    id: 'G1', nombre: 'Grupo', descripcion: 'desc', total_miembros: 3, creador_id: 'P1',
    unido: true, ...extra,
});

test('listarMisGrupos: da formato y arma el último mensaje solo si existe', async () => {
    grupoFalso.listarDePerfil = async () => [
        { id: 'G1', nombre: 'A', descripcion: 'd', total_miembros: 2, creador_id: 'p1', es_privado: true, ultimo_created_at: 'f', ultimo_contenido: 'hola', ultimo_remitente_nombre: 'Ana' },
        { id: 'G2', nombre: 'B', descripcion: 'd', total_miembros: 1, creador_id: 'P9', es_privado: false, ultimo_created_at: null },
    ];
    const r = await servicio.listarMisGrupos('auth', 'P1');
    assert.equal(r[0].esCreador, true);
    assert.deepEqual(r[0].ultimoMensaje, { contenido: 'hola', createdAt: 'f', remitenteNombre: 'Ana', eliminado: false });
    assert.equal(r[1].esCreador, false);
    assert.equal(r[1].ultimoMensaje, null);
    assert.deepEqual(llamadas[0], ['acceso', 'auth', 'P1']);
});

test('listarMisGrupos: marca como eliminado un último mensaje vaciado', async () => {
    grupoFalso.listarDePerfil = async () => [filaGrupo({ ultimo_contenido: '', ultimo_created_at: 'f', ultimo_remitente_nombre: null })];
    const [grupo] = await servicio.listarMisGrupos('auth', 'P1');
    assert.deepEqual(grupo.ultimoMensaje, { contenido: '', createdAt: 'f', remitenteNombre: null, eliminado: true });
});

test('crearGrupo: sin invitados y con detalle del grupo', async () => {
    grupoFalso.crear = async (...a) => { llamadas.push(['crear', ...a]); return 'G1'; };
    grupoFalso.obtenerPorId = async () => filaGrupo();
    grupoFalso.listarMiembros = async () => [{ id: 'P1' }];
    const r = await servicio.crearGrupo('auth', 'P1', 'Grupo', 'desc');
    assert.deepEqual(llamadas.find(l => l[0] === 'crear'), ['crear', 'P1', 'Grupo', 'desc', []]);
    assert.equal(r.esCreador, true);
    assert.deepEqual(r.miembros, [{ id: 'P1', esCreador: true }]);
});

test('crearGrupo: solo se pueden agregar amigos', async () => {
    grupoFalso.crear = async () => { throw new Error('no debe crear'); };
    amistadFalso.filtrarAmigos = async (p, ids) => { llamadas.push(['filtrar', p, ids]); return ['A']; };
    await rechaza(servicio.crearGrupo('auth', 'P1', 'G', 'd', ['A', 'B']), 'Solo podés agregar a tus amigos');
    assert.deepEqual(llamadas.at(-1), ['filtrar', 'P1', ['A', 'B']]);
});

test('crearGrupo: con todos amigos pasa los miembros al repositorio', async () => {
    amistadFalso.filtrarAmigos = async (p, ids) => ids;
    grupoFalso.crear = async (p, n, d, m) => { llamadas.push(['crear', m]); return 'G1'; };
    grupoFalso.obtenerPorId = async () => filaGrupo();
    grupoFalso.listarMiembros = async () => [];
    await servicio.crearGrupo('auth', 'P1', 'G', 'd', ['A', 'B']);
    assert.deepEqual(llamadas.find(l => l[0] === 'crear')[1], ['A', 'B']);
});

test('obtenerGrupo: quien no es miembro no ve el grupo', async () => {
    grupoFalso.obtenerPorId = async () => filaGrupo({ unido: false });
    grupoFalso.listarMiembros = async () => { throw new Error('no debe pedirlos'); };
    await rechaza(servicio.obtenerGrupo('auth', 'P1', 'G1'), 'No sos miembro de este grupo');
});

test('obtenerGrupo: grupo inexistente', async () => {
    grupoFalso.obtenerPorId = async () => null;
    await rechaza(servicio.obtenerGrupo('auth', 'P1', 'G1'), 'Grupo no encontrado');
});

test('obtenerGrupo: dice si soy admin y quién creó el grupo', async () => {
    grupoFalso.obtenerPorId = async () => filaGrupo({ creador_id: 'P2' });
    grupoFalso.listarMiembros = async () => [{ id: 'P1', rol: 'admin' }, { id: 'P2', rol: 'miembro' }];
    const r = await servicio.obtenerGrupo('auth', 'P1', 'G1');
    assert.equal(r.esAdmin, true);
    assert.deepEqual(r.miembros.map(m => m.esCreador), [false, true]);
});

test('enviarMensaje: si solo envían los admins, un miembro común no puede', async () => {
    grupoFalso.obtenerPorId = async () => filaGrupo({ solo_admins_envian: true, mi_rol: 'miembro' });
    grupoFalso.crearMensaje = async () => { throw new Error('no debe crear'); };
    await rechaza(servicio.enviarMensaje('auth', 'P1', 'G1', 'hola'), 'Solo los admins pueden enviar mensajes');

    grupoFalso.obtenerPorId = async () => filaGrupo({ solo_admins_envian: true, mi_rol: 'admin' });
    grupoFalso.crearMensaje = async () => ({ id: 'M1', contenido: 'hola', remitente_id: 'P1' });
    assert.equal((await servicio.enviarMensaje('auth', 'P1', 'G1', 'hola')).contenido, 'hola');
});

test('obtenerGrupo: permisos resueltos para un miembro común', async () => {
    grupoFalso.obtenerPorId = async () => filaGrupo({ solo_admins_envian: true, todos_agregan: true });
    grupoFalso.listarMiembros = async () => [{ id: 'P1', rol: 'miembro' }];
    const r = await servicio.obtenerGrupo('auth', 'P1', 'G1');
    assert.deepEqual([r.puedeEnviar, r.puedeEditar, r.puedeAgregar], [false, false, true]);
});

test('salir: el único admin no puede irse', async () => {
    grupoFalso.obtenerPorId = async () => filaGrupo();
    grupoFalso.quitarMiembro = async () => ({ unicoAdmin: true });
    await rechaza(servicio.salir('auth', 'P1', 'G1'), 'Sos el único admin del grupo');
});

test('salir: quita al miembro; grupo inexistente falla', async () => {
    grupoFalso.obtenerPorId = async () => filaGrupo();
    grupoFalso.quitarMiembro = async (g, p) => { llamadas.push(['quitar', g, p]); return { unicoAdmin: false }; };
    assert.deepEqual(await servicio.salir('auth', 'P1', 'G1'), { grupoId: 'G1', unido: false });
    assert.deepEqual(llamadas.at(-1), ['quitar', 'G1', 'P1']);
    grupoFalso.obtenerPorId = async () => null;
    await rechaza(servicio.salir('auth', 'P1', 'G1'), 'Grupo no encontrado');
});

test('salir: quien no es miembro recibe el error de pertenencia y no se toca nada', async () => {
    grupoFalso.obtenerPorId = async () => filaGrupo({ unido: false });
    grupoFalso.quitarMiembro = async () => { throw new Error('no debe llamarse'); };
    await rechaza(servicio.salir('auth', 'P1', 'G1'), 'No sos miembro de este grupo');
});

test('exigirMembresia: miembro pasa, no miembro y grupo inexistente fallan', async () => {
    grupoFalso.obtenerPorId = async () => filaGrupo({ unido: true });
    await servicio.exigirMembresia('G1', 'P1');
    grupoFalso.obtenerPorId = async () => filaGrupo({ unido: false });
    await rechaza(servicio.exigirMembresia('G1', 'P1'), 'No sos miembro de este grupo');
    grupoFalso.obtenerPorId = async () => null;
    await rechaza(servicio.exigirMembresia('G1', 'P1'), 'Grupo no encontrado');
});

const mensajeFila = (id, remitente = 'P2') => ({
    id, tipo: 'texto', contenido: `m${id}`, created_at: `t${id}`,
    remitente_id: remitente, remitente_nombre: 'N', remitente_username: 'u',
});

test('listarMensajes: no miembro no puede leer', async () => {
    grupoFalso.obtenerPorId = async () => filaGrupo({ unido: false });
    grupoFalso.listarMensajesRecientes = async () => { throw new Error('no debe llamarse'); };
    await rechaza(servicio.listarMensajes('auth', 'P1', 'G1', { limite: 10 }), 'No sos miembro de este grupo');
});

test('listarMensajes: recientes piden uno de más, devuelven en orden cronológico y marcan esMio', async () => {
    grupoFalso.obtenerPorId = async () => filaGrupo();
    grupoFalso.listarMensajesRecientes = async (g, lector, limite, antes) => {
        llamadas.push(['recientes', g, lector, limite, antes]);
        return [mensajeFila(3, 'p1'), mensajeFila(2), mensajeFila(1)]; // de más nuevo a más viejo
    };
    const r = await servicio.listarMensajes('auth', 'P1', 'G1', { limite: 2 });
    assert.deepEqual(llamadas.at(-1), ['recientes', 'G1', 'P1', 3, undefined]);
    assert.deepEqual(r.mensajes.map(m => m.id), [2, 3]);
    assert.equal(r.hayMasAnteriores, true);
    assert.equal(r.mensajes[1].esMio, true);
    assert.equal(r.mensajes[0].esMio, false);
    assert.ok(!('avatarUrl' in r.mensajes[0].remitente));
});

test('listarMensajes: sin más anteriores y con mensaje remitente nulo', async () => {
    grupoFalso.obtenerPorId = async () => filaGrupo();
    grupoFalso.listarMensajesRecientes = async () => [{ ...mensajeFila(1), remitente_id: null }];
    const r = await servicio.listarMensajes('auth', 'P1', 'G1', { limite: 5 });
    assert.equal(r.hayMasAnteriores, false);
    assert.equal(r.mensajes[0].remitente, null);
    assert.equal(r.mensajes[0].esMio, false);
});

test('listarMensajes: con "antes" valida que el mensaje exista en el grupo', async () => {
    grupoFalso.obtenerPorId = async () => filaGrupo();
    grupoFalso.existeMensaje = async (g, m) => { llamadas.push(['existe', g, m]); return false; };
    await rechaza(servicio.listarMensajes('auth', 'P1', 'G1', { limite: 5, antes: 'M9' }), 'Mensaje no encontrado');
    assert.deepEqual(llamadas.at(-1), ['existe', 'G1', 'M9']);

    grupoFalso.existeMensaje = async () => true;
    grupoFalso.listarMensajesRecientes = async (g, lector, l, antes) => { llamadas.push(['recientes', l, antes]); return []; };
    await servicio.listarMensajes('auth', 'P1', 'G1', { limite: 5, antes: 'M9' });
    assert.deepEqual(llamadas.at(-1), ['recientes', 6, 'M9']);
});

test('listarMensajes: con "despues" trae los posteriores e indica si hay anteriores, en una sola consulta', async () => {
    grupoFalso.obtenerPorId = async () => filaGrupo();
    grupoFalso.existeMensaje = async () => { throw new Error('no debe llamarse'); };
    grupoFalso.listarMensajesRecientes = async () => { throw new Error('no debe llamarse'); };
    grupoFalso.listarMensajesPosteriores = async (g, lector, limite, despues) => {
        llamadas.push(['post', g, lector, limite, despues]);
        return { filas: [mensajeFila(5), { ...mensajeFila(6, null), contenido: '' }], hayAnteriores: true };
    };
    const r = await servicio.listarMensajes('auth', 'P1', 'G1', { limite: 10, despues: 'M4' });
    assert.deepEqual(r.mensajes.map(m => m.id), [5, 6]);
    assert.deepEqual(r.mensajes.map(m => m.eliminado), [false, true]);
    assert.equal(r.hayMasAnteriores, true);
    assert.deepEqual(llamadas.find(l => l[0] === 'post'), ['post', 'G1', 'P1', 10, 'M4']);
});

test('listarMensajes: "despues" con mensaje inexistente falla', async () => {
    grupoFalso.obtenerPorId = async () => filaGrupo();
    grupoFalso.listarMensajesPosteriores = async () => null;
    await rechaza(servicio.listarMensajes('auth', 'P1', 'G1', { limite: 10, despues: 'X' }), 'Mensaje no encontrado');
});

test('enviarMensaje: solo miembros; completa remitente con el perfil validado', async () => {
    grupoFalso.obtenerPorId = async () => filaGrupo({ unido: false });
    await rechaza(servicio.enviarMensaje('auth', 'P1', 'G1', 'hola'), 'No sos miembro de este grupo');

    grupoFalso.obtenerPorId = async () => filaGrupo();
    grupoFalso.crearMensaje = async (g, p, c) => { llamadas.push(['msg', g, p, c]); return { id: 1, tipo: 'texto', contenido: c, created_at: 't', remitente_id: p }; };
    const r = await servicio.enviarMensaje('auth', 'P1', 'G1', 'hola');
    assert.deepEqual(llamadas.at(-1), ['msg', 'G1', 'P1', 'hola']);
    assert.deepEqual(r.remitente, { id: 'P1', nombre: 'Yo', username: 'yo' });
    assert.equal(r.esMio, true);
});
