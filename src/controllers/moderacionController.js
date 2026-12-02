import status from "http-status-codes";
import { Router } from "express";
import moderacionService from "../services/moderacionService.js";
import verificarToken from "../middlewares/authMiddleware.js";
import { catchAsync } from "../helpers/catchAsync.js";
import { validarIdPerfil, validarOtroIdPerfil } from "../middlewares/validadores/validarDatosPerfil.js";
import { validarGrupoId } from "../middlewares/validadores/validarDatosGrupo.js";
import { validarMensajeId, validarDatosDenuncia } from "../middlewares/validadores/validarDatosModeracion.js";

const router = Router();

router.post("/:id/grupos/:grupoId/mensajes/:mensajeId/denuncia", verificarToken, validarIdPerfil, validarGrupoId, validarMensajeId, validarDatosDenuncia, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Moderación']
       #swagger.summary = 'Denunciar un mensaje del chat de un grupo (solo miembros, no el propio)'
       #swagger.requestBody = {
           required: true,
           content: { "application/json": { schema: { $ref: "#/components/schemas/DenunciaMensaje" } } }
       } */

    const datos = await moderacionService.denunciarMensaje(
        req.user.id, req.params.id, req.params.grupoId, req.params.mensajeId, req.body
    );

    return res.status(status.CREATED).json({
        success: true,
        message: "Denuncia enviada. La vamos a revisar.",
        data: datos
    });
}));

router.get("/:id/bloqueados", verificarToken, validarIdPerfil, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Moderación']
       #swagger.summary = 'Listar los perfiles que bloqueé' */

    const datos = await moderacionService.listarBloqueados(req.user.id, req.params.id);

    return res.status(status.OK).json({
        success: true,
        message: "Bloqueados obtenidos correctamente.",
        data: datos
    });
}));

router.put("/:id/bloqueados/:otroId", verificarToken, validarIdPerfil, validarOtroIdPerfil, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Moderación']
       #swagger.summary = 'Bloquear un perfil: dejo de ver sus mensajes en los chats' */

    const datos = await moderacionService.bloquear(req.user.id, req.params.id, req.params.otroId);

    return res.status(status.OK).json({
        success: true,
        message: "Perfil bloqueado.",
        data: datos
    });
}));

router.delete("/:id/bloqueados/:otroId", verificarToken, validarIdPerfil, validarOtroIdPerfil, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Moderación']
       #swagger.summary = 'Desbloquear un perfil' */

    const datos = await moderacionService.desbloquear(req.user.id, req.params.id, req.params.otroId);

    return res.status(status.OK).json({
        success: true,
        message: "Perfil desbloqueado.",
        data: datos
    });
}));

export default router;
