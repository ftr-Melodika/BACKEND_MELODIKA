# Cómo revisar una denuncia

Cuando alguien denuncia un mensaje o a una persona, llega un mail con el asunto «[Melodika] Denuncia…». El mail trae el número de denuncia, el motivo y el texto, pero no dice quién es: eso se mira en la base. Google Play exige que las denuncias se revisen y se actúe.

Todo se hace en Supabase → **SQL Editor**. Reemplazar `NUMERO` por el número de denuncia del mail.

## 1. Ver las denuncias

Las que faltan revisar:

```sql
SELECT id, created_at, tipo, motivo, detalle, contenido, perfil_nombre, perfil_username
FROM denuncias
WHERE estado = 'pendiente'
ORDER BY created_at;
```

Cuántas denuncias tiene la misma persona:

```sql
SELECT perfil_username, count(*) FROM denuncias
WHERE denunciado_id = (SELECT denunciado_id FROM denuncias WHERE id = 'NUMERO')
GROUP BY perfil_username;
```

Si el nombre aparece vacío, esa persona ya eliminó su perfil o su cuenta.

## 2. Actuar, si corresponde

**Borrar el mensaje denunciado.** En la app se ve como «Mensaje eliminado». No se puede deshacer:

```sql
UPDATE mensajes SET contenido = '', remitente_id = NULL
WHERE id = (SELECT mensaje_id FROM denuncias WHERE id = 'NUMERO');
```

**Suspender la cuenta.** Buscar el email con esta consulta y después, en Supabase → Authentication → Users, abrir ese usuario y elegir **Ban user** (todavía sin probar con la app):

```sql
SELECT u.email
FROM denuncias d
JOIN perfiles p ON p.id = d.denunciado_id
JOIN cuentas c ON c.id = p.cuenta_id
JOIN auth.users u ON u.id = c.auth_id
WHERE d.id = 'NUMERO';
```

**Frenar una palabra nueva.** Si se repite un insulto que el filtro no frena, sumarlo a `src/compartido/validacion/palabrasOfensivas.js`, correr `npm test` y publicar el backend.

## 3. Cerrar la denuncia

`revisada` si se actuó, `descartada` si no correspondía:

```sql
UPDATE denuncias SET estado = 'revisada' WHERE id = 'NUMERO';
```

## Cuánto se guardan

- Las denuncias se borran solas a los 90 días, revisadas o no.
- Si la persona denunciada elimina su perfil o su cuenta, la denuncia queda anónima.
- Los mails se borran solos a los 90 días, **una vez activado el script** de abajo.

## Activar el borrado de los mails (una sola vez)

1. Entrar a https://script.google.com con la cuenta de Gmail que recibe los avisos y crear un **Proyecto nuevo**.
2. Borrar lo que trae y pegar todo el contenido de `docs/borrar-mails-denuncias.gs`. Guardar.
3. Arriba, elegir la función `activar` y tocar **Ejecutar**.
4. Google pide permiso para usar Gmail. Como el script es propio, avisa que no está verificado: **Configuración avanzada** > **Ir al proyecto** > **Permitir**.
5. En **Activadores** (el reloj de la izquierda) tiene que aparecer `borrarMailsDeDenuncias`, una vez por día.

Manda a la papelera los avisos de más de 59 días, y Gmail vacía la papelera a los 30. Solo toca mails con «[Melodika] Denuncia» en el asunto.

Si `MAIL_DESTINO` es otra casilla, activarlo en las dos: en la que manda queda una copia en Enviados. No borra copias reenviadas a otras personas.
