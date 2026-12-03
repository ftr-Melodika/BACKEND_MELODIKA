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
   | `SMTP_USER`, `SMTP_PASS`, `MAIL_DESTINO` | Las del mail de consultas |

   `PORT` no hace falta: Render lo pone solo y el backend ya lo lee.
5. Confirmar. Cuando termine, abrir `https://melodika-api.onrender.com/` y tiene que decir "Hello World!".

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

1. Pedir la recuperación desde la app (o `POST /api/cuentas/password/recuperar` en `/api-docs`) con una cuenta de prueba, y tenerla abierta en la app.
2. Abrir el enlace del correo y elegir una contraseña distinta.
3. El login con la nueva funciona y con la anterior no.
4. La app que estaba abierta vuelve al login.
5. Abrir otra vez el mismo enlace y enviar: tiene que decir que venció o ya se usó.
6. Pedir la recuperación con un email no registrado: el mensaje es el mismo y no llega nada.
7. Repetir con una cuenta de Google: después de crear la contraseña, entrar con email y revisar que en Ajustes aparezca "cambiar contraseña".

## Después

- Cada push a `main` se despliega solo. Si algo falla, Render > **Events** permite volver a la versión anterior con un clic.
- Las migraciones y seeds se siguen corriendo desde una compu (`npm run migrar -- ...`): apuntan a Supabase, no a Render.
- Logs: Render > servicio > **Logs**.
