import validadores from '../../../compartido/validacion/validadores.js';
import { rechazar, mensajeNombreInvalido, MENSAJE_FECHA_INVALIDA, mensajeMenorDeEdad } from '../../../compartido/validacion/comunes.js';

const validarRegistro = (req, res, next) => {
    const { email, password, nombre, apellido, telefono, fecha_nacimiento } = req.body ?? {};

    if (!email || !password || !nombre || !apellido || !telefono || !fecha_nacimiento) {
        return rechazar(res, 'Todos los campos son obligatorios.');
    }
    
    if (!validadores.esEmailValido(email)) {
        return rechazar(res, 'El formato del email no es válido.');
    }
    
    const errorPassword = validadores.mensajeErrorPassword(password);
    if (errorPassword) {
        return rechazar(res, errorPassword);
    }

    if (!validadores.esNombreValido(nombre)) {
        return rechazar(res, mensajeNombreInvalido('nombre'));
    }

    if (!validadores.esNombreValido(apellido)) {
        return rechazar(res, mensajeNombreInvalido('apellido'));
    }

    if (!validadores.esTelefonoValido(telefono)) {
        return rechazar(res, 'El teléfono debe contener entre 10 y 15 números válidos');
    }

    // La fecha solo sirve para bloquear a menores: se controla y no se guarda
    if (!validadores.esFechaValida(fecha_nacimiento)) {
        return rechazar(res, MENSAJE_FECHA_INVALIDA);
    }
    if (!validadores.cumpleEdadMinima(fecha_nacimiento)) {
        return rechazar(res, mensajeMenorDeEdad(validadores.EDAD_MINIMA));
    }
    delete req.body.fecha_nacimiento;

    // Se guardan sin los espacios de las puntas
    req.body.nombre = nombre.trim();
    req.body.apellido = apellido.trim();
    req.body.telefono = String(telefono).trim();

    next(); 
};

export default validarRegistro;