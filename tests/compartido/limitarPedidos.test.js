import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { limitarPedidos } from '../../src/compartido/middlewares/limitarPedidos.js';

const pedir = (middleware, clave) => {
    let codigo = 200;
    const res = { status(c) { codigo = c; return this; }, json(cuerpo) { assert.deepEqual(cuerpo, { success: false, message: 'Esperá' }); } };
    middleware({ clave }, res, () => {});
    return codigo;
};

test('corta al pasar el máximo, por clave, y vuelve a dejar pasar cuando termina el lapso', () => {
    mock.timers.enable({ apis: ['Date'], now: 1000 });
    const limite = limitarPedidos({ maximo: 2, duracionMs: 1000, mensaje: 'Esperá', obtenerClave: (req) => req.clave });
    assert.deepEqual([pedir(limite, 'a'), pedir(limite, 'a'), pedir(limite, 'a'), pedir(limite, 'b')], [200, 200, 429, 200]);
    mock.timers.tick(1001);
    assert.equal(pedir(limite, 'a'), 200);
    mock.timers.reset();
});

test('sin clave, todos los pedidos cuentan juntos', () => {
    const limite = limitarPedidos({ maximo: 1, duracionMs: 1000, mensaje: 'Esperá' });
    assert.deepEqual([pedir(limite, 'a'), pedir(limite, 'b')], [200, 429]);
});
