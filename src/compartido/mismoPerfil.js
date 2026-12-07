// Compara dos IDs de perfil sin importar mayúsculas (la app puede mandarlos de cualquier forma)
export const mismoPerfil = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
