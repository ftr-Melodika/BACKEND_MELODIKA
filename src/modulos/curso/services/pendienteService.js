import status from "http-status-codes";
import PendienteRepository from "../repositories/pendienteRepository.js";
import perfilService from "../../perfil/services/perfilService.js";
import { errorConEstado } from "../../../compartido/errorConEstado.js";
import { MOTIVO_PENDIENTE, LECCIONES_PARA_AVISAR } from "../helpers/pendientes.js";

const pendienteRepository = new PendienteRepository();

const MENSAJE_NO_PENDIENTE = "La lección no está pendiente.";

const aPendiente = ({ leccionesDesdeAviso, motivo, ...pendiente }) => ({
    ...pendiente,
    motivo: motivo ?? MOTIVO_PENDIENTE.SALTEADA,
    avisar: leccionesDesdeAviso >= LECCIONES_PARA_AVISAR,
});

class PendienteService {

    async listar(authId, perfilId) {
        await perfilService.validarAccesoPerfil(authId, perfilId);
        const pendientes = await pendienteRepository.obtenerPendientes(perfilId);
        return pendientes.map(aPendiente);
    }

    async posponer(authId, perfilId, leccionId) {
        await perfilService.validarAccesoPerfil(authId, perfilId);
        const estaba = await pendienteRepository.posponer(perfilId, leccionId);
        if (!estaba) throw errorConEstado(MENSAJE_NO_PENDIENTE, status.NOT_FOUND);
        return { leccionId };
    }
}

export const pendienteService = new PendienteService();
