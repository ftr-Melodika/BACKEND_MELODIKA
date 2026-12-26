# Despliegue del backend (Render)

El backend corre en Render como un servicio web siempre prendido, con HTTPS y el dominio `api.melodika.app`. La base de datos sigue en Supabase: solo se mueve el servidor de Node.

## Primera vez (unos 15 minutos)

1. Entrar a https://dashboard.render.com con la cuenta de GitHub que tenga acceso a `ftr-Melodika/BACKEND_MELODIKA`.
2. **New > Blueprint**, elegir el repo. Render lee `render.yaml` y propone el servicio `melodika-api`.
3. Antes de confirmar, elegir la región más cercana a la de Supabase (Supabase > Project Settings > General > Region). Si Supabase está en `us-east-1`, dejar `virginia`.
4. Cargar las variables secretas (las mismas que el `.env` local):

   | Variable | De dónde sale |
   | --- | --- |
   | `DATABASE_URL` | Supabase > Connect > Session pooler (puerto 5432) |
   | `SUPABASE_URL` | Supabase > Project Settings > API |
   | `SUPABASE_ANON_KEY` | Supabase > Project Settings > API (anon public) |
   | `SUPABASE_SERVICE_KEY` | Supabase > Project Settings > API Keys (secret `sb_secret_...` o, en las claves viejas, `service_role`). Solo para guardar y borrar fotos; sin ella las fotos nuevas fallan. No compartirla. |
   | `SMTP_USER`, `SMTP_PASS`, `MAIL_DESTINO` | Las del mail de consultas |

   `PORT` no hace falta: Render lo pone solo y el backend ya lo lee.
5. Confirmar. Cuando termine, abrir `https://melodika-api.onrender.com/` y tiene que decir "Hello World!". `https://melodika-api.onrender.com/api-docs` tiene que responder "Ruta no encontrada.": la documentación solo existe en desarrollo (`NODE_ENV`, ya viene en `render.yaml`).

Antes de publicar, la base tiene que tener aplicadas todas las migraciones, incluida `025_aceptacion_terminos.sql`.

## Dominio propio: api.melodika.app

1. En Render: servicio > **Settings > Custom Domains > Add**, escribir `api.melodika.app`.
2. En el proveedor del dominio `melodika.app`, crear un registro **CNAME** `api` → `melodika-api.onrender.com`.
3. Esperar a que Render muestre "Verified" y "Certificate issued" (minutos, a veces una hora). El HTTPS es automático.

## Frontend

En `FRONTEND_MELODIKA/src/config/api.js` dejar activa la línea:

```js
const SERVER_URL = 'https://api.melodika.app/api'; // Producción (Render)
```

El build que se sube a Google Play tiene que salir con esa línea. Para desarrollar local, cada uno puede volver a su IP o ngrok.

## Recuperar contraseña (Supabase + Resend)

Se configura una sola vez en los paneles. No hay variables nuevas en el backend.

1. **Resend > Domains:** agregar `melodika.app` y copiar los registros que muestra en el proveedor del dominio. Esperar a que diga "Verified". Sin dominio verificado solo se pueden mandar correos a la dirección de la propia cuenta de Resend.
2. **Resend > API Keys:** crear una clave. Se pega solo en Supabase (no va en `.env` ni en el repo).
3. **Supabase > Authentication > SMTP Settings:** activar el SMTP propio.

   | Campo | Valor |
   | --- | --- |
   | Host | `smtp.resend.com` |
   | Port | `465` |
   | Username | `resend` |
   | Password | la API key |
   | Sender email | una dirección del dominio verificado, por ejemplo `no-responder@melodika.app` |
   | Sender name | `Melodika` |

4. **Supabase > Authentication > Email Templates > Reset password:**

   Asunto: `Recuperá tu contraseña de Melodika`

   ```html
   <h2>Recuperá tu contraseña</h2>
   <p><a href="https://api.melodika.app/restablecer-password?token_hash={{ .TokenHash }}">Elegir una contraseña nueva</a></p>
   <p>El enlace sirve una sola vez y vence después de un tiempo. Si no lo pediste, ignorá este correo.</p>
   ```

   El enlace tiene que usar `{{ .TokenHash }}`: con el `{{ .ConfirmationURL }}` que viene de fábrica la página no funciona.

   Para probar antes de publicar, cambiar `https://api.melodika.app` por `http://localhost:3000` (abre solo en la compu donde corre el backend). La plantilla es una sola para todo el proyecto: volver a poner la dirección publicada al terminar.

5. **Supabase > Authentication > Rate Limits:** revisar cuántos correos por hora permite, y el tope del plan de Resend.

### Prueba de punta a punta

1. Pedir la recuperación desde la app (o `POST /api/cuentas/password/recuperar` desde el `/api-docs` local) con una cuenta de prueba, y tenerla abierta en la app.
2. Abrir el enlace del correo y elegir una contraseña distinta.
3. El login con la nueva funciona y con la anterior no.
4. La app que estaba abierta vuelve al login.
5. Abrir otra vez el mismo enlace y enviar: tiene que decir que venció o ya se usó.
6. Pedir la recuperación con un email no registrado: el mensaje es el mismo y no llega nada.
7. Repetir con una cuenta de Google: después de crear la contraseña, entrar con email y revisar que en Ajustes aparezca "cambiar contraseña".

## Confirmar el correo al registrarse (Supabase)

Se configura una sola vez en el panel de Supabase. No hay variables nuevas en el backend ni migraciones. Usa el mismo SMTP de Resend de la sección anterior.

El interruptor "Confirm email" afecta enseguida a todos, así que el orden importa:

1. **Publicar el backend** con la página `/confirmar-email` (push a `main`).
2. **Publicar la app** preparada para esto: que después del registro avise que hay que revisar el correo (sin iniciar sesión sola) y que ofrezca "reenviar correo".
3. **Revisar el SMTP:** pasos 1 a 3 de "Recuperar contraseña". Sin eso los correos no llegan a cualquier dirección.
4. **Supabase > Authentication > Email Templates > Confirm signup:**

   Asunto: `Confirmá tu correo de Melodika`

   ```html
   <h2>¡Te damos la bienvenida a Melodika!</h2>
   <p>Para poder iniciar sesión, confirmá tu correo:</p>
   <p><a href="https://api.melodika.app/confirmar-email?token_hash={{ .TokenHash }}" style="display:inline-block;padding:14px 28px;border-radius:30px;background:#715ab6;color:#ffffff;font-weight:bold;text-decoration:none">Confirmar mi correo</a></p>
   <p>El enlace sirve una sola vez y vence después de un tiempo. Si no creaste una cuenta, ignorá este correo y no toques el botón.</p>
   ```

   El enlace tiene que usar `{{ .TokenHash }}`, no `{{ .ConfirmationURL }}`.

5. **Supabase > Authentication > Sign In / Providers > Email:** activar **Confirm email**.
6. **Supabase > Authentication > Rate Limits:** revisar cuántos correos por hora permite. Cada registro y cada reenvío gasta uno.

Las cuentas creadas antes de activarlo ya figuran confirmadas y siguen entrando. Las de Google no cambian. Para volver atrás, apagar "Confirm email".

### Prueba de punta a punta

1. Registrar una cuenta con un correo propio: llega el correo con el botón.
2. Intentar entrar sin confirmar: responde 403 con `"codigo": "EMAIL_NO_CONFIRMADO"`.
3. Pedir el reenvío (`POST /api/cuentas/email/reenviar`, esperar un minuto desde el registro): llega otro correo.
4. Registrar otra vez el mismo email antes de confirmar, y anotar qué responde.
5. Abrir el enlace del último correo y tocar "Confirmar mi correo": dice que ya podés iniciar sesión.
6. Iniciar sesión: funciona.
7. Tocar de nuevo el mismo enlace: dice que venció o ya se usó.
8. Registrar el mismo email ya confirmado: responde "El correo electrónico ya está registrado."
9. Entrar con Google: funciona igual que antes.

Para probar con el backend local, cambiar en la plantilla `https://api.melodika.app` por `http://localhost:3000` y volver a poner la dirección publicada al terminar. Como el interruptor es de todo el proyecto, mientras esté activado la app publicada también exige confirmación.

## Eliminar la cuenta desde la web (Supabase + Google Play)

La página es `https://api.melodika.app/eliminar-cuenta`. Usa el mismo SMTP de Resend. No hay variables nuevas ni migraciones.

1. **Supabase > Authentication > Email Templates > Magic Link** (hacerlo antes de publicar el backend):

   Asunto: `Eliminar tu cuenta de Melodika`

   ```html
   <h2>Eliminar tu cuenta de Melodika</h2>
   <p>Recibimos un pedido para eliminar tu cuenta. Si fuiste vos, abrí este enlace y confirmalo:</p>
   <p><a href="https://api.melodika.app/eliminar-cuenta?token_hash={{ .TokenHash }}">Eliminar mi cuenta</a></p>
   <p>No se puede deshacer. El enlace sirve una sola vez y vence después de un tiempo. Si no lo pediste, ignorá este correo: tu cuenta sigue igual.</p>
   ```

   El enlace tiene que usar `{{ .TokenHash }}`, no `{{ .ConfirmationURL }}`. Esta plantilla queda reservada para eliminar cuentas: no usar Magic Link para iniciar sesión.

2. **Publicar el backend** (push a `main`) y abrir la página.
3. **Google Play Console > Contenido de la app > Seguridad de los datos:** cargar la dirección de la página donde pide el enlace para eliminar la cuenta.

Límite de pedidos: 3 por hora por email y 20 por hora en total, para no gastar el cupo de correos. Se cambia en `cuentaController.js`.

### Prueba de punta a punta

Con cuentas de prueba, porque se borran de verdad:

1. Cuenta con contraseña: pedir el enlace, abrirlo y ver que abrirlo solo no borra nada. Tocar el botón: ya no se puede iniciar sesión.
2. Abrir otra vez el mismo enlace y tocar el botón: dice que venció o ya se usó.
3. Cuenta de Google: lo mismo.
4. Cuenta sin confirmar: Supabase manda el correo de confirmar el registro, no el de eliminar. Abrir su enlace y tocar "Eliminar mi cuenta" (no "Confirmar mi correo"): lleva a la página de eliminar con el mismo código.
5. Email sin cuenta: el mensaje es el mismo y no llega nada.

Para probar con el backend local, cambiar en la plantilla `https://api.melodika.app` por `http://localhost:3000` y volver a poner la dirección publicada al terminar.

## Después

- Cada push a `main` se despliega solo. Si algo falla, Render > **Events** permite volver a la versión anterior con un clic.
- Las migraciones y seeds se siguen corriendo desde una compu (`npm run migrar -- ...`): apuntan a Supabase, no a Render.
- Logs: Render > servicio > **Logs**.
