import GrupoRepository from '../repositories/grupoRepository.js';
import amistadService from '../../amistad/services/amistadService.js';
import perfilService from '../../perfil/services/perfilService.js';
import { mismoPerfil } from '../../../compartido/mismoPerfil.js';
import { ROL_ADMIN, puedePublicarEnGrupo } from '../helpers/rolesGrupo.js';
import { esMensajeEliminado } from '../helpers/mensajeEliminado.js';

const grupoRepository = new GrupoRepository();

const MENSAJE_NO_ENCONTRADO = "Mensaje no encontrado";

// Los campos se copian uno por uno: acá no viaja avatarUrl (hay fotos de más de 100 KB y el
// chat se consulta cada pocos segundos) ni cuentaId, fecha de nacimiento o género.
const aMensaje = (fila, perfilId) => ({
    id: fila.id,
    tipo: fila.tipo,
    contenido: fila.contenido,
    createdAt: fila.created_at,
    remitente: fila.remitente_id
        ? { id: fila.remitente_id, nombre: fila.remitente_nombre, username: fila.remitente_username }
        : null,
    esMio: mismoPerfil(fila.remitente_id, perfilId),
    eliminado: esMensajeEliminado(fila.contenido),
});

class GrupoService {

    // A un grupo solo se entra cuando alguien de adentro te agrega: no hay búsqueda ni códigos
    // La pertenencia se consulta en cada llamada: no depende de lo que recuerde el cliente
    async _obtenerGrupo(grupoId, perfilId) {
        const grupo = await grupoRepository.obtenerPorId(grupoId, perfilId);
        if (!grupo) {
            throw new Error("Grupo no encontrado");
        }
        return grupo;
    }

    async exigirMembresia(grupoId, perfilId) {
        const grupo = await this._obtenerGrupo(grupoId, perfilId);
        if (!grupo.unido) {
            throw new Error("No sos miembro de este grupo");
        }
        return grupo;
    }

    async _exigirMensaje(grupoId, mensajeId) {
        if (!await grupoRepository.existeMensaje(grupoId, mensajeId)) {
            throw new Error(MENSAJE_NO_ENCONTRADO);
        }
    }

    // Quien no es miembro no ve nada del grupo. También la usa grupoAdminService, que ya validó el perfil.
    async armarDetalle(grupoId, perfilId) {
        const grupo = await this.exigirMembresia(grupoId, perfilId);
        const miembros = await grupoRepository.listarMiembros(grupoId, perfilId);
        const esAdmin = miembros.some(m => mismoPerfil(m.id, perfilId) && m.rol === ROL_ADMIN);
        return {
            id: grupo.id,
            nombre: grupo.nombre,
            descripcion: grupo.descripcion,
            totalMiembros: grupo.total_miembros,
            esCreador: mismoPerfil(grupo.creador_id, perfilId),
            esAdmin,
            fotoUrl: grupo.foto_url ?? null,
            permisos: {
                soloAdminsEnvian: grupo.solo_admins_envian === true,
                todosEditan: grupo.todos_editan === true,
                todosAgregan: grupo.todos_agregan === true,
            },
            // Lo que puede hacer quien está mirando, ya resuelto
            puedeEnviar: esAdmin || grupo.solo_admins_envian !== true,
            puedeEditar: esAdmin || grupo.todos_editan === true,
            puedeAgregar: esAdmin || grupo.todos_agregan === true,
            unido: true,
            miembros: miembros.map(m => ({ ...m, esCreador: mismoPerfil(grupo.creador_id, m.id) })),
        };
    }

    async listarMisGrupos(authId, perfilId, texto = null) {
        await perfilService.validarAccesoPerfil(authId, perfilId);
        const filas = await grupoRepository.listarDePerfil(perfilId, texto);
        return filas.map(fila => ({
            id: fila.id,
            nombre: fila.nombre,
            descripcion: fila.descripcion,
            totalMiembros: fila.total_miembros,
            esCreador: mismoPerfil(fila.creador_id, perfilId),
            fotoUrl: fila.foto_url ?? null,
            ultimoMensaje: fila.ultimo_created_at
                ? {
                    contenido: fila.ultimo_contenido,
                    createdAt: fila.ultimo_created_at,
                    remitenteNombre: fila.ultimo_remitente_nombre,
                    eliminado: esMensajeEliminado(fila.ultimo_contenido),
                }
                : null,
        }));
    }

    // Solo se puede sumar directo a amigos aceptados (y con perfil activo)
    async exigirQueSeanAmigos(perfilId, miembroIds) {
        if (miembroIds.length === 0) return;
        const amigos = await amistadService.filtrarAmigos(perfilId, miembroIds);
        if (amigos.length !== miembroIds.length) {
            throw new Error("Solo podés agregar a tus amigos");
        }
    }

    async crearGrupo(authId, perfilId, nombre, descripcion, miembroIds = []) {
        await perfilService.validarAccesoPerfil(authId, perfilId);
        await this.exigirQueSeanAmigos(perfilId, miembroIds);
        const grupoId = await grupoRepository.crear(perfilId, nombre, descripcion, miembroIds);
        return this.armarDetalle(grupoId, perfilId);
    }

    async obtenerGrupo(authId, perfilId, grupoId) {
        await perfilService.validarAccesoPerfil(authId, perfilId);
        return this.armarDetalle(grupoId, perfilId);
    }

    async salir(authId, perfilId, grupoId) {
        await perfilService.validarAccesoPerfil(authId, perfilId);
        await this.exigirMembresia(grupoId, perfilId);
        const { unicoAdmin } = await grupoRepository.quitarMiembro(grupoId, perfilId);
        if (unicoAdmin) {
            throw new Error("Sos el único admin del grupo");
        }
        return { grupoId, unido: false };
    }

    async listarMensajes(authId, perfilId, grupoId, { limite, despues, antes }) {
        await perfilService.validarAccesoPerfil(authId, perfilId);
        await this.exigirMembresia(grupoId, perfilId);

        if (despues) {
            const posteriores = await grupoRepository.listarMensajesPosteriores(grupoId, perfilId, limite, despues);
            if (!posteriores) {
                throw new Error(MENSAJE_NO_ENCONTRADO);
            }
            return {
                mensajes: posteriores.filas.map(fila => aMensaje(fila, perfilId)),
                hayMasAnteriores: posteriores.hayAnteriores,
            };
        }

        if (antes) {
            await this._exigirMensaje(grupoId, antes);
        }
        // Se pide uno de más para saber si quedan anteriores sin hacer otra consulta
        const filas = await grupoRepository.listarMensajesRecientes(grupoId, perfilId, limite + 1, antes);
        return {
            mensajes: filas.slice(0, limite).reverse().map(fila => aMensaje(fila, perfilId)),
            hayMasAnteriores: filas.length > limite,
        };
    }

    async enviarMensaje(authId, perfilId, grupoId, contenido) {
        const { perfilExistente } = await perfilService.validarAccesoPerfil(authId, perfilId);
        const grupo = await this.exigirMembresia(grupoId, perfilId);
        if (!puedePublicarEnGrupo(grupo)) {
            throw new Error("Solo los admins pueden enviar mensajes");
        }

        const fila = await grupoRepository.crearMensaje(grupoId, perfilId, contenido);
        return aMensaje({
            ...fila,
            remitente_nombre: perfilExistente.nombre,
            remitente_username: perfilExistente.username,
        }, perfilId);
    }
}

export default new GrupoService();
