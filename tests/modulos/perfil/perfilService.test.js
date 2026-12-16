import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// Repositorios y mail falsos: ninguno toca la base ni la red.
const perfiles = {};
const cuentas = {};
const mail = { enviados: [] };
const reset = () => {
    Object.assign(perfiles, {
        obtenerPorId: async () => null,
        // Por defecto las dos consultas ven el mismo perfil
        obtenerParaAcceso: (...a) => perfiles.obtenerPorId(...a),
        obtenerRacha: async () => 0,
        obtenerPorCuentaId: async () => [],
        crearSiHayLugar: async (cuentaId, datos) => ({ perfil: { id: 1, cuentaId, ...datos } }),
        obtenerActivoPorUsername: async () => null,
        eliminarPerfil: async () => true,
        actualizarPerfil: async (id, cuentaId, datos) => ({ id, ...datos }),
        actualizarRachaDiaria: async () => null,
    });
    Object.assign(cuentas, { encontrarPorAuthId: async () => null });
    mail.enviados = [];
};
reset();

class PerfilRepositoryFalso {
    obtenerPorId(...a) { return perfiles.obtenerPorId(...a); }
    obtenerParaAcceso(...a) { return perfiles.obtenerParaAcceso(...a); }
    obtenerRacha(...a) { return perfiles.obtenerRacha(...a); }
    obtenerPorCuentaId(...a) { return perfiles.obtenerPorCuentaId(...a); }
    crearSiHayLugar(...a) { return perfiles.crearSiHayLugar(...a); }
    obtenerActivoPorUsername(...a) { return perfiles.obtenerActivoPorUsername(...a); }
    eliminarPerfil(...a) { return perfiles.eliminarPerfil(...a); }
    actualizarPerfil(...a) { return perfiles.actualizarPerfil(...a); }
    actualizarRachaDiaria(...a) { return perfiles.actualizarRachaDiaria(...a); }
}
class CuentaRepositoryFalso {
    encontrarPorAuthId(...a) { return cuentas.encontrarPorAuthId(...a); }
}
const url = (p) => new URL(p, import.meta.url).href;
mock.module(url('../../../src/modulos/perfil/repositories/perfilRepository.js'), {
    defaultExport: PerfilRepositoryFalso,
    namedExports: { DIAS_MAXIMOS_SIN_PRACTICAR: 1 },
});
mock.module(url('../../../src/modulos/cuenta/repositories/cuentaRepository.js'), { defaultExport: CuentaRepositoryFalso });
mock.module(url('../../../src/compartido/enviarMail.js'), {
    namedExports: {
        enviarMail: async (datos) => {
            if (mail.fallar) throw new Error('SMTP caído');
            mail.enviados.push(datos);
        },
    },
});

// Storage falso: "sube" devolviendo una URL y anota lo que se borra
const fotos = { subidas: [], borradas: [], fallar: false };
mock.module(url('../../../src/compartido/fotosStorage.js'), {
    namedExports: {
        CARPETA_PERFILES: 'perfiles',
        esFotoEnBase64: (v) => typeof v === 'string' && v.startsWith('data:'),
        subirFoto: async (carpeta, dataUri) => {
            if (fotos.fallar) throw Object.assign(new Error('No se pudo guardar la foto'), { status: 503 });
            const urlFoto = `https://x.supabase.co/storage/v1/object/public/fotos/${carpeta}/${fotos.subidas.length + 1}.jpg`;
            fotos.subidas.push({ carpeta, dataUri, url: urlFoto });
            return urlFoto;
        },
        borrarFoto: async (u) => { if (u) fotos.borradas.push(u); },
        deshacerFotoSiFalla: async (subida, guardar) => {
            try { return await guardar(); } catch (e) { if (subida) fotos.borradas.push(subida); throw e; }
        },
    },
});
beforeEach(() => { fotos.subidas = []; fotos.borradas = []; fotos.fallar = false; });

const servicio = (await import('../../../src/modulos/perfil/services/perfilService.js')).default;

let contador = 0;
const nuevoAuthId = () => `auth-${++contador}`; // la caché de cuentas es del módulo: un authId distinto por prueba
const CUENTA = { id: 10 };
const conCuenta = (authId = nuevoAuthId()) => {
    cuentas.encontrarPorAuthId = async () => CUENTA;
    return authId;
};

beforeEach(() => {
    reset();
    mock.method(console, 'warn', () => {});
});

// ---------- validarAccesoPerfil ----------
test('validarAccesoPerfil devuelve cuenta y perfil cuando el perfil es del usuario', async () => {
    const authId = conCuenta();
    const perfil = { id: 5, cuentaId: 10, activo: true };
    perfiles.obtenerPorId = async () => perfil;
    const r = await servicio.validarAccesoPerfil(authId, 5);
    assert.deepEqual(r, { cuenta: CUENTA, perfilExistente: perfil });
});

test('validarAccesoPerfil falla con "Cuenta no encontrada" si no hay cuenta local', async () => {
    await assert.rejects(() => servicio.validarAccesoPerfil(nuevoAuthId(), 5), { message: 'Cuenta no encontrada' });
});

test('validarAccesoPerfil falla con "El perfil no existe"', async () => {
    const authId = conCuenta();
    await assert.rejects(() => servicio.validarAccesoPerfil(authId, 5), { message: 'El perfil no existe' });
});

test('validarAccesoPerfil niega el acceso a un perfil de otra cuenta', async () => {
    const authId = conCuenta();
    perfiles.obtenerPorId = async () => ({ id: 5, cuentaId: 99, activo: true });
    await assert.rejects(() => servicio.validarAccesoPerfil(authId, 5), { message: 'Acceso denegado al perfil' });
});

test('validarAccesoPerfil rechaza un perfil eliminado (activo === false)', async () => {
    const authId = conCuenta();
    perfiles.obtenerPorId = async () => ({ id: 5, cuentaId: 10, activo: false });
    await assert.rejects(() => servicio.validarAccesoPerfil(authId, 5), { message: 'El perfil se encuentra eliminado' });
});

test('validarAccesoPerfil acepta un perfil sin campo activo definido', async () => {
    const authId = conCuenta();
    perfiles.obtenerPorId = async () => ({ id: 5, cuentaId: 10 });
    const r = await servicio.validarAccesoPerfil(authId, 5);
    assert.equal(r.perfilExistente.id, 5);
});

test('validarAccesoPerfil usa la consulta liviana y obtenerPerfil la completa (con la racha vigente)', async () => {
    const authId = conCuenta();
    perfiles.obtenerParaAcceso = async () => ({ id: 5, cuentaId: 10, racha: 9 });
    perfiles.obtenerPorId = async () => ({ id: 5, cuentaId: 10, racha: 0 });
    assert.equal((await servicio.validarAccesoPerfil(authId, 5)).perfilExistente.racha, 9);
    assert.equal((await servicio.obtenerPerfil(authId, 5)).racha, 0);
});

test('obtenerRacha devuelve el número del repositorio', async () => {
    perfiles.obtenerRacha = async (id) => (id === 5 ? 4 : 0);
    assert.equal(await servicio.obtenerRacha(5), 4);
});

test('olvidarCuenta hace que la cuenta se vuelva a consultar', async () => {
    let consultas = 0;
    cuentas.encontrarPorAuthId = async () => { consultas++; return CUENTA; };
    const authId = nuevoAuthId();
    await servicio._obtenerCuentaValidada(authId);
    servicio.olvidarCuenta(authId);
    await servicio._obtenerCuentaValidada(authId);
    assert.equal(consultas, 2);
});

// ---------- caché ----------
test('la cuenta encontrada se recuerda: la segunda vez no se consulta otra vez', async () => {
    let consultas = 0;
    cuentas.encontrarPorAuthId = async () => { consultas++; return CUENTA; };
    const authId = nuevoAuthId();
    await servicio._obtenerCuentaValidada(authId);
    await servicio._obtenerCuentaValidada(authId);
    assert.equal(consultas, 1);
});

test('una cuenta inexistente NO se recuerda: al aparecer después se encuentra', async () => {
    const authId = nuevoAuthId();
    await assert.rejects(() => servicio._obtenerCuentaValidada(authId), { message: 'Cuenta no encontrada' });
    cuentas.encontrarPorAuthId = async () => CUENTA;
    assert.deepEqual(await servicio._obtenerCuentaValidada(authId), CUENTA);
});

// ---------- obtenerPerfil / obtenerPerfiles ----------
test('obtenerPerfil devuelve el perfil validado', async () => {
    const authId = conCuenta();
    perfiles.obtenerPorId = async () => ({ id: 5, cuentaId: 10 });
    assert.deepEqual(await servicio.obtenerPerfil(authId, 5), { id: 5, cuentaId: 10 });
});

test('obtenerPerfiles devuelve la lista de la cuenta', async () => {
    const authId = conCuenta();
    let cuentaIdUsado;
    perfiles.obtenerPorCuentaId = async (id) => { cuentaIdUsado = id; return [{ id: 1 }]; };
    assert.deepEqual(await servicio.obtenerPerfiles(authId), [{ id: 1 }]);
    assert.equal(cuentaIdUsado, 10);
});

test('obtenerPerfiles devuelve null si la cuenta no tiene perfiles', async () => {
    const authId = conCuenta();
    assert.equal(await servicio.obtenerPerfiles(authId), null);
});

// ---------- crearPerfil ----------
test('crearPerfil crea el perfil con el id de la cuenta y el máximo de 4', async () => {
    const authId = conCuenta();
    let args;
    perfiles.crearSiHayLugar = async (...a) => { args = a; return { perfil: { id: 2 } }; };
    const datos = { nombre: 'Beto' };
    assert.deepEqual(await servicio.crearPerfil(authId, datos), { id: 2 });
    assert.deepEqual(args, [10, datos, 4]);
});

test('crearPerfil rechaza si el repositorio informa límite alcanzado', async () => {
    const authId = conCuenta();
    perfiles.crearSiHayLugar = async () => ({ limiteAlcanzado: true });
    await assert.rejects(() => servicio.crearPerfil(authId, { nombre: 'Nuevo' }), { message: 'Límite de perfiles alcanzado' });
});

test('crearPerfil rechaza si el repositorio informa nombre duplicado', async () => {
    const authId = conCuenta();
    perfiles.crearSiHayLugar = async () => ({ nombreDuplicado: true });
    await assert.rejects(() => servicio.crearPerfil(authId, { nombre: 'ANA' }), { message: 'Ya tienes un perfil con este nombre' });
});

// ---------- fotos en Storage ----------
const FOTO_NUEVA = 'data:image/jpeg;base64,AAAA';

test('crearPerfil sube la foto en base64 y guarda su URL', async () => {
    const authId = conCuenta();
    let guardado;
    perfiles.crearSiHayLugar = async (cuentaId, datos) => { guardado = datos; return { perfil: { id: 2 } }; };
    await servicio.crearPerfil(authId, { nombre: 'Ana', avatarUrl: FOTO_NUEVA });
    assert.deepEqual(fotos.subidas.map(s => [s.carpeta, s.dataUri]), [['perfiles', FOTO_NUEVA]]);
    assert.equal(guardado.avatarUrl, fotos.subidas[0].url);
});

test('crearPerfil borra la foto subida si el perfil no se crea (límite, nombre repetido o error)', async () => {
    const authId = conCuenta();
    for (const respuesta of [{ limiteAlcanzado: true }, { nombreDuplicado: true }, new Error('BD caída')]) {
        perfiles.crearSiHayLugar = async () => { if (respuesta instanceof Error) throw respuesta; return respuesta; };
        await assert.rejects(() => servicio.crearPerfil(authId, { nombre: 'Ana', avatarUrl: FOTO_NUEVA }));
    }
    assert.deepEqual(fotos.borradas, fotos.subidas.map(s => s.url));
    assert.equal(fotos.borradas.length, 3);
});

test('actualizarPerfil sube solo una foto nueva: no la guardada, ni una URL, ni si se pide quitarla', async () => {
    const authId = conFotoGuardada('data:image/jpeg;base64,VIEJA');
    const guardados = [];
    perfiles.actualizarPerfil = async (id, cuentaId, datos) => { guardados.push(datos.avatarUrl); return { id }; };

    await servicio.actualizarPerfil(authId, 5, { avatarUrl: FOTO_NUEVA });
    await servicio.actualizarPerfil(authId, 5, { avatarUrl: 'data:image/jpeg;base64,VIEJA' });
    await servicio.actualizarPerfil(authId, 5, { avatarUrl: FOTO_NUEVA, quitar: ['avatarUrl'] });
    await servicio.actualizarPerfil(authId, 5, { pais: 'AR' });

    assert.equal(fotos.subidas.length, 1);
    assert.deepEqual(guardados, [fotos.subidas[0].url, 'data:image/jpeg;base64,VIEJA', FOTO_NUEVA, undefined]);
});

test('actualizarPerfil: si falla el guardado borra la foto subida; si falla la subida no guarda nada', async () => {
    const authId = conFotoGuardada(null);
    perfiles.actualizarPerfil = async () => { throw new Error('BD caída'); };
    await assert.rejects(() => servicio.actualizarPerfil(authId, 5, { avatarUrl: FOTO_NUEVA }), { message: 'BD caída' });
    assert.deepEqual(fotos.borradas, [fotos.subidas[0].url]);

    let guardado = false;
    perfiles.actualizarPerfil = async () => { guardado = true; };
    fotos.fallar = true;
    await assert.rejects(() => servicio.actualizarPerfil(authId, 5, { avatarUrl: FOTO_NUEVA }),
        { status: 503, message: 'No se pudo guardar la foto' });
    assert.equal(guardado, false);
});

test('actualizarPerfil borra la foto anterior solo si cambió o se quitó', async () => {
    const VIEJA = 'https://x.supabase.co/storage/v1/object/public/fotos/perfiles/vieja.jpg';
    const authId = conFotoGuardada(VIEJA);
    perfiles.actualizarPerfil = async (id, cuentaId, datos) =>
        ({ id, avatarUrl: datos.quitar?.includes('avatarUrl') ? null : (datos.avatarUrl || VIEJA) });

    await servicio.actualizarPerfil(authId, 5, { pais: 'AR' });
    await servicio.actualizarPerfil(authId, 5, { avatarUrl: VIEJA });
    assert.deepEqual(fotos.borradas, [], 'sin cambios de foto no se borra nada');

    await servicio.actualizarPerfil(authId, 5, { avatarUrl: FOTO_NUEVA });
    await servicio.actualizarPerfil(authId, 5, { quitar: ['avatarUrl'] });
    assert.deepEqual(fotos.borradas, [VIEJA, VIEJA]);
});

test('eliminarPerfil borra su foto solo si el perfil se eliminó', async () => {
    const FOTO = 'https://x.supabase.co/storage/v1/object/public/fotos/perfiles/a.jpg';
    const authId = conFotoGuardada(FOTO);
    perfiles.eliminarPerfil = async () => false;
    await assert.rejects(() => servicio.eliminarPerfil(authId, 5));
    assert.deepEqual(fotos.borradas, []);
    perfiles.eliminarPerfil = async () => true;
    await servicio.eliminarPerfil(authId, 5);
    assert.deepEqual(fotos.borradas, [FOTO]);
});

// ---------- consultas internas ----------
test('buscarActivoPorUsername y obtenerPorId delegan en el repositorio', async () => {
    perfiles.obtenerActivoPorUsername = async (u) => ({ username: u });
    perfiles.obtenerPorId = async (id) => ({ id });
    assert.deepEqual(await servicio.buscarActivoPorUsername('ana'), { username: 'ana' });
    assert.deepEqual(await servicio.obtenerPorId(7), { id: 7 });
});

// ---------- eliminar / actualizar ----------
test('eliminarPerfil devuelve exito y usa perfilId y cuentaId', async () => {
    const authId = conCuenta();
    perfiles.obtenerPorId = async () => ({ id: 5, cuentaId: 10 });
    let args;
    perfiles.eliminarPerfil = async (...a) => { args = a; return true; };
    assert.deepEqual(await servicio.eliminarPerfil(authId, 5), { exito: true });
    assert.deepEqual(args, [5, 10]);
});

test('eliminarPerfil falla si el repositorio no eliminó nada', async () => {
    const authId = conCuenta();
    perfiles.obtenerPorId = async () => ({ id: 5, cuentaId: 10 });
    perfiles.eliminarPerfil = async () => false;
    await assert.rejects(() => servicio.eliminarPerfil(authId, 5), { message: 'No se pudo completar la operación con los perfiles.' });
});

test('eliminarPerfil de un perfil ajeno es denegado y no elimina', async () => {
    const authId = conCuenta();
    perfiles.obtenerPorId = async () => ({ id: 5, cuentaId: 77 });
    let llamado = false;
    perfiles.eliminarPerfil = async () => { llamado = true; return true; };
    await assert.rejects(() => servicio.eliminarPerfil(authId, 5), { message: 'Acceso denegado al perfil' });
    assert.equal(llamado, false);
});

test('actualizarPerfil delega con perfilId, cuentaId y datos', async () => {
    const authId = conCuenta();
    perfiles.obtenerPorId = async () => ({ id: 5, cuentaId: 10 });
    let args;
    perfiles.actualizarPerfil = async (...a) => { args = a; return { ok: 1 }; };
    assert.deepEqual(await servicio.actualizarPerfil(authId, 5, { nombre: 'Z' }), { ok: 1 });
    assert.deepEqual(args, [5, 10, { nombre: 'Z' }]);
});

// ---------- foto de perfil al editar ----------
const FOTO_OK = 'data:image/jpeg;base64,AAAA';
const conFotoGuardada = (avatarUrl) => {
    perfiles.obtenerPorId = async () => ({ id: 5, cuentaId: 10, avatarUrl });
    return conCuenta();
};

test('actualizarPerfil acepta foto nueva JPEG/PNG, quitarla o reenviar la guardada', async () => {
    const authId = conFotoGuardada('https://vieja.test/a.png');
    for (const avatarUrl of [undefined, null, '', FOTO_OK, 'data:image/png;base64,BBBB', 'https://vieja.test/a.png']) {
        await servicio.actualizarPerfil(authId, 5, { avatarUrl });
    }
});

test('actualizarPerfil rechaza con 400 una foto distinta que no sea válida, sin guardar', async () => {
    const authId = conFotoGuardada('https://vieja.test/a.png');
    let guardado = false;
    perfiles.actualizarPerfil = async () => { guardado = true; };
    const malas = ['https://otra.test/a.png', 'javascript:alert(1)', 'data:image/gif;base64,AAAA',
        `data:image/jpeg;base64,${'A'.repeat(200_000)}`];
    for (const avatarUrl of malas) {
        await assert.rejects(() => servicio.actualizarPerfil(authId, 5, { avatarUrl }),
            { status: 400, message: 'La foto de perfil no es válida' });
    }
    assert.equal(guardado, false);
});

// ---------- nombre ofensivo al editar ----------
const conNombreGuardado = (nombre) => {
    perfiles.obtenerPorId = async () => ({ id: 5, cuentaId: 10, nombre });
    return conCuenta();
};

test('actualizarPerfil guarda aunque el nombre guardado sea ofensivo, si no cambia o no viene', async () => {
    const authId = conNombreGuardado('Puta');
    let guardados = 0;
    perfiles.actualizarPerfil = async () => { guardados++; return { ok: 1 }; };
    await servicio.actualizarPerfil(authId, 5, { nombre: 'Puta', pais: 'AR' });
    await servicio.actualizarPerfil(authId, 5, { pais: 'AR' });
    assert.equal(guardados, 2);
});

test('actualizarPerfil rechaza con 400 un nombre nuevo ofensivo, sin guardar', async () => {
    const authId = conNombreGuardado('Ana');
    let guardado = false;
    perfiles.actualizarPerfil = async () => { guardado = true; };
    await assert.rejects(() => servicio.actualizarPerfil(authId, 5, { nombre: 'Puta' }),
        { status: 400, message: 'Nombre de perfil ofensivo' });
    assert.equal(guardado, false);
    await servicio.actualizarPerfil(authId, 5, { nombre: 'Ana María' });
    assert.equal(guardado, true);
});

// ---------- límite de mensajes ----------
// Una cuenta distinta por prueba: el cupo es por cuenta y vive en el módulo
let siguienteCuenta = 100;
const cuentaNueva = () => {
    const id = ++siguienteCuenta;
    const authId = nuevoAuthId();
    cuentas.encontrarPorAuthId = async () => ({ id });
    perfiles.obtenerPorId = async (perfilId) => ({ id: perfilId, cuentaId: id, nombre: 'Ana' });
    return authId;
};
const enviar = (authId, perfilId = 5) => servicio.registrarMensaje(authId, perfilId, 'contacto', { mensaje: 'Hola' });

test('registrarMensaje: 5 por hora por cuenta, sin multiplicarse por perfil; pasada la hora vuelve', async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: 0 });
    const authId = cuentaNueva();
    for (let i = 0; i < 5; i++) await enviar(authId, i % 2);
    await assert.rejects(() => enviar(authId, 3), { status: 429, message: 'Límite de mensajes alcanzado' });
    assert.equal(mail.enviados.length, 5);
    t.mock.timers.setTime(60 * 60 * 1000);
    await enviar(authId);
    assert.equal(mail.enviados.length, 6);
});

test('registrarMensaje: un envío que falla no gasta cupo', async () => {
    const authId = cuentaNueva();
    mail.fallar = true;
    for (let i = 0; i < 7; i++) await assert.rejects(() => enviar(authId), { message: 'SMTP caído' });
    mail.fallar = false;
    for (let i = 0; i < 5; i++) await enviar(authId);
    await assert.rejects(() => enviar(authId), { status: 429 });
});

// ---------- chequearRacha ----------
const prepararRacha = (resultado) => {
    perfiles.obtenerPorId = async () => ({ id: 5, cuentaId: 10 });
    perfiles.actualizarRachaDiaria = async () => resultado;
    return conCuenta();
};

test('chequearRacha: ya sumada hoy (0 días) no anima', async () => {
    const authId = prepararRacha({ racha: 3, dias_pasados: 0 });
    const r = await servicio.chequearRacha(authId, 5);
    assert.equal(r.exito, true);
    assert.equal(r.mostrarAnimacion, false);
    assert.equal(r.rachaAnterior, 3);
    assert.equal(r.rachaActual, 3);
    assert.match(r.mensaje, /Ya habías sumado tu racha de hoy/);
});

test('chequearRacha: dentro del máximo de días sube la racha con animación', async () => {
    const authId = prepararRacha({ racha: 4, dias_pasados: 1 });
    const r = await servicio.chequearRacha(authId, 5);
    assert.equal(r.mostrarAnimacion, true);
    assert.equal(r.rachaAnterior, 3);
    assert.equal(r.rachaActual, 4);
    assert.match(r.mensaje, /Tu racha subió a 4/);
});

test('chequearRacha: pasado el máximo de días arranca una racha nueva', async () => {
    const authId = prepararRacha({ racha: 1, dias_pasados: 5 });
    const r = await servicio.chequearRacha(authId, 5);
    assert.equal(r.mostrarAnimacion, true);
    assert.equal(r.rachaAnterior, 0);
    assert.equal(r.rachaActual, 1);
    assert.match(r.mensaje, /Empezamos una nueva racha/);
});

test('chequearRacha falla si el repositorio no devuelve resultado', async () => {
    const authId = prepararRacha(null);
    await assert.rejects(() => servicio.chequearRacha(authId, 5), { message: 'Perfil no encontrado para racha' });
});

// ---------- registrarMensaje ----------
test('registrarMensaje arma y envía el mail completo', async () => {
    const authId = conCuenta();
    perfiles.obtenerPorId = async () => ({ id: 5, cuentaId: 10, nombre: 'Ana', username: 'ana_1' });
    const r = await servicio.registrarMensaje(authId, 5, 'feedback', {
        categoria: 'UI', mensaje: 'Hola', nombre: 'Anita', email: 'a@a.com',
    });
    assert.deepEqual(r, { enviado: true });
    assert.equal(mail.enviados.length, 1);
    const m = mail.enviados[0];
    assert.equal(m.asunto, '[Melodika] Feedback - UI');
    assert.equal(m.replyTo, 'a@a.com');
    assert.equal(m.texto, [
        'Tipo: Feedback', 'Categoría: UI', 'Nombre: Anita', 'Email: a@a.com', 'Perfil: ana_1 (id 5)', '', 'Hola',
    ].join('\n'));
});

test('registrarMensaje sin opcionales omite categoría y email, y usa el nombre del perfil', async () => {
    const authId = conCuenta();
    perfiles.obtenerPorId = async () => ({ id: 5, cuentaId: 10, nombre: 'Ana', username: 'ana_1' });
    await servicio.registrarMensaje(authId, 5, 'reporte_error', { mensaje: 'Falla' });
    const m = mail.enviados[0];
    assert.equal(m.asunto, '[Melodika] Reporte de error');
    assert.equal(m.texto, ['Tipo: Reporte de error', 'Nombre: Ana', 'Perfil: ana_1 (id 5)', '', 'Falla'].join('\n'));
    assert.equal(m.replyTo, undefined);
});

test('registrarMensaje no envía nada si el perfil no es del usuario', async () => {
    const authId = conCuenta();
    perfiles.obtenerPorId = async () => ({ id: 5, cuentaId: 77 });
    await assert.rejects(() => servicio.registrarMensaje(authId, 5, 'contacto', { mensaje: 'x' }), { message: 'Acceso denegado al perfil' });
    assert.equal(mail.enviados.length, 0);
});
