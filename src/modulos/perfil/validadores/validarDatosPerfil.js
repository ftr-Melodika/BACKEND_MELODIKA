import validadores from '../../../compartido/validacion/validadores.js';
import { rechazar, tieneNul, validarIdEnRuta, mensajeNombreInvalido, MENSAJE_FECHA_INVALIDA, mensajeMenorDeEdad } from '../../../compartido/validacion/comunes.js';
import { esOfensivo, mensajeOfensivo } from '../../../compartido/validacion/filtroOfensivo.js';
import { CAMPOS_QUITABLES } from '../helpers/camposQuitables.js';

const MIN_MENSAJE = 10;
const MAX_MENSAJE = 2000;
const MAX_CATEGORIA = 50;
const MAX_NOMBRE_CONTACTO = 100;
const MAX_EMAIL = 254;
// Más permisiva que la del registro: es solo para responderle a quien escribe
const FORMATO_EMAIL_CONTACTO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const MENSAJE_FOTO_INVALIDA = 'La foto de perfil no es válida o es demasiado grande.';

// esZurdo es opcional; devuelve el texto del error o null
const revisarEsZurdo = (esZurdo) =>
    esZurdo !== undefined && typeof esZurdo !== 'boolean' ? 'esZurdo debe ser verdadero o falso.' : null;

// País, fecha y género son opcionales al crear y al editar; devuelve el texto del primer error o null
const revisarCamposOpcionalesPerfil = ({ pais, fecha_nacimiento, genero }) => {
    if (pais && !validadores.esPaisValido(pais)) return 'El formato del país no es válido.';
    if (fecha_nacimiento && !validadores.esFechaValida(fecha_nacimiento)) return MENSAJE_FECHA_INVALIDA;
    if (fecha_nacimiento && !validadores.cumpleEdadMinima(fecha_nacimiento)) return mensajeMenorDeEdad(validadores.EDAD_MINIMA);
    if (genero && !validadores.esGeneroValido(genero)) return 'Género no válido.';
    return null;
};

// `quitar` es opcional: la lista de datos que la persona pidió borrar
const revisarQuitar = (quitar) => {
    if (quitar === undefined) return null;
    const valido = Array.isArray(quitar) && quitar.every((campo) => CAMPOS_QUITABLES.includes(campo));
    return valido ? null : `quitar solo admite estos campos: ${CAMPOS_QUITABLES.join(', ')}.`;
};

// null y "" significan "sin foto nueva"
const traeFoto = (avatarUrl) => avatarUrl !== undefined && avatarUrl !== null && avatarUrl !== '';

const validarDatosCrearPerfil = (req, res, next) => {
    const { nombre, username, pais, avatarUrl, esZurdo } = req.body ?? {};

    const errorZurdo = revisarEsZurdo(esZurdo);
    if (errorZurdo) {
        return rechazar(res, errorZurdo);
    }

    if (!nombre) {
        return rechazar(res, 'El nombre es obligatorio.');
    }

    if (!username) {
        return rechazar(res, 'El username es obligatorio.');
    }
    
    // 2. Validar formato del Nombre usando tu helper existente
    if (!validadores.esNombreValido(nombre)) {
        return rechazar(res, mensajeNombreInvalido('nombre'));
    }

    // 3. Validar formato del Username
    if (!validadores.esUsernameValido(username)) {
        return rechazar(res, 'El username debe tener entre 3 y 20 caracteres. Solo letras, números o guiones bajos.');
    }

    if (esOfensivo(nombre)) {
        return rechazar(res, mensajeOfensivo('El nombre'));
    }
    if (esOfensivo(username)) {
        return rechazar(res, mensajeOfensivo('El username'));
    }

    // 4. Campos opcionales
    const errorOpcionales = revisarCamposOpcionalesPerfil(req.body);
    if (errorOpcionales) {
        return rechazar(res, errorOpcionales);
    }

    // Sin fecha no se puede controlar la edad mínima: al crear es obligatoria
    if (!req.body.fecha_nacimiento) {
        return rechazar(res, 'La fecha de nacimiento es obligatoria.');
    }

    if (traeFoto(avatarUrl) && !validadores.esFotoPerfilValida(avatarUrl)) {
        return rechazar(res, MENSAJE_FOTO_INVALIDA);
    }

    // 5. Limpieza de datos (Opcional pero muy recomendado)
    // Esto asegura que si el usuario mandó "  Facu  ", a tu Service llegue "Facu" limpio.
    req.body.nombre = nombre.trim();
    req.body.username = username.trim().toLowerCase(); // El username siempre en minúsculas
    if (pais) {
        req.body.pais = pais.trim();
    }

    next(); 
};

const validarDatosActualizarPerfil = (req, res, next) => {
    req.body ??= {}; // sin body, los campos opcionales quedan sin enviar
    const { nombre, pais, avatarUrl, esPublico, esZurdo } = req.body;

    const errorZurdo = revisarEsZurdo(esZurdo);
    if (errorZurdo) {
        return rechazar(res, errorZurdo);
    }

    if (esPublico !== undefined && typeof esPublico !== 'boolean') {
        return rechazar(res, 'esPublico debe ser verdadero o falso.');
    }

    // Solo validamos los campos que el usuario mande
    if (nombre && !validadores.esNombreValido(nombre)) {
        return rechazar(res, mensajeNombreInvalido('nombre'));
    }
    if (esOfensivo(nombre)) {
        return rechazar(res, mensajeOfensivo('El nombre'));
    }

    const errorOpcionales = revisarCamposOpcionalesPerfil(req.body) ?? revisarQuitar(req.body.quitar);
    if (errorOpcionales) {
        return rechazar(res, errorOpcionales);
    }

    // Acá solo el tipo: la app reenvía la foto que ya tiene guardada, y eso lo comprueba el service
    if (traeFoto(avatarUrl) && (typeof avatarUrl !== 'string' || tieneNul(avatarUrl))) {
        return rechazar(res, MENSAJE_FOTO_INVALIDA);
    }

    if (nombre) req.body.nombre = nombre.trim();
    if (pais) req.body.pais = pais.trim();

    next();
};

const TIPOS_MENSAJE = ['feedback', 'reporte_error', 'contacto'];

const validarDatosMensaje = (req, res, next) => {
    const { tipo, categoria, mensaje } = req.body ?? {};

    if (!TIPOS_MENSAJE.includes(tipo)) {
        return rechazar(res, 'Tipo de mensaje no válido.');
    }

    if (typeof mensaje !== 'string' || mensaje.trim().length < MIN_MENSAJE || mensaje.trim().length > MAX_MENSAJE) {
        return rechazar(res, `El mensaje debe tener entre ${MIN_MENSAJE} y ${MAX_MENSAJE} caracteres.`);
    }

    if (categoria !== undefined && (typeof categoria !== 'string' || categoria.length > MAX_CATEGORIA)) {
        return rechazar(res, 'La categoría no es válida.');
    }

    const { nombre, email } = req.body ?? {};

    if (nombre !== undefined && (typeof nombre !== 'string' || nombre.trim().length === 0 || nombre.length > MAX_NOMBRE_CONTACTO)) {
        return rechazar(res, 'El nombre no es válido.');
    }

    if (email !== undefined && (typeof email !== 'string' || email.length > MAX_EMAIL || !FORMATO_EMAIL_CONTACTO.test(email.trim()))) {
        return rechazar(res, 'El email no es válido.');
    }

    if (nombre !== undefined) req.body.nombre = nombre.trim();
    if (email !== undefined) req.body.email = email.trim();
    req.body.mensaje = mensaje.trim();
    next();
};

const validarIdPerfil = validarIdEnRuta('id', "El formato del ID no es válido.");
// El otro perfil de la ruta (amistades, denuncias y bloqueos)
const validarOtroIdPerfil = validarIdEnRuta('otroId', "El formato del ID no es válido.");

export {
    validarDatosCrearPerfil,
    validarDatosActualizarPerfil,
    validarIdPerfil,
    validarOtroIdPerfil,
    validarDatosMensaje,
};
