import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CURSOS } from '../../src/database/seeds/cursosGuitarra.js';
import { CANCIONES } from '../../src/database/seeds/canciones.js';

// Valores esperados escritos a mano desde docs/temario-definitivo.md
const clase = (curso, n) => CURSOS[curso - 1].lecciones[n - 1];
const consignasDe = (curso, n) => clase(curso, n).practica.consignas;
const cancionDe = (id) => CANCIONES.find((c) => c.id === id);
const sumar = (lista) => lista.reduce((a, b) => a + b, 0);
const nombresAcordes = (consigna) => consigna.pasos.map((p) => p.nombre);
const cuerdasDe = (consigna) => consigna.pasos.map((p) => p.posiciones[0].cuerda);
const todasLasClases = () => CURSOS.flatMap((c) => c.lecciones);
const partesDe = (l) => (l.practica.tipo === 'consignas' ? l.practica.consignas : [l.practica]);
const X05 = '¿Te cuesta? Probala a x0.5.';

test('temario: 13 cursos con sus nombres y cantidad de clases', () => {
    assert.deepEqual(CURSOS.map((c) => c.nombre), [
        'Primeros pasos', 'Trastes', 'Dedos 1 y 2', 'Dedo 3', 'Pulso', 'Primeros acordes', 'Primer rasgueo',
        'Re y rasgueo de 4 golpes', 'Sol y Do', 'Rem y Fa7M', 'Mi7 y Si7', 'Rasgueo abajo-arriba', 'Cejilla',
    ]);
    assert.deepEqual(CURSOS.map((c) => c.lecciones.length), [3, 3, 3, 3, 4, 6, 2, 5, 6, 6, 8, 4, 5]);
});

test('temario: los nombres de clase son "<curso>.<n> · <título>" y no se repiten', () => {
    const nombres = todasLasClases().map((l) => l.nombre);
    assert.equal(new Set(nombres).size, nombres.length);
    CURSOS.forEach((curso, i) => {
        curso.lecciones.forEach((l, j) => {
            assert.ok(l.nombre.startsWith(`${i + 1}.${j + 1} · `), l.nombre);
        });
    });
});

test('cada lección tiene una clave fija, única y sin números de orden', () => {
    const claves = todasLasClases().map((l) => l.clave);
    assert.equal(claves.length, 58);
    for (const clave of claves) assert.match(clave ?? '', /^[a-z]+(-[a-z]+)*$/);
    assert.equal(new Set(claves).size, claves.length);
    // Muestras: si alguna cambia, se pierde el progreso de los alumnos
    assert.equal(clase(1, 1).clave, 'afinar-la-guitarra');
    assert.equal(clase(6, 1).clave, 'acorde-mi-menor');
    assert.equal(clase(13, 5).clave, 'cambios-con-fa');
});

test('1.1: afinación con tolerancia de 10 cents y cuerdas de la 6 a la 1', () => {
    const pr = clase(1, 1).practica;
    assert.equal(pr.tipo, 'afinacion');
    assert.equal(pr.toleranciaCents, 10);
    assert.deepEqual(pr.cuerdas.map((c) => c.cuerda), [6, 5, 4, 3, 2, 1]);
});

test('1.2 y 1.3: cuerdas al aire en orden y después al azar, 2 veces cada una', () => {
    assert.deepEqual(consignasDe(1, 2).map(cuerdasDe), [[6, 5, 4, 3, 2, 1], [1, 2, 3, 4, 5, 6]]);
    const pr = clase(1, 3).practica;
    assert.equal(pr.cantidad, 12);
    assert.deepEqual(pr.trastes, [0]);
    assert.equal(pr.vecesPorCuerda, 2);
});

test('trastes en orden: cantidad de notas de las clases 2.1, 2.2, 3.1 y 4.1', () => {
    assert.deepEqual([[2, 1], [2, 2], [3, 1], [4, 1]].map(([c, n]) => clase(c, n).practica.pasos.length), [12, 12, 12, 18]);
});

test('notas al azar de los cursos 2, 3 y 4', () => {
    const datos = [[2, 3], [3, 2], [4, 2]].map(([c, n]) => clase(c, n).practica);
    assert.deepEqual(datos.map((pr) => [pr.cantidad, pr.trastes, pr.vecesPorTraste]), [
        [12, [1, 2, 3, 4], 3], [8, [1, 2], 4], [9, [1, 2, 3], 3],
    ]);
});

test('3.3 y 4.3: riff y melodía sin tiempo, en tres consignas', () => {
    assert.deepEqual(consignasDe(3, 3).map((c) => c.pasos.length), [8, 5, 13]);
    assert.deepEqual(consignasDe(4, 3).map((c) => c.pasos.length), [15, 15, 30]);
    assert.deepEqual(nombresAcordes(consignasDe(3, 3)[2]), ['Mi', 'Mi', 'Fa', 'Fa#', 'La', 'Fa#', 'La', 'Fa#', 'Fa#', 'Fa', 'Mi', 'Si', 'Mi']);
});

test('5.1 y 5.2: 4 compases por velocidad, con palmas y con guitarra', () => {
    for (const n of [1, 2]) {
        const cs = consignasDe(5, n);
        assert.deepEqual(cs[0].etapas, [{ bpm: 60, compases: 4 }]);
        assert.deepEqual(cs[1].etapas, [60, 70, 80].map((bpm) => ({ bpm, compases: 4 })));
        assert.ok(cs.every((c) => c.con === (n === 1 ? undefined : 'guitarra')));
    }
});

test('5.3 y 5.4: independencia a 60 BPM y Oda a la alegría a 80 BPM', () => {
    const [sinTiempo, aTiempo] = consignasDe(5, 3);
    assert.equal(sinTiempo.tempo, undefined);
    assert.equal(aTiempo.pasos.length, 18);
    assert.equal(aTiempo.tempo.bpm, 60);

    const pr = clase(5, 4).practica;
    assert.equal(pr.pasos.length, 30);
    assert.equal(pr.tempo.bpm, 80);
    assert.deepEqual(pr.tempo.duraciones.slice(12, 15), [1.5, 0.5, 2]);
    assert.deepEqual(pr.tempo.duraciones.slice(27), [1.5, 0.5, 2]);
    assert.equal(sumar(pr.tempo.duraciones), 32);
});

test('curso 6: Mim, Mi, Lam y La con consigna 1 de 6/6/5/5 notas y consigna 2 de 3 acordes', () => {
    [6, 6, 5, 5].forEach((cantidad, i) => {
        const cs = consignasDe(6, i + 1);
        assert.equal(cs.length, 2);
        assert.equal(cs[0].pasos.length, cantidad);
        assert.equal(cs[1].pasos.length, 3);
    });
    assert.deepEqual(consignasDe(6, 5).map((c) => c.pasos.length), [5, 5, 5]);
    assert.deepEqual(nombresAcordes(clase(6, 6).practica), ['Mim', 'La', 'Mim', 'La', 'Mim']);
});

test('canciones a tiempo: una sola consigna, a la velocidad original', () => {
    const aTiempo = todasLasClases().map((l) => l.practica).filter((pr) => pr.tipo === 'cancion' && pr.fase === 'tocar');
    assert.deepEqual(aTiempo.map((pr) => [pr.cancionId, pr.bpm]), [
        ['sera', 128], ['horse-with-no-name', 125], ['el-fantasma', 139], ['when-i-was-your-man', 73],
        ['flaca', 109], ['cuando-no-estas', 104], ['flaca', 109],
    ]);
    for (const pr of aTiempo) assert.equal(pr.bpm, cancionDe(pr.cancionId).bpm, pr.cancionId);
});

test('toda canción usada en los cursos existe en el catálogo', () => {
    const usadas = todasLasClases().flatMap(partesDe).filter((pr) => pr.tipo === 'cancion').map((pr) => pr.cancionId);
    assert.ok(usadas.length > 0);
    for (const id of usadas) assert.ok(cancionDe(id), `falta la canción ${id}`);
});

test('Será: La y Mim, 8 compases, 128 BPM y un solo golpe por compás', () => {
    const sera = cancionDe('sera');
    assert.equal(sera.bpm, 128);
    assert.equal(sera.progresion.length, 8);
    assert.deepEqual(sera.progresion.map((c) => c.acordes), ['A', 'Em', 'A', 'Em', 'A', 'Em', 'A', 'Em']);
    assert.ok(sera.progresion.every((c) => c.rasgueo === 'D-------'));
});

test('ningún texto en pantalla dice "la app"', () => {
    for (const l of todasLasClases()) {
        const partes = partesDe(l);
        const textos = [l.texto_destacado, ...l.instrucciones, ...partes.map((c) => c.instruccion), ...partes.map((c) => c.nombre)].filter(Boolean);
        for (const t of textos) assert.ok(!/la app/i.test(t), `${l.nombre}: ${t}`);
    }
});

test('toda clase con x0.5 termina el recordatorio invitando a usarlo', () => {
    const conEscalon = todasLasClases().filter((l) => partesDe(l).some((pr) => pr.escalon || pr.tempo?.escalon));
    assert.deepEqual(
        conEscalon.map((l) => l.nombre.split(' · ')[0]),
        ['5.3', '5.4', '7.2', '8.5', '9.6', '10.6', '11.6', '11.8', '12.4']
    );
    for (const l of conEscalon) assert.ok(l.texto_destacado?.endsWith(X05), l.nombre);
});

test('ninguna clase tiene video cargado', () => {
    for (const l of todasLasClases()) assert.ok(!l.youtube_id && !l.video, `${l.nombre} no debería tener video cargado`);
});
