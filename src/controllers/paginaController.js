import { Router } from "express";
import { fileURLToPath } from "node:url";

// Páginas web que abre el usuario desde un correo (el resto del backend responde JSON)
const PAGINA_RESTABLECER_PASSWORD = fileURLToPath(new URL("../paginas/restablecerPassword.html", import.meta.url));

const router = Router();

router.get("/restablecer-password", (req, res) => {
    // #swagger.ignore = true
    // La dirección lleva el código del correo: que no quede guardada ni viaje a otros sitios
    res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
    res.sendFile(PAGINA_RESTABLECER_PASSWORD);
});

export default router;
