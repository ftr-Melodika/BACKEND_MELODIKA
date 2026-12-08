import AmistadRepository from '../repositories/amistadRepository.js';
import { cursoService } from '../../curso/services/cursoService.js';
import perfilService from '../../perfil/services/perfilService.js';
import bloqueoService from '../../moderacion/services/bloqueoService.js';
import invitacionAmistadService from './invitacionAmistadService.js';
import { describirRelacion, ESTADO_ACEPTADA, ESTADO_RECHAZADA, RELACION_AMIGOS } from '../helpers/relacionAmistad.js';
import { aPerfilPublico } from '../helpers/perfilPublico.js';
import { mismoPerfil } from '../../../compartido/mismoPerfil.js';

const amistadRepository = new AmistadRepository();

const ESTADO_POR_ACCION = { aceptar: ESTADO_ACEPTADA, rechazar: ESTADO_RECHAZADA };

const aAmistadConPerfil = (fila) => ({
    amistadId: fila.amistad_id,
    perfil: aPerfilPublico(fila),
});

class AmistadService {

    // El destino llega por uno solo de estos datos (el validador ya lo garantiza)
    async _resolverDestino({ destinoId, username, token }) {
        if (destinoId) {
            return this._obtenerPerfilActivo(destinoId);
        }
        if (token) {
            return invitacionAmistadService.obtenerDuenoDelToken(token);
        }
        const perfil = await perfilService.buscarActivoPorUsername(username);
        if (!perfil) {
            throw new Error("No existe un perfil con ese username");
        }
        return perfil;
    }

    // Para quien fue bloqueado el otro no existe: recibe el mismo error que si no hubiera nadie
    async _exigirSinBloqueo(perfilId, destinoId, { username, token }) {
        const { loBloquee, meBloqueo } = await bloqueoService.obtenerEntre(perfilId, destinoId);
        if (meBloqueo) {
            if (token) throw new Error("Invitación no válida");
            throw new Error(username ? "No existe un perfil con ese username" : "El perfil no existe");
        }
        if (loBloquee) {
            throw new Error("Bloqueaste a este perfil");
        }
    }

    async _obtenerPerfilActivo(perfilId) {
        const perfil = await perfilService.obtenerPorId(perfilId);
        if (!perfil || perfil.activo !== true) {
            throw new Error("El perfil no existe");
        }
        return perfil;
    }

    async _obtenerAmistad(amistadId) {
        const amistad = await amistadRepository.obtenerPorId(amistadId);
        if (!amistad) {
            throw new Error("Solicitud no encontrada");
        }
        return amistad;
    }

    // La privacidad se resuelve acá: sin permiso, estadisticas y pais no salen del servidor.
    // Los campos se copian uno por uno para no exponer cuentaId, fecha de nacimiento ni género.
    async obtenerPerfilSocial(authId, perfilId, otroId) {
        await perfilService.validarAccesoPerfil(authId, perfilId);
        const otro = await this._obtenerPerfilActivo(otroId);

        const { loBloquee, meBloqueo } = await bloqueoService.obtenerEntre(perfilId, otro.id);
        if (meBloqueo) {
            throw new Error("El perfil no existe");
        }

        const esPropio = mismoPerfil(perfilId, otro.id);
        const [amistad, totalAmigos] = await Promise.all([
            esPropio ? null : amistadRepository.obtenerEntre(perfilId, otro.id),
            amistadRepository.contarAmigos(otro.id),
        ]);
        const relacion = describirRelacion(amistad, perfilId);
        const puedeVerEstadisticas = otro.esPublico || esPropio || relacion.estado === RELACION_AMIGOS;

        const datos = {
            id: otro.id,
            nombre: otro.nombre,
            username: otro.username,
            avatarUrl: otro.avatarUrl,
            esPublico: otro.esPublico,
            esPropio,
            bloqueado: loBloquee,
            totalAmigos,
            relacion,
            puedeVerEstadisticas,
            estadisticas: null,
        };

        if (puedeVerEstadisticas) {
            const progreso = await cursoService.resumirProgreso(otro.id);
            datos.pais = otro.pais;
            datos.estadisticas = {
                xp: otro.xp ?? 0,
                racha: otro.racha ?? 0,
                leccionesCompletadas: progreso.leccionesCompletadas,
                totalLecciones: progreso.totalLecciones,
                cursosCompletados: progreso.cursosCompletados,
                cursos: progreso.cursos.map(({ id, nombre, porcentaje, completado }) => ({ id, nombre, porcentaje, completado })),
            };
        }

        return datos;
    }

    async enviarSolicitud(authId, perfilId, datosDestino) {
        await perfilService.validarAccesoPerfil(authId, perfilId);

        const destino = await this._resolverDestino(datosDestino);
        if (mismoPerfil(perfilId, destino.id)) {
            throw new Error("No podés enviarte una solicitud a vos mismo");
        }
        await this._exigirSinBloqueo(perfilId, destino.id, datosDestino);

        const { amistad, existente } = await amistadRepository.enviarSolicitud(perfilId, destino.id);
        if (amistad) {
            return { amistadId: amistad.id, estado: amistad.estado };
        }

        if (existente?.estado === ESTADO_ACEPTADA) {
            throw new Error("Ya son amigos");
        }
        if (existente && mismoPerfil(existente.perfil_1_id, perfilId)) {
            throw new Error("Ya le enviaste una solicitud a este perfil");
        }
        if (existente) {
            throw new Error("Este perfil ya te envió una solicitud");
        }
        throw new Error("Ya existe una solicitud o amistad con este perfil");
    }

    async listarSolicitudes(authId, perfilId) {
        await perfilService.validarAccesoPerfil(authId, perfilId);
        const filas = await amistadRepository.listarSolicitudesPendientes(perfilId);

        const aSolicitud = (fila) => ({ ...aAmistadConPerfil(fila), createdAt: fila.created_at });
        return {
            recibidas: filas.filter(fila => fila.recibida).map(aSolicitud),
            enviadas: filas.filter(fila => !fila.recibida).map(aSolicitud),
        };
    }

    // Para la campanita: solo el número, sin traer las fotos de cada solicitud
    async contarSolicitudes(authId, perfilId) {
        await perfilService.validarAccesoPerfil(authId, perfilId);
        return { recibidas: await amistadRepository.contarSolicitudesRecibidas(perfilId) };
    }

    async responderSolicitud(authId, perfilId, amistadId, accion) {
        await perfilService.validarAccesoPerfil(authId, perfilId);

        const amistad = await this._obtenerAmistad(amistadId);
        if (!mismoPerfil(amistad.perfil_2_id, perfilId)) {
            throw new Error("No podés responder esta solicitud");
        }

        // El UPDATE vuelve a exigir 'pendiente', así dos respuestas simultáneas no se pisan
        const actualizada = await amistadRepository.responderSolicitud(amistadId, perfilId, ESTADO_POR_ACCION[accion]);
        if (!actualizada) {
            throw new Error("La solicitud ya fue respondida");
        }
        return { amistadId: actualizada.id, estado: actualizada.estado };
    }

    async eliminarAmistad(authId, perfilId, amistadId) {
        await perfilService.validarAccesoPerfil(authId, perfilId);

        const fueEliminada = await amistadRepository.eliminar(amistadId, perfilId);
        if (fueEliminada) return { amistadId };

        const amistad = await this._obtenerAmistad(amistadId);
        const participa = mismoPerfil(amistad.perfil_1_id, perfilId) || mismoPerfil(amistad.perfil_2_id, perfilId);
        // Una rechazada no se le informa al emisor, así que para él no existe
        if (participa && amistad.estado === ESTADO_RECHAZADA) {
            throw new Error("Solicitud no encontrada");
        }
        throw new Error("No podés eliminar esta solicitud");
    }

    // Usado por grupoService: de los ids dados, devuelve los que son amigos del perfil
    async filtrarAmigos(perfilId, ids) {
        return amistadRepository.filtrarAmigos(perfilId, ids);
    }

    async listarAmigos(authId, perfilId) {
        await perfilService.validarAccesoPerfil(authId, perfilId);
        const filas = await amistadRepository.listarAmigos(perfilId);
        return filas.map(aAmistadConPerfil);
    }
}

export default new AmistadService();
