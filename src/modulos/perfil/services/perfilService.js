import PerfilRepository, { DIAS_MAXIMOS_SIN_PRACTICAR } from '../repositories/perfilRepository.js';
import CuentaRepository from '../../cuenta/repositories/cuentaRepository.js';
import status from 'http-status-codes';
import { CacheTemporal } from '../../../compartido/cacheTemporal.js';
import { LimiteDeUsos } from '../../../compartido/limiteDeUsos.js';
import { errorConEstado } from '../../../compartido/errorConEstado.js';
import validadores from '../../../compartido/validacion/validadores.js';
import { enviarMail } from '../../../compartido/enviarMail.js';
import { esOfensivo } from '../../../compartido/validacion/filtroOfensivo.js';
import { subirFoto, borrarFoto, deshacerFotoSiFalla, esFotoEnBase64, CARPETA_PERFILES } from '../../../compartido/fotosStorage.js';

const perfilRepository = new PerfilRepository();
const cuentaRepository = new CuentaRepository();

// 1. Subimos la constante de configuración arriba de todo
const MAX_PERFILES = 4; 

// La cuenta de un usuario (su id interno) no cambia, y todas las rutas la buscan para validar el acceso.
// Solo se recuerdan las que existen: una cuenta recién registrada tiene que poder aparecer.
const SEGUNDOS_CACHE_CUENTA = 300;
const cuentasPorAuthId = new CacheTemporal({ duracionMs: SEGUNDOS_CACHE_CUENTA * 1000, maximo: 1000 });

// Mensajes (feedback, reportes, contacto) que puede mandar una cuenta por hora
const MAX_MENSAJES_POR_HORA = 5;
const UNA_HORA_MS = 60 * 60 * 1000;
const limiteMensajes = new LimiteDeUsos({ maximo: MAX_MENSAJES_POR_HORA, ventanaMs: UNA_HORA_MS });

class PerfilService {

    // Casi todas las rutas pasan por acá: usa la consulta liviana. perfilExistente.racha es el valor
    // guardado; la racha vigente se pide con obtenerRacha.
    async validarAccesoPerfil(authId, perfilId) {
        return await this._cargarConAcceso(authId, perfilRepository.obtenerParaAcceso(perfilId));
    }

    async _cargarConAcceso(authId, consultaPerfil) {
        // La cuenta y el perfil no dependen uno del otro: se piden a la vez
        const [cuenta, perfilExistente] = await Promise.all([
            this._obtenerCuentaValidada(authId),
            consultaPerfil,
        ]);

        this._validarEstadoYPermisos(perfilExistente, cuenta.id);

        return { cuenta, perfilExistente };
    }

    async obtenerRacha(perfilId) {
        return await perfilRepository.obtenerRacha(perfilId);
    }

    // Al borrar una cuenta, para que no siga recordada
    olvidarCuenta(authId) {
        cuentasPorAuthId.borrar(authId);
    }

    async _obtenerCuentaValidada(authId) {
        let cuenta = cuentasPorAuthId.obtener(authId);
        if (!cuenta) {
            cuenta = await cuentaRepository.encontrarPorAuthId(authId);
            if (cuenta) cuentasPorAuthId.guardar(authId, cuenta);
        }
        if (!cuenta) {
            console.warn(`PerfilService: no se encontró cuenta local para authId: ${authId}`);
            throw new Error("Cuenta no encontrada");
        }
        return cuenta;
    }

    // 3. Le agregamos el "_" para seguir la convención de helper interno
    _validarEstadoYPermisos(perfilExistente, cuentaId) {
        if (!perfilExistente) {
            throw new Error("El perfil no existe"); // Error 404
        }
        if (perfilExistente.cuentaId !== cuentaId) {
            throw new Error("Acceso denegado al perfil"); // Error 403
        }
        if (perfilExistente.activo === false) {
            throw new Error("El perfil se encuentra eliminado"); // Error 400
        }
    }


    // El perfil se le muestra al usuario, así que trae la racha vigente
    async obtenerPerfil(authId, perfilId) {
        const { perfilExistente } = await this._cargarConAcceso(authId, perfilRepository.obtenerPorId(perfilId));
        return perfilExistente;
    }

    async obtenerPerfiles(authId) {
        const cuenta = await this._obtenerCuentaValidada(authId);
        const perfiles = await perfilRepository.obtenerPorCuentaId(cuenta.id);

        if (perfiles.length === 0) {
            return null;
        }
        return perfiles;
    }
    
    async crearPerfil(authId, datosPerfil) {
        const cuenta = await this._obtenerCuentaValidada(authId);
        const { datos, fotoSubida } = await this._subirFotoNueva(datosPerfil);

        // La comprobación y el alta son una sola operación atómica en el repositorio
        const resultado = await deshacerFotoSiFalla(fotoSubida,
            () => perfilRepository.crearSiHayLugar(cuenta.id, datos, MAX_PERFILES));

        if (resultado.limiteAlcanzado || resultado.nombreDuplicado) {
            await borrarFoto(fotoSubida);
            throw new Error(resultado.limiteAlcanzado ? "Límite de perfiles alcanzado" : "Ya tienes un perfil con este nombre");
        }

        return resultado.perfil;
    }

    // Si avatarUrl trae una foto nueva en base64 (distinta de la guardada), la sube a Storage y la cambia
    // por su URL. fotoSubida es esa URL, o null si no se subió nada.
    async _subirFotoNueva(datosPerfil, fotoGuardada = null) {
        const foto = datosPerfil.avatarUrl;
        const sinFotoNueva = !esFotoEnBase64(foto) || foto === fotoGuardada || datosPerfil.quitar?.includes('avatarUrl');
        if (sinFotoNueva) return { datos: datosPerfil, fotoSubida: null };

        const fotoSubida = await subirFoto(CARPETA_PERFILES, foto);
        return { datos: { ...datosPerfil, avatarUrl: fotoSubida }, fotoSubida };
    }

    // Consultas internas entre services (sin autenticación)
    async buscarActivoPorUsername(username) {
        return await perfilRepository.obtenerActivoPorUsername(username);
    }

    async obtenerPorId(perfilId) {
        return await perfilRepository.obtenerPorId(perfilId);
    }

    async eliminarPerfil(authId, perfilId) {

        const { cuenta, perfilExistente } = await this.validarAccesoPerfil(authId, perfilId);

        const fueEliminado = await perfilRepository.eliminarPerfil(perfilId, cuenta.id);

        if (!fueEliminado) {
            throw new Error("No se pudo completar la operación con los perfiles.");
        }

        await borrarFoto(perfilExistente.avatarUrl);
        return { exito: true };
    }

    async actualizarPerfil(authId, perfilId, datosPerfil) {

        const { cuenta, perfilExistente } = await this.validarAccesoPerfil(authId, perfilId);
        this._exigirFotoValida(datosPerfil.avatarUrl, perfilExistente.avatarUrl);
        this._exigirNombrePermitido(datosPerfil.nombre, perfilExistente.nombre);

        const { datos, fotoSubida } = await this._subirFotoNueva(datosPerfil, perfilExistente.avatarUrl);
        const perfil = await deshacerFotoSiFalla(fotoSubida,
            () => perfilRepository.actualizarPerfil(perfilId, cuenta.id, datos));
        // null: el perfil dejó de existir entre la revisión y el guardado
        if (!perfil) {
            await borrarFoto(fotoSubida);
            return perfil;
        }
        // La foto cambió o se quitó: la anterior ya no la usa nadie
        if (perfil.avatarUrl !== perfilExistente.avatarUrl) await borrarFoto(perfilExistente.avatarUrl);
        return perfil;
    }

    // Un nombre nuevo no puede tener palabras ofensivas. El guardado pasa igual: puede ser de antes del filtro.
    _exigirNombrePermitido(nombreNuevo, nombreGuardado) {
        if (!nombreNuevo || nombreNuevo === nombreGuardado) return;
        if (esOfensivo(nombreNuevo)) {
            throw errorConEstado("Nombre de perfil ofensivo", status.BAD_REQUEST);
        }
    }

    // Una foto nueva tiene que ser JPEG o PNG en base64. La app reenvía siempre la guardada, y esa vale.
    _exigirFotoValida(fotoNueva, fotoGuardada) {
        if (!fotoNueva || fotoNueva === fotoGuardada) return;
        if (!validadores.esFotoPerfilValida(fotoNueva)) {
            throw errorConEstado("La foto de perfil no es válida", status.BAD_REQUEST);
        }
    }

    async chequearRacha(authId, perfilId) {
        await this.validarAccesoPerfil(authId, perfilId);
        const resultado = await perfilRepository.actualizarRachaDiaria(perfilId);

        if (!resultado) {
            throw new Error("Perfil no encontrado para racha");
        }

        let mensajeApp = "";
        let mostrarAnimacion = false;
        let rachaAnterior = resultado.racha;

        if (resultado.dias_pasados === 0) {
            mensajeApp = "¡Ya habías sumado tu racha de hoy! 🔥";
        } else if (resultado.dias_pasados <= DIAS_MAXIMOS_SIN_PRACTICAR) {
            mensajeApp = `¡Excelente! Tu racha subió a ${resultado.racha} 🔥`;
            mostrarAnimacion = true;
            rachaAnterior = resultado.racha - 1;
        } else {
            mensajeApp = "¡Qué bueno verte de nuevo! Empezamos una nueva racha 🔥";
            mostrarAnimacion = true;
            rachaAnterior = 0;
        }

        return {
            exito: true,
            mostrarAnimacion,
            rachaAnterior,
            rachaActual: resultado.racha,
            mensaje: mensajeApp
        };
    }

    // Feedback, reportes y consultas: se envían por mail (no se guardan en la base)
    async registrarMensaje(authId, perfilId, tipo, { categoria, mensaje, nombre, email }) {
        const { cuenta, perfilExistente } = await this.validarAccesoPerfil(authId, perfilId);

        // El cupo es de la cuenta: tener varios perfiles no lo multiplica
        const devolverCupo = limiteMensajes.reservar(cuenta.id);
        if (!devolverCupo) {
            throw errorConEstado("Límite de mensajes alcanzado", status.TOO_MANY_REQUESTS);
        }

        const etiquetas = { feedback: 'Feedback', reporte_error: 'Reporte de error', contacto: 'Contacto' };
        const remitente = nombre || perfilExistente.nombre || perfilExistente.username;
        const asunto = `[Melodika] ${etiquetas[tipo]}${categoria ? ` - ${categoria}` : ''}`;
        const texto = [
            `Tipo: ${etiquetas[tipo]}`,
            categoria ? `Categoría: ${categoria}` : null,
            `Nombre: ${remitente}`,
            email ? `Email: ${email}` : null,
            `Perfil: ${perfilExistente.username || perfilExistente.nombre} (id ${perfilId})`,
            '',
            mensaje,
        ].filter((linea) => linea !== null).join('\n');

        try {
            await enviarMail({ asunto, texto, replyTo: email });
        } catch (error) {
            devolverCupo(); // lo que no se envió no cuenta
            throw error;
        }
        return { enviado: true };
    }
}

export default new PerfilService();