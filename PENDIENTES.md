# Pendientes

Lo que falta hacer o probar en el backend. Cuando algo se resuelve, se borra de acá y se cuenta en `ACTUALIZACIONES.md`.

## Antes de publicar en Render
- Correr la migración `024_lecciones_pendientes.sql` en la base, si todavía no se corrió (`npm run migrar -- 024_lecciones_pendientes.sql`). Sin ella, completar u omitir una lección falla.
- Cargar en Render las variables del `.env`: `SUPABASE_SERVICE_KEY` (nueva desde el 15/12), `SMTP_USER`, `SMTP_PASS` y, si los recibe otra casilla, `MAIL_DESTINO` (`docs/despliegue.md`).
- Mails de denuncias y consultas (el código ya está): crear una contraseña de aplicación en el Gmail que envía (https://myaccount.google.com/apppasswords, pide verificación en dos pasos) y hacer una denuncia de prueba para ver que llegue.
- Después de eso, activar el script que borra los mails de denuncias (`docs/moderacion.md`).
- Confirmar que la versión de Node sea la 22 y que el despliegue termine bien.
- Confirmar que el backend publicado responde en `https://api.melodika.app`.
- Revisar en el panel de Supabase (Authentication → Email → "Email OTP Expiration") que el enlace no dure más de 70 minutos.
- Eliminar la cuenta desde la web: configurar la plantilla Magic Link y cargar la dirección en Play Console (`docs/despliegue.md`).
- Redactar `docs/legal/politica-privacidad.md` y `docs/legal/terminos.md` (hoy dicen "Pendiente de redactar").

## Pruebas con celulares y correos reales
- Denunciar y bloquear en dos celulares (por la API ya se probó el 08/12; el mail de aviso no).
- Mensajes eliminados con dos celulares.
- En el celular: cambio de contraseña, borrar foto, género y país, y la campanita.
- Correos de recuperar contraseña, denuncia y contacto (confirmar cuenta y eliminar desde la web ya se probaron con correos reales el 17/12).
- En Swagger, `PUT /api/perfiles/:id` con un nombre ofensivo igual al guardado (200) y con uno distinto (400).
- Desde la app: en un perfil con nombre ofensivo viejo, cambiar la foto y que se guarde.
- Eliminación desde la web con un enlace de confirmar cuenta o de recuperar contraseña: no tiene que borrar y tiene que mostrar un error ("Este enlace no sirve…" o "El enlace venció…").

## Contenido de los cursos
- Confirmar de oído los tempos de Horse With No Name, Será, El fantasma y Cuando no estás, y los compases de When I Was Your Man.

## Mejoras para más adelante
- Paginar los listados (las fotos en base64 ya salieron de las listas el 15/12).
- Controles que todavía se hacen fuera de la transacción: invitar al ranking en "solo admins", enviar solicitud mientras te bloquean y "son amigos" al agregar miembros. La ventana es de milisegundos.
- Eliminar la cuenta desde la web: una respuesta ilegible de Supabase se informa como enlace vencido, y una sesión abierta puede seguir respondiendo hasta 60 s.
- Denunciar grupos (nombre, foto, descripción).
- Si se suman mensajes sin texto (foto, audio), cambiar cómo se detecta un mensaje eliminado: hoy es "contenido vacío" (`grupo/helpers/mensajeEliminado.js`).
- Vigilar las dependencias entre módulos para que no terminen en círculo a medida que la app crezca.

## Decidido no hacer por ahora
- Límite de intentos propio en inicio de sesión y recuperación.
