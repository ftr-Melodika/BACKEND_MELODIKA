import status from 'http-status-codes';
import RankingRepository from '../repositories/rankingRepository.js';
import perfilService from '../../perfil/services/perfilService.js';
import grupoService from '../../grupo/services/grupoService.js';
import { puedePublicarEnGrupo } from '../../grupo/helpers/rolesGrupo.js';
import { mismoPerfil } from '../../../compartido/mismoPerfil.js';
import { errorConEstado } from '../../../compartido/errorConEstado.js';

const rankingRepository = new RankingRepository();

const MENSAJE_CAMBIOS_INVALIDOS = "Los cambios del ranking no son válidos";

const errorSinRanking = () => errorConEstado("El grupo todavía no tiene un ranking", status.NOT_FOUND);

const DETALLE_SIN_RANKING = {
    activo: false,
    unido: false,
    participantes: [],
    nombre: null,
    esPrivado: false,
    esCreador: false,
    solicitudPendiente: false,
    solicitudes: [],
};

class RankingService {

    // Toda acción sobre el ranking de un grupo exige perfil propio y ser miembro del grupo
    async _validarAcceso(authId, perfilId, grupoId) {
        await perfilService.validarAccesoPerfil(authId, perfilId);
        return grupoService.exigirMembresia(grupoId, perfilId);
    }

    async _exigirCreador(authId, perfilId, grupoId) {
        await this._validarAcceso(authId, perfilId, grupoId);
        const ranking = await rankingRepository.obtener(grupoId, perfilId);
        if (!ranking) {
            throw errorSinRanking();
        }
        if (!mismoPerfil(ranking.creador_id, perfilId)) {
            throw errorConEstado("Solo quien creó el ranking puede hacer esto", status.FORBIDDEN);
        }
    }

    // activo: el grupo ya tiene ranking; unido: ya participo
    async _armarDetalle(grupoId, perfilId) {
        const ranking = await rankingRepository.obtener(grupoId, perfilId);
        if (!ranking) {
            return DETALLE_SIN_RANKING;
        }
        const esCreador = mismoPerfil(ranking.creador_id, perfilId);
        const [participantes, solicitudes] = await Promise.all([
            rankingRepository.listarParticipantes(grupoId),
            esCreador ? rankingRepository.listarSolicitudes(grupoId) : [],
        ]);
        return {
            activo: true,
            unido: participantes.some(p => mismoPerfil(p.id, perfilId)),
            participantes,
            nombre: ranking.nombre,
            esPrivado: ranking.es_privado,
            esCreador,
            solicitudPendiente: ranking.solicitud_pendiente,
            solicitudes,
        };
    }

    async listarMisRankings(authId, perfilId) {
        await perfilService.validarAccesoPerfil(authId, perfilId);
        const filas = await rankingRepository.listarDePerfil(perfilId);
        return filas.map(fila => ({
            grupoId: fila.grupo_id,
            grupoNombre: fila.grupo_nombre,
            rankingNombre: fila.ranking_nombre,
            totalParticipantes: fila.total_participantes,
            miPosicion: fila.mi_posicion,
        }));
    }

    async obtenerRankingGrupo(authId, perfilId, grupoId) {
        await this._validarAcceso(authId, perfilId, grupoId);
        return this._armarDetalle(grupoId, perfilId);
    }

    // La invitación se publica en el chat: quien no puede escribir ahí tampoco puede invitar
    async invitar(authId, perfilId, grupoId) {
        const grupo = await this._validarAcceso(authId, perfilId, grupoId);
        if (!puedePublicarEnGrupo(grupo)) {
            throw errorConEstado("Solo los admins pueden invitar al ranking", status.FORBIDDEN);
        }

        if (!await rankingRepository.crearConInvitacion(grupoId, perfilId)) {
            throw errorConEstado("El grupo ya tiene un ranking", status.CONFLICT);
        }
        return this._armarDetalle(grupoId, perfilId);
    }

    // Público: entra. Privado: queda la solicitud pendiente.
    async aceptar(authId, perfilId, grupoId) {
        await this._validarAcceso(authId, perfilId, grupoId);

        if (!await rankingRepository.entrarOSolicitar(grupoId, perfilId)) {
            throw errorSinRanking();
        }
        return this._armarDetalle(grupoId, perfilId);
    }

    // Segunda barrera (la primera es el validador de la ruta): debe haber algo que cambiar y con el tipo correcto
    _exigirCambiosValidos(cambios) {
        const { nombre, esPrivado } = cambios ?? {};
        if (nombre === undefined && esPrivado === undefined) {
            throw errorConEstado(MENSAJE_CAMBIOS_INVALIDOS, status.BAD_REQUEST);
        }
        if (nombre !== undefined && nombre !== null && typeof nombre !== 'string') {
            throw errorConEstado(MENSAJE_CAMBIOS_INVALIDOS, status.BAD_REQUEST);
        }
        if (esPrivado !== undefined && typeof esPrivado !== 'boolean') {
            throw errorConEstado(MENSAJE_CAMBIOS_INVALIDOS, status.BAD_REQUEST);
        }
    }

    async editar(authId, perfilId, grupoId, cambios) {
        this._exigirCambiosValidos(cambios);
        await this._exigirCreador(authId, perfilId, grupoId);
        await rankingRepository.actualizar(grupoId, cambios);
        return this._armarDetalle(grupoId, perfilId);
    }

    async aceptarSolicitud(authId, perfilId, grupoId, solicitanteId) {
        await this._exigirCreador(authId, perfilId, grupoId);
        if (!await rankingRepository.aceptarSolicitud(grupoId, solicitanteId)) {
            throw errorConEstado("Solicitud no encontrada", status.NOT_FOUND);
        }
        return this._armarDetalle(grupoId, perfilId);
    }

    async rechazarSolicitud(authId, perfilId, grupoId, solicitanteId) {
        await this._exigirCreador(authId, perfilId, grupoId);
        if (!await rankingRepository.rechazarSolicitud(grupoId, solicitanteId)) {
            throw errorConEstado("Solicitud no encontrada", status.NOT_FOUND);
        }
        return this._armarDetalle(grupoId, perfilId);
    }

    async sacarParticipante(authId, perfilId, grupoId, participanteId) {
        await this._exigirCreador(authId, perfilId, grupoId);
        if (mismoPerfil(participanteId, perfilId)) {
            throw errorConEstado("No podés sacarte a vos mismo del ranking", status.BAD_REQUEST);
        }
        if (!await rankingRepository.quitarParticipante(grupoId, participanteId)) {
            throw errorConEstado("Participante no encontrado", status.NOT_FOUND);
        }
        return this._armarDetalle(grupoId, perfilId);
    }

    async borrar(authId, perfilId, grupoId) {
        await this._exigirCreador(authId, perfilId, grupoId);
        await rankingRepository.borrar(grupoId);
        return { grupoId, activo: false };
    }

    async salir(authId, perfilId, grupoId) {
        await this._validarAcceso(authId, perfilId, grupoId);

        await rankingRepository.salir(grupoId, perfilId);
        return { grupoId, unido: false };
    }
}

export default new RankingService();
