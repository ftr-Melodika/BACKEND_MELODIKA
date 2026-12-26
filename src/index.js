import 'dotenv/config';
import express from "express";
import cors from "cors";
import compression from "compression";
import fs from "fs";
import swaggerUi from "swagger-ui-express";

import cuentaController from "./modulos/cuenta/controllers/cuentaController.js";
import perfilController from "./modulos/perfil/controllers/perfilController.js";
import amistadController from "./modulos/amistad/controllers/amistadController.js";
import grupoController from "./modulos/grupo/controllers/grupoController.js";
import rankingController from "./modulos/ranking/controllers/rankingController.js";
import cursoController from "./modulos/curso/controllers/cursoController.js";
import moderacionController from "./modulos/moderacion/controllers/moderacionController.js";
import cancionController from "./modulos/cancion/controllers/cancionController.js";
import paginaController from "./modulos/cuenta/controllers/paginaController.js";
import paginaInvitacionController from "./modulos/amistad/controllers/paginaInvitacionController.js";
import { programarPurgaDenuncias } from "./modulos/moderacion/services/purgaDenuncias.js";
import { errorHandler } from "./compartido/middlewares/errorHandler.js";
import { opcionesCors } from "./compartido/configCors.js";
import { documentacionHabilitada, RUTA_DOCUMENTACION } from "./compartido/configDocumentacion.js";

const app = express();
const port = process.env.PORT || 3000;

// Sin CORS_ORIGENES queda abierto a todos; con la variable, solo esos orígenes web
app.use(cors(opcionesCors()));
// Respuestas comprimidas (gzip): los JSON de cursos, canciones y rankings pesan mucho menos por la red
app.use(compression());
// 2mb: la foto de perfil llega como data URI (JPEG 256x256 en base64) dentro de avatarUrl
app.use(express.json({ limit: '2mb' }));

app.use("/api/cuentas", cuentaController);
app.use("/api/perfiles", amistadController);
app.use("/api/perfiles", grupoController);
app.use("/api/perfiles", rankingController);
app.use("/api/perfiles", moderacionController);
app.use("/api/perfiles", perfilController);
app.use("/api/cursos", cursoController);
app.use("/api/canciones", cancionController);
app.use(paginaController);
app.use(paginaInvitacionController);

app.get('/', (req, res) => {
    res.send('Hello World!');
});

// En producción la ruta no existe y cae en el 404 de abajo
if (documentacionHabilitada()) {
    const swaggerDocument = JSON.parse(fs.readFileSync('./swagger-output.json', 'utf-8'));
    app.use(RUTA_DOCUMENTACION, swaggerUi.serve, swaggerUi.setup(swaggerDocument));
}

// Cualquier ruta que no exista responde en JSON, como el resto de la API
app.use((req, res) => {
    res.status(404).json({ success: false, message: "Ruta no encontrada." });
});

app.use(errorHandler);

app.listen(port, () => {
    console.log(`Listening on http://localhost:${port}`);
    programarPurgaDenuncias();
});

