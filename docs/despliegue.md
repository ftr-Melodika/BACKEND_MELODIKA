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

## Después

- Cada push a `main` se despliega solo. Si algo falla, Render > **Events** permite volver a la versión anterior con un clic.
- Las migraciones y seeds se siguen corriendo desde una compu (`npm run migrar -- ...`): apuntan a Supabase, no a Render.
- Logs: Render > servicio > **Logs**.
