import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conLimiteDeTiempo } from '../../src/modulos/cuenta/helpers/conLimiteDeTiempo.js';
import { LimiteDeUsos } from '../../src/compartido/limiteDeUsos.js';

const crearError = () => new Error('tardó demasiado');

test('conLimiteDeTiempo devuelve el resultado o el error originales si llegan a tiempo', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    assert.equal(await conLimiteDeTiempo(Promise.resolve(1), 10, crearError), 1);
    await assert.rejects(() => conLimiteDeTiempo(Promise.reject(new Error('propio')), 10, crearError), /propio/);
});

test('conLimiteDeTiempo corta al pasar el límite', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const pedido = conLimiteDeTiempo(new Promise(() => {}), 10, crearError);
    t.mock.timers.tick(10);
    await assert.rejects(pedido, /tardó demasiado/);
});

test('LimiteDeUsos: tope por clave, devolver libera cupo y la ventana se corre', (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: 0 });
    const limite = new LimiteDeUsos({ maximo: 2, ventanaMs: 1000 });
    const primero = limite.reservar('a');
    t.mock.timers.setTime(500);
    assert.ok(limite.reservar('a'));
    assert.equal(limite.reservar('a'), null);
    assert.ok(limite.reservar('b'), 'cada clave tiene su cupo');

    primero();
    assert.ok(limite.reservar('a'), 'lo devuelto se puede volver a usar');
    assert.equal(limite.reservar('a'), null);

    t.mock.timers.setTime(1500); // vencieron los dos usos anotados en el 500
    assert.ok(limite.reservar('a'));
});
