// Orígenes web permitidos, separados por coma en CORS_ORIGENES
// (ej. "https://miapp.com,http://localhost:8081"). Sin la variable queda abierto a todos,
// como antes. La app móvil no usa CORS: esto solo protege a quien llama desde un navegador.
export const leerOrigenesPermitidos = (valor = process.env.CORS_ORIGENES) => {
    if (typeof valor !== 'string') return [];
    return valor.split(',').map((origen) => origen.trim()).filter(Boolean);
};

export const opcionesCors = (valor = process.env.CORS_ORIGENES) => {
    const origenes = leerOrigenesPermitidos(valor);
    return origenes.length > 0 ? { origin: origenes } : {};
};
