import { test } from 'node:test';
import assert from 'node:assert/strict';
import validadores from '../../src/compartido/validacion/validadores.js';

test('mensajeErrorPassword: devuelve el primer requisito que falta, en orden', () => {
    assert.equal(validadores.mensajeErrorPassword('Ab!'), 'La contraseña debe tener al menos 6 caracteres.');
    assert.equal(validadores.mensajeErrorPassword('abcdef!'), 'La contraseña debe incluir al menos una letra mayúscula.');
    assert.equal(validadores.mensajeErrorPassword('Abcdef1'), 'La contraseña debe incluir al menos un caracter especial ');
    assert.equal(validadores.mensajeErrorPassword('Abcde!'), null);
});

test('esEmailValido', () => {
    assert.ok(validadores.esEmailValido('ana@correo.com'));
    assert.ok(!validadores.esEmailValido('ana@correo'));
    assert.ok(!validadores.esEmailValido('sin-arroba.com'));
});

test('esNombreValido: mínimo 3 letras, sin números ni símbolos', () => {
    assert.ok(validadores.esNombreValido('María José'));
    assert.ok(!validadores.esNombreValido('Al'));
    assert.ok(!validadores.esNombreValido('Ana3'));
});

test('esNombreValido acepta letras con otras marcas (ü, ç, ã) y rechaza símbolos', () => {
    for (const nombre of ['Agüero', 'François', 'João', 'Zoë Núñez']) assert.ok(validadores.esNombreValido(nombre), nombre);
    for (const nombre of ['Ana_', 'Ana.', 'Ⅻ Ⅻ', 'Ana\u0000', 'p\u03C5ta', 'Аna']) assert.ok(!validadores.esNombreValido(nombre), nombre);
});

test('esFechaValida: la fecha tiene que existir, desde 1900 y no ser futura', () => {
    assert.ok(validadores.esFechaValida('2024-02-29'));
    assert.ok(validadores.esFechaValida('1900-01-01'));
    assert.ok(validadores.esFechaValida(new Date().toISOString().slice(0, 10)));
    for (const fecha of ['2024-13-45', '2023-02-29', '2024-04-31', '0000-00-00', '1899-12-31', '2999-01-01']) {
        assert.ok(!validadores.esFechaValida(fecha), fecha);
    }
});

test('cumpleEdadMinima: 13 años cumplidos hasta hoy (UTC)', () => {
    const hoy = new Date('2026-12-09T12:00:00Z');
    assert.ok(validadores.cumpleEdadMinima('2013-12-09', hoy));
    assert.ok(validadores.cumpleEdadMinima('2000-01-31', hoy));
    assert.ok(!validadores.cumpleEdadMinima('2013-12-10', hoy));
    assert.ok(!validadores.cumpleEdadMinima('2020-05-05', hoy));
    // Quien nació un 29/2 cumple recién el 1/3 en los años que no son bisiestos
    assert.ok(!validadores.cumpleEdadMinima('2012-02-29', new Date('2025-02-28T12:00:00Z')));
    assert.ok(validadores.cumpleEdadMinima('2012-02-29', new Date('2025-03-01T12:00:00Z')));
});

test('esFotoPerfilValida: data URI JPEG o PNG de hasta 200.000 caracteres', () => {
    const base = 'data:image/jpeg;base64,';
    assert.ok(validadores.esFotoPerfilValida(`${base}${'A'.repeat(200_000 - base.length)}`));
    assert.ok(!validadores.esFotoPerfilValida(`${base}${'A'.repeat(200_001 - base.length)}`));
    assert.ok(validadores.esFotoPerfilValida('data:image/png;base64,AAA='));
    for (const foto of ['data:image/webp;base64,AAAA', 'https://x.test/a.jpg', 'data:image/jpeg;base64,', null, 5]) {
        assert.ok(!validadores.esFotoPerfilValida(foto), String(foto));
    }
});

test('esTelefonoValido: 10 a 15 números, + opcional', () => {
    assert.ok(validadores.esTelefonoValido('1122334455'));
    assert.ok(validadores.esTelefonoValido('+5491122334455'));
    assert.ok(!validadores.esTelefonoValido('12345'));
    assert.ok(!validadores.esTelefonoValido('11-2233-4455'));
});

test('esUsernameValido, esPaisValido, esFechaValida, esGeneroValido', () => {
    assert.ok(validadores.esUsernameValido('ana_99'));
    assert.ok(!validadores.esUsernameValido('a b'));
    assert.ok(!validadores.esUsernameValido('ab'));
    assert.ok(validadores.esPaisValido('Argentina'));
    assert.ok(!validadores.esPaisValido('A'));
    assert.ok(validadores.esFechaValida('2000-01-31'));
    assert.ok(!validadores.esFechaValida('31/01/2000'));
    assert.ok(validadores.esGeneroValido('No binario'));
    assert.ok(!validadores.esGeneroValido('otro'));
});

test('esIdValido: solo UUID', () => {
    assert.ok(validadores.esIdValido('439d91de-87a2-4ef8-9eba-f8135d63f554'));
    assert.ok(!validadores.esIdValido('123'));
});

test('obtenerCodigoDb lee el código del error o de su causa', () => {
    assert.equal(validadores.obtenerCodigoDb({ code: '23505' }), '23505');
    assert.equal(validadores.obtenerCodigoDb({ cause: { code: 'ECONNREFUSED' } }), 'ECONNREFUSED');
});

// Validadores de ID en ruta de cursos y detalle de canción
import { validarCursoId, validarLeccionId, validarPerfilIdCurso } from '../../src/modulos/curso/validadores/validarDatosCurso.js';
import { validarIdCancionDetalle } from '../../src/modulos/cancion/validadores/validarDatosCancion.js';

function correr(mw, params) {
    let resultado = 'next';
    const res = { status: (codigo) => ({ json: (cuerpo) => { resultado = { codigo, ...cuerpo }; } }) };
    mw({ params }, res, () => {});
    return resultado;
}

test('validarCursoId/perfilId: UUID pasa, el resto -> 400', () => {
    const uuid = 'b0000000-0000-4000-a000-000000000071';
    assert.equal(correr(validarCursoId, { cursoId: uuid }), 'next');
    assert.equal(correr(validarPerfilIdCurso, { perfilId: uuid }), 'next');
    for (const v of [undefined, '3', 'abc', '']) {
        assert.equal(correr(validarCursoId, { cursoId: v }).codigo, 400);
        assert.equal(correr(validarPerfilIdCurso, { perfilId: v }).codigo, 400);
    }
});

test('validarLeccionId: solo UUID pasa, otro texto -> 400', () => {
    for (const v of ['b0000000-0000-4000-a000-000000000071']) assert.equal(correr(validarLeccionId, { leccionId: v }), 'next');
    for (const v of [undefined, 'xyz', '8', '-1', '1.5']) assert.equal(correr(validarLeccionId, { leccionId: v }).codigo, 400);
});

test('validarIdCancionDetalle: formato de id de canción', () => {
    assert.equal(correr(validarIdCancionDetalle, { id: 'de-musica-ligera' }), 'next');
    assert.equal(correr(validarIdCancionDetalle, { id: 'Mala Id' }).codigo, 400);
});
