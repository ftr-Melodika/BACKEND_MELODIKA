import { Router } from "express";
import { fileURLToPath } from "node:url";

// Páginas web que abre el usuario desde un correo (el resto del backend responde JSON)
const PAGINA_RESTABLECER_PASSWORD = fileURLToPath(new URL("../paginas/restablecerPassword.html", import.meta.url));

const PAGINA_CONFIRMAR_EMAIL = fileURLToPath(new URL("../paginas/confirmarEmail.html", import.meta.url));

const router = Router();

// La dirección lleva el código del correo: que no quede guardada ni viaje a otros sitios
const enviarPaginaConCodigo = (res, pagina) => {
    res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
    res.sendFile(pagina);
};

router.get("/restablecer-password", (req, res) => {
    // #swagger.ignore = true
    enviarPaginaConCodigo(res, PAGINA_RESTABLECER_PASSWORD);
});

router.get("/confirmar-email", (req, res) => {
    // #swagger.ignore = true
    enviarPaginaConCodigo(res, PAGINA_CONFIRMAR_EMAIL);
});

export default router;
