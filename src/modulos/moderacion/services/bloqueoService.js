// Bloquear vale entre cuentas: alcanza a todos los perfiles de los dos lados.
// - Quien bloquea deja de ver los mensajes del otro en los grupos (lo filtra grupoRepository).
// - Para el bloqueado, los perfiles de quien lo bloqueó no existen (lo aplican los services de amistad),
//   salvo en los grupos que comparten, donde no se le cambia nada.
// No importa los services de amistad ni de grupo: ellos dependen de este.
import BloqueoRepository from '../repositories/bloqueoRepository.js';
import perfilService from '../../perfil/services/perfilService.js';

const bloqueoRepository = new BloqueoRepository();

class BloqueoService {

    async bloquear(authId, perfilId, otroId) {
        const { cuenta } = await perfilService.validarAccesoPerfil(authId, perfilId);
        const otro = await perfilService.obtenerPorId(otroId);
        if (!otro || otro.activo !== true) {
            throw new Error("El perfil no existe");
        }
        if (otro.cuentaId === cuenta.id) {
            throw new Error("No podés bloquearte a vos mismo");
        }
        await bloqueoRepository.bloquear(cuenta.id, otro.cuentaId, otro.id);
        return { perfilId: otro.id, bloqueado: true };
    }

    async desbloquear(authId, perfilId, otroId) {
        const { cuenta } = await perfilService.validarAccesoPerfil(authId, perfilId);
        await bloqueoRepository.desbloquear(cuenta.id, otroId);
        return { perfilId: otroId, bloqueado: false };
    }

    async listarBloqueados(authId, perfilId) {
        const { cuenta } = await perfilService.validarAccesoPerfil(authId, perfilId);
        const filas = await bloqueoRepository.listar(cuenta.id);
        return filas.map(fila => ({
            id: fila.id,
            nombre: fila.nombre,
            username: fila.username,
            bloqueadoEn: fila.created_at,
        }));
    }

    // Consulta interna entre services (sin autenticación)
    async obtenerEntre(perfilId, otroId) {
        const fila = await bloqueoRepository.obtenerEntre(perfilId, otroId);
        return { loBloquee: fila.lo_bloquee, meBloqueo: fila.me_bloqueo };
    }
}

export default new BloqueoService();
