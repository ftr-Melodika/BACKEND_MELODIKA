# Pendientes

Lo que falta hacer o probar en el backend. Cuando algo se resuelve, se borra de acá y se cuenta en `ACTUALIZACIONES.md`.

## Dudas para responder (notas del 24/12)
Las de la app (mástil, aprender canciones, diseño, afinador, campanita) están en el `PENDIENTES.md` del frontend.
- "Tus grupos" dio error 5xx: no se pudo reproducir. Si vuelve, copiar la línea "Error de Base de Datos:" de la terminal.
- Canciones: comparar de oído De música ligera (cuánto dura cada acorde) y Arrancármelo (tempo). Varias son versiones simplificadas a propósito (un acorde por compás).
- Duplicados chicos sin unificar: las reglas de la foto (perfil no acepta webp y grupo sí: ¿deben aceptar lo mismo?) y los códigos de Postgres sueltos.

## Antes de publicar en Render
- **Recordárselo al usuario cuando diga que se está publicando (lo pidió el 24/12):** el link de invitación `melodika://` no abre desde WhatsApp ni Google. Con el dominio publicado, hace falta una página que reenvíe a la app.
- Correr la migración `024_lecciones_pendientes.sql` en la base, si todavía no se corrió (`npm run migrar -- 024_lecciones_pendientes.sql`). Sin ella, completar u omitir una lección falla.
- Cargar en Render las variables del `.env`: `SUPABASE_SERVICE_KEY` (nueva desde el 15/12), `SMTP_USER`, `SMTP_PASS` y, si los recibe otra casilla, `MAIL_DESTINO` (`MDs/despliegue.md`).
- Mails de denuncias y consultas (el código ya está): crear una contraseña de aplicación en el Gmail que envía (https://myaccount.google.com/apppasswords, pide verificación en dos pasos) y hacer una denuncia de prueba para ver que llegue.
- Después de eso, activar el script que borra los mails de denuncias (`MDs/moderacion.md`).
- Confirmar que la versión de Node sea la 22 y que el despliegue termine bien.
- Confirmar que el backend publicado responde en `https://api.melodika.app`.
- Revisar en el panel de Supabase (Authentication → Email → "Email OTP Expiration") que el enlace no dure más de 70 minutos.
- Eliminar la cuenta desde la web: configurar la plantilla Magic Link y cargar la dirección en Play Console (`MDs/despliegue.md`).
- Redactar `MDs/legal/politica-privacidad.md` y `MDs/legal/terminos.md` (hoy dicen "Pendiente de redactar").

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
