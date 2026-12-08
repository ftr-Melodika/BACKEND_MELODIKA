// Fila de perfiles -> los únicos datos de otra persona que viajan en solicitudes, amigos e invitaciones
export const aPerfilPublico = (fila) => ({
    id: fila.id,
    nombre: fila.nombre,
    username: fila.username,
    avatarUrl: fila.avatar_url,
});
