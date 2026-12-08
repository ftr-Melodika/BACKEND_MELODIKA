// Las denuncias (con la copia de lo denunciado) se guardan 90 días. Se limpia al arrancar el servidor
// y una vez por día; repetirlo no hace daño.
import DenunciaRepository from '../repositories/denunciaRepository.js';

const DIAS_QUE_SE_GUARDAN = 90;
const UN_DIA_MS = 24 * 60 * 60 * 1000;

const denunciaRepository = new DenunciaRepository();

export async function purgarDenuncias() {
    try {
        await denunciaRepository.borrarAnterioresA(DIAS_QUE_SE_GUARDAN);
    } catch {
        // El repository ya dejó el error en consola; se reintenta al día siguiente
    }
}

export function programarPurgaDenuncias() {
    void purgarDenuncias();
    // unref: este reloj no impide que el proceso termine
    setInterval(purgarDenuncias, UN_DIA_MS).unref();
}
