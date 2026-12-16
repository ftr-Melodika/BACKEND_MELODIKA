import { test } from 'node:test';
import assert from 'node:assert/strict';
import { esOfensivo } from '../../src/compartido/validacion/filtroOfensivo.js';
import { OFENSIVAS, PERMITIDAS } from '../../src/compartido/validacion/palabrasOfensivas.js';
import { validarDatosCrearGrupo, validarDatosEditarGrupo, validarDatosMensajeGrupo } from '../../src/modulos/grupo/validadores/validarDatosGrupo.js';
import { validarDatosCrearPerfil, validarDatosActualizarPerfil } from '../../src/modulos/perfil/validadores/validarDatosPerfil.js';
import { validarEdicionRanking } from '../../src/modulos/ranking/validadores/validarDatosRanking.js';

const MAL = 'hijo de puta';

const revisar = (textos, esperado) => textos.forEach(texto => assert.equal(esOfensivo(texto), esperado, texto));

// Devuelve 'next' o el mensaje del 400
const ejecutar = (middleware, body) => {
    let resultado;
    const res = { status: (codigo) => ({ json: ({ message }) => { resultado = `${codigo} ${message}`; } }) };
    middleware({ params: { id: 'x' }, body }, res, () => { resultado = 'next'; });
    return resultado;
};

test('la lista está escrita como la espera el filtro, sin repetidos', () => {
    [...OFENSIVAS, ...PERMITIDAS].forEach(texto => assert.match(texto, /^[a-z]+( [a-z]+)*$/));
    assert.equal(new Set(OFENSIVAS).size, OFENSIVAS.length);
    revisar(OFENSIVAS, true);
    revisar(PERMITIDAS, false);
});

test('frena lo grave dentro de una oración, en plural y con mayúsculas o tildes', () => {
    revisar(['sos un HIJO DE PUTA', 'qué maricón', 'son todos putos', 'andá, matáte!', 'negro\nde mierda', 'hijo de puta madre', 'tu puta madre'], true);
});

test('frena las formas comunes de esquivarlo', () => {
    revisar(['puuuuuta', 'p u t a', 'p.u.t.a', 'put@', 'm4t4te', 'puta123', '@puta', 'pu​ta', 'elhijodeputa99', 'hijo_de_puta', 'ｐｕｔａ'], true);
});

test('deja pasar lo cotidiano', () => {
    revisar(['boludo, qué mierda de cejilla', 'la puta madre, no me sale', 'sonó de puta madre', 'carajo', 'qué pelotudo soy'], false);
});

test('deja pasar palabras que se parecen o contienen otra', () => {
    revisar([
        'computadora', 'la disputa', 'reputación', 'diputado', 'una pera', 'una pijama', 'el tomate', 'matemática', 'ya estoy retrasado',
        'cuerda negra', 'Concha', 'Kike', 'Giovanni Verga', 'mi viola nueva', 'violín', 'escorpión', 'Nigeria',
    ], false);
});

test('deja pasar acordes, tablaturas, números y textos vacíos', () => {
    revisar(['F A G', 'C A G E D', 'Am F C G', 'e|--0--3--5--|', '4/4 a 120 bpm', '3 5 7', '🎸🎸', '', null, undefined, 5], false);
});

test('un texto larguísimo no traba el filtro', () => {
    const inicio = performance.now();
    ['r', 'pu', 'p ', 'hijo de ', 'te voy a '].forEach(trozo => esOfensivo(trozo.repeat(1000)));
    assert.ok(performance.now() - inicio < 1000);
});

test('se aplica en el chat, los grupos, los perfiles y los rankings', () => {
    const perfil = { nombre: 'Ana Paz', username: 'anapaz', fecha_nacimiento: '2000-01-31' };
    const casos = [
        [validarDatosMensajeGrupo, { contenido: MAL }, 'Tu mensaje'],
        [validarDatosCrearGrupo, { nombre: MAL }, 'El nombre del grupo'],
        [validarDatosCrearGrupo, { nombre: 'Rock', descripcion: MAL }, 'La descripción'],
        [validarDatosEditarGrupo, { nombre: MAL }, 'El nombre del grupo'],
        [validarDatosEditarGrupo, { descripcion: MAL }, 'La descripción'],
        [validarDatosCrearPerfil, { ...perfil, nombre: MAL }, 'El nombre'],
        [validarDatosCrearPerfil, { ...perfil, username: 'hijo_de_puta' }, 'El username'],
        [validarEdicionRanking, { nombre: MAL }, 'El nombre del ranking'],
    ];
    casos.forEach(([validador, body, campo]) => assert.equal(ejecutar(validador, body), `400 ${campo} tiene palabras que no están permitidas.`));

    assert.equal(ejecutar(validarDatosMensajeGrupo, { contenido: 'hola' }), 'next');
    assert.equal(ejecutar(validarDatosCrearPerfil, perfil), 'next');
    assert.equal(ejecutar(validarDatosActualizarPerfil, { esZurdo: true }), 'next');
    // Al editar, el nombre lo revisa el service (solo si cambió): el validador lo deja pasar
    assert.equal(ejecutar(validarDatosActualizarPerfil, { nombre: MAL }), 'next');
    assert.equal(ejecutar(validarEdicionRanking, { nombre: null }), 'next');
});
