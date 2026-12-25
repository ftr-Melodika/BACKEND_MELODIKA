// Devuelve el perfil de otra persona si existe y no está eliminado
export function exigirPerfilActivo(perfil) {
    if (!perfil || perfil.activo !== true) {
        throw new Error("El perfil no existe");
    }
    return perfil;
}
