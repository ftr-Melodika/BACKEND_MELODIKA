// El mensaje de alguien que eliminó su perfil o su cuenta no se borra: queda sin autor y sin texto.
// Nadie puede enviar un mensaje vacío, así que el texto vacío alcanza para reconocerlo.
export const CONTENIDO_MENSAJE_ELIMINADO = '';

export const esMensajeEliminado = (contenido) => contenido === CONTENIDO_MENSAJE_ELIMINADO;
