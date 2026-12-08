import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

console.error = () => {};
const { instalarPoolFalso } = await import('../../_ayudas/poolFalso.js');
const pool = instalarPoolFalso();

const { default: BloqueoRepository } = await import('../../../src/modulos/moderacion/repositories/bloqueoRepository.js');
const { default: DenunciaRepository } = await import('../../../src/modulos/moderacion/repositories/denunciaRepository.js');
const { purgarDenuncias } = await import('../../../src/modulos/moderacion/services/purgaDenuncias.js');
const { limpiarDatosDePerfiles } = await import('../../../src/modulos/perfil/transacciones/limpiezaPerfiles.js');
const { MENSAJES_ERROR_DB } = await import('../../../src/compartido/errores/mensajesErrorDB.js');

const bloqueos = new BloqueoRepository();
const denuncias = new DenunciaRepository();
const errorBD = (code = '08006') => Object.assign(new Error('boom'), { code });

beforeEach(() => pool.reiniciar());

test('bloquear guarda y corta las amistades en la misma transacción', async () => {
    await bloqueos.bloquear('c1', 'c2', 'p2');
    assert.deepEqual(pool.llamadas.map(l => l.sql.trim().split(/\s/)[0]), ['BEGIN', 'INSERT', 'DELETE', 'COMMIT']);
    assert.deepEqual(pool.llamadas[1].params, ['c1', 'c2', 'p2']);
    assert.deepEqual(pool.llamadas[2].params, ['c1', 'c2']);
});

test('crear denuncia: todo parametrizado; la repetida se avisa sin error', async () => {
    const datos = { tipo: 'mensaje', denuncianteId: 'a', denunciadoId: 'b', grupoId: 'g', mensajeId: 'm', contenido: 'feo', motivo: 'spam', detalle: null };
    pool.responder(/INSERT INTO denuncias/, { rows: [{ id: 'd1' }] });
    assert.deepEqual(await denuncias.crear(datos), { denuncia: { id: 'd1' } });
    assert.deepEqual(pool.llamadas[0].params, ['mensaje', 'a', 'b', 'g', 'm', 'feo', 'spam', null]);
    pool.responder(/INSERT INTO denuncias/, errorBD('23505'));
    assert.deepEqual(await denuncias.crear(datos), { repetida: true });
});

test('la purga borra lo de más de 90 días y no rompe el servidor si la base falla', async () => {
    await purgarDenuncias();
    assert.match(pool.llamadas[0].sql, /DELETE FROM denuncias/);
    assert.deepEqual(pool.llamadas[0].params, [90]);
    pool.responder(/denuncias/, errorBD());
    await purgarDenuncias();
});

test('eliminar perfiles anonimiza las denuncias en su contra', async () => {
    await limpiarDatosDePerfiles(pool, ['p1', 'p2']);
    const cambio = pool.llamadas.find(l => /UPDATE denuncias/.test(l.sql));
    assert.deepEqual(cambio.params, [['p1', 'p2']]);
});

test('todos traducen el error de BD', async () => {
    pool.responder(/./, errorBD());
    const message = MENSAJES_ERROR_DB.GESTIONAR_MODERACION;
    await assert.rejects(bloqueos.bloquear('a', 'b', 'c'), { message });
    await assert.rejects(bloqueos.desbloquear('a', 'b'), { message });
    await assert.rejects(bloqueos.listar('a'), { message });
    await assert.rejects(bloqueos.obtenerEntre('a', 'b'), { message });
    await assert.rejects(denuncias.obtenerMensaje('g', 'm'), { message });
    await assert.rejects(denuncias.contarDelDia('c'), { message });
    await assert.rejects(denuncias.crear({}), { message });
});
