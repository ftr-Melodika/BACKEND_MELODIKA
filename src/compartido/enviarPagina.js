// Páginas web cuya dirección lleva un código (de un correo o de una invitación): que no quede guardada ni viaje a otros sitios
export const enviarPaginaConCodigo = (res, pagina) => {
    res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
    res.sendFile(pagina);
};
