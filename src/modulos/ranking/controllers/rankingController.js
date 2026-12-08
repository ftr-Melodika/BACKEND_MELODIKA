import status from "http-status-codes";
import { Router } from "express";
import rankingService from "../services/rankingService.js";
import verificarToken from "../../../compartido/middlewares/authMiddleware.js";
import { catchAsync } from "../../../compartido/catchAsync.js";
import { validarIdPerfil } from "../../perfil/validadores/validarDatosPerfil.js";
import { validarGrupoId } from "../../grupo/validadores/validarDatosGrupo.js";
import { validarEdicionRanking, validarSolicitanteId, validarParticipanteId } from "../validadores/validarDatosRanking.js";

const router = Router();

router.get("/:id/rankings", verificarToken, validarIdPerfil, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Rankings']
       #swagger.summary = 'Listar los rankings de grupo en los que participo' */

    const datos = await rankingService.listarMisRankings(req.user.id, req.params.id);

    return res.status(status.OK).json({
        success: true,
        message: "Rankings obtenidos correctamente.",
        data: datos
    });
}));

router.get("/:id/grupos/:grupoId/ranking", verificarToken, validarIdPerfil, validarGrupoId, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Rankings']
       #swagger.summary = 'Ver el ranking de un grupo (solo miembros). activo=false si todavía no se creó' */

    const datos = await rankingService.obtenerRankingGrupo(req.user.id, req.params.id, req.params.grupoId);

    return res.status(status.OK).json({
        success: true,
        message: "Ranking obtenido correctamente.",
        data: datos
    });
}));

router.post("/:id/grupos/:grupoId/ranking", verificarToken, validarIdPerfil, validarGrupoId, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Rankings']
       #swagger.summary = 'Invitar al grupo a un ranking: lo crea, suma a quien invita y manda la invitación al chat (si solo los admins envían, solo un admin)' */

    const datos = await rankingService.invitar(req.user.id, req.params.id, req.params.grupoId);

    return res.status(status.CREATED).json({
        success: true,
        message: "Ranking creado e invitación enviada al grupo.",
        data: datos
    });
}));

router.post("/:id/grupos/:grupoId/ranking/aceptar", verificarToken, validarIdPerfil, validarGrupoId, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Rankings']
       #swagger.summary = 'Aceptar la invitación: en un ranking público entra; en uno privado deja una solicitud pendiente' */

    const datos = await rankingService.aceptar(req.user.id, req.params.id, req.params.grupoId);

    return res.status(status.OK).json({
        success: true,
        message: datos.unido ? "Te sumaste al ranking." : "Solicitud enviada. Falta que la acepte quien creó el ranking.",
        data: datos
    });
}));

router.patch("/:id/grupos/:grupoId/ranking", verificarToken, validarIdPerfil, validarGrupoId, validarEdicionRanking, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Rankings']
       #swagger.summary = 'Editar nombre y privacidad (solo quien lo creó). Al pasar a público, las solicitudes pendientes entran'
       #swagger.parameters['body'] = { in: 'body', schema: { nombre: 'Los más rápidos', esPrivado: true } } */

    const datos = await rankingService.editar(req.user.id, req.params.id, req.params.grupoId, req.body);

    return res.status(status.OK).json({
        success: true,
        message: "Ranking actualizado.",
        data: datos
    });
}));

router.post("/:id/grupos/:grupoId/ranking/solicitudes/:solicitanteId/aceptar", verificarToken, validarIdPerfil, validarGrupoId, validarSolicitanteId, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Rankings']
       #swagger.summary = 'Aceptar una solicitud para entrar al ranking (solo quien lo creó)' */

    const datos = await rankingService.aceptarSolicitud(req.user.id, req.params.id, req.params.grupoId, req.params.solicitanteId);

    return res.status(status.OK).json({
        success: true,
        message: "Solicitud aceptada.",
        data: datos
    });
}));

router.delete("/:id/grupos/:grupoId/ranking/solicitudes/:solicitanteId", verificarToken, validarIdPerfil, validarGrupoId, validarSolicitanteId, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Rankings']
       #swagger.summary = 'Rechazar una solicitud (solo quien lo creó)' */

    const datos = await rankingService.rechazarSolicitud(req.user.id, req.params.id, req.params.grupoId, req.params.solicitanteId);

    return res.status(status.OK).json({
        success: true,
        message: "Solicitud rechazada.",
        data: datos
    });
}));

router.delete("/:id/grupos/:grupoId/ranking/participantes/:participanteId", verificarToken, validarIdPerfil, validarGrupoId, validarParticipanteId, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Rankings']
       #swagger.summary = 'Sacar a un participante del ranking (solo quien lo creó)' */

    const datos = await rankingService.sacarParticipante(req.user.id, req.params.id, req.params.grupoId, req.params.participanteId);

    return res.status(status.OK).json({
        success: true,
        message: "Participante eliminado del ranking.",
        data: datos
    });
}));

router.delete("/:id/grupos/:grupoId/ranking", verificarToken, validarIdPerfil, validarGrupoId, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Rankings']
       #swagger.summary = 'Borrar el ranking para todos (solo quien lo creó)' */

    const datos = await rankingService.borrar(req.user.id, req.params.id, req.params.grupoId);

    return res.status(status.OK).json({
        success: true,
        message: "Ranking borrado.",
        data: datos
    });
}));

router.delete("/:id/grupos/:grupoId/ranking/salir", verificarToken, validarIdPerfil, validarGrupoId, catchAsync(async (req, res) => {

    /* #swagger.tags = ['Rankings']
       #swagger.summary = 'Salir del ranking del grupo' */

    const datos = await rankingService.salir(req.user.id, req.params.id, req.params.grupoId);

    return res.status(status.OK).json({
        success: true,
        message: "Saliste del ranking.",
        data: datos
    });
}));

export default router;
