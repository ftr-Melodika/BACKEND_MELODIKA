---
name: endpoint-nuevo
description: Receta completa para agregar o cambiar un endpoint del backend de Melodika (migración, repository, service, controller con ruta y Swagger, validador, mapper de errores, tests, ACTUALIZACIONES y aviso al frontend). Usar al crear una ruta nueva, un módulo nuevo, o al cambiar lo que recibe o devuelve una ruta existente.
---

# Endpoint nuevo (o cambio de contrato)

Capas: `controllers → services → repositories`, todo dentro de `src/modulos/<modulo>/` (CLAUDE.md §4 y §5). Seguir los pasos en orden.

## 0. Antes de escribir
- Es algo nuevo: confirmar con AskUserQuestion la ruta, el método, qué recibe, qué devuelve y qué errores tiene, salvo que ya lo hayan pedido explícitamente. Si cambia una ruta o un campo existente, preguntar siempre.
- Si hace falta saber cómo lo va a usar la app (qué campos lee, qué manda), preguntarle al chat de FRONTEND_MELODIKA (CLAUDE.md §3), sin pedir permiso.
- Buscar qué se puede reutilizar: validadores de `src/compartido/validacion/`, helpers del módulo y `src/compartido/errores/erroresComunes.js`.
- Si se trata de cursos o lecciones, leer antes `MDs/temario-definitivo.md`.

## 1. Migración (solo si cambian tablas)
- Archivo nuevo `src/database/migrations/NNN_descripcion.sql` con el número siguiente al último (`ls src/database/migrations`). Actualizar en CLAUDE.md §10 cuál es el último.
- Que no rompa datos: `ADD COLUMN ... DEFAULT`, `IF NOT EXISTS`. Si borra o transforma datos de usuarios, preguntar antes.
- Nunca editar una migración ya aplicada.

## 2. Repository (`repositories/xxxRepository.js`)
- Único lugar con SQL: `pool` y consultas parametrizadas (`$1`), nunca texto concatenado.
- `try/catch` + `manejarErrorDB(error, MENSAJES_ERROR_DB.X)`. Si falta la constante, agregarla en `src/compartido/errores/mensajesErrorDB.js`.
- Si corre dentro de la transacción de otro repository (recibe `client`), va en `transacciones/`.

## 3. Service (`services/xxxService.js`)
- Reglas de negocio. Comprobar siempre que el perfil es del usuario (`perfilService.validarAccesoPerfil(authId, perfilId)` o el equivalente del módulo).
- Errores: `throw new Error("Texto")` (con `.status` si corresponde). El texto final para el usuario lo pone el mapper, no el service.

## 4. Validador (`validadores/validarDatosXxx.js`)
- Middleware que valida params, query y body, y responde directo con `res.status(400).json({ success: false, message })`. Mensajes con voseo.

## 5. Controller y ruta (`controllers/xxxController.js`)
- La ruta se declara en el `router` del controller (ver `grupoController.js`). Las rutas fijas (`/mios`) van antes que las con parámetro (`/:grupoId`).
- Cadena: `verificarToken`, validadores y `catchAsync(async (req, res) => ...)`. Sin lógica de negocio ni SQL.
- Comentario Swagger dentro del handler: `#swagger.tags`, `#swagger.summary` (y `#swagger.parameters` si hay query).
- Respuesta: `res.status(status.OK | status.CREATED).json({ success: true, message: "...", data })`.
- Si es un módulo nuevo: registrar el controller en `src/index.js`.

## 6. Mapper de errores (`errores/<modulo>Errores.js`)
- Agregar un caso por cada texto nuevo lanzado en el service, en el mapper de **su** módulo: `{ codigoEstado, mensajeUsuario }` (y `codigo` si la app tiene que reconocer el caso).
- Módulo nuevo: crear su mapper y registrarlo en `resolveErrorMapper` de `src/compartido/middlewares/errorHandler.js`, con las rutas más específicas primero.

## 7. Tests (`tests/modulos/<modulo>/`)
- Un test por capa tocada, siguiendo los existentes (`grupoService.test.js`, `grupoController.test.js`…) y las ayudas de `tests/_ayudas/` (`poolFalso.js`, `appControlador.js`).
- Cubrir el caso que sale bien, los errores de validación y el acceso a un perfil ajeno.
- `npm test`: tienen que pasar todos.

## 8. Probar y documentar
- `npm run swagger` para regenerar `swagger-output.json`.
- Probar en `http://localhost:3000/api-docs` con un token de `/api/cuentas/login`, incluido un caso de error.
- Entrada en `MDs/ACTUALIZACIONES.md`: qué cambió, si requiere migración (y el comando `npm run migrar -- NNN_x.sql`) y qué tiene que hacer el frontend.

## 9. Avisar
- Mandarle al chat de FRONTEND_MELODIKA, por SendMessage y sin que lo pida, la ruta, el método, el body, la forma de `data` y los `codigo` de error.
- Respuesta al usuario en dos bloques (CLAUDE.md §1), contando qué se probó y qué migración hay que correr.
