// Administración de un grupo (como en WhatsApp). Los permisos del grupo pueden dejar que cualquier
// miembro edite los datos o agregue gente; todo lo demás es solo de admins.
// A quien creó el grupo, mientras sea admin, no se lo puede sacar ni quitarle el admin.
// Salir, sacar y quitar el admin se resuelven con el grupo bloqueado, para que no quede sin admins.
import status from 'http-status-codes';
import GrupoAdminRepository from '../repositories/grupoAdminRepository.js';
import GrupoRepository from '../repositories/grupoRepository.js';
import grupoService from './grupoService.js';
import perfilService from '../../perfil/services/perfilService.js';
import { ROL_ADMIN } from '../helpers/rolesGrupo.js';
import { mismoPerfil } from '../../../compartido/mismoPerfil.js';
import { errorConEstado } from '../../../compartido/errorConEstado.js';
import { subirFoto, borrarFoto, deshacerFotoSiFalla, esFotoEnBase64, CARPETA_GRUPOS } from '../../../compartido/fotosStorage.js';

const grupoAdminRepository = new GrupoAdminRepository();
const grupoRepository = new GrupoRepository();

const errorSoloAdmin = () => errorConEstado("Solo un admin del grupo puede hacer esto", status.FORBIDDEN);
const errorVolverAAgregar = () => new Error("Solo un admin puede volver a agregar a esa persona");

class GrupoAdminService {

    // Pasa quien es admin y, si el grupo lo permite (columna `abiertoATodos`), cualquier miembro
    async _exigirPermiso(authId, perfilId, grupoId, abiertoATodos = null) {
        await perfilService.validarAccesoPerfil(authId, perfilId);
        const grupo = await grupoService.exigirMembresia(grupoId, perfilId);
        const esAdmin = grupo.mi_rol === ROL_ADMIN;
        const permitidoATodos = abiertoATodos !== null && grupo[abiertoATodos] === true;
        if (!esAdmin && !permitidoATodos) {
            throw errorSoloAdmin();
        }
        return { grupo, esAdmin };
    }

    // Devuelve el grupo si quien pide es admin de él
    async _exigirAdmin(authId, perfilId, grupoId) {
        const { grupo } = await this._exigirPermiso(authId, perfilId, grupoId);
        return grupo;
    }

    async _exigirOtroMiembro(grupoId, perfilId, miembroId) {
        if (mismoPerfil(perfilId, miembroId)) {
            throw new Error("No podés hacer esto sobre vos");
        }
        const miembro = await grupoAdminRepository.obtenerMiembro(grupoId, miembroId);
        if (!miembro) {
            throw new Error("Esa persona no es miembro del grupo");
        }
        return miembro;
    }

    // Para sacar a alguien o quitarle el admin: otro miembro que no sea quien creó el grupo
    async _exigirQueSePuedaQuitar(authId, perfilId, grupoId, miembroId) {
        const grupo = await this._exigirAdmin(authId, perfilId, grupoId);
        const miembro = await this._exigirOtroMiembro(grupoId, perfilId, miembroId);
        if (miembro.rol === ROL_ADMIN && mismoPerfil(grupo.creador_id, miembroId)) {
            throw new Error("No se puede quitar a quien creó el grupo");
        }
    }

    // Un miembro común no puede traer de vuelta a quien sacaron
    async agregarMiembros(authId, perfilId, grupoId, miembroIds) {
        const { esAdmin } = await this._exigirPermiso(authId, perfilId, grupoId, 'todos_agregan');
        await grupoService.exigirQueSeanAmigos(perfilId, miembroIds);
        if (!esAdmin && (await grupoRepository.filtrarExpulsados(grupoId, miembroIds)).length > 0) {
            throw errorVolverAAgregar();
        }
        const resultado = await grupoAdminRepository.agregarMiembros(grupoId, perfilId, miembroIds);
        // Los tres primeros solo pasan si algo cambió entre las revisiones de arriba y el alta
        if (resultado.noEsMiembro) {
            throw new Error("No sos miembro de este grupo");
        }
        if (resultado.sinPermiso) {
            throw errorSoloAdmin();
        }
        if (resultado.hayExpulsados) {
            throw errorVolverAAgregar();
        }
        if (resultado.lleno) {
            throw new Error("El grupo está lleno");
        }
        return grupoService.armarDetalle(grupoId, perfilId);
    }

    async sacarMiembro(authId, perfilId, grupoId, miembroId) {
        await this._exigirQueSePuedaQuitar(authId, perfilId, grupoId, miembroId);
        if (!await grupoAdminRepository.expulsar(grupoId, perfilId, miembroId)) {
            throw errorSoloAdmin();
        }
        return grupoService.armarDetalle(grupoId, perfilId);
    }

    async hacerAdmin(authId, perfilId, grupoId, miembroId) {
        await this._exigirAdmin(authId, perfilId, grupoId);
        await this._exigirOtroMiembro(grupoId, perfilId, miembroId);
        await grupoAdminRepository.hacerAdmin(grupoId, miembroId);
        return grupoService.armarDetalle(grupoId, perfilId);
    }

    async quitarAdmin(authId, perfilId, grupoId, miembroId) {
        await this._exigirQueSePuedaQuitar(authId, perfilId, grupoId, miembroId);
        if (!await grupoAdminRepository.quitarAdmin(grupoId, perfilId, miembroId)) {
            throw errorSoloAdmin();
        }
        return grupoService.armarDetalle(grupoId, perfilId);
    }

    // Una foto nueva (base64) se sube a Storage y se guarda su URL; si el guardado falla, se borra.
    // Si la foto cambió o se quitó, se borra la anterior.
    async editarGrupo(authId, perfilId, grupoId, cambios) {
        const { grupo } = await this._exigirPermiso(authId, perfilId, grupoId, 'todos_editan');

        const fotoSubida = esFotoEnBase64(cambios.fotoUrl) ? await subirFoto(CARPETA_GRUPOS, cambios.fotoUrl) : null;
        await deshacerFotoSiFalla(fotoSubida,
            () => grupoAdminRepository.editar(grupoId, fotoSubida ? { ...cambios, fotoUrl: fotoSubida } : cambios));
        if (cambios.fotoUrl !== undefined) await borrarFoto(grupo.foto_url);

        return grupoService.armarDetalle(grupoId, perfilId);
    }

    async cambiarPermisos(authId, perfilId, grupoId, permisos) {
        await this._exigirAdmin(authId, perfilId, grupoId);
        await grupoAdminRepository.cambiarPermisos(grupoId, permisos);
        return grupoService.armarDetalle(grupoId, perfilId);
    }
}

export default new GrupoAdminService();
