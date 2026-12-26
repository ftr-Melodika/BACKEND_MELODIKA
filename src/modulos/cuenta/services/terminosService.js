import status from 'http-status-codes';
import TerminosRepository from '../repositories/terminosRepository.js';
import { errorConEstado } from '../../../compartido/errorConEstado.js';

// Fecha de "Última actualización" de https://melodika.app/terminos. Al cambiar el texto, poner la fecha
// nueva: la app vuelve a pedir la aceptación a todas las cuentas.
export const VERSION_TERMINOS = '2026-12-02';

const terminosRepository = new TerminosRepository();

const aEstadoTerminos = (fila) => {
    if (!fila) throw errorConEstado("Cuenta no encontrada", status.NOT_FOUND);

    const aceptados = fila.terminos_version === VERSION_TERMINOS;
    return {
        aceptados,
        versionVigente: VERSION_TERMINOS,
        aceptadosEn: aceptados ? fila.terminos_aceptados_en : null,
    };
};

class TerminosService {
    async obtenerEstado(authId) {
        return aEstadoTerminos(await terminosRepository.obtener(authId));
    }

    // La app manda la versión que mostró: no se anota la aceptación de un texto que la persona no vio
    async aceptar(authId, version) {
        if (version !== VERSION_TERMINOS) {
            throw errorConEstado("Los términos cambiaron", status.CONFLICT);
        }
        return aEstadoTerminos(await terminosRepository.registrar(authId, version));
    }
}

export default TerminosService;
