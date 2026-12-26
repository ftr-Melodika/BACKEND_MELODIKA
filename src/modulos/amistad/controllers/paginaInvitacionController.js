import { Router } from "express";
import { fileURLToPath } from "node:url";
import { enviarPaginaConCodigo } from "../../../compartido/enviarPagina.js";

// Página que abre el link de invitación (el que se comparte por WhatsApp) y pasa a la app
const PAGINA_INVITACION = fileURLToPath(new URL("../paginas/invitacion.html", import.meta.url));

const router = Router();

// Es pública y no consulta la base: quién invita se ve recién adentro de la app, con la sesión iniciada
router.get("/invitar/:token", (req, res) => {
    // #swagger.ignore = true
    enviarPaginaConCodigo(res, PAGINA_INVITACION);
});

export default router;
