import status from "http-status-codes";
import { Router } from "express";
import grupoService from "../services/grupoService.js";
import grupoAdminService from "../services/grupoAdminService.js";
import verificarToken from "../../../compartido/middlewares/authMiddleware.js";
import { catchAsync } from "../../../compartido/catchAsync.js";
import { validarIdPerfil } from "../../perfil/validadores/validarDatosPerfil.js";
import {
    validarGrupoId,
    validarMiembroId,
    validarDatosEditarGrupo,
    validarDatosAgregarMiembros,
    validarAjustesGrupo,
    validarDatosCrearGrupo,
    validarBusquedaGrupos,
    validarConsultaMensajes,
    validarDatosMensajeGrupo,
} from "../validadores/validarDatosGrupo.js";

const router = Router();

// /mios va antes que /:grupoId para que no se tome como un ID
router.get("/:id/grupos/mios", verificarToken, validarIdPerfil, validarBusquedaGrupos, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Grupos']
       #swagger.summary = 'Listar mis grupos, primero los de actividad más reciente (q filtra por nombre del grupo o de un integrante)'
       #swagger.parameters['q'] = { in: 'query', description: 'Texto a buscar', schema: { type: 'string' } } */

    const datos = await grupoService.listarMisGrupos(req.user.id, req.params.id, res.locals.textoBusqueda);

    return res.status(status.OK).json({
        success: true,
        message: "Grupos obtenidos correctamente.",
        data: datos
    });
}));

router.post("/:id/grupos", verificarToken, validarIdPerfil, validarDatosCrearGrupo, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Grupos']
       #swagger.summary = 'Crear un grupo (opcional: miembroIds con amigos a sumar, hasta 49)'
       #swagger.requestBody = {
           required: true,
           content: { "application/json": { schema: { $ref: "#/components/schemas/CrearGrupo" } } }
       } */

    const { nombre, descripcion, miembroIds } = req.body;
    const datos = await grupoService.crearGrupo(req.user.id, req.params.id, nombre, descripcion, miembroIds);

    return res.status(status.CREATED).json({
        success: true,
        message: "Grupo creado.",
        data: datos
    });
}));

router.get("/:id/grupos/:grupoId", verificarToken, validarIdPerfil, validarGrupoId, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Grupos']
       #swagger.summary = 'Ver un grupo' */

    const datos = await grupoService.obtenerGrupo(req.user.id, req.params.id, req.params.grupoId);

    return res.status(status.OK).json({
        success: true,
        message: "Grupo obtenido correctamente.",
        data: datos
    });
}));

router.delete("/:id/grupos/:grupoId/salir", verificarToken, validarIdPerfil, validarGrupoId, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Grupos']
       #swagger.summary = 'Salir de un grupo' */

    const datos = await grupoService.salir(req.user.id, req.params.id, req.params.grupoId);

    return res.status(status.OK).json({
        success: true,
        message: "Saliste del grupo.",
        data: datos
    });
}));

router.get("/:id/grupos/:grupoId/mensajes", verificarToken, validarIdPerfil, validarGrupoId, validarConsultaMensajes, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Grupos']
       #swagger.summary = 'Leer mensajes del grupo (solo miembros)'
       #swagger.parameters['limit'] = { in: 'query', description: 'Cantidad máxima de mensajes', schema: { type: 'integer' } }
       #swagger.parameters['despues'] = { in: 'query', description: 'Cursor: mensajes posteriores (no combinar con antes)', schema: { type: 'string' } }
       #swagger.parameters['antes'] = { in: 'query', description: 'Cursor: mensajes anteriores (no combinar con despues)', schema: { type: 'string' } } */

    const datos = await grupoService.listarMensajes(req.user.id, req.params.id, req.params.grupoId, res.locals.paginacion);

    return res.status(status.OK).json({
        success: true,
        message: "Mensajes obtenidos correctamente.",
        data: datos
    });
}));

router.post("/:id/grupos/:grupoId/mensajes", verificarToken, validarIdPerfil, validarGrupoId, validarDatosMensajeGrupo, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Grupos']
       #swagger.summary = 'Enviar un mensaje al grupo (solo miembros)'
       #swagger.requestBody = {
           required: true,
           content: { "application/json": { schema: { $ref: "#/components/schemas/MensajeGrupo" } } }
       } */

    const datos = await grupoService.enviarMensaje(req.user.id, req.params.id, req.params.grupoId, req.body.contenido);

    return res.status(status.CREATED).json({
        success: true,
        message: "Mensaje enviado.",
        data: datos
    });
}));

router.patch("/:id/grupos/:grupoId", verificarToken, validarIdPerfil, validarGrupoId, validarDatosEditarGrupo, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Grupos']
       #swagger.summary = 'Editar nombre, descripción o foto del grupo (admins, o todos si el grupo lo permite)'
       #swagger.requestBody = {
           required: true,
           content: { "application/json": { schema: { $ref: "#/components/schemas/EditarGrupo" } } }
       } */

    const datos = await grupoAdminService.editarGrupo(req.user.id, req.params.id, req.params.grupoId, req.body);

    return res.status(status.OK).json({
        success: true,
        message: "Grupo actualizado.",
        data: datos
    });
}));

router.post("/:id/grupos/:grupoId/miembros", verificarToken, validarIdPerfil, validarGrupoId, validarDatosAgregarMiembros, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Grupos']
       #swagger.summary = 'Agregar amigos a un grupo (admins, o todos si el grupo lo permite)'
       #swagger.requestBody = {
           required: true,
           content: { "application/json": { schema: { $ref: "#/components/schemas/AgregarMiembrosGrupo" } } }
       } */

    const datos = await grupoAdminService.agregarMiembros(req.user.id, req.params.id, req.params.grupoId, req.body.miembroIds);

    return res.status(status.OK).json({
        success: true,
        message: "Integrantes agregados.",
        data: datos
    });
}));

router.delete("/:id/grupos/:grupoId/miembros/:miembroId", verificarToken, validarIdPerfil, validarGrupoId, validarMiembroId, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Grupos']
       #swagger.summary = 'Sacar a alguien del grupo (solo admins); solo un admin puede volver a agregarlo' */

    const datos = await grupoAdminService.sacarMiembro(req.user.id, req.params.id, req.params.grupoId, req.params.miembroId);

    return res.status(status.OK).json({
        success: true,
        message: "Integrante eliminado del grupo.",
        data: datos
    });
}));

router.post("/:id/grupos/:grupoId/miembros/:miembroId/admin", verificarToken, validarIdPerfil, validarGrupoId, validarMiembroId, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Grupos']
       #swagger.summary = 'Nombrar admin a un integrante (solo admins)' */

    const datos = await grupoAdminService.hacerAdmin(req.user.id, req.params.id, req.params.grupoId, req.params.miembroId);

    return res.status(status.OK).json({
        success: true,
        message: "Ahora es admin.",
        data: datos
    });
}));

router.delete("/:id/grupos/:grupoId/miembros/:miembroId/admin", verificarToken, validarIdPerfil, validarGrupoId, validarMiembroId, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Grupos']
       #swagger.summary = 'Quitar el admin a un integrante (solo admins)' */

    const datos = await grupoAdminService.quitarAdmin(req.user.id, req.params.id, req.params.grupoId, req.params.miembroId);

    return res.status(status.OK).json({
        success: true,
        message: "Ya no es admin.",
        data: datos
    });
}));

router.patch("/:id/grupos/:grupoId/ajustes", verificarToken, validarIdPerfil, validarGrupoId, validarAjustesGrupo, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Grupos']
       #swagger.summary = 'Cambiar los permisos del grupo (solo admins)'
       #swagger.requestBody = {
           required: true,
           content: { "application/json": { schema: { $ref: "#/components/schemas/AjustesGrupo" } } }
       } */

    const datos = await grupoAdminService.cambiarPermisos(req.user.id, req.params.id, req.params.grupoId, req.body);

    return res.status(status.OK).json({
        success: true,
        message: "Ajustes actualizados.",
        data: datos
    });
}));

export default router;
