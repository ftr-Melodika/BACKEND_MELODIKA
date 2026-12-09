// Revisa si el formato del email es correcto
const esEmailValido = (email) => {
    if (typeof email !== 'string') return false;
    const regex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]{2,}\.[a-zA-Z]{2,}$/;
    return regex.test(email);
};

// Revisa la longitud mínima (6 caracteres)
const esPasswordLargo = (password) => {
    return typeof password === 'string' && password.length >= 6;
};

// Revisa si tiene al menos una mayúscula
const tieneMayuscula = (password) => {
    if (typeof password !== 'string') return false;
    // La expresión /[A-Z]/ busca cualquier letra mayúscula en el texto
    const regex = /[A-Z]/;
    return regex.test(password);
};

// Revisa si tiene al menos un signo/símbolo especial
const tieneSigno = (password) => {
    if (typeof password !== 'string') return false;
    // La expresión /[^a-zA-Z0-9]/ busca cualquier cosa que NO (^) sea una letra o un número
    const regex = /[^a-zA-Z0-9]/;
    return regex.test(password);
};

// Devuelve el mensaje de error de la primera regla de contraseña que no se cumple, o null si es válida
const mensajeErrorPassword = (password) => {
    if (!esPasswordLargo(password)) return 'La contraseña debe tener al menos 6 caracteres.';
    if (!tieneMayuscula(password)) return 'La contraseña debe incluir al menos una letra mayúscula.';
    if (!tieneSigno(password)) return 'La contraseña debe incluir al menos un caracter especial ';
    return null;
};

const tieneEmail = (email) =>{
    return typeof email === 'string' && email.trim() !== '';
}

const tienePassword = (password) =>{
    return typeof password === 'string' && password.trim() !== '';
}

// Al menos 3 letras latinas (con sus tildes y marcas) o espacios. Solo latinas: el filtro de palabras
// ofensivas no reconoce letras de otros alfabetos que se ven iguales.
const esNombreValido = (texto) => {
    if (typeof texto !== 'string') return false;
    const regex = /^(?:(?=\p{L})\p{Script=Latin}\p{M}*|\s){3,}$/u;
    return regex.test(texto.trim());
};

const esTelefonoValido = (telefono) => {
    // ^\+? -> Permite que empiece con un "+" de forma opcional.
    // \d{10,15} -> Exige que haya entre 10 y 15 números (sin letras ni guiones).
    // $ -> Asegura que no haya nada más después de los números.
    const regex = /^\+?\d{10,15}$/;
    const telLimpio = String(telefono).trim();
    return regex.test(telLimpio);
};

function obtenerCodigoDb(error) {
    return error.code || error.cause?.code;
}

// Revisa que el username tenga entre 3 y 20 caracteres, sin espacios, solo alfanumérico y guion bajo
const esUsernameValido = (username) => {
    if (typeof username !== 'string') return false;
    const regex = /^[a-zA-Z0-9_]{3,20}$/;
    return regex.test(username.trim());
};

// Revisa que el país tenga al menos 2 letras, permitiendo espacios
const esPaisValido = (pais) => {
    if (typeof pais !== 'string') return false;
    const regex = /^[a-zA-ZáéíóúÁÉÍÓÚñÑ\s]{2,50}$/;
    return regex.test(pais.trim());
};

const FECHA_NACIMIENTO_MINIMA = '1900-01-01';

// Fecha de nacimiento AAAA-MM-DD: que exista en el calendario, desde 1900 y no futura
const esFechaValida = (fecha) => {
    if (typeof fecha !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;
    const dia = new Date(`${fecha}T00:00:00Z`);
    // "2024-02-30" se corre a marzo: si al volver a texto cambia, ese día no existe
    if (Number.isNaN(dia.getTime()) || dia.toISOString().slice(0, 10) !== fecha) return false;
    return fecha >= FECHA_NACIMIENTO_MINIMA && fecha <= new Date().toISOString().slice(0, 10);
}

// Edad mínima para tener un perfil en Melodika (registro de menores bloqueado)
const EDAD_MINIMA = 13;

// Fecha de nacimiento AAAA-MM-DD ya validada: ¿la persona cumplió EDAD_MINIMA años hasta `hoy`?
// Se compara como texto con la fecha de hace EDAD_MINIMA años (quien nació un 29/2 cumple el 1/3)
const cumpleEdadMinima = (fecha, hoy = new Date()) => {
    const limite = `${hoy.getUTCFullYear() - EDAD_MINIMA}${hoy.toISOString().slice(4, 10)}`;
    return fecha <= limite;
}

// Foto de perfil nueva: data URI de un JPEG o PNG (la app la achica a 256x256), con tope de tamaño
const MAX_FOTO_PERFIL = 200_000;
const FORMATO_FOTO_PERFIL = /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/;

const esFotoPerfilValida = (foto) => {
    return typeof foto === 'string' && foto.length <= MAX_FOTO_PERFIL && FORMATO_FOTO_PERFIL.test(foto);
}

// Validar que el género esté en nuestra lista permitida
const esGeneroValido = (genero) => {
    const generosPermitidos = ['Masculino', 'Femenino', 'No binario', 'Otros/Prefiero no decir'];
    return generosPermitidos.includes(genero);
}   

const esIdValido = (id) => {
    if (typeof id !== 'string') return false;
    // Expresión regular que verifica el formato de UUID
    const regex = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
    return regex.test(id);
}

// Exportamos todas las herramientas para que el middleware las pueda usar
export default { 
    esEmailValido, 
    mensajeErrorPassword,
    tieneEmail,
    tienePassword,
    esNombreValido,
    esTelefonoValido,
    obtenerCodigoDb,
    esUsernameValido,
    esPaisValido,
    esFechaValida,
    cumpleEdadMinima,
    EDAD_MINIMA,
    esGeneroValido,
    esIdValido,
    esFotoPerfilValida
};