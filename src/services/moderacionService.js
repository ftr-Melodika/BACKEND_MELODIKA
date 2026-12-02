import ModeracionRepository, { DENUNCIA_REPETIDA } from '../repositories/moderacionRepository.js';
import perfilService from './perfilService.js';
import grupoService from './grupoService.js';
import { enviarMail } from '../helpers/enviarMail.js';

const moderacionRepository = new ModeracionRepository();

const mismoPerfil = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();

// Aviso al equipo para que revise la denuncia. Si el mail falla, la denuncia igual queda guardada.
const avisarDenuncia = async ({ denunciaId, grupoId, mensaje, motivo, detalle, denunciante }) => {
    try {
        await enviarMail({
            asunto: `Denuncia en el chat (${motivo})`,
            texto: [
                `Denuncia: ${denunciaId}`,
                `Grupo: ${grupoId}`,
                `Mensaje: ${mensaje.id}`,
                `Denunciado: @${mensaje.remitente_username ?? 'perfil eliminado'} (${mensaje.remitente_id})`,
                `Denunció: @${denunciante.username} (${denunciante.id})`,
                `Motivo: ${motivo}`,
                `Detalle: ${detalle ?? '-'}`,
                '',
                'Texto denunciado:',
                mensaje.contenido,
            ].join('\n'),
        });
    } catch {
        // enviarMail ya dejó el error en consola
    }
};

class ModeracionService {

    async denunciarMensaje(authId, perfilId, grupoId, mensajeId, { motivo, detalle }) {
        const { perfilExistente } = await perfilService.validarAccesoPerfil(authId, perfilId);
        await grupoService.exigirMembresia(grupoId, perfilId);

        const mensaje = await moderacionRepository.obtenerMensaje(grupoId, mensajeId);
        if (!mensaje) {
            throw new Error("Mensaje no encontrado");
        }
        if (mensaje.remitente_id && mismoPerfil(mensaje.remitente_id, perfilId)) {
            throw new Error("No podés denunciar tu propio mensaje");
        }

        const denuncia = await moderacionRepository.crearDenuncia({
            denuncianteId: perfilId,
            denunciadoId: mensaje.remitente_id,
            grupoId,
            mensajeId,
            contenido: mensaje.contenido,
            motivo,
            detalle,
        });
        if (denuncia === DENUNCIA_REPETIDA) {
            throw new Error("Ya denunciaste este mensaje");
        }

        // Sin await: el mail tarda y no tiene que demorar la respuesta
        void avisarDenuncia({
            denunciaId: denuncia.id, grupoId, mensaje, motivo, detalle,
            denunciante: { id: perfilId, username: perfilExistente?.username },
        });
        return { id: denuncia.id, createdAt: denuncia.created_at };
    }

    async bloquear(authId, perfilId, otroId) {
        await perfilService.validarAccesoPerfil(authId, perfilId);
        if (mismoPerfil(perfilId, otroId)) {
            throw new Error("No podés bloquearte a vos mismo");
        }
        await moderacionRepository.bloquear(perfilId, otroId);
        return { perfilId: otroId, bloqueado: true };
    }

    async desbloquear(authId, perfilId, otroId) {
        await perfilService.validarAccesoPerfil(authId, perfilId);
        await moderacionRepository.desbloquear(perfilId, otroId);
        return { perfilId: otroId, bloqueado: false };
    }

    async listarBloqueados(authId, perfilId) {
        await perfilService.validarAccesoPerfil(authId, perfilId);
        const filas = await moderacionRepository.listarBloqueados(perfilId);
        return filas.map(fila => ({
            id: fila.id,
            nombre: fila.nombre,
            username: fila.username,
            bloqueadoEn: fila.created_at,
        }));
    }
}

export default new ModeracionService();
