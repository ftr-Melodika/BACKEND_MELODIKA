import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapAmistadError } from '../../src/modulos/amistad/errores/amistadErrores.js';
import { mapGrupoError } from '../../src/modulos/grupo/errores/grupoErrores.js';
import { mapRankingError } from '../../src/modulos/ranking/errores/rankingErrores.js';

const mappers = [mapAmistadError, mapGrupoError, mapRankingError];

test('no ser miembro: 403 con el código estable, en grupos y en rankings', () => {
    for (const mapper of [mapGrupoError, mapRankingError]) {
        assert.deepEqual(mapper(new Error('No sos miembro de este grupo')),
            { codigoEstado: 403, mensajeUsuario: 'No formás parte de este grupo.', codigo: 'NO_SOS_MIEMBRO' });
    }
});

test('los demás 403 y el grupo inexistente no llevan código', () => {
    const casos = [
        mapGrupoError(new Error('Acceso denegado al perfil')),
        mapGrupoError(new Error('Grupo no encontrado')),
        mapGrupoError(new Error('Solo un admin del grupo puede hacer esto')),
        mapRankingError(new Error('Solo los admins pueden invitar al ranking')),
    ];
    for (const caso of casos) assert.equal(caso.codigo, undefined);
});

test('grupo lleno (409) y solo admins invitan al ranking (403)', () => {
    assert.deepEqual(mapGrupoError(new Error('El grupo está lleno')),
        { codigoEstado: 409, mensajeUsuario: 'No entran todos: un grupo puede tener hasta 50 integrantes.' });
    assert.deepEqual(mapRankingError(new Error('Solo los admins pueden invitar al ranking')),
        { codigoEstado: 403, mensajeUsuario: 'En este grupo solo los admins pueden invitar al ranking.' });
});

test('bloqueaste a la persona: 409 con su mensaje', () => {
    assert.deepEqual(mapAmistadError(new Error('Bloqueaste a este perfil')),
        { codigoEstado: 409, mensajeUsuario: 'Bloqueaste a esta persona. Desbloqueala para enviarle una solicitud.' });
});

test('parte común: fila inexistente, base caída, error de la base y error desconocido', () => {
    for (const mapper of mappers) {
        assert.equal(mapper({ code: '23503', message: 'x' }).codigoEstado, 400);
        assert.equal(mapper({ code: 'ECONNREFUSED', message: 'x' }).codigoEstado, 503);
        assert.deepEqual(mapper(new Error('algo interno')), { codigoEstado: 500, mensajeUsuario: 'Hubo un error interno en el servidor' });
        const conEstado = mapper(Object.assign(new Error('algo interno'), { status: 400 }));
        assert.equal(conEstado.codigoEstado, 400);
        assert.ok(!conEstado.mensajeUsuario.includes('algo interno'));
    }
});

test('los textos que lanzan los repositories tienen su caso', () => {
    const casos = [
        [mapAmistadError, 'No se pudo procesar la solicitud de amistad.'],
        [mapAmistadError, 'No se pudo procesar la invitación de amistad.'],
        [mapGrupoError, 'No se pudo procesar la operación del grupo.'],
        [mapRankingError, 'No se pudo procesar la operación del ranking.'],
    ];
    for (const [mapper, texto] of casos) {
        const r = mapper(new Error(texto));
        assert.equal(r.codigoEstado, 500);
        assert.notEqual(r.mensajeUsuario, 'Hubo un error interno en el servidor', texto);
    }
});
