import DenunciaRepository from '../repositories/denunciaRepository.js';
import perfilService from '../../perfil/services/perfilService.js';
import grupoService from '../../grupo/services/grupoService.js';
import { esMensajeEliminado } from '../../grupo/helpers/mensajeEliminado.js';
import { enviarMail } from '../../../compartido/enviarMail.js';

const denunciaRepository = new DenunciaRepository();

const MAX_DENUNCIAS_POR_DIA = 20;
// Principio fijo del asunto: con él se encuentran estos mails para borrarlos a los 90 días
const ASUNTO_DENUNCIA = '[Melodika] Denuncia';

// Aviso al equipo. No lleva nombres ni usuarios: si la persona elimina su cuenta, el mail no dice quién era
// (eso se mira en la tabla `denuncias` con el número). Si falla, la denuncia igual queda guardada.
const avisarDenuncia = async (denunciaId, { tipo, contenido, motivo, detalle }) => {
    try {
        await enviarMail({
            asunto: `${ASUNTO_DENUNCIA} de ${tipo} (${motivo})`,
            texto: [
                `Denuncia: ${denunciaId}`,
                `Motivo: ${motivo}`,
                `Detalle: ${detalle ?? '-'}`,
                ...(contenido ? ['', 'Texto denunciado:', contenido] : []),
                '',
                'Cómo revisarla: docs/moderacion.md',
            ].join('\n'),
        });
    } catch {
        // enviarMail ya dejó el error en consola
    }
};

class DenunciaService {

    async denunciarMensaje(authId, perfilId, grupoId, mensajeId, { motivo, detalle }) {
        const { cuenta } = await perfilService.validarAccesoPerfil(authId, perfilId);
        await grupoService.exigirMembresia(grupoId, perfilId);

        const mensaje = await denunciaRepository.obtenerMensaje(grupoId, mensajeId);
        if (!mensaje?.remitente_id || esMensajeEliminado(mensaje.contenido)) {
            throw new Error("Mensaje no encontrado");
        }
        if (mensaje.remitente_cuenta_id === cuenta.id) {
            throw new Error("No podés denunciar tu propio mensaje");
        }

        return this._registrar(cuenta.id, {
            tipo: 'mensaje',
            denuncianteId: perfilId,
            denunciadoId: mensaje.remitente_id,
            grupoId,
            mensajeId,
            contenido: mensaje.contenido,
            motivo,
            detalle,
        });
    }

    async denunciarPerfil(authId, perfilId, otroId, { motivo, detalle }) {
        const { cuenta } = await perfilService.validarAccesoPerfil(authId, perfilId);
        const otro = await perfilService.obtenerPorId(otroId);
        if (!otro || otro.activo !== true) {
            throw new Error("El perfil no existe");
        }
        if (otro.cuentaId === cuenta.id) {
            throw new Error("No podés denunciarte a vos mismo");
        }

        return this._registrar(cuenta.id, {
            tipo: 'perfil', denuncianteId: perfilId, denunciadoId: otro.id, motivo, detalle,
        });
    }

    async _registrar(cuentaId, datos) {
        if (await denunciaRepository.contarDelDia(cuentaId) >= MAX_DENUNCIAS_POR_DIA) {
            throw new Error("Demasiadas denuncias en un día");
        }
        const { denuncia, repetida } = await denunciaRepository.crear(datos);
        if (repetida) {
            throw new Error("Ya hiciste esta denuncia");
        }
        // El denunciado se eliminó entre que se buscó y se guardó
        if (!denuncia) {
            throw new Error("El perfil no existe");
        }

        // Sin await: el mail tarda y no tiene que demorar la respuesta
        void avisarDenuncia(denuncia.id, datos);
        return { id: denuncia.id, createdAt: denuncia.created_at };
    }
}

export default new DenunciaService();
