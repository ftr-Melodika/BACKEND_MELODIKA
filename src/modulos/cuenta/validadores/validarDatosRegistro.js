import validadores from '../../../compartido/validacion/validadores.js';
import { rechazar } from '../../../compartido/validacion/comunes.js';

const validarRegistro = (req, res, next) => {
    const { email, password, nombre, apellido, telefono } = req.body ?? {};

    
    if (!email || !password || !nombre || !apellido || !telefono) {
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
        return rechazar(res, 'El nombre debe tener al menos 3 letras y no contener números ni símbolos.');
    }

    if (!validadores.esNombreValido(apellido)) {
        return rechazar(res, 'El apellido debe tener al menos 3 letras y no contener números ni símbolos.');
    }

    if (!validadores.esTelefonoValido(telefono)) {
        return rechazar(res, 'El teléfono debe contener entre 10 y 15 números válidos');
    }
    

    next(); 
};

export default validarRegistro;