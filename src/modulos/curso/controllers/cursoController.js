import status from "http-status-codes";
import { Router } from "express";
import { cursoService } from "../services/cursoService.js";
import verificarToken from "../../../compartido/middlewares/authMiddleware.js";
import { catchAsync } from "../../../compartido/catchAsync.js";
import { validarPerfilIdCurso, validarCursoId, validarLeccionId, validarOmitida } from "../validadores/validarDatosCurso.js";

const router = Router();

const MENSAJE_LECCION_COMPLETADA = "¡Ejercicio completado!";
const MENSAJE_LECCION_OMITIDA = "Lección omitida.";
const MENSAJE_LECCION_YA_HECHA = "Ya habías completado esta lección.";

// Pedir "omitir" una lección que ya estaba hecha no la omite ni la completa de nuevo
function mensajeDeLeccion({ omitir, omitida }) {
    if (omitida) return MENSAJE_LECCION_OMITIDA;
    return omitir ? MENSAJE_LECCION_YA_HECHA : MENSAJE_LECCION_COMPLETADA;
}

// GET: Lista todos los cursos del perfil
router.get("/perfil/:perfilId", verificarToken, validarPerfilIdCurso, catchAsync(async (req, res) => {
    /* #swagger.tags = ['Cursos']
       #swagger.summary = 'Listar catálogo de cursos' */
    
    const authId = req.user.id; // Extraído de la misma forma que en perfilController
    const { perfilId } = req.params;

    // Al pasar authId, a futuro el service puede validar que el perfil le pertenezca a este usuario
    const datosCursos = await cursoService.listarCursos(authId, perfilId);

    return res.status(status.OK).json({
        success: true,
        message: "Cursos obtenidos exitosamente.",
        data: datosCursos
    });
}));

// GET: Resumen de progreso del perfil (XP, racha, lecciones y curso actual)
router.get("/perfil/:perfilId/progreso", verificarToken, validarPerfilIdCurso, catchAsync(async (req, res) => {
    /* #swagger.tags = ['Cursos']
       #swagger.summary = 'Resumen de progreso del perfil' */

    const authId = req.user.id;
    const { perfilId } = req.params;

    const progreso = await cursoService.obtenerProgreso(authId, perfilId);

    return res.status(status.OK).json({
        success: true,
        message: "Progreso obtenido exitosamente.",
        data: progreso
    });
}));

// GET: Detalle de un curso con sus lecciones
router.get("/perfil/:perfilId/curso/:cursoId", verificarToken, validarPerfilIdCurso, validarCursoId, catchAsync(async (req, res) => {
    /* #swagger.tags = ['Cursos']
       #swagger.summary = 'Detalle de curso y lecciones' */
    
    const authId = req.user.id;
    const { perfilId, cursoId } = req.params; // Todo unificado en req.params

    const detalleCurso = await cursoService.obtenerDetalleCurso(authId, cursoId, perfilId);

    return res.status(status.OK).json({
        success: true,
        message: "Detalle del curso obtenido exitosamente.",
        data: detalleCurso
    });
}));

// POST: Completar una lección
router.post("/perfil/:perfilId/curso/:cursoId/lecciones/:leccionId/completar", verificarToken, validarPerfilIdCurso, validarCursoId, validarLeccionId, validarOmitida, catchAsync(async (req, res) => {
    /* #swagger.tags = ['Cursos']
       #swagger.summary = 'Completar lección / ejercicio'
       #swagger.description = 'Body opcional: { "omitida": true } saltea la lección: desbloquea la siguiente sin dar XP. Si después se llama sin omitida, gana el XP una sola vez. Errores: 403 si el curso o la lección están bloqueados; 400 con codigo "LECCION_YA_COMPLETADA" si el XP ya estaba reclamado.' */
    
    const authId = req.user.id;
    const { perfilId, cursoId, leccionId } = req.params;

    // Express deja req.body en undefined cuando el POST no trae body
    const omitir = req.body?.omitida === true;

    const resultado = await cursoService.completarLeccion(authId, perfilId, cursoId, leccionId, { omitir });

    return res.status(status.OK).json({
        success: true,
        message: mensajeDeLeccion({ omitir, omitida: resultado.omitida }),
        data: {
            xpGanada: resultado.xpGanada,
            xpTotal: resultado.xpTotal,
            cursoCompletado: resultado.cursoCompletado,
            omitida: resultado.omitida
        }
    });
}));

// POST: Completar un curso
router.post("/perfil/:perfilId/curso/:cursoId/completar", verificarToken, validarPerfilIdCurso, validarCursoId, catchAsync(async (req, res) => {
    /* #swagger.tags = ['Cursos']
       #swagger.summary = 'Marcar curso como completado' */
    
    const authId = req.user.id;
    const { perfilId, cursoId } = req.params;

    const resultado = await cursoService.completarCurso(authId, perfilId, cursoId);
    
    return res.status(status.OK).json({
        success: true,
        message: resultado.mensaje,
        data: null
    });
}));

export default router;