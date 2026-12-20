import CursoRepository, { ACCION_LECCION } from "../repositories/cursoRepository.js";
import status from "http-status-codes";
import perfilService from "../../perfil/services/perfilService.js"; // Importamos la instancia exportada
import { errorConEstado } from "../../../compartido/errorConEstado.js";

const cursoRepository = new CursoRepository();

const MENSAJE_XP_YA_RECLAMADO = "Ya habías reclamado el XP de este ejercicio.";
const MENSAJE_CURSO_NO_ENCONTRADO = "Curso no encontrado.";
const MENSAJE_EJERCICIO_NO_ENCONTRADO = "Ejercicio no encontrado.";
const MENSAJE_LECCION_BLOQUEADA = "La lección todavía está bloqueada.";
const MENSAJE_CURSO_BLOQUEADO = "El curso todavía está bloqueado.";
const MENSAJE_CURSO_INCOMPLETO = "No has completado todos los ejercicios del curso.";

// Los IDs pueden venir como número o texto (BD) o de req.params: se comparan como texto, sin distinguir mayúsculas.
const aClave = (id) => String(id).toLowerCase();
const mismoId = (a, b) => aClave(a) === aClave(b);
const comoConjunto = (ids) => new Set(ids.map(aClave));

const errorXpYaReclamado = () => errorConEstado(MENSAJE_XP_YA_RECLAMADO, status.BAD_REQUEST);

// Calcula completado/desbloqueado para una lista ordenada por "orden".
// Un elemento se desbloquea si es el primero o si su orden es <= al máximo completado + 1.
function marcarEstados(items, idsCompletados) {
    const completados = comoConjunto(idsCompletados);
    const maxOrdenCompletado = items.reduce(
        (max, item) => (completados.has(aClave(item.id)) && item.orden > max ? item.orden : max), 0
    );

    return items.map((item, index) => {
        const completado = completados.has(aClave(item.id));
        const desbloqueado = index === 0 || item.orden === 1 || item.orden <= maxOrdenCompletado + 1;
        return { ...item, completado, desbloqueado };
    });
}

// Aprobado: todas sus lecciones hechas u omitidas (desbloquea el siguiente). Completado: ninguna omitida.
function estadoDeCurso(aprobado, pendientes) {
    return { aprobado, completado: aprobado && pendientes === 0, pendientes };
}

// Un curso está disponible si está desbloqueado o si el perfil ya tiene lecciones hechas en él
// (a quien ya venía avanzando no se le cierra la puerta)
function estaDisponible({ cursos, idsCursosCompletados, curso, completadosDelCurso }) {
    if (completadosDelCurso.length > 0) return true;
    return marcarEstados(cursos, idsCursosCompletados).some(c => c.desbloqueado && mismoId(c.id, curso.id));
}

// Todo lo que se necesita de un curso para un perfil: lecciones, avance y si puede entrar
async function cargarCurso(perfilId, cursoId) {
    const [cursos, progresoCursos, lecciones, completadosBD] = await Promise.all([
        cursoRepository.obtenerCursos(),
        cursoRepository.obtenerProgresoCursos(perfilId),
        cursoRepository.obtenerEjerciciosDeCurso(cursoId),
        cursoRepository.obtenerEjerciciosCompletados(perfilId, cursoId),
    ]);
    const idsCursosCompletados = progresoCursos.map(p => p.curso_id);
    const curso = cursos.find(c => mismoId(c.id, cursoId)) ?? null;
    const aprobado = curso !== null && comoConjunto(idsCursosCompletados).has(aClave(curso.id));
    const pendientes = completadosBD.filter(e => e.omitida).length;
    const disponible = curso !== null
        && estaDisponible({ cursos, idsCursosCompletados, curso, completadosDelCurso: completadosBD });

    return { curso, lecciones, completadosBD, estado: estadoDeCurso(aprobado, pendientes), disponible };
}

function exigirCursoDisponible(disponible) {
    if (!disponible) throw errorConEstado(MENSAJE_CURSO_BLOQUEADO, status.FORBIDDEN);
}

// Comprobaciones previas a guardar una lección (en este orden): XP ya reclamado y lección bloqueada
function validarLeccionDisponible({ leccion, leccionesDelCurso, idsCompletados, registro, omitir }) {
    // Verificamos que no haga trampa pidiendo la XP dos veces
    // (una lección omitida todavía no cobró su XP; omitir una ya registrada no cambia nada)
    if (registro && !registro.omitida && !omitir) throw errorXpYaReclamado();

    // Verificamos que la lección esté desbloqueada (no se pueden saltar lecciones)
    if (!registro) {
        const estado = marcarEstados(leccionesDelCurso, idsCompletados).find(l => mismoId(l.id, leccion.id));
        if (!estado.desbloqueado) throw errorConEstado(MENSAJE_LECCION_BLOQUEADA, status.FORBIDDEN);
    }
}

// Qué hay que escribir según lo que ya existía y si se pidió omitir
function elegirAccionLeccion({ registro, omitir }) {
    if (omitir && registro) return registro.omitida ? ACCION_LECCION.REOMITIR : ACCION_LECCION.NINGUNA;
    if (omitir) return ACCION_LECCION.OMITIR;
    return registro ? ACCION_LECCION.RECUPERAR : ACCION_LECCION.COMPLETAR;
}

function agruparPorCurso(ejercicios) {
    const porCurso = new Map();
    for (const ejercicio of ejercicios) {
        const clave = aClave(ejercicio.cursoId);
        if (!porCurso.has(clave)) porCurso.set(clave, []);
        porCurso.get(clave).push(ejercicio);
    }
    return porCurso;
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
    const hechos = comoConjunto(completadosBD.map(e => e.ejercicio_id));
    const omitidas = comoConjunto(completadosBD.filter(e => e.omitida).map(e => e.ejercicio_id));
    const porCurso = agruparPorCurso(ejercicios);

    const cursosConProgreso = marcarEstados(cursos, idsCursosCompletados).map(curso => {
        const lecciones = porCurso.get(aClave(curso.id)) ?? [];
        const sinHacer = lecciones.filter(e => !hechos.has(aClave(e.id)));
        const hechas = lecciones.length - sinHacer.length;
        const pendientes = lecciones.filter(e => omitidas.has(aClave(e.id))).length;
        // Mismo criterio que estaDisponible: quien ya tiene lecciones hechas en un curso lo ve abierto
        // (marcarEstados marca como completado lo que está registrado, que acá es "aprobado")
        const conAcceso = {
            ...curso,
            ...estadoDeCurso(curso.completado, pendientes),
            desbloqueado: curso.desbloqueado || hechas > 0,
        };
        return { curso: conAcceso, lecciones, hechas, proxima: sinHacer[0] ?? null };
    });

    return {
        totalCursos: cursos.length,
        totalLecciones: ejercicios.length,
        leccionesCompletadas: completadosBD.length,
        cursosCompletados: cursosConProgreso.filter(({ curso }) => curso.completado).length,
        cursosConProgreso,
    };
}

const resumirCurso = ({ curso, lecciones, hechas, proxima }) => ({
    id: curso.id,
    nombre: curso.nombre,
    nivel: curso.nivel,
    completado: curso.completado,
    aprobado: curso.aprobado,
    pendientes: curso.pendientes,
    desbloqueado: curso.desbloqueado,
    totalLecciones: lecciones.length,
    leccionesCompletadas: hechas,
    porcentaje: lecciones.length === 0 ? 0 : Math.round((hechas / lecciones.length) * 100),
    proximaLeccion: proxima ? proxima.titulo : null
});

class CursoService {

    async listarCursos(authId, perfilId) {
        // 🔒 Barrera de seguridad: delegamos la validación a perfilService
        await perfilService.validarAccesoPerfil(authId, perfilId);

        const { totalCursos, cursosConProgreso } = await calcularProgresoPorCurso(perfilId);

        return {
            perfilId,
            totalCursos,
            cursos: cursosConProgreso.map(({ curso, lecciones, hechas }) => ({
                ...curso,
                totalLecciones: lecciones.length,
                leccionesCompletadas: hechas
            }))
        };
    }

    async obtenerDetalleCurso(authId, cursoId, perfilId) {
        // 🔒 Barrera de seguridad
        await perfilService.validarAccesoPerfil(authId, perfilId);

        const { curso, lecciones, completadosBD, estado, disponible } = await cargarCurso(perfilId, cursoId);
        if (!curso) throw errorConEstado(MENSAJE_CURSO_NO_ENCONTRADO, status.NOT_FOUND);

        const idsCompletados = completadosBD.map(e => e.ejercicio_id);
        const omitidas = comoConjunto(completadosBD.filter(e => e.omitida).map(e => e.ejercicio_id));

        // En un curso bloqueado ninguna lección aparece desbloqueada
        const leccionesFinales = marcarEstados(lecciones, idsCompletados).map(leccion => ({
            ...leccion,
            desbloqueado: disponible && leccion.desbloqueado,
            omitida: omitidas.has(aClave(leccion.id))
        }));

        return {
            ...curso,
            ...estado,
            totalLecciones: lecciones.length,
            leccionesCompletadas: leccionesFinales.filter(l => l.completado).length,
            lecciones: leccionesFinales
        };
    }

    // omitir = true: la lección cuenta para desbloquear la siguiente, pero no da XP.
    // Si la omitió y después la completa normalmente, gana el XP una sola vez.
    async completarLeccion(authId, perfilId, cursoId, leccionId, { omitir = false, motivo } = {}) {
        // 🔒 Barrera de seguridad
        const { perfilExistente } = await perfilService.validarAccesoPerfil(authId, perfilId);

        // 1. Buscamos la lección para saber cuánta XP da
        const { lecciones, completadosBD, disponible } = await cargarCurso(perfilId, cursoId);
        const leccion = lecciones.find(l => mismoId(l.id, leccionId));
        if (!leccion) throw errorConEstado(MENSAJE_EJERCICIO_NO_ENCONTRADO, status.NOT_FOUND);
        exigirCursoDisponible(disponible);

        const registro = completadosBD.find(e => mismoId(e.ejercicio_id, leccion.id));
        const idsCompletados = completadosBD.map(e => e.ejercicio_id);
        validarLeccionDisponible({ leccion, leccionesDelCurso: lecciones, idsCompletados, registro, omitir });

        // 2. Guardamos el progreso y sumamos la XP; si era la última lección, el curso se cierra en la misma
        // transacción (completar un curso no da XP, así que omitir la última no regala nada)
        const xpRecompensa = leccion.xpRecompensa ?? 0;
        const accion = elegirAccionLeccion({ registro, omitir });
        const { xpTotal, cursoAprobado, cursoCompletado } = await cursoRepository.registrarProgresoLeccion({
            perfilId, cursoId, ejercicioId: leccion.id, accion, xpGanada: xpRecompensa,
            ...(motivo && { motivo }),
        });
        if (xpTotal === null) throw errorXpYaReclamado();

        const dioXP = accion === ACCION_LECCION.COMPLETAR || accion === ACCION_LECCION.RECUPERAR;
        return {
            xpGanada: dioXP ? xpRecompensa : 0,
            xpTotal: xpTotal ?? perfilExistente.xp ?? 0,
            cursoCompletado,
            cursoAprobado,
            omitida: omitir && registro ? registro.omitida : omitir,
        };
    }

    async completarCurso(authId, perfilId, cursoId) {
        // 🔒 Barrera de seguridad
        await perfilService.validarAccesoPerfil(authId, perfilId);

        const { curso, lecciones, completadosBD, disponible } = await cargarCurso(perfilId, cursoId);
        if (!curso) throw errorConEstado(MENSAJE_CURSO_NO_ENCONTRADO, status.NOT_FOUND);
        exigirCursoDisponible(disponible);

        // Verificamos que haya completado todos los ejercicios del curso
        if (completadosBD.length < lecciones.length) {
            throw errorConEstado(MENSAJE_CURSO_INCOMPLETO, status.FORBIDDEN);
        }

        // Idempotente: si ya estaba registrado, el INSERT no hace nada
        await cursoRepository.registrarCursoCompletado(perfilId, cursoId);
        return { mensaje: "Curso completado con éxito." };
    }

    // Resumen del progreso del perfil para la pantalla "Tu Progreso"
    async obtenerProgreso(authId, perfilId) {
        const { perfilExistente } = await perfilService.validarAccesoPerfil(authId, perfilId);
        const [racha, resumen] = await Promise.all([
            perfilService.obtenerRacha(perfilId),
            this.resumirProgreso(perfilId),
        ]);

        return {
            perfilId,
            xp: perfilExistente.xp ?? 0,
            racha: racha ?? 0,
            ...resumen
        };
    }

    // No valida acceso: quien la llama decide si puede ver el progreso de este perfil
    async resumirProgreso(perfilId) {
        const { cursosConProgreso, ...totales } = await calcularProgresoPorCurso(perfilId);
        const resumenCursos = cursosConProgreso.map(resumirCurso);

        // El curso activo es el primero desbloqueado sin aprobar (o el último si terminó todo):
        // las pendientes no hacen volver atrás
        const cursoActual =
            resumenCursos.find(c => c.desbloqueado && !c.aprobado) ||
            resumenCursos[resumenCursos.length - 1] ||
            null;

        return {
            leccionesCompletadas: totales.leccionesCompletadas,
            totalLecciones: totales.totalLecciones,
            cursosCompletados: totales.cursosCompletados,
            totalCursos: totales.totalCursos,
            cursoActual,
            cursos: resumenCursos
        };
    }
}

export default CursoService;

// Instancia compartida: la usan el controller de cursos y amistadService
export const cursoService = new CursoService();
