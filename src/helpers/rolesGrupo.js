// Valores de chat_participantes.rol (migración 004)
export const ROL_ADMIN = 'admin';
export const ROL_MIEMBRO = 'miembro';

// En un grupo de "solo admins envían", los demás no pueden publicar nada en el chat.
// `grupo` es la fila de grupoRepository.obtenerPorId, vista por quien quiere publicar.
export const puedePublicarEnGrupo = (grupo) => grupo.solo_admins_envian !== true || grupo.mi_rol === ROL_ADMIN;
