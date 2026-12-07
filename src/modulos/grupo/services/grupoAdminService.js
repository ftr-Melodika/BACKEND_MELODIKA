// Administración de un grupo (como en WhatsApp). Los permisos del grupo pueden dejar que cualquier
// miembro edite los datos o agregue gente; todo lo demás es solo de admins.
// A quien creó el grupo, mientras sea admin, no se lo puede sacar ni quitarle el admin.
// Si no queda ningún admin, el grupo sigue existiendo y nadie puede administrarlo.
import GrupoAdminRepository from '../repositories/grupoAdminRepository.js';
import GrupoRepository from '../repositories/grupoRepository.js';
import grupoService from './grupoService.js';
import perfilService from '../../perfil/services/perfilService.js';
import { ROL_ADMIN } from '../helpers/rolesGrupo.js';
import { mismoPerfil } from '../../../compartido/mismoPerfil.js';

const grupoAdminRepository = new GrupoAdminRepository();
const grupoRepository = new GrupoRepository();

class GrupoAdminService {

    // Pasa quien es admin y, si el grupo lo permite (columna `abiertoATodos`), cualquier miembro
    async _exigirPermiso(authId, perfilId, grupoId, abiertoATodos = null) {
        await perfilService.validarAccesoPerfil(authId, perfilId);
        const grupo = await grupoService.exigirMembresia(grupoId, perfilId);
        const yo = await grupoAdminRepository.obtenerMiembro(grupoId, perfilId);
        const esAdmin = yo?.rol === ROL_ADMIN;
        if (!esAdmin && grupo[abiertoATodos] !== true) {
            throw new Error("Solo un admin del grupo puede hacer esto");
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
            throw new Error("Solo un admin puede volver a agregar a esa persona");
        }
        const { lleno } = await grupoAdminRepository.agregarMiembros(grupoId, miembroIds);
        if (lleno) {
            throw new Error("El grupo está lleno");
        }
        return grupoService.obtenerGrupo(authId, perfilId, grupoId);
    }

    async sacarMiembro(authId, perfilId, grupoId, miembroId) {
        await this._exigirQueSePuedaQuitar(authId, perfilId, grupoId, miembroId);
        await grupoAdminRepository.expulsar(grupoId, miembroId);
        return grupoService.obtenerGrupo(authId, perfilId, grupoId);
    }

    async hacerAdmin(authId, perfilId, grupoId, miembroId) {
        await this._exigirAdmin(authId, perfilId, grupoId);
        await this._exigirOtroMiembro(grupoId, perfilId, miembroId);
        await grupoAdminRepository.hacerAdmin(grupoId, miembroId);
        return grupoService.obtenerGrupo(authId, perfilId, grupoId);
    }

    async quitarAdmin(authId, perfilId, grupoId, miembroId) {
        await this._exigirQueSePuedaQuitar(authId, perfilId, grupoId, miembroId);
        await grupoAdminRepository.quitarAdmin(grupoId, miembroId);
        return grupoService.obtenerGrupo(authId, perfilId, grupoId);
    }

    async editarGrupo(authId, perfilId, grupoId, cambios) {
        await this._exigirPermiso(authId, perfilId, grupoId, 'todos_editan');
        await grupoAdminRepository.editar(grupoId, cambios);
        return grupoService.obtenerGrupo(authId, perfilId, grupoId);
    }

    async cambiarPermisos(authId, perfilId, grupoId, permisos) {
        await this._exigirAdmin(authId, perfilId, grupoId);
        await grupoAdminRepository.cambiarPermisos(grupoId, permisos);
        return grupoService.obtenerGrupo(authId, perfilId, grupoId);
    }
}

export default new GrupoAdminService();
