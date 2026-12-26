import { mapLoginError, mapRegisterError, mapEliminarCuentaError, mapCambiarPasswordError, mapRefrescarError, mapRecuperarPasswordError, mapRestablecerPasswordError, mapConfirmarEmailError, mapConfirmarEliminacionError, mapTerminosError } from "../../modulos/cuenta/errores/cuentaErrores.js";
import { mapCursoError } from "../../modulos/curso/errores/cursoErrores.js";
import { mapPerfilError } from "../../modulos/perfil/errores/perfilErrores.js";
import { mapAmistadError } from "../../modulos/amistad/errores/amistadErrores.js";
import { mapGrupoError } from "../../modulos/grupo/errores/grupoErrores.js";
import { mapRankingError } from "../../modulos/ranking/errores/rankingErrores.js";
import { mapModeracionError } from "../../modulos/moderacion/errores/moderacionErrores.js";
import { mapCancionError } from "../../modulos/cancion/errores/cancionErrores.js";
import { registrarErrorOculto } from "../errores/registrarErrorOculto.js";

// Amistades y grupos cuelgan de /api/perfiles/:id/..., por eso van antes que el mapper de perfiles
const RUTA_AMISTADES = /^\/api\/perfiles\/[^/]+\/(solicitudes|amistades|amigos|social|invitacion)(\/|\?|$)/;
const RUTA_GRUPOS = /^\/api\/perfiles\/[^/]+\/grupos(\/|\?|$)/;
// El ranking de un grupo cuelga de /grupos/:grupoId/ranking, así que va antes que RUTA_GRUPOS
const RUTA_RANKINGS = /^\/api\/perfiles\/[^/]+\/(rankings|grupos\/[^/]+\/ranking)(\/|\?|$)/;
// Denunciar un mensaje también cuelga de /grupos, así que va antes que RUTA_GRUPOS
const RUTA_MODERACION = /^\/api\/perfiles\/[^/]+\/(bloqueados|denuncias|grupos\/[^/]+\/mensajes\/[^/]+\/denuncia)(\/|\?|$)/;

const resolveErrorMapper = (req) => {
    const path = req.originalUrl || "";

    if (path.includes("/login")) return mapLoginError;
    if (path.includes("/registrar")) return mapRegisterError;
    if (path.startsWith("/api/cuentas/refresh")) return mapRefrescarError;
    if (path.startsWith("/api/cuentas/terminos")) return mapTerminosError;
    if (path.startsWith("/api/cuentas/password/recuperar")) return mapRecuperarPasswordError;
    if (path.startsWith("/api/cuentas/password/restablecer")) return mapRestablecerPasswordError;
    // Mismo caso que pedir la recuperación: solo falla si no se pudo mandar el correo
    if (path.startsWith("/api/cuentas/email/reenviar")) return mapRecuperarPasswordError;
    if (path.startsWith("/api/cuentas/email/confirmar")) return mapConfirmarEmailError;
    if (path.startsWith("/api/cuentas/eliminacion/solicitar")) return mapRecuperarPasswordError;
    if (path.startsWith("/api/cuentas/eliminacion/confirmar")) return mapConfirmarEliminacionError;
    if (req.method === "PUT" &&path.startsWith("/api/cuentas/yo/password")) return mapCambiarPasswordError;
    if (req.method === "DELETE" && path.startsWith("/api/cuentas/yo")) return mapEliminarCuentaError;
    if (path.includes("/api/cursos")) return mapCursoError;
    if (path.includes("/api/canciones")) return mapCancionError;
    if (RUTA_AMISTADES.test(path)) return mapAmistadError;
    if (RUTA_RANKINGS.test(path)) return mapRankingError;
    if (RUTA_MODERACION.test(path)) return mapModeracionError;
    if (RUTA_GRUPOS.test(path)) return mapGrupoError;
    if (path.includes("/api/perfiles")) return mapPerfilError;

    return null;
};

export const errorHandler = (error, req, res, next) => {
    registrarErrorOculto(error);

    const mapper = error?.mapError || resolveErrorMapper(req);
    // Sin mapper no se muestra error.message: es un detalle interno (queda en el log de arriba)
    const payload = mapper ? mapper(error) : { codigoEstado: error?.status || 500 };

    // codigo: identificador fijo que algunos mappers agregan para que la app reconozca el caso sin leer el texto
    const { codigoEstado = 500, mensajeUsuario = "Hubo un error inesperado.", codigo } = payload;

    return res.status(codigoEstado).json({
        success: false,
        message: mensajeUsuario,
        ...(codigo && { codigo }),
    });
};
