import { Router } from "express";
import { fileURLToPath } from "node:url";
import { enviarPaginaConCodigo } from "../../../compartido/enviarPagina.js";

// Páginas web que abre el usuario, casi siempre desde un correo (el resto del backend responde JSON)
const PAGINA_RESTABLECER_PASSWORD = fileURLToPath(new URL("../paginas/restablecerPassword.html", import.meta.url));

const PAGINA_CONFIRMAR_EMAIL = fileURLToPath(new URL("../paginas/confirmarEmail.html", import.meta.url));

const PAGINA_ELIMINAR_CUENTA = fileURLToPath(new URL("../paginas/eliminarCuenta.html", import.meta.url));

const router = Router();

router.get("/restablecer-password", (req, res) => {
    // #swagger.ignore = true
    enviarPaginaConCodigo(res, PAGINA_RESTABLECER_PASSWORD);
});

router.get("/confirmar-email", (req, res) => {
    // #swagger.ignore = true
    enviarPaginaConCodigo(res, PAGINA_CONFIRMAR_EMAIL);
});

// Pública: es la dirección que se carga en Google Play. Sin código pide el enlace; con el código del correo, confirma.
router.get("/eliminar-cuenta", (req, res) => {
    // #swagger.ignore = true
    enviarPaginaConCodigo(res, PAGINA_ELIMINAR_CUENTA);
});

export default router;
