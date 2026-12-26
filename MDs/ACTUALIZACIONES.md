# Actualizaciones

Lo más nuevo va arriba. Cada entrada lleva fecha y hora. Lo que falta hacer está en `PENDIENTES.md`.

## 2026-12-26 01:24 · Publicación, punto 7: el link de invitación se puede tocar en WhatsApp

- `GET` y `POST` de `/api/perfiles/:id/invitacion` devuelven en `url` un link `https://api.melodika.app/invitar/<token>` (antes, `melodika://invitar/<token>`). El campo es el mismo y los tokens ya creados siguen sirviendo.
- Página nueva `/invitar/:token`: muestra "Te invitaron a Melodika" y un botón que abre la app. No consulta la base ni dice quién invita: eso se ve adentro de la app.
- `enviarPaginaConCodigo` pasó de `paginaController.js` a `src/compartido/enviarPagina.js`, porque ahora la usan dos módulos.
- Sin migración ni cambios en el frontend: la app muestra el link que manda el backend, y los `melodika://` compartidos antes siguen abriendo.

## 2026-12-25 · Publicación, punto 6 (parte del backend): aceptación de los términos

- `GET /api/cuentas/terminos` devuelve `{ aceptados, versionVigente, aceptadosEn }`. `POST /api/cuentas/terminos` con `{ version }` la guarda; con una versión vieja responde 409.
- La versión vigente es `VERSION_TERMINOS` (`cuenta/services/terminosService.js`): al cambiar el texto publicado, actualizarla.
- Migración `025_aceptacion_terminos.sql` ya aplicada en la base (25 dic).
- La app ya la pide antes de elegir o crear perfil, también a las cuentas existentes (falta probarlo en el celular). El resto de las rutas no cambia.

## 2026-12-25 · Publicación, punto 11: documentación de la API cerrada en producción

- `/api-docs` solo se muestra fuera de producción. Con `NODE_ENV=production` (ya viene en `render.yaml`) responde 404. En la compu sigue igual.
- Sin migración ni cambios en el frontend.

## 2026-12-24 20:15 · Notas de las pruebas: ritmo de tres canciones y errores del backend

- **Canciones:** Stand By Me, Creep y Knockin' on Heaven's Door tenían mal cuántos compases dura cada acorde. Creep: dos por acorde. Stand By Me: vuelta de 8 (Sol, Sol, Mim, Mim, Do, Re, Sol, Sol). Knockin': Sol y Re comparten compás. Ya cargadas en la base con `npm run seed:canciones` (backup en `backups/`). Los tempos coinciden con lo publicado en internet, salvo Arrancármelo, del que no se encontró fuente.
- **Base de datos cortada o saturada:** ahora responde 503 "No se pudo conectar con la base de datos…" en vez de un 500 genérico, y un pedido espera una conexión libre 10 s como mucho.
- **Cambiar o restablecer contraseña débil:** dice que es demasiado fácil de adivinar (400), no "Intentá de nuevo más tarde".
- **Agregar miembros con datos mal formados:** 400 en vez de 500.
- **Código repetido:** se unificaron la comprobación de "el perfil no existe" y un helper de los mappers.
- Sin migración ni cambios de rutas o campos. La parte de la app está en los documentos del frontend.

## 2026-12-24 17:22 · Documentos ordenados en `MDs/` e informe de pruebas unificado

- Los `.md` de la raíz y de `docs/` pasaron a `MDs/` (los legales, a `MDs/legal/`). En `docs/` quedan `esquema-base.sql` y `borrar-mails-denuncias.gs`. `CLAUDE.md` y las skills no se movieron: dejarían de cargarse.
- Rutas actualizadas en `CLAUDE.md`, skills, `render.yaml`, comentarios del código y el texto del mail de denuncia. Las entradas viejas de este archivo conservan las rutas de su momento.
- `MDs/INFORME_PRUEBAS.md`: lista única de pruebas de la app y el backend (3 al 24/12).
- Sin migración ni cambios de rutas o respuestas. El frontend ordena sus documentos del mismo modo.

## 2026-12-21 · `npm start` vigila solo `src/` y `.env`

- **Antes:** `--watch` también detectaba "cambios" en archivos de `node_modules` (por ejemplo `pg-types` o `iconv-lite`) y reiniciaba el servidor solo. Si un pedido de la app caía en ese momento, se veía "Tuvimos un problema de nuestro lado".
- **Ahora:** `node --use-system-ca --watch-path=src --watch-path=.env src/index.js`. Se reinicia solo al cambiar código de `src/` o el `.env`.
- Sin migración ni cambios en el frontend. Hay que cortar y volver a correr `npm start` para que tome el cambio.

## 2026-12-20 12:04 · Lecciones salteadas como pendientes

**⚠️ Requiere migración antes de usar el backend nuevo:** `npm run migrar -- 024_lecciones_pendientes.sql`. Sin ella, completar u omitir una lección falla. También hay que correrla antes de publicar en Render.

- Una lección omitida deja avanzar (también al curso siguiente), pero queda **pendiente**: el curso no figura `completado` hasta completarla de verdad.
- Cursos (lista, detalle y progreso) suman `aprobado` (todo hecho u omitido) y `pendientes` (cantidad). El curso actual es el primero sin aprobar, así que no se vuelve atrás. Los trofeos y «Cursos terminados» miran `completado`.
- `POST .../lecciones/:leccionId/completar` acepta `motivo` (`salteada` por defecto, o `noMeSalio`) junto con `omitida: true`, y devuelve además `cursoAprobado`. `cursoCompletado` ahora es `false` si el curso tiene pendientes.
- Rutas nuevas: `GET /api/cursos/perfil/:perfilId/pendientes` y `POST /api/cursos/perfil/:perfilId/pendientes/:leccionId/posponer`. `avisar` pasa a `true` tras completar 3 lecciones desde que se omitió o se pospuso.
- **Frontend:** mandar `motivo`, usar `aprobado` para el curso actual y `cursoAprobado` para avisar que se desbloqueó el siguiente, y sumar el aviso en Inicio.

## 2026-12-17 13:10 · Eliminar desde la web una cuenta que nunca se confirmó

- **Antes:** al pedir la eliminación, Supabase le manda a una cuenta sin confirmar el correo de bienvenida ("Confirmá tu correo") y no el de eliminar. La página de ese correo solo dejaba confirmar.
- **Ahora:** la página `/confirmar-email` también ofrece "Eliminar mi cuenta", que abre `/eliminar-cuenta` con el mismo código. Sigue haciendo falta un pedido de eliminación vigente: sin él, no borra nada.
- La respuesta de `POST /api/cuentas/eliminacion/solicitar` aclara qué correo llega si la cuenta nunca se confirmó. Es igual para todos, así que no revela si la cuenta existe.
- **Límite:** el correo sigue siendo el de bienvenida. Lo elige Supabase y no se puede cambiar desde el código.
- Archivos: `paginas/confirmarEmail.html`, `cuentaController.js`, `docs/despliegue.md`. Sin migración ni cambios en la app.
- [x] Probado con correos reales y el navegador de un celular: eliminar y confirmar funcionan. Tests 794/794.

## 2026-12-15 22:00 · Fotos de perfiles y grupos en Supabase Storage

**⚠️ Todos tienen que actualizar su `.env`** (y Render, antes de publicar). Variables que tiene que tener hoy el `.env` del backend:
- `SUPABASE_SERVICE_KEY` **(nueva)**: clave secreta de Supabase (Project Settings → API Keys → `sb_secret_...` o, en las claves viejas, `service_role`). Sin ella, cualquier foto nueva responde 503 "No pudimos guardar la foto. Probá de nuevo en un rato." Da acceso total a la base: pasarla solo por un medio privado, nunca en el repo ni en un chat.
- `SMTP_USER`, `SMTP_PASS` y `MAIL_DESTINO`: las del mail de denuncias y consultas (ya las usaba el código; ver `docs/despliegue.md`).
- Las de siempre: `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_KEY`.
`docs/despliegue.md` y `render.yaml` ya incluyen `SUPABASE_SERVICE_KEY`.

**Migración y script (ya corridos en la base el 15/12):**
- `npm run migrar -- 023_bucket_fotos.sql`: crea el bucket público `fotos` (JPEG, PNG y WebP, hasta 200 KB).
- `npm run fotos:storage`: pasó a Storage las 6 fotos de perfiles que estaban en base64 (ningún grupo tenía foto). Se puede volver a correr: solo toma las que sigan en base64. Con `-- --simular` solo cuenta.

**Qué cambió:**
- Crear un perfil (`POST /api/perfiles`), editarlo (`PUT /api/perfiles/:id`) y editar un grupo (`PATCH /api/perfiles/:id/grupos/:grupoId`) siguen recibiendo la foto como data URI. Ahora el backend la sube a Storage con un nombre nuevo y guarda su URL pública. Si el guardado falla, la foto subida se borra.
- Al cambiar o quitar la foto (de un perfil o de un grupo) se borra el archivo anterior. Al eliminar un perfil o una cuenta se borran sus fotos. Si un borrado falla, la operación sigue y queda anotado en el log.
- Las listas (amigos, solicitudes, ranking del grupo, mis grupos) ya no llevan fotos en base64: llevan URLs cortas.

**Para la app (frontend):** los campos se llaman igual (`avatarUrl`, `fotoUrl`, `avatar_url` en el ranking). Ahora traen URLs como `https://<proyecto>.supabase.co/storage/v1/object/public/fotos/perfiles/<uuid>.jpg`. Cada URL es para siempre (cada foto nueva tiene otro nombre), así que se puede guardar en el celular sin vencimiento. Algunos perfiles viejos tienen URLs de otros sitios. Para borrar la foto: `quitar: ["avatarUrl"]` en perfiles y `fotoUrl: null` en grupos. Error nuevo al subir: 503 con el mensaje de arriba, sin `codigo`.

## 2026-12-15 · El enlace de eliminar cuenta solo sirve si se pidió la eliminación

**Requiere migración:** `npm run migrar -- 022_solicitudes_eliminacion.sql` (tabla nueva, no toca datos). **Ya aplicada** en la base el 15/12; publicar este backend recién ahora (antes de la migración, pedir la eliminación daría error).

El correo de "confirmar cuenta" y el de "eliminar cuenta" usan el mismo tipo de código en Supabase, así que el código de confirmar podía borrar una cuenta si llegaba a `/eliminacion/confirmar`. Ahora:
- `POST /api/cuentas/eliminacion/solicitar` anota el pedido (hash SHA-256 del email en minúsculas, no el email) con vencimiento a los 70 minutos y borra los pedidos vencidos. Solo lo anota si Supabase mandó el correo (cuenta existente y sin límite de envíos), para que no se pueda llenar la tabla con pedidos falsos. La respuesta es la misma en todos los casos, así que no revela si la cuenta existe.
- `POST /api/cuentas/eliminacion/confirmar`, después de validar el código, exige un pedido vigente para el email del dueño del código y lo gasta. Si no hay: cierra la sesión que abrió el código, no borra nada y responde 400 "Este enlace no sirve para eliminar la cuenta. Pedí uno nuevo desde la página de eliminación." (sin `codigo`).
- Los 70 minutos tienen que ser iguales o mayores que la duración del enlace en Supabase (panel: Authentication → Email → "Email OTP Expiration", 1 h por defecto): **verificarlo en el panel**.
- Los enlaces de eliminación pedidos antes de aplicar la migración dejan de servir: hay que pedir uno nuevo.
- Sin cambios en la app ni en las plantillas de Supabase; la página web de eliminación ya muestra el mensaje del servidor.
- Resuelve el pendiente "Revisar que el código de un correo solo sirva para la acción para la que se pidió" (08/12).

## 2026-12-15 · Un nombre viejo ofensivo ya no traba la edición del perfil

Al editar un perfil (`PUT /api/perfiles/:id`), el filtro de palabras ofensivas revisa el nombre **solo si cambió** respecto del guardado. Antes, un nombre guardado antes del filtro impedía cambiar la foto, el país o cualquier otro dato si la app reenviaba el nombre. Si el nombre nuevo es ofensivo, la respuesta es la misma que antes: 400 "El nombre tiene palabras que no están permitidas." El formato del nombre se sigue revisando en el validador. No requiere migración. La app ya manda solo los campos que cambiaron; no cambia ningún contrato.
- Resuelve el pendiente "Un nombre ofensivo guardado antes del filtro impide guardar cualquier cambio de ese perfil" (08/12).

## 2026-12-09 · Mensajes de error en voseo

Los dos únicos mensajes de error que todavía usaban "tú" ahora usan voseo. Se cambió solo el texto: los status y los códigos siguen iguales. No requiere migración ni cambios en el frontend, porque la app no compara estos textos.
- "No tienes permisos para modificar este perfil." → "No tenés permisos para modificar este perfil." (403, `erroresComunes.js`)
- "Ya tienes un perfil con este nombre. Elegí…" → "Ya tenés un perfil con este nombre. Elegí…" (409, `perfilErrores.js`)

## 2026-12-09 · Menos datos al crear cuenta y perfil

- `POST /api/cuentas/registrar`: ahora solo exige `email`, `password`, `nombre` y `fecha_nacimiento`. `apellido` y `telefono` ya no se piden ni se guardan (si la app los sigue mandando, se ignoran).
- `POST /api/perfiles`: solo es obligatorio `username`. `nombre` pasa a ser opcional (si no viene, se usa el username como nombre) y `fecha_nacimiento` pasa a ser opcional (si viene, se sigue controlando el formato y los 13 años). `pais`, `genero`, `avatarUrl` y `esZurdo` siguen opcionales.
- No requiere migración. Frontend: puede quitar los campos de apellido, teléfono y (en el perfil) nombre y fecha de las pantallas.

## 2026-12-09 · Registro de edad: perfiles solo para 13 años o más

- `POST /api/perfiles`: `fecha_nacimiento` pasa a ser **obligatoria** ("La fecha de nacimiento es obligatoria.") y si la persona tiene menos de 13 años responde 400 "Melodika es para personas de 13 años o más. No podés usar esta fecha de nacimiento."
- `PUT /api/perfiles/:id`: si se manda `fecha_nacimiento` de alguien de menos de 13 años, el mismo 400. Sin fecha, no se controla (los perfiles que ya existían no quedan trabados).
- `POST /api/cuentas/registrar`: `fecha_nacimiento` pasa a ser **obligatoria** (sin ella: "Todos los campos son obligatorios."), con el mismo control de formato y de 13 años. **No se guarda**: el validador la borra del body después de controlarla. Swagger actualizado. Una app vieja que no la manda ya no puede registrar cuentas.
- La edad se calcula con la fecha UTC; quien nació un 29/2 cumple el 1/3 en años no bisiestos.

Archivos: `src/compartido/validacion/validadores.js` (`EDAD_MINIMA`, `cumpleEdadMinima`), `src/compartido/validacion/comunes.js` (mensajes), `src/modulos/perfil/validadores/validarDatosPerfil.js`, `src/modulos/cuenta/validadores/validarDatosRegistro.js`, `swagger.js` / `swagger-output.json`, tests en `tests/compartido/validadores.test.js`, `middlewares.test.js`, `filtroOfensivo.test.js`, `tests/modulos/perfil/perfilController.test.js` y `tests/modulos/cuenta/cuentaController.test.js`. Sin migraciones.

## 2026-12-08 19:45 · Optimización del backend y unión con el trabajo por módulos

**Resumen.** Se analizó todo el backend y se corrigieron errores, riesgos de pérdida de datos, lentitudes y código repetido. Ese trabajo partió de una copia anterior a la organización por módulos, así que al final se fusionó con `main`. Requiere las migraciones `020` y `021` (**ya aplicadas** en la base). La app necesita este backend publicado para "Quitar" foto, género y país.

### Seguridad y sesiones
| Qué cambió | De qué sirve |
|---|---|
| Cada renovación de sesión usa su propio cliente de Supabase | Dos personas que renovaban a la vez podían cruzarse la sesión |
| Si Supabase falla, se responde 503 "No pudimos conectarnos" (rutas protegidas, renovar, iniciar sesión, registrarse, contraseña) | Un corte ya no cierra la sesión de todos ni dice "contraseña incorrecta" |
| `/refresh` contesta a los 8 s como máximo | La app deja de esperar a los 10 s |
| Cambiar la contraseña cierra las otras sesiones; la actual sigue | Un dispositivo ajeno queda afuera |
| Se rechaza el token vacío; foto, fecha y nombre se validan de verdad | Menos datos inválidos y menos errores 500 |
| Los nombres solo admiten letras latinas (con tildes, ü, ç, ã) | Con letras de otros alfabetos se esquivaba el filtro de insultos |
| Máximo 5 mensajes al equipo por cuenta y hora | Nadie puede llenar el correo |

### Cursos, canciones y contenido
- Cada lección tiene una **clave fija**: renumerar o renombrar ya no borra avances. Toda lección nueva lleva `clave` y no se cambia (ver `docs/temario-definitivo.md`).
- Los seeds no borran lecciones con progreso ni canciones con favoritas o estrellas sin `--forzar`, y guardan respaldo. Las lecciones y canciones se recargan igual que antes (`npm run seed:cursos`, `seed:canciones`); `--simular` ensaya sin guardar.
- No se pueden completar lecciones de cursos bloqueados (403). Un curso con lecciones hechas se ve abierto.
- El cierre del curso se decide dentro de la misma transacción.

### Perfiles, amistades, grupos y rankings
- Foto, género y país se borran solo con `quitar: ["avatarUrl","genero","pais"]` en `PUT /api/perfiles/:id`. Ausente, `null` o `""` no cambian nada.
- Ruta nueva: `GET /api/perfiles/:id/solicitudes/conteo` → `data: { recibidas }`, para la campanita.
- En grupos "solo admins", un miembro común no puede invitar al ranking (403).
- Salir de un grupo del que no sos parte responde 403 (antes 200).
- Quitar admin, expulsar y agregar miembros se revisan con el grupo bloqueado: dos acciones a la vez ya no dejan el grupo sin admin ni devuelven a un expulsado.
- Los mensajes se guardan en orden, así la consulta de mensajes nuevos no saltea ninguno.

### Cambios que ve la app
- Errores con `codigo`: `NO_SOS_MIEMBRO` (403, ahora con el mensaje "No formás parte de este grupo.") y `LECCION_YA_COMPLETADA` (400).
- Mensaje nuevo si el cambio de contraseña no se pudo confirmar (503): "No pudimos confirmar el cambio. Probá entrar con la contraseña nueva antes de intentarlo otra vez."
- `GET /api/cuentas/` ya no existe. El registro ya no trae `data.cuenta`.
- `POST .../racha` suma `message`; `DELETE /api/perfiles/:id` suma `data: null`; `DELETE .../amistades/:amistadId` suma `data.amistadId`.

### Velocidad y limpieza
- Menos consultas al pedir mensajes, listar cursos, controlar el acceso a un perfil y administrar grupos.
- Se quitaron 5 librerías sin uso (`bcrypt`, `jsonwebtoken`, `postgres`, `@supabase/ssr`, `supabase`), métodos y archivos sin uso.
- `npm test` ya no se conecta a la base real.
- `docs/esquema-base.sql`: referencia de la estructura de la base (no es una migración).

### Base de datos
- `020_ejercicios_clave.sql` (clave por lección) y `021_username_libre.sql` (el username de un perfil dado de baja queda libre). **Aplicadas** el 08/12, cuando todavía se llamaban `018_ejercicios_clave` y `019_username_libre`; se renumeraron al fusionar. No hace falta volver a correrlas.
- Se recargaron los cursos para guardar las claves (respaldo en `backups/`).
- Se asignó admin a 3 grupos que no tenían ninguno.

### Fusión con la organización por módulos
Donde los dos trabajos resolvían lo mismo quedó la versión de `main`: borrado real de perfiles, relevo de admin por antigüedad en el grupo, tope de 50 y sus mensajes. Denunciar, bloquear, eliminar la cuenta desde la web, el filtro de palabras y los mensajes eliminados no cambiaron.

### Cómo se probó
- 762 pruebas automáticas, con Node 24 y Node 22.
- 152 comprobaciones con el servidor local contra la base real y cuentas temporales (borradas al terminar): sesión, contraseña en dos dispositivos, perfiles, cursos, canciones, amistades, grupos, rankings, bloquear, denunciar y borrar cuentas.
- No se probó: ningún envío de correo, el ingreso con Google, celulares reales ni carga con muchos usuarios a la vez.

## 2026-12-07 22:13 · Filtro de palabras ofensivas
- Si un texto tiene insultos graves, odio, contenido sexual explícito o amenazas, no se guarda: 400 "… tiene palabras que no están permitidas."
- Se aplica al mensaje de grupo, al nombre y username del perfil, al nombre y descripción del grupo y al nombre del ranking.
- Lo cotidiano ("boludo", "mierda") pasa. La lista se edita en `src/compartido/validacion/palabrasOfensivas.js`.
- No revisa fotos ni lo que ya estaba guardado.
- Sin migraciones. Rutas y campos sin cambios. Frontend: nada, ya muestra el mensaje.

## 2026-12-07 15:03 · El grupo no queda sin admin (rama `pendientes-lanzamiento`)
- Si el único admin elimina su cuenta o su perfil, pasa a ser admin el integrante más antiguo.
- Migración `019_fecha_ingreso_grupo.sql` aplicada (agrega `chat_participantes.created_at`).
- Quienes ya estaban en un grupo quedan con la misma fecha: entre ellos se elige uno cualquiera.
- Los grupos que ya estaban sin admin no cambian.
- Sin cambios en rutas ni respuestas. Frontend: nada.

## 2026-12-07 14:27 · Eliminar la cuenta desde la web (rama `pendientes-lanzamiento`)
- Página pública `GET /eliminar-cuenta`: se escribe el email, llega un enlace y se confirma con un botón. Sirve también para cuentas de Google.
- Rutas nuevas: `POST /api/cuentas/eliminacion/solicitar` (`{ email }`, responde igual exista o no la cuenta) y `POST /api/cuentas/eliminacion/confirmar` (`{ tokenHash }`).
- Límite: 3 pedidos por hora por email y 20 en total (429). Está en `compartido/middlewares/limitarPedidos.js`.
- `docs/borrar-mails-denuncias.gs`: script de Gmail que borra los avisos de denuncias a los 90 días. Cómo activarlo: `docs/moderacion.md`.
- Sin migraciones. Requiere la plantilla Magic Link en Supabase (`docs/despliegue.md`). `DELETE /api/cuentas/yo` no cambia. Frontend: nada obligatorio.

## 2026-12-07 14:09 · Denunciar y bloquear (rama `pendientes-lanzamiento`)
- Migración `018_denuncias_bloqueos.sql` aplicada. Solo agrega las tablas `bloqueos` y `denuncias`.
- Denunciar: `POST /api/perfiles/:id/grupos/:grupoId/mensajes/:mensajeId/denuncia` y `POST /api/perfiles/:id/denuncias/:otroId`, con `{ motivo, detalle }`. Motivos: spam, acoso, odio, sexual, violencia, otro. Repetida: 409. Más de 20 por día: 429.
- Bloquear: `GET /api/perfiles/:id/bloqueados`, `PUT` y `DELETE .../bloqueados/:otroId`. Vale entre cuentas enteras y corta la amistad.
- Quien bloquea deja de ver los mensajes del otro en los grupos (también en `ultimoMensaje`). Para el bloqueado, el otro no existe (perfil, usuario y link dan 404), salvo en los grupos que comparten.
- Campos nuevos: `miembros[].bloqueado` en el grupo y `bloqueado` en `GET .../social/:otroId`.
- La copia de lo denunciado se borra a los 90 días y queda anónima si la persona elimina su perfil o cuenta. El mail de aviso no dice quién es.
- Cómo revisar una denuncia: `docs/moderacion.md`. Swagger regenerado. Faltan las pantallas en el frontend.

## 2026-12-07 13:54 · Tope de 50 por grupo y orden (rama `pendientes-lanzamiento`)
- `POST .../grupos/:grupoId/miembros`: el tope de 50 ahora cuenta el total del grupo, no cada tanda. Si no entran todos, responde 409 y no agrega a nadie.
- Los grupos que ya pasaban de 50 no pierden gente, pero no suman nueva.
- `Perfiles.js` ahora es `Perfil.js` y `mismoPerfil` está en `src/compartido/`.
- `docs/legal/`: lugar para la política de privacidad y las condiciones de uso, sin redactar.
- Temario: tildado lo que ya está en el código.
- Sin migraciones. Frontend: mostrar el mensaje del 409 y sumar un botón directo "Agregar amigos" en la pestaña Miembros del chat.

## 2026-12-07 00:51 · Código organizado por módulo (sin cambios de comportamiento)
- `src/modulos/<modulo>/` junta todo lo de cada tema, separado en `controllers/`, `services/`, `repositories/` (y `validadores/`, `errores/`, etc. donde hace falta): `cuenta`, `perfil`, `amistad`, `grupo`, `ranking`, `curso`, `cancion`.
- Lo que usan todos está en `src/compartido/`. `src/database/` y `src/index.js` no se movieron.
- Los tests siguen la misma forma (`tests/modulos/`, `tests/compartido/`).
- `PerfilesRepository.js` ahora se llama `perfilRepository.js`.
- CLAUDE.md actualizado con la nueva organización.
- Sin cambios en rutas, respuestas ni Swagger. Sin migraciones. El frontend no tiene que hacer nada.
- Las ramas anteriores a este cambio (como la de denunciar y bloquear) hay que rehacerlas sobre esta estructura.

## 2026-12-06 18:51 · Mensajes de quien elimina: se vacían, no se borran (reemplaza esa parte de las dos entradas de abajo)
- Al eliminar cuenta o perfil, sus mensajes de grupo (también las invitaciones a ranking) quedan sin texto y sin autor; el texto se borra de la base.
- Cada mensaje y cada `ultimoMensaje` suman `eliminado` (`true`/`false`). Si es `true`: `contenido` vacío y `remitente` / `remitenteNombre` en null. `tipo` no cambia.
- Los cursores `antes`/`despues` siguen funcionando.
- Sin migraciones. El frontend lo muestra como "Usuario eliminado" y "Mensaje eliminado" (ya está en su `main`).

## 2026-12-06 18:17 · Eliminar perfil borra de verdad
- `DELETE /api/perfiles/:id` ya no desactiva el perfil: lo borra con su progreso, amistades, favoritas y mensajes. No se puede deshacer y su username queda libre.
- Rankings y grupos vacíos: igual que al eliminar la cuenta.
- Sin cambios en rutas ni respuestas. Sin migraciones. Swagger regenerado.
- Los perfiles dados de baja antes de este cambio quedan como estaban.
- Recomendado en el frontend: que el aviso diga qué se borra.

## 2026-12-06 17:44 · Eliminar cuenta: mensajes y rankings
- `DELETE /api/cuentas/yo` ahora borra también los mensajes de grupo de la cuenta (antes quedaban sin autor).
- Rankings: igual que al salir de un grupo, pasan a otro participante o se borran si no queda nadie.
- Todo va en una transacción y el token usado deja de aceptarse al instante.
- Sin cambios en rutas ni respuestas. Sin migraciones. Sin cambios en el frontend.
- Reglas decididas: un grupo sin integrantes se conserva oculto (la rama local `fix-grupos-huerfanos` no se integra). Cuando existan las denuncias, se guarda una copia anónima del mensaje denunciado por 90 días y se avisa en la app y en la política de privacidad.
- Falta: la página web para pedir el borrado que exige Google Play.

## 2026-12-03 · El único admin no puede salir
- `DELETE .../salir` responde 409 ("designá otro admin antes de salir") si sos el único admin y quedan integrantes. Si estás solo, podés salir.
- Un grupo todavía puede quedar sin admins si el único admin elimina su perfil o su cuenta.

## 2026-12-03 · Grupos sin admins, nombres repetidos y limpieza
- Si un grupo queda sin admins activos, "solo admins envían" deja de aplicar y todos pueden escribir.
- Dos grupos pueden llamarse igual (migración `016`).
- Borrados `chats.es_privado`, `chats.codigo`, `chats.requiere_aprobacion` y la tabla `chat_solicitudes` (migración `017`; no tenían datos).
- `016` y `017` aplicadas. Cualquier copia del backend sin estos cambios falla en las rutas de grupos: actualizar antes de usarla.

## 2026-12-03 · Buscador entre mis grupos
- `GET .../grupos/mios?q=texto` filtra mis grupos por nombre del grupo, o por nombre o usuario de otro integrante. Sin `q` responde igual que antes.

## 2026-12-03 · Los grupos dejan de ser públicos (reemplaza parte de las dos entradas de abajo)
- Cada persona ve solo sus grupos y se entra únicamente cuando alguien de adentro la agrega desde sus amigos.
- Sacados: `GET .../grupos/buscar`, `POST .../unirse`, `POST .../unirse-con-codigo`, `POST .../codigo`, los pedidos de ingreso, `esPrivado` (al crear, en ajustes y en las respuestas), `codigo`, `requiereAprobacion`, `solicitudes` y `solicitudPendiente`.
- El detalle de un grupo ajeno responde 403.
- Quedan sin uso en la base `chats.es_privado`, `chats.codigo`, `chats.requiere_aprobacion` y la tabla `chat_solicitudes`.
- El frontend tiene que quitar el buscador y las pantallas de unirse.

## 2026-12-03 · Ajustes de grupo estilo WhatsApp
- Foto del grupo (`fotoUrl` en el `PATCH`, data URI hasta 200.000 caracteres).
- `PATCH .../ajustes` (solo admins): `soloAdminsEnvian`, `todosEditan`, `todosAgregan`, `requiereAprobacion`, `esPrivado`. `POST .../codigo` genera un código nuevo.
- Con aprobación, unirse deja un pedido (`unido: false`, `solicitudPendiente: true`); los admins lo aceptan (`POST .../solicitudes/:solicitanteId/aceptar`) o rechazan (`DELETE`). Lo que agrega un miembro común también queda pendiente. `salir` cancela el propio pedido.
- Detalle del grupo suma `fotoUrl`, `permisos`, `puedeEnviar`, `puedeEditar`, `puedeAgregar`, `solicitudPendiente` y `solicitudes`; las listas suman `fotoUrl`.
- Los valores por defecto dejan todo como antes. Migración `015` aplicada. Falta la pantalla en el frontend.

## 2026-12-03 · Admins de grupo (endpoints nuevos)
- Bajo `/api/perfiles/:id/grupos/:grupoId`, solo para admins: `PATCH` (nombre y descripción), `POST /miembros` (`{ miembroIds }`, solo amigos), `DELETE /miembros/:miembroId`, `POST` y `DELETE /miembros/:miembroId/admin`.
- A quien creó el grupo, mientras sea admin, no se lo puede sacar ni quitar el admin. Sobre uno mismo no se puede (para irse está Salir).
- A quien sacan no puede volver solo, ni con el código, hasta que un admin lo agregue (403).
- El detalle del grupo suma `esAdmin` y `miembros[].esCreador`.
- Migración `014` aplicada. Swagger regenerado. Falta la pantalla en el frontend.

## 2026-12-03 · Nombre de perfil único e índice repetido
- Migración `012`: una cuenta no puede tener dos perfiles activos con el mismo nombre. Ahora también al editar (responde 409). Los perfiles dados de baja no cuentan.
- Migración `013`: borrado el índice repetido `idx_progreso_curso`.
- Las dos están aplicadas en la base.
- Grupos, decidido: no tienen dueño sino admins. Si se van todos, el grupo queda sin admin y no se borra (hoy ya es así).

## 2026-12-03 22:20 · Cursos nuevos según el temario definitivo
- 13 cursos y 58 clases según `docs/temario-definitivo.md`, sin videos. Ya cargados en la base.
- Todos los alumnos arrancan de cero. Respaldo de lo anterior: `backups/cursos-2026-12-04T00-37-21-904Z.json`.
- Rutas, campos y respuestas sin cambios. Sin migraciones.
- `docs/temario-guitarra.md` quedó como documento viejo.
- Diferencia con el temario: el rasgueo abajo-arriba se muestra sin puntaje en la app.
- A confirmar con las grabaciones: tempos de Horse With No Name, El fantasma y Cuando no estás.

## 2026-12-02 15:24 · Prueba completa con cuentas reales
- Se probó contra Supabase con 2 cuentas de prueba (ya borradas, sin datos sobrantes): sesión y logout, perfiles, cursos y lecciones, canciones, amistades, grupos, mensajes y rankings.
- Resultado: sin errores 500. Crear 6 perfiles a la vez deja exactamente 4. Completar la última lección dos veces a la vez paga el XP una sola vez. Tras el logout, `/refresh` con ese token da 401 y las otras sesiones siguen vivas. La racha vencida se muestra en 0 sin modificar la base.
- Hallazgo pendiente: ver `PENDIENTES.md`.

## 2026-12-02 15:15 · Cerrar sesión de verdad (nuevo endpoint)
- `POST /api/cuentas/logout`: invalida el refresh token en Supabase, así `/refresh` deja de funcionar con él.
- Body opcional `{ refreshToken }`. El token de acceso va en `Authorization` (también opcional).
- Siempre responde 200 `{ success, message, data: null }`, aunque el token esté vencido o ya cerrado. Solo da 400 si `refreshToken` no es texto.
- Cierra solo la sesión de ese dispositivo, no las demás.
- Pedido por el chat del frontend. Tests: 608 en verde. Swagger regenerado.

## 2026-12-02 15:03 · Pendientes menores
- Rutas inexistentes responden 404 en JSON (`Ruta no encontrada.`).
- CORS configurable con la variable opcional `CORS_ORIGENES`; sin ella queda abierto como antes.
- `rankingService.editar` valida sus datos (400 si son inválidos).
- Una sola instancia de `CursoService`.

## 2026-12-02 14:58 · Refactor en 3 pasos (rama `refactor-pasos-1-2-3`)
- **Validadores:** un pedido vacío o con tipos raros da 400 en vez de 500. IDs de cursos, lecciones (UUID) y canciones validados.
- **Errores:** renovar sesión inválida da 401 con mensaje propio; "Curso no encontrado" da 404.
- **Capas:** el login con Supabase pasa a `authRepository`; los services se piden datos entre sí, sin entrar a repositories ajenos.
- **Atómico:** crear perfil (máximo 4 aunque se toque dos veces rápido) y completar lección (lección + cierre de curso juntos). Transacciones unificadas en `enTransaccion`.
- **Rachas:** se calculan al leer (0 si venció) y ya no se hace un `UPDATE` en cada lectura. El número que ve la app es el mismo.
- Rutas, campos y respuestas de éxito sin cambios. Sin migraciones.
