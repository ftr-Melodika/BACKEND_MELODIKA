// Fragmentos SQL para quedarse solo con quienes tienen el perfil activo: los perfiles dados de baja
// siguen en las tablas del grupo y del ranking, pero no cuentan.

export const joinPerfilActivo = (columna, alias = 'p') =>
    `JOIN perfiles ${alias} ON ${alias}.id = ${columna} AND ${alias}.activo = true`;

// Integrantes activos de los grupos (alias cp y p)
export const MIEMBROS_ACTIVOS = `chat_participantes cp ${joinPerfilActivo('cp.perfil_id')}`;

// De una tabla del ranking (con chat_id y perfil_id) quedan quienes siguen en el grupo con perfil activo
export const joinMiembroActivo = (alias) => `
    JOIN chat_participantes cp ON cp.chat_id = ${alias}.chat_id AND cp.perfil_id = ${alias}.perfil_id
    ${joinPerfilActivo('cp.perfil_id')}`;
