import CursoRepository, { ACCION_LECCION } from "../repositories/cursoRepository.js";
import status from "http-status-codes";
import perfilService from "../../perfil/services/perfilService.js"; // Importamos la instancia exportada

const cursoRepository = new CursoRepository();

// Los IDs pueden venir como número (BD) o como string (req.params), así que comparamos como texto.
const mismoId = (a, b) => String(a) === String(b);
const MENSAJE_XP_YA_RECLAMADO = "Ya habías reclamado el XP de este ejercicio.";
const MENSAJE_CURSO_NO_ENCONTRADO = "Curso no encontrado.";
const estaEn = (ids, id) => ids.some(otro => mismoId(otro, id));

// Calcula completado/desbloqueado para una lista ordenada por "orden".
// Un elemento se desbloquea si es el primero o si su orden es <= al máximo completado + 1.
function marcarEstados(items, idsCompletados) {
    let maxOrdenCompletado = 0;
    for (const item of items) {
        if (estaEn(idsCompletados, item.id) && item.orden > maxOrdenCompletado) {
            maxOrdenCompletado = item.orden;
        }
    }

    return items.map((item, index) => {
        const completado = estaEn(idsCompletados, item.id);
        const desbloqueado = index === 0 || item.orden === 1 || item.orden <= maxOrdenCompletado + 1;
        return { ...item, completado, desbloqueado };
    });
}

// Comprobaciones previas a guardar una lección (en este orden): XP ya reclamado y lección bloqueada
function validarLeccionDisponible({ leccion, leccionesDelCurso, idsCompletados, registro, omitir }) {
    // Verificamos que no haga trampa pidiendo la XP dos veces
    // (una lección omitida todavía no cobró su XP; omitir una ya registrada no cambia nada)
    if (registro && !registro.omitida && !omitir) throw new Error(MENSAJE_XP_YA_RECLAMADO);

    // Verificamos que la lección esté desbloqueada (no se pueden saltar lecciones)
    if (!registro) {
        const estado = marcarEstados(leccionesDelCurso, idsCompletados).find(l => mismoId(l.id, leccion.id));
        if (!estado.desbloqueado) throw new Error("La lección todavía está bloqueada.");
    }
}

// Qué hay que escribir según lo que ya existía y si se pidió omitir
function elegirAccionLeccion({ registro, omitir }) {
    if (omitir) return registro ? ACCION_LECCION.NINGUNA : ACCION_LECCION.OMITIR;
    return registro ? ACCION_LECCION.RECUPERAR : ACCION_LECCION.COMPLETAR;
}

// Consultas y cálculo comunes de listarCursos y resumirProgreso: cursos con estado y sus lecciones hechas
async function calcularProgresoPorCurso(perfilId) {
    const [cursos, progresoCursos, ejercicios, completadosBD] = await Promise.all([
        cursoRepository.obtenerCursos(),
        cursoRepository.obtenerProgresoCursos(perfilId),
        cursoRepository.obtenerTodosLosEjerciciosConCurso(),
        cursoRepository.obtenerTodosLosEjerciciosCompletados(perfilId),
    ]);
    const idsCursosCompletados = progresoCursos.map(p => p.curso_id);
    const idsEjerciciosHechos = completadosBD.map(e => e.ejercicio_id);

    const cursosConProgreso = marcarEstados(cursos, idsCursosCompletados).map(curso => {
        const lecciones = ejercicios.filter(e => mismoId(e.cursoId, curso.id));
        const hechas = lecciones.filter(e => estaEn(idsEjerciciosHechos, e.id));
        return { curso, lecciones, hechas };
    });

    return { cursos, ejercicios, idsCursosCompletados, idsEjerciciosHechos, cursosConProgreso };
}

class CursoService {

    async listarCursos(authId, perfilId) {
        // 🔒 Barrera de seguridad: delegamos la validación a perfilService
        await perfilService.validarAccesoPerfil(authId, perfilId);

        const { cursos, cursosConProgreso: calculados } = await calcularProgresoPorCurso(perfilId);
        const cursosConProgreso = calculados.map(({ curso, lecciones, hechas }) => ({
            ...curso,
            totalLecciones: lecciones.length,
            leccionesCompletadas: hechas.length
        }));

        return {
            perfilId,
            totalCursos: cursos.length,
            cursos: cursosConProgreso
        };
    }

    async obtenerDetalleCurso(authId, cursoId, perfilId) {
        // 🔒 Barrera de seguridad
        await perfilService.validarAccesoPerfil(authId, perfilId);

        // Las cuatro consultas son independientes: se piden a la vez en vez de una atrás de otra
        const [cursoInfo, lecciones, ejerciciosCompletadosBD, completado] = await Promise.all([
            cursoRepository.obtenerCursoPorId(cursoId),
            cursoRepository.obtenerEjerciciosDeCurso(cursoId),
            cursoRepository.obtenerEjerciciosCompletados(perfilId, cursoId),
            cursoRepository.verificarCursoCompletado(perfilId, cursoId),
        ]);
        if (!cursoInfo) throw Object.assign(new Error(MENSAJE_CURSO_NO_ENCONTRADO), { status: status.NOT_FOUND });
        const idsCompletados = ejerciciosCompletadosBD.map(e => e.ejercicio_id);

        const idsOmitidas = ejerciciosCompletadosBD.filter(e => e.omitida).map(e => e.ejercicio_id);

        const leccionesFinales = marcarEstados(lecciones, idsCompletados)
            .map(leccion => ({ ...leccion, omitida: estaEn(idsOmitidas, leccion.id) }));

        return {
            ...cursoInfo,
            completado,
            totalLecciones: lecciones.length,
            leccionesCompletadas: leccionesFinales.filter(l => l.completado).length,
            lecciones: leccionesFinales
        };
    }

    // omitir = true: la lección cuenta para desbloquear la siguiente, pero no da XP.
    // Si la omitió y después la completa normalmente, gana el XP una sola vez.
    async completarLeccion(authId, perfilId, cursoId, leccionId, { omitir = false } = {}) {
        // 🔒 Barrera de seguridad
        const { perfilExistente } = await perfilService.validarAccesoPerfil(authId, perfilId);

        // 1. Buscamos la lección para saber cuánta XP da
        const [leccionesDelCurso, completadosBD] = await Promise.all([
            cursoRepository.obtenerEjerciciosDeCurso(cursoId),
            cursoRepository.obtenerEjerciciosCompletados(perfilId, cursoId),
        ]);
        const leccion = leccionesDelCurso.find(l => mismoId(l.id, leccionId));
        if (!leccion) throw new Error("Ejercicio no encontrado.");

        const registro = completadosBD.find(e => mismoId(e.ejercicio_id, leccion.id));
        const idsCompletados = completadosBD.map(e => e.ejercicio_id);
        validarLeccionDisponible({ leccion, leccionesDelCurso, idsCompletados, registro, omitir });

        // 2. Guardamos el progreso y sumamos la XP; si era la última lección, el curso se cierra en la misma transacción
        // (completar un curso no da XP, así que omitir la última no regala nada)
        const cursoCompletado = leccionesDelCurso.every(l => mismoId(l.id, leccion.id) || estaEn(idsCompletados, l.id));
        const xpRecompensa = leccion.xpRecompensa ?? 0;
        const accion = elegirAccionLeccion({ registro, omitir });
        const { xpTotal } = await cursoRepository.registrarProgresoLeccion({
            perfilId, cursoId, ejercicioId: leccion.id, accion, xpGanada: xpRecompensa, cerrarCurso: cursoCompletado,
        });
        if (xpTotal === null) throw new Error(MENSAJE_XP_YA_RECLAMADO);

        const dioXP = accion === ACCION_LECCION.COMPLETAR || accion === ACCION_LECCION.RECUPERAR;
        return {
            exito: true,
            xpGanada: dioXP ? xpRecompensa : 0,
            xpTotal: xpTotal ?? perfilExistente.xp ?? 0,
            cursoCompletado,
            omitida: omitir && registro ? registro.omitida : omitir,
        };
    }

    async completarCurso(authId, perfilId, cursoId) {
        // 🔒 Barrera de seguridad
        await perfilService.validarAccesoPerfil(authId, perfilId);

        const curso = await cursoRepository.obtenerCursoPorId(cursoId);
        if (!curso) throw Object.assign(new Error(MENSAJE_CURSO_NO_ENCONTRADO), { status: status.NOT_FOUND });

        // Verificamos que haya completado todos los ejercicios del curso
        const leccionesDelCurso = await cursoRepository.obtenerEjerciciosDeCurso(cursoId);
        const ejerciciosCompletados = await cursoRepository.obtenerEjerciciosCompletados(perfilId, cursoId);
        if (ejerciciosCompletados.length < leccionesDelCurso.length) {
            throw new Error("No has completado todos los ejercicios del curso.");
        }

        // Idempotente: si ya estaba registrado no lo insertamos de nuevo
        const yaRegistrado = await cursoRepository.verificarCursoCompletado(perfilId, cursoId);
        if (!yaRegistrado) {
            await cursoRepository.registrarCursoCompletado(perfilId, cursoId);
        }
        return { exito: true, mensaje: "Curso completado con éxito." };
    }

    // Resumen del progreso del perfil para la pantalla "Tu Progreso"
    async obtenerProgreso(authId, perfilId) {
        const { perfilExistente } = await perfilService.validarAccesoPerfil(authId, perfilId);
        const resumen = await this.resumirProgreso(perfilId);

        return {
            perfilId,
            xp: perfilExistente.xp ?? 0,
            racha: perfilExistente.racha ?? 0,
            ...resumen
        };
    }

    // No valida acceso: quien la llama decide si puede ver el progreso de este perfil
    async resumirProgreso(perfilId) {
        const { cursos, ejercicios, idsCursosCompletados, idsEjerciciosHechos, cursosConProgreso } =
            await calcularProgresoPorCurso(perfilId);

        const resumenCursos = cursosConProgreso.map(({ curso, lecciones, hechas }) => {
            const proxima = lecciones.find(e => !estaEn(idsEjerciciosHechos, e.id));
            return {
                id: curso.id,
                nombre: curso.nombre,
                nivel: curso.nivel,
                completado: curso.completado,
                desbloqueado: curso.desbloqueado,
                totalLecciones: lecciones.length,
                leccionesCompletadas: hechas.length,
                porcentaje: lecciones.length === 0 ? 0 : Math.round((hechas.length / lecciones.length) * 100),
                proximaLeccion: proxima ? proxima.titulo : null
            };
        });

        // El curso activo es el primero desbloqueado sin completar (o el último si terminó todo)
        const cursoActual =
            resumenCursos.find(c => c.desbloqueado && !c.completado) ||
            resumenCursos[resumenCursos.length - 1] ||
            null;

        return {
            leccionesCompletadas: idsEjerciciosHechos.length,
            totalLecciones: ejercicios.length,
            cursosCompletados: idsCursosCompletados.length,
            totalCursos: cursos.length,
            cursoActual,
            cursos: resumenCursos
        };
    }
}

export default CursoService;

// Instancia compartida: la usan el controller de cursos y amistadService
export const cursoService = new CursoService();
