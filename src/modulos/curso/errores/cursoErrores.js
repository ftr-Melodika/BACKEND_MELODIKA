import status from "http-status-codes";
import { traducirErrorDB, traducirErrorAccesoPerfil } from "../../../compartido/errores/erroresComunes.js";

// La app reconoce el caso por este código, sin leer el texto
const CODIGO_LECCION_YA_COMPLETADA = "LECCION_YA_COMPLETADA";

export function mapCursoError(error) {
    // 1. Primero buscamos si es un error de la base de datos
    const errorBD = traducirErrorDB(error);
    if (errorBD) return errorBD;

    // 2. Errores de acceso al perfil (iguales en todos los módulos)
    const errorAcceso = traducirErrorAccesoPerfil(error.message);
    if (errorAcceso) return errorAcceso;

    // 3. Si no lo es, evaluamos los mensajes de nuestros Services
    let codigoEstado = error.status || status.INTERNAL_SERVER_ERROR;
    let mensajeUsuario;
    let codigo;

    switch (error.message) {
        case "Curso no encontrado.":
        case "Ejercicio no encontrado.":
        case "La lección no está pendiente.":
            codigoEstado = status.NOT_FOUND;
            mensajeUsuario = error.message;
            break;
        case "Ya habías reclamado el XP de este ejercicio.":
            codigoEstado = status.BAD_REQUEST;
            mensajeUsuario = "El progreso de este ejercicio ya fue registrado previamente.";
            codigo = CODIGO_LECCION_YA_COMPLETADA;
            break;
        case "La lección todavía está bloqueada.":
            codigoEstado = status.FORBIDDEN;
            mensajeUsuario = "Completá las lecciones anteriores antes de hacer esta.";
            break;
        case "El curso todavía está bloqueado.":
            codigoEstado = status.FORBIDDEN;
            mensajeUsuario = "Completá los cursos anteriores antes de hacer este.";
            break;
        case "No has completado todos los ejercicios del curso.":
            codigoEstado = status.FORBIDDEN;
            mensajeUsuario = "No podés completar el curso sin haber terminado todos los ejercicios.";
            break;
        default:
            mensajeUsuario = codigoEstado >= 500
                ? "Hubo un problema interno al procesar los cursos o lecciones."
                : error.message || "No se pudo completar la operación del curso.";
            break;
    }

    return { codigoEstado, mensajeUsuario, ...(codigo && { codigo }) };
}
