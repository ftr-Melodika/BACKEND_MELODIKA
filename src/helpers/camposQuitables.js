// Datos del perfil que se pueden borrar. Se piden aparte, en `quitar`, porque la app manda esos campos
// siempre (vacíos si no los tiene): un null por sí solo no borra nada.
export const CAMPOS_QUITABLES = ['avatarUrl', 'genero', 'pais'];
