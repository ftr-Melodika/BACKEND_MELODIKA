import validadores from '../../../compartido/validacion/validadores.js';
import { rechazar, tieneNul, validarIdEnRuta } from '../../../compartido/validacion/comunes.js';
import { esOfensivo, mensajeOfensivo } from '../../../compartido/validacion/filtroOfensivo.js';
import { MAX_INTEGRANTES_GRUPO } from '../helpers/limitesGrupo.js';

const LIMITE_POR_DEFECTO = 50;
const LIMITE_MAXIMO = 100;
const MAX_MIEMBROS_INVITADOS = MAX_INTEGRANTES_GRUPO - 1; // el creador ocupa un lugar

const MIN_NOMBRE_GRUPO = 3;
const MAX_NOMBRE_GRUPO = 50;
const MAX_DESCRIPCION_GRUPO = 200;
const MAX_MENSAJE_GRUPO = 1000;
const MAX_TEXTO_BUSQUEDA = 100;
// Misma forma que la foto de perfil (data URI de un JPEG 256x256), con un tope de tamaño
const MAX_FOTO_GRUPO = 200_000;
const FORMATO_FOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const AJUSTES_GRUPO = ['soloAdminsEnvian', 'todosEditan', 'todosAgregan'];

const validarGrupoId = validarIdEnRuta('grupoId', "El formato del ID del grupo no es válido.");

const validarMiembroId = validarIdEnRuta('miembroId', "El formato del ID del miembro no es válido.");

// Devuelven { error } o { valor } ya limpio
const revisarNombre = (nombre) => {
    if (typeof nombre !== 'string' || tieneNul(nombre)) {
        return { error: "El nombre del grupo es obligatorio." };
    }
    const valor = nombre.trim();
    if (valor.length < MIN_NOMBRE_GRUPO || valor.length > MAX_NOMBRE_GRUPO) {
        return { error: `El nombre del grupo debe tener entre ${MIN_NOMBRE_GRUPO} y ${MAX_NOMBRE_GRUPO} caracteres.` };
    }
    if (esOfensivo(valor)) {
        return { error: mensajeOfensivo("El nombre del grupo") };
    }
    return { valor };
};

const revisarDescripcion = (descripcion) => {
    if (descripcion !== undefined && descripcion !== null && (typeof descripcion !== 'string' || tieneNul(descripcion))) {
        return { error: "La descripción no es válida." };
    }
    const valor = descripcion?.trim() || null;
    if (valor && valor.length > MAX_DESCRIPCION_GRUPO) {
        return { error: `La descripción puede tener hasta ${MAX_DESCRIPCION_GRUPO} caracteres.` };
    }
    if (esOfensivo(valor)) {
        return { error: mensajeOfensivo("La descripción") };
    }
    return { valor };
};

const validarDatosCrearGrupo = (req, res, next) => {
    const { nombre, descripcion, miembroIds } = req.body ?? {};

    const revisionNombre = revisarNombre(nombre);
    if (revisionNombre.error) {
        return rechazar(res, revisionNombre.error);
    }
    const revisionDescripcion = revisarDescripcion(descripcion);
    if (revisionDescripcion.error) {
        return rechazar(res, revisionDescripcion.error);
    }

    const errorMiembros = validarMiembroIds(miembroIds, req.params.id);
    if (errorMiembros) {
        return rechazar(res, errorMiembros);
    }

    req.body = {
        nombre: revisionNombre.valor,
        descripcion: revisionDescripcion.valor,
        miembroIds: (miembroIds ?? []).map(id => id.toLowerCase()),
    };
    next();
};

// null o "" quitan la foto
const revisarFoto = (fotoUrl) => {
    if (fotoUrl === null || fotoUrl === '') return { valor: null };
    if (typeof fotoUrl !== 'string' || fotoUrl.length > MAX_FOTO_GRUPO || !FORMATO_FOTO.test(fotoUrl)) {
        return { error: "La foto no es válida o es demasiado grande." };
    }
    return { valor: fotoUrl };
};

// Editar un grupo: nombre, descripción y/o foto. Lo que no viene queda como está.
const validarDatosEditarGrupo = (req, res, next) => {
    const { nombre, descripcion, fotoUrl } = req.body ?? {};
    if (nombre === undefined && descripcion === undefined && fotoUrl === undefined) {
        return rechazar(res, "Mandá el nombre, la descripción o la foto a cambiar.");
    }

    const cambios = {};
    for (const [campo, valor, revisar] of [['nombre', nombre, revisarNombre], ['descripcion', descripcion, revisarDescripcion], ['fotoUrl', fotoUrl, revisarFoto]]) {
        if (valor === undefined) continue;
        const revision = revisar(valor);
        if (revision.error) {
            return rechazar(res, revision.error);
        }
        cambios[campo] = revision.valor;
    }

    req.body = cambios;
    next();
};

// Permisos: al menos uno, todos verdadero o falso
const validarAjustesGrupo = (req, res, next) => {
    const enviados = AJUSTES_GRUPO.filter(campo => req.body?.[campo] !== undefined);
    if (enviados.length === 0) {
        return rechazar(res, "Mandá al menos un ajuste para cambiar.");
    }
    const invalido = enviados.find(campo => typeof req.body[campo] !== 'boolean');
    if (invalido) {
        return rechazar(res, `${invalido} debe ser verdadero o falso.`);
    }

    req.body = Object.fromEntries(enviados.map(campo => [campo, req.body[campo]]));
    next();
};

const validarDatosAgregarMiembros = (req, res, next) => {
    const { miembroIds } = req.body ?? {};
    if (!Array.isArray(miembroIds) || miembroIds.length === 0) {
        return rechazar(res, "Elegí al menos una persona para agregar.");
    }
    const propio = String(req.params.id).toLowerCase();
    if (miembroIds.some(id => String(id).toLowerCase() === propio)) {
        return rechazar(res, "Ya sos parte del grupo.");
    }
    const error = validarMiembroIds(miembroIds, req.params.id);
    if (error) {
        return rechazar(res, error);
    }

    req.body = { miembroIds: miembroIds.map(id => id.toLowerCase()) };
    next();
};

// Devuelve el texto del error, o null si la lista (opcional) es válida
const validarMiembroIds = (miembroIds, creadorId) => {
    if (miembroIds === undefined || miembroIds === null) return null;

    if (!Array.isArray(miembroIds)) {
        return "miembroIds debe ser una lista de IDs de perfil.";
    }
    if (miembroIds.length > MAX_MIEMBROS_INVITADOS) {
        return `Un grupo puede tener hasta ${MAX_INTEGRANTES_GRUPO} integrantes contándote a vos.`;
    }
    if (!miembroIds.every(id => typeof id === 'string' && validadores.esIdValido(id))) {
        return "Alguno de los integrantes elegidos no tiene un ID válido.";
    }
    const normalizados = miembroIds.map(id => id.toLowerCase());
    if (new Set(normalizados).size !== normalizados.length) {
        return "Hay integrantes repetidos en la lista.";
    }
    if (normalizados.includes(String(creadorId).toLowerCase())) {
        return "No hace falta agregarte: ya sos parte del grupo como creador.";
    }
    return null;
};

// Buscador de mis grupos: `q` es opcional; vacío = sin filtro
const validarBusquedaGrupos = (req, res, next) => {
    const { q } = req.query;

    if (q !== undefined && (typeof q !== 'string' || tieneNul(q) || q.length > MAX_TEXTO_BUSQUEDA)) {
        return rechazar(res, "El texto de búsqueda no es válido.");
    }

    res.locals.textoBusqueda = q?.trim() ?? '';
    next();
};

const validarConsultaMensajes = (req, res, next) => {
    const { limit, despues, antes } = req.query;

    if (limit !== undefined && (typeof limit !== 'string' || !/^[1-9]\d*$/.test(limit))) {
        return rechazar(res, "El límite debe ser un número mayor a cero.");
    }
    if (despues !== undefined && antes !== undefined) {
        return rechazar(res, "No se puede usar 'despues' y 'antes' a la vez.");
    }
    for (const cursor of [despues, antes]) {
        if (cursor !== undefined && (typeof cursor !== 'string' || !validadores.esIdValido(cursor))) {
            return rechazar(res, "El formato del ID del mensaje no es válido.");
        }
    }

    res.locals.paginacion = {
        limite: limit === undefined ? LIMITE_POR_DEFECTO : Math.min(Number(limit), LIMITE_MAXIMO),
        despues: despues ?? null,
        antes: antes ?? null,
    };
    next();
};

const validarDatosMensajeGrupo = (req, res, next) => {
    const { contenido } = req.body ?? {};

    if (typeof contenido !== 'string' || tieneNul(contenido)) {
        return rechazar(res, "El mensaje no es válido.");
    }
    const contenidoLimpio = contenido.trim();
    if (contenidoLimpio.length < 1 || contenidoLimpio.length > MAX_MENSAJE_GRUPO) {
        return rechazar(res, `El mensaje debe tener entre 1 y ${MAX_MENSAJE_GRUPO} caracteres.`);
    }
    if (esOfensivo(contenidoLimpio)) {
        return rechazar(res, mensajeOfensivo("Tu mensaje"));
    }

    req.body = { contenido: contenidoLimpio };
    next();
};

// rechazar y tieneNul viven en comunes.js; se re-exportan por compatibilidad
export {
    rechazar,
    tieneNul,
    validarGrupoId,
    validarMiembroId,
    validarDatosEditarGrupo,
    validarDatosAgregarMiembros,
    validarAjustesGrupo,
    validarDatosCrearGrupo,
    validarBusquedaGrupos,
    validarConsultaMensajes,
    validarDatosMensajeGrupo,
};
