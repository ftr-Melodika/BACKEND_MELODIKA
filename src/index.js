import 'dotenv/config';
import express from "express";
import cors from "cors";
import compression from "compression";
import fs from "fs";
import swaggerUi from "swagger-ui-express";

import cuentaController from "./controllers/cuentaController.js";
import perfilController from "./controllers/perfilController.js";
import amistadController from "./controllers/amistadController.js";
import grupoController from "./controllers/grupoController.js";
import rankingController from "./controllers/rankingController.js";
import cursoController from "./controllers/cursoController.js";
import cancionController from "./controllers/cancionController.js";
import paginaController from "./controllers/paginaController.js";
import { errorHandler } from "./middlewares/errorHandler.js";
import { opcionesCors } from "./helpers/configCors.js";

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
app.use("/api/perfiles", perfilController);
app.use("/api/cursos", cursoController);
app.use("/api/canciones", cancionController);
app.use(paginaController);

app.get('/', (req, res) => {
    res.send('Hello World!');
});

const swaggerDocument = JSON.parse(fs.readFileSync('./swagger-output.json', 'utf-8'));
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

// Cualquier ruta que no exista responde en JSON, como el resto de la API
app.use((req, res) => {
    res.status(404).json({ success: false, message: "Ruta no encontrada." });
});

app.use(errorHandler);

app.listen(port, () => {
    console.log(`Listening on http://localhost:${port}`);
});

