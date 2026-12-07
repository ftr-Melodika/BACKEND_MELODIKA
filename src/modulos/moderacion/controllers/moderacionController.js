import status from "http-status-codes";
import { Router } from "express";
import denunciaService from "../services/denunciaService.js";
import bloqueoService from "../services/bloqueoService.js";
import verificarToken from "../../../compartido/middlewares/authMiddleware.js";
import { catchAsync } from "../../../compartido/catchAsync.js";
import { validarIdPerfil, validarOtroIdPerfil } from "../../perfil/validadores/validarDatosPerfil.js";
import { validarGrupoId } from "../../grupo/validadores/validarDatosGrupo.js";
import { validarMensajeId, validarDatosDenuncia } from "../validadores/validarDatosModeracion.js";

const router = Router();

router.post("/:id/grupos/:grupoId/mensajes/:mensajeId/denuncia", verificarToken, validarIdPerfil, validarGrupoId, validarMensajeId, validarDatosDenuncia, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Moderación']
       #swagger.summary = 'Denunciar un mensaje de un grupo (solo miembros, no el propio)'
       #swagger.requestBody = {
           required: true,
           content: { "application/json": { schema: { $ref: "#/components/schemas/Denuncia" } } }
       } */

    const datos = await denunciaService.denunciarMensaje(
        req.user.id, req.params.id, req.params.grupoId, req.params.mensajeId, req.body
    );

    return res.status(status.CREATED).json({
        success: true,
        message: "Denuncia enviada. La vamos a revisar.",
        data: datos
    });
}));

router.post("/:id/denuncias/:otroId", verificarToken, validarIdPerfil, validarOtroIdPerfil, validarDatosDenuncia, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Moderación']
       #swagger.summary = 'Denunciar a una persona'
       #swagger.requestBody = {
           required: true,
           content: { "application/json": { schema: { $ref: "#/components/schemas/Denuncia" } } }
       } */

    const datos = await denunciaService.denunciarPerfil(req.user.id, req.params.id, req.params.otroId, req.body);

    return res.status(status.CREATED).json({
        success: true,
        message: "Denuncia enviada. La vamos a revisar.",
        data: datos
    });
}));

router.get("/:id/bloqueados", verificarToken, validarIdPerfil, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Moderación']
       #swagger.summary = 'Listar a quienes bloqueó mi cuenta' */

    const datos = await bloqueoService.listarBloqueados(req.user.id, req.params.id);

    return res.status(status.OK).json({
        success: true,
        message: "Bloqueados obtenidos correctamente.",
        data: datos
    });
}));

router.put("/:id/bloqueados/:otroId", verificarToken, validarIdPerfil, validarOtroIdPerfil, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Moderación']
       #swagger.summary = 'Bloquear a una persona (toda su cuenta); también corta la amistad' */

    const datos = await bloqueoService.bloquear(req.user.id, req.params.id, req.params.otroId);

    return res.status(status.OK).json({
        success: true,
        message: "Perfil bloqueado.",
        data: datos
    });
}));

router.delete("/:id/bloqueados/:otroId", verificarToken, validarIdPerfil, validarOtroIdPerfil, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Moderación']
       #swagger.summary = 'Desbloquear a una persona (no recupera la amistad)' */

    const datos = await bloqueoService.desbloquear(req.user.id, req.params.id, req.params.otroId);

    return res.status(status.OK).json({
        success: true,
        message: "Perfil desbloqueado.",
        data: datos
    });
}));

export default router;
