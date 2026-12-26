import status from "http-status-codes";
import { Router } from "express";
import CuentaService from "../services/cuentaService.js";
import TerminosService from "../services/terminosService.js";
import validarDatosTerminos from "../validadores/validarDatosTerminos.js";
import validarRegistro from "../validadores/validarDatosRegistro.js";
import validarLogin from "../validadores/validarDatosLogin.js";
import validarRefreshToken from "../validadores/validarDatosRefresh.js";
import validarDatosLogout from "../validadores/validarDatosLogout.js";
import validarCambioPassword from "../validadores/validarCambioPassword.js";
import validarDatosRecuperarPassword from "../validadores/validarDatosRecuperarPassword.js";
import validarDatosRestablecerPassword from "../validadores/validarDatosRestablecerPassword.js";
import validarDatosConfirmarEmail from "../validadores/validarDatosConfirmarEmail.js";
import validarDatosConfirmarEliminacion from "../validadores/validarDatosConfirmarEliminacion.js";
import { limitarPedidos } from "../../../compartido/middlewares/limitarPedidos.js";
import verificarToken, { olvidarToken } from "../../../compartido/middlewares/authMiddleware.js";
import { catchAsync } from "../../../compartido/catchAsync.js";

const router = Router();
const cuentaService = new CuentaService();
const terminosService = new TerminosService();

// La misma respuesta exista o no la cuenta, para no revelar qué emails están registrados
const MENSAJE_RECUPERACION_PEDIDA = "Si hay una cuenta con ese email, te mandamos un enlace para cambiar la contraseña. Revisá también el spam.";

const MENSAJE_REENVIO_PEDIDO = "Si hay una cuenta sin confirmar con ese email, te mandamos otro correo. Revisá también el spam.";

const MENSAJE_ELIMINACION_PEDIDA = "Si hay una cuenta con ese email, te mandamos un enlace para eliminarla. Revisá también el spam. Si nunca confirmaste la cuenta, te va a llegar el correo «Confirmá tu correo»: abrilo y elegí «Eliminar mi cuenta».";

// La página para eliminar la cuenta es pública y cada pedido gasta un correo del mismo cupo que usan el registro
// y la recuperación de contraseña. Cuentan todos los emails, existan o no: el límite no revela nada.
const UNA_HORA_MS = 60 * 60 * 1000;
const limitarEliminacionPorEmail = limitarPedidos({
    maximo: 3,
    duracionMs: UNA_HORA_MS,
    mensaje: "Ya pediste varios enlaces. Revisá tu correo o probá de nuevo en una hora.",
    obtenerClave: (req) => req.body.email.trim().toLowerCase(),
});
const limitarEliminacionEnTotal = limitarPedidos({
    maximo: 20,
    duracionMs: UNA_HORA_MS,
    mensaje: "Estamos recibiendo muchos pedidos. Probá de nuevo en una hora.",
});

// Los datos de la cuenta que ve el frontend (los mismos en el login y en /yo)
const aCuentaPublica = (user) => ({
    id: user.id,
    email: user.email,
    metadata: user.user_metadata,
    proveedor: user.app_metadata?.provider ?? null,
    // true si la cuenta tiene contraseña propia (email); false si entra solo con Google u otro proveedor
    tienePassword: cuentaService.tieneContraseña(user),
});

router.get("/yo", verificarToken, catchAsync(async (req, res) => {
    /* #swagger.tags = ['Cuentas']
       #swagger.summary = 'Datos de la cuenta del token (para entrar con Google u otros proveedores sin pasar por /login)' */
    res.status(status.OK).json({
        success: true,
        message: "Cuenta obtenida correctamente.",
        data: {
            cuenta: aCuentaPublica(req.user)
        }
    });
}));

router.get("/terminos", verificarToken, catchAsync(async (req, res) => {
    /* #swagger.tags = ['Cuentas']
       #swagger.summary = 'Saber si la cuenta aceptó la versión vigente de los términos' */
    const estado = await terminosService.obtenerEstado(req.user.id);

    res.status(status.OK).json({
        success: true,
        message: "Estado de los términos obtenido correctamente.",
        data: estado
    });
}));

router.post("/terminos", verificarToken, validarDatosTerminos, catchAsync(async (req, res) => {
    /* #swagger.tags = ['Cuentas']
       #swagger.summary = 'Aceptar los términos (con la versión que dio GET /terminos)'
       #swagger.requestBody = {
           required: true,
           content: { "application/json": { schema: { type: "object", properties: { version: { type: "string" } } } } }
       } */
    const estado = await terminosService.aceptar(req.user.id, req.body.version);

    res.status(status.OK).json({
        success: true,
        message: "Términos aceptados correctamente.",
        data: estado
    });
}));

router.delete("/yo", verificarToken, catchAsync(async (req, res) => {
    /* #swagger.tags = ['Cuentas']
       #swagger.summary = 'Eliminar la cuenta propia con todos sus perfiles y datos (pide password si la cuenta es de email)'
       #swagger.requestBody = {
           content: { "application/json": { schema: { type: "object", properties: { password: { type: "string" } } } } }
       } */
    await cuentaService.eliminarCuenta(req.user, req.body?.password);
    olvidarToken(req.accessToken);

    res.status(status.OK).json({
        success: true,
        message: "Cuenta eliminada correctamente.",
        data: null
    });
}));

router.put("/yo/password", verificarToken, validarCambioPassword, catchAsync(async (req, res) => {
    /* #swagger.tags = ['Cuentas']
       #swagger.summary = 'Cambiar la contraseña estando logueado (solo cuentas de email)'
       #swagger.requestBody = {
           required: true,
           content: { "application/json": { schema: { type: "object", properties: { passwordActual: { type: "string" }, passwordNueva: { type: "string" } } } } }
       } */
    await cuentaService.cambiarPassword(req.user, req.body.passwordActual, req.body.passwordNueva, req.accessToken);

    res.status(status.OK).json({
        success: true,
        message: "Contraseña actualizada correctamente.",
        data: null
    });
}));

// Sin verificarToken: quien olvidó la contraseña no tiene sesión (si llega un token viejo, se ignora)
router.post("/password/recuperar", validarDatosRecuperarPassword, catchAsync(async (req, res) => {
    /* #swagger.tags = ['Cuentas']
       #swagger.summary = 'Pedir el correo para recuperar la contraseña (responde igual exista o no la cuenta)'
       #swagger.requestBody = {
           required: true,
           content: { "application/json": { schema: { type: "object", properties: { email: { type: "string" } } } } }
       } */
    await cuentaService.solicitarRecuperacionPassword(req.body.email.trim());

    res.status(status.OK).json({
        success: true,
        message: MENSAJE_RECUPERACION_PEDIDA,
        data: null
    });
}));

// La usa la página /restablecer-password: lo que autoriza es el código del correo, no una sesión
router.post("/password/restablecer", validarDatosRestablecerPassword, catchAsync(async (req, res) => {
    /* #swagger.tags = ['Cuentas']
       #swagger.summary = 'Fijar la contraseña nueva con el código del correo (cierra todas las sesiones)'
       #swagger.requestBody = {
           required: true,
           content: { "application/json": { schema: { type: "object", properties: { tokenHash: { type: "string" }, passwordNueva: { type: "string" } } } } }
       } */
    await cuentaService.restablecerPassword(req.body.tokenHash.trim(), req.body.passwordNueva);

    res.status(status.OK).json({
        success: true,
        message: "Contraseña actualizada correctamente.",
        data: null
    });
}));

// Sin verificarToken: quien no confirmó todavía no puede iniciar sesión
router.post("/email/reenviar", validarDatosRecuperarPassword, catchAsync(async (req, res) => {
    /* #swagger.tags = ['Cuentas']
       #swagger.summary = 'Reenviar el correo de confirmación (responde igual exista o no la cuenta)'
       #swagger.requestBody = {
           required: true,
           content: { "application/json": { schema: { type: "object", properties: { email: { type: "string" } } } } }
       } */
    await cuentaService.reenviarConfirmacion(req.body.email.trim());

    res.status(status.OK).json({
        success: true,
        message: MENSAJE_REENVIO_PEDIDO,
        data: null
    });
}));

// La usa la página /confirmar-email: lo que autoriza es el código del correo, no una sesión
router.post("/email/confirmar", validarDatosConfirmarEmail, catchAsync(async (req, res) => {
    /* #swagger.tags = ['Cuentas']
       #swagger.summary = 'Confirmar el correo de una cuenta nueva con el código del mail'
       #swagger.requestBody = {
           required: true,
           content: { "application/json": { schema: { type: "object", properties: { tokenHash: { type: "string" } } } } }
       } */
    await cuentaService.confirmarEmail(req.body.tokenHash.trim());

    res.status(status.OK).json({
        success: true,
        message: "Correo confirmado correctamente.",
        data: null
    });
}));

// Sin verificarToken: es para quien ya no tiene la app
router.post("/eliminacion/solicitar", validarDatosRecuperarPassword, limitarEliminacionPorEmail, limitarEliminacionEnTotal, catchAsync(async (req, res) => {
    /* #swagger.tags = ['Cuentas']
       #swagger.summary = 'Pedir el correo para eliminar la cuenta desde la web (responde igual exista o no la cuenta)'
       #swagger.requestBody = {
           required: true,
           content: { "application/json": { schema: { type: "object", properties: { email: { type: "string" } } } } }
       } */
    await cuentaService.solicitarEliminacion(req.body.email.trim());

    res.status(status.OK).json({
        success: true,
        message: MENSAJE_ELIMINACION_PEDIDA,
        data: null
    });
}));

// La usa la página /eliminar-cuenta: lo que autoriza es el código del correo, no una sesión
router.post("/eliminacion/confirmar", validarDatosConfirmarEliminacion, catchAsync(async (req, res) => {
    /* #swagger.tags = ['Cuentas']
       #swagger.summary = 'Eliminar la cuenta con el código del correo de eliminación pedido hace menos de 70 min (no se puede deshacer)'
       #swagger.requestBody = {
           required: true,
           content: { "application/json": { schema: { type: "object", properties: { tokenHash: { type: "string" } } } } }
       } */
    await cuentaService.confirmarEliminacion(req.body.tokenHash.trim());

    res.status(status.OK).json({
        success: true,
        message: "Cuenta eliminada correctamente.",
        data: null
    });
}));

router.post("/login", validarLogin,catchAsync(async (req, res) => {
    const cuentaIngresada = req.body;
    const { user, ...sesion } = await cuentaService.login(cuentaIngresada.email, cuentaIngresada.password);

    /* #swagger.tags = ['Cuentas']
       #swagger.summary = 'Iniciar sesión'
       #swagger.requestBody = {
           required: true,
           content: { "application/json": { schema: { $ref: "#/components/schemas/LoginUsuario" } } }
       } */
    
    res.status(status.OK).json({
        success: true,
        message: "logueado correctamente",
        data: {
            ...sesion,
            cuenta: aCuentaPublica(user)
        }
    });
}));

router.post("/refresh", validarRefreshToken, catchAsync(async (req, res) => {
    /* #swagger.tags = ['Cuentas']
       #swagger.summary = 'Renovar la sesión usando el refresh token'
       #swagger.requestBody = {
           required: true,
           content: { "application/json": { schema: { $ref: "#/components/schemas/RefreshToken" } } }
       } */
    const { refreshToken } = req.body;

    const sesion = await cuentaService.refrescarSesion(refreshToken.trim());

    res.status(status.OK).json({
        success: true,
        message: "sesión renovada",
        data: sesion
    });
}));

// Sin verificarToken a propósito: cerrar sesión tiene que responder 200 aunque el token ya haya vencido
router.post("/logout", validarDatosLogout, catchAsync(async (req, res) => {
    /* #swagger.tags = ['Cuentas']
       #swagger.summary = 'Cerrar sesión: invalida el refresh token (idempotente, siempre 200)'
       #swagger.parameters['authorization'] = { in: 'header', description: 'Bearer <token de acceso> (opcional si se manda refreshToken)' }
       #swagger.requestBody = {
           content: { "application/json": { schema: { type: "object", properties: { refreshToken: { type: "string" } } } } }
       } */
    const authHeader = req.headers.authorization;
    const accessToken = authHeader?.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;
    const refreshToken = req.body?.refreshToken?.trim() || null;

    if (accessToken) olvidarToken(accessToken);
    await cuentaService.cerrarSesion(accessToken, refreshToken);

    res.status(status.OK).json({
        success: true,
        message: "Sesión cerrada correctamente.",
        data: null
    });
}));

router.post("/registrar", validarRegistro, catchAsync(async (req, res) => {
    const datosRegistro = req.body;
    const { user: usuarioSupabase } = await cuentaService.registrar(datosRegistro);

    /* #swagger.tags = ['Cuentas']
       #swagger.summary = 'Registrar nueva cuenta'
       #swagger.requestBody = {
           required: true,
           content: { "application/json": { schema: { $ref: "#/components/schemas/RegistroUsuario" } } }
       } */

    res.status(status.CREATED).json({
        success: true,
        message: "¡Usuario registrado con éxito!",
        data: {
            usuario: {
                id: usuarioSupabase.id,
                email: usuarioSupabase.email,
            }
        }
    });
}));

export default router;