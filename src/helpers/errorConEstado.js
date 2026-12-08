// Error con el código HTTP que corresponde: el mapper del módulo decide el mensaje para el usuario
export const errorConEstado = (mensaje, codigoEstado) => Object.assign(new Error(mensaje), { status: codigoEstado });
