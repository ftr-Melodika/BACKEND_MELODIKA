# Actualizaciones

Lo más nuevo va arriba. Cada entrada lleva fecha y hora.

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
- Hallazgo pendiente: ver la sección Pendiente.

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

## Pendiente
- Probar denunciar y bloquear con dos cuentas reales.
- Eliminar la cuenta desde la web: configurar la plantilla Magic Link, probar con cuentas reales y cargar la dirección en Play Console (`docs/despliegue.md`).
- Al publicar en Render, mails de denuncias y consultas (el código ya está): crear una contraseña de aplicación en el Gmail que envía (https://myaccount.google.com/apppasswords, pide verificación en dos pasos), cargar `SMTP_USER`, `SMTP_PASS` y, si los recibe otra casilla, `MAIL_DESTINO`, y hacer una denuncia de prueba para ver que llegue.
- Después de eso, activar el script que borra los mails de denuncias (`docs/moderacion.md`).
- Denunciar grupos (nombre, foto, descripción): para después.
- Redactar `docs/legal/` antes de publicar.
- Si se suman mensajes sin texto (foto, audio), cambiar cómo se detecta un mensaje eliminado: hoy es "contenido vacío" (`grupo/helpers/mensajeEliminado.js`).
- Vigilar las dependencias entre módulos para que no terminen en círculo a medida que la app crezca.
- Confirmar de oído: tempos de Horse With No Name, Será, El fantasma y Cuando no estás, y compases de When I Was Your Man.
- Probar los mensajes eliminados con dos celulares.
- Confirmar el backend publicado (`https://api.melodika.app`).
