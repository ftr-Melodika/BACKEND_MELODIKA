import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const url = (ruta) => new URL(`../../../src/${ruta}`, import.meta.url).href;

const repoFalso = {};
const grupoServiceFalso = {};
const grupoRepoFalso = {};
const perfilServiceFalso = {};

mock.module(url('modulos/grupo/repositories/grupoAdminRepository.js'), { defaultExport: class { constructor() { return repoFalso; } } });
mock.module(url('modulos/grupo/repositories/grupoRepository.js'), { defaultExport: class { constructor() { return grupoRepoFalso; } } });
mock.module(url('modulos/grupo/services/grupoService.js'), { defaultExport: grupoServiceFalso });
mock.module(url('modulos/perfil/services/perfilService.js'), { defaultExport: perfilServiceFalso });
// Storage falso: "sube" devolviendo una URL y anota lo que se borra
const fotos = { subidas: [], borradas: [] };
mock.module(url('compartido/fotosStorage.js'), {
    namedExports: {
        CARPETA_GRUPOS: 'grupos',
        esFotoEnBase64: (v) => typeof v === 'string' && v.startsWith('data:'),
        subirFoto: async (carpeta) => { const u = `https://x/${carpeta}/${fotos.subidas.length + 1}.jpg`; fotos.subidas.push(u); return u; },
        borrarFoto: async (u) => { if (u) fotos.borradas.push(u); },
        deshacerFotoSiFalla: async (subida, guardar) => {
            try { return await guardar(); } catch (e) { if (subida) fotos.borradas.push(subida); throw e; }
        },
    },
});

const { mapGrupoError } = await import(url('modulos/grupo/errores/grupoErrores.js'));
const { default: servicio } = await import(url('modulos/grupo/services/grupoAdminService.js'));

// CREADOR y ADMIN son admins, MIEMBRO es miembro común
let roles;
let escrituras;
let grupo;
beforeEach(() => {
    roles = { CREADOR: 'admin', ADMIN: 'admin', MIEMBRO: 'miembro' };
    escrituras = [];
    grupo = { creador_id: 'CREADOR' };
    grupoRepoFalso.filtrarExpulsados = async () => [];
    perfilServiceFalso.validarAccesoPerfil = async () => ({});
    grupoServiceFalso.exigirMembresia = async (g, p) => ({ ...grupo, mi_rol: roles[p] });
    grupoServiceFalso.exigirQueSeanAmigos = async () => {};
    grupoServiceFalso.armarDetalle = async () => 'detalle';
    repoFalso.obtenerMiembro = async (g, p) => (roles[p] ? { rol: roles[p] } : null);
    const resultados = { quitarAdmin: true, expulsar: true, agregarMiembros: { lleno: false } };
    for (const accion of ['hacerAdmin', 'quitarAdmin', 'expulsar', 'agregarMiembros', 'editar', 'cambiarPermisos']) {
        repoFalso[accion] = async (...a) => { escrituras.push([accion, ...a]); return resultados[accion]; };
    }
});

const rechaza = async (promesa, mensaje) => {
    await assert.rejects(promesa, (e) => { assert.equal(e.message, mensaje); return true; });
    assert.deepEqual(escrituras, []);
};

test('un miembro común no puede hacer ninguna acción de admin', async () => {
    const SOLO_ADMIN = 'Solo un admin del grupo puede hacer esto';
    await rechaza(servicio.hacerAdmin('a', 'MIEMBRO', 'G', 'ADMIN'), SOLO_ADMIN);
    await rechaza(servicio.quitarAdmin('a', 'MIEMBRO', 'G', 'ADMIN'), SOLO_ADMIN);
    await rechaza(servicio.sacarMiembro('a', 'MIEMBRO', 'G', 'ADMIN'), SOLO_ADMIN);
    await rechaza(servicio.agregarMiembros('a', 'MIEMBRO', 'G', ['X']), SOLO_ADMIN);
    await rechaza(servicio.editarGrupo('a', 'MIEMBRO', 'G', { nombre: 'N' }), SOLO_ADMIN);
});

test('un admin nombra, quita, saca, agrega y edita', async () => {
    assert.equal(await servicio.hacerAdmin('a', 'ADMIN', 'G', 'MIEMBRO'), 'detalle');
    await servicio.quitarAdmin('a', 'CREADOR', 'G', 'ADMIN');
    await servicio.sacarMiembro('a', 'ADMIN', 'G', 'MIEMBRO');
    await servicio.agregarMiembros('a', 'ADMIN', 'G', ['X']);
    await servicio.editarGrupo('a', 'ADMIN', 'G', { nombre: 'N' });
    assert.deepEqual(escrituras, [
        ['hacerAdmin', 'G', 'MIEMBRO'], ['quitarAdmin', 'G', 'CREADOR', 'ADMIN'], ['expulsar', 'G', 'ADMIN', 'MIEMBRO'],
        ['agregarMiembros', 'G', 'ADMIN', ['X']], ['editar', 'G', { nombre: 'N' }],
    ]);
});

test('editar el grupo: una foto nueva se sube y se guarda su URL; null la quita sin subir nada', async () => {
    fotos.subidas = []; fotos.borradas = [];
    await servicio.editarGrupo('a', 'ADMIN', 'G', { fotoUrl: 'data:image/webp;base64,AAAA' });
    await servicio.editarGrupo('a', 'ADMIN', 'G', { fotoUrl: null });
    assert.deepEqual(escrituras, [['editar', 'G', { fotoUrl: 'https://x/grupos/1.jpg' }], ['editar', 'G', { fotoUrl: null }]]);
    assert.equal(fotos.subidas.length, 1);
});

test('editar el grupo borra la foto anterior solo si se mandó una foto (nueva o null)', async () => {
    fotos.subidas = []; fotos.borradas = [];
    grupo = { creador_id: 'CREADOR', foto_url: 'https://x/grupos/vieja.jpg' };
    await servicio.editarGrupo('a', 'ADMIN', 'G', { nombre: 'N' });
    assert.deepEqual(fotos.borradas, []);
    await servicio.editarGrupo('a', 'ADMIN', 'G', { fotoUrl: 'data:image/jpeg;base64,AAAA' });
    await servicio.editarGrupo('a', 'ADMIN', 'G', { fotoUrl: null });
    assert.deepEqual(fotos.borradas, ['https://x/grupos/vieja.jpg', 'https://x/grupos/vieja.jpg']);
});

test('editar el grupo: si falla el guardado, la foto subida se borra', async () => {
    fotos.subidas = []; fotos.borradas = [];
    repoFalso.editar = async () => { throw new Error('BD caída'); };
    await assert.rejects(servicio.editarGrupo('a', 'ADMIN', 'G', { fotoUrl: 'data:image/jpeg;base64,AAAA' }), { message: 'BD caída' });
    assert.deepEqual(fotos.borradas, fotos.subidas);
});

test('a quien creó el grupo no se lo puede sacar ni quitar el admin', async () => {
    const PROTEGIDO = 'No se puede quitar a quien creó el grupo';
    await rechaza(servicio.sacarMiembro('a', 'ADMIN', 'G', 'CREADOR'), PROTEGIDO);
    await rechaza(servicio.quitarAdmin('a', 'ADMIN', 'G', 'CREADOR'), PROTEGIDO);
});

test('si quien creó el grupo salió y volvió como miembro, ya se lo puede sacar', async () => {
    roles.CREADOR = 'miembro';
    await servicio.sacarMiembro('a', 'ADMIN', 'G', 'CREADOR');
    assert.deepEqual(escrituras, [['expulsar', 'G', 'ADMIN', 'CREADOR']]);
});

test('no se puede actuar sobre uno mismo ni sobre alguien que no está', async () => {
    await rechaza(servicio.sacarMiembro('a', 'ADMIN', 'G', 'admin'), 'No podés hacer esto sobre vos');
    await rechaza(servicio.hacerAdmin('a', 'ADMIN', 'G', 'NADIE'), 'Esa persona no es miembro del grupo');
});

test('si el grupo lo permite, un miembro común edita y agrega', async () => {
    grupo.todos_editan = true;
    grupo.todos_agregan = true;
    await servicio.editarGrupo('a', 'MIEMBRO', 'G', { nombre: 'N' });
    await servicio.agregarMiembros('a', 'MIEMBRO', 'G', ['X']);
    assert.deepEqual(escrituras, [['editar', 'G', { nombre: 'N' }], ['agregarMiembros', 'G', 'MIEMBRO', ['X']]]);
});

test('un miembro común no puede traer de vuelta a quien sacaron', async () => {
    grupo.todos_agregan = true;
    grupoRepoFalso.filtrarExpulsados = async () => ['X'];
    await rechaza(servicio.agregarMiembros('a', 'MIEMBRO', 'G', ['X']), 'Solo un admin puede volver a agregar a esa persona');
});

test('permisos: solo un admin los cambia, aunque el grupo deje editar a todos', async () => {
    grupo.todos_editan = true;
    await rechaza(servicio.cambiarPermisos('a', 'MIEMBRO', 'G', { todosAgregan: true }), 'Solo un admin del grupo puede hacer esto');
    await servicio.cambiarPermisos('a', 'ADMIN', 'G', { soloAdminsEnvian: true });
    assert.deepEqual(escrituras, [['cambiarPermisos', 'G', { soloAdminsEnvian: true }]]);
});

test('agregar: si no entran todos, avisa que el grupo está lleno (409)', async () => {
    repoFalso.agregarMiembros = async () => ({ lleno: true });
    await assert.rejects(servicio.agregarMiembros('a', 'ADMIN', 'G', ['X']), (error) => {
        assert.equal(error.message, 'El grupo está lleno');
        assert.equal(mapGrupoError(error).codigoEstado, 409);
        assert.match(mapGrupoError(error).mensajeUsuario, /hasta 50 integrantes/);
        return true;
    });
});

test('agregar: lo que cambió mientras tanto se traduce a su 403', async () => {
    const casos = [
        [{ noEsMiembro: true }, 'No sos miembro de este grupo'],
        [{ sinPermiso: true }, 'Solo un admin del grupo puede hacer esto'],
        [{ hayExpulsados: true }, 'Solo un admin puede volver a agregar a esa persona'],
    ];
    for (const [resultado, mensaje] of casos) {
        repoFalso.agregarMiembros = async () => resultado;
        await assert.rejects(servicio.agregarMiembros('a', 'ADMIN', 'G', ['X']), (error) => {
            assert.equal(error.message, mensaje);
            assert.equal(mapGrupoError(error).codigoEstado, 403);
            return true;
        });
    }
});

test('sacar y quitar admin: si dejó de ser admin mientras tanto, 403', async () => {
    repoFalso.expulsar = async () => false;
    repoFalso.quitarAdmin = async () => false;
    const esperado = { message: 'Solo un admin del grupo puede hacer esto', status: 403 };
    await assert.rejects(servicio.sacarMiembro('a', 'ADMIN', 'G', 'MIEMBRO'), esperado);
    await assert.rejects(servicio.quitarAdmin('a', 'CREADOR', 'G', 'ADMIN'), esperado);
});

test('el rol de quien pide sale del grupo ya consultado, sin otra consulta', async () => {
    repoFalso.obtenerMiembro = async () => { throw new Error('no debe consultarse'); };
    await servicio.editarGrupo('a', 'ADMIN', 'G', { nombre: 'N' });
    await servicio.cambiarPermisos('a', 'ADMIN', 'G', { todosEditan: true });
});

test('sin permiso abierto a todos no se mira ninguna columna del grupo', async () => {
    grupo.null = true;
    await rechaza(servicio.hacerAdmin('a', 'MIEMBRO', 'G', 'ADMIN'), 'Solo un admin del grupo puede hacer esto');
});

test('agregar: solo amigos', async () => {
    grupoServiceFalso.exigirQueSeanAmigos = async () => { throw new Error('Solo podés agregar a tus amigos'); };
    await rechaza(servicio.agregarMiembros('a', 'ADMIN', 'G', ['X']), 'Solo podés agregar a tus amigos');
});
