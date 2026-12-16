import status from "http-status-codes";
import { Router } from "express";
import perfilService from "../services/perfilService.js";
import verificarToken from "../../../compartido/middlewares/authMiddleware.js";
import { catchAsync } from "../../../compartido/catchAsync.js";
import { validarDatosCrearPerfil, validarDatosActualizarPerfil, validarIdPerfil, validarDatosMensaje } from "../validadores/validarDatosPerfil.js";

const router = Router();

router.post("/:id/racha", verificarToken, validarIdPerfil, catchAsync(async (req, res) => {
    
    /* #swagger.tags = ['Perfiles']
       #swagger.summary = 'Actualizar racha diaria' */

    const { id } = req.params;
    const resultado = await perfilService.chequearRacha(req.user.id, id);

    return res.status(status.OK).json({
        success: true,
        message: "Racha actualizada correctamente.",
        data: resultado
    });
}));

router.post("/:id/mensajes", verificarToken, validarIdPerfil, validarDatosMensaje, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Perfiles']
       #swagger.summary = 'Enviar feedback, reporte de error o consulta de contacto'
       #swagger.description = 'tipo: feedback | reporte_error | contacto'
       #swagger.requestBody = {
           required: true,
           content: { "application/json": { schema: { $ref: "#/components/schemas/MensajeContacto" } } }
       } */

    const { tipo, categoria, mensaje, nombre, email } = req.body;
    const resultado = await perfilService.registrarMensaje(req.user.id, req.params.id, tipo, { categoria, mensaje, nombre, email });

    return res.status(status.CREATED).json({
        success: true,
        message: "Mensaje recibido.",
        data: resultado
    });
}));

router.get("/", verificarToken, catchAsync(async (req, res) => {
    
        /* #swagger.tags = ['Perfiles']
       #swagger.summary = 'Obtener perfiles de la cuenta' */
    
    const authId = req.user.id;
    const perfiles = await perfilService.obtenerPerfiles(authId);
    const mensajeExtra = perfiles == null ? "No tenes perfiles creados" : "Tiene perfiles";

    res.status(status.OK).json({
        success: true,
        message: mensajeExtra,
        data: perfiles,
    });
}));

router.get("/:id", verificarToken, validarIdPerfil, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Perfiles']
       #swagger.summary = 'Obtener un perfil por ID' */

    const perfil = await perfilService.obtenerPerfil(req.user.id, req.params.id);

    return res.status(status.OK).json({
        success: true,
        message: "Perfil obtenido correctamente.",
        data: perfil
    });
}));

router.post("/", verificarToken, validarDatosCrearPerfil, catchAsync(async (req, res) => {
    
    /* #swagger.tags = ['Perfiles']
       #swagger.summary = 'Crear nuevo perfil'
       #swagger.requestBody = {
           required: true,
           content: { "application/json": { schema: { $ref: "#/components/schemas/CrearPerfil" } } }
       } */
    
    const authId = req.user.id;
    const { nombre, username, fecha_nacimiento, genero, pais, avatarUrl, esZurdo } = req.body;
    const datosPerfil = { nombre, username, fecha_nacimiento, genero, pais, avatarUrl, esZurdo };

    const nuevoPerfil = await perfilService.crearPerfil(authId, datosPerfil);

    res.status(status.CREATED).json({
        success: true,
        message: "Perfil creado exitosamente",
        data: nuevoPerfil
    });
}));

router.delete("/:id", verificarToken, validarIdPerfil, catchAsync(async (req, res) => {
    
    /* #swagger.tags = ['Perfiles']
       #swagger.summary = 'Eliminar un perfil propio con sus datos; sus mensajes de grupo quedan vacíos (no se puede deshacer)' */

    const authId = req.user.id;
    const { id } = req.params;

    await perfilService.eliminarPerfil(authId, id);

    return res.status(status.OK).json({
        success: true,
        message: "Perfil eliminado exitosamente.",
        data: null
    });
}));

router.put("/:id", verificarToken, validarIdPerfil, validarDatosActualizarPerfil, catchAsync(async (req, res) => {
    
    /* #swagger.tags = ['Perfiles']
       #swagger.summary = 'Actualizar datos de perfil'
       #swagger.description = 'Un campo ausente, null o vacío no cambia nada. Para borrar la foto, el género o el país: "quitar": ["avatarUrl", "genero", "pais"]. Una foto nueva va en avatarUrl como data URI (JPEG o PNG en base64): se guarda en Storage y se devuelve su URL pública; la anterior se borra.'
       #swagger.requestBody = {
           required: true,
           content: { "application/json": { schema: { $ref: "#/components/schemas/ActualizarPerfil" } } }
       } */

    const authId = req.user.id;
    const { id } = req.params;
    const { nombre, fecha_nacimiento, genero, pais, avatarUrl, esPublico, esZurdo, quitar } = req.body;
    const datosPerfil = { nombre, fecha_nacimiento, genero, pais, avatarUrl, esPublico, esZurdo, quitar };

    const perfilActualizado = await perfilService.actualizarPerfil(authId, id, datosPerfil);

    return res.status(status.OK).json({
        success: true,
        message: "Perfil actualizado correctamente.",
        data: perfilActualizado
    });
}));

export default router;