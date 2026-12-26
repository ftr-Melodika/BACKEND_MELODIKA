# Melodika: ¿está lista para lanzar en Google Play?

26 dic 2026 · @Melodika

**Todavía no.** El código está avanzado y sano, pero la app de `main` apunta a una computadora de la wifi, el backend no está publicado y los textos legales son borradores. También falta resolver las canciones con derechos y completar las pruebas en celulares.

Se revisó la rama `main` de los tres repos, sin cambiar código. No hubo acceso a Play Console, Supabase, Render ni a un celular.

## Parte 1: Urgentes

Son los textos legales, el código y las integraciones. Se pueden empezar ya, sin esperar a que el backend esté publicado.

### Legales y contenido

| # | Qué falta | Evidencia | Cómo se resuelve |
| --- | --- | --- | --- |
| 1 | Terminar los textos legales | Términos y privacidad están online con el cartel «Borrador», sin responsable ni jurisdicción | Completar los corchetes y hacerlos revisar por un abogado |
| 2 | Decidir qué pasa con las canciones | Hay 18 canciones comerciales en el catálogo y seis se usan en los cursos. Los términos dicen que tienen licencia, y sigue pendiente | Consultar al abogado, o lanzar con canciones propias o de dominio público |
| 3 | Corregir la política de privacidad | Dice que se piden apellido y teléfono, pero la app ya no los pide. No menciona que las denuncias se guardan 90 días ni a los proveedores de servidor y correo | Actualizarla antes de mandarla al abogado |
| 4 | Unificar la oferta | Los términos dicen que la app es gratis, sin anuncios ni compras. La portada muestra Premium a USD 9,99 y la página de borrado también lo menciona. En el código no hay pagos ni anuncios | Elegir una versión y usarla en toda la web |

**Web, puntos 3 y 4 (anotado el 25 dic, sin cambiar nada todavía):**

- Los textos publicados salen de `origin/main` de `melodika-web` (`privacidad.html`, `terminos.html`). La copia local de esa carpeta está 16 commits atrasada y tiene cambios sin guardar: actualizarla antes de editar.
- Punto 3: `privacidad.html` todavía dice que se piden apellido y teléfono. Le faltan las denuncias (se guardan 90 días) y los proveedores de servidor y correo (Render, Resend, Gmail).
- Punto 4: términos y privacidad ya dicen que es gratis. Falta sacar Premium y los anuncios de `index.html` (portada y preguntas frecuentes) y Premium de `borrar-cuenta.html`.

### Código e integraciones

| # | Qué falta | Evidencia | Cómo se resuelve |
| --- | --- | --- | --- |
| 5 | Mostrar la política de privacidad en la app | Ninguna pantalla la enlaza; el registro solo enlaza los términos. Google la pide [en Play Console y dentro de la app](https://support.google.com/googleplay/android-developer/answer/10144311?hl=en-GB) | Sumar el enlace en el registro y en Ajustes o Soporte. _Hecho en código (25 dic): enlace en el registro y en Soporte. **Falta probarlo en el celular**._ |
| 6 | Aceptar los términos al entrar con Google | El botón de Google no pide aceptarlos. Google exige aceptarlos [antes de publicar contenido](https://support.google.com/googleplay/android-developer/answer/9876937?hl=en), y la app tiene chat y perfiles | Pedir la aceptación antes de crear el primer perfil. _Hecho en código, servidor y app (25 dic). Migración 025 aplicada. **Falta probarlo en el celular**._ |
| 7 | Arreglar el link de invitación | Hoy es `melodika://`, que no se puede tocar en WhatsApp | Programar un link `https` en la app y el backend. Se termina de probar con el dominio publicado |
| 8 | Enterarse de las fallas | No hay registro automático de cierres ni una pantalla de recuperación si una vista se rompe. Play Console muestra algunos cierres, pero no los errores comunes de JavaScript | Integrar un servicio de errores y sumar esa pantalla. _Pantalla de recuperación hecha en código, **falta probarla en el celular**. El servicio de errores sigue pendiente (pide una cuenta)._ |
| 9 | Actualizar dependencias | Expo pide versiones más nuevas de nueve paquetes. `npm audit` marca 14 avisos en la app (uno crítico, en una herramienta que afecta a Windows) y ninguno en el backend | Actualizar y volver a correr los tests. _Actualizadas en código (25 dic), quedan 9 avisos sin arreglo seguro. **Falta recompilar y probar en el celular**._ |
| 10 | Quitar un permiso que sobra | El proyecto Android generado incluye `SYSTEM_ALERT_WINDOW` (mostrar ventanas sobre otras apps) | Sumarlo a `blockedPermissions` en `app.json`. _Hecho en código (25 dic). **Falta confirmar en el APK** que no está el permiso._ |
| 12 | Probar la suspensión de cuentas | `MDs/moderacion.md` aclara que no se probó con la app | Suspender una cuenta de prueba y definir quién revisa las denuncias |
| 13 | Hacer las pruebas pendientes en celulares | `MDs/PENDIENTES.md` lista micrófono con guitarra, chat con dos cuentas y tutorial | Probarlas con el backend local y corregir lo que aparezca |

## Parte 2: Pre-lanzamiento

Es todo lo necesario para publicar la app, en el orden en que conviene hacerlo. Los pasos 1 a 3 pueden avanzar en paralelo con la Parte 1.

| # | Qué falta | Evidencia | Cómo se resuelve |
| --- | --- | --- | --- |
| 1 | Confirmar la cuenta de Google Play | No se pudo ver si existe ni de qué tipo es | Si es personal y nueva, necesita la prueba cerrada del paso 8 |
| 2 | Publicar el backend | `api.melodika.app` no existe en el DNS y `melodika-api.onrender.com` responde 404 | Seguir `MDs/despliegue.md`: Render, variables y dominio. Confirmar antes que la migración 024 esté aplicada |
| 3 | Configurar los correos | Los enlaces de los correos van a `api.melodika.app`, que todavía no existe | Cargar las plantillas en Supabase y probar confirmación, contraseña, denuncia y borrado de cuenta |
| 4 | Apuntar la app al backend publicado | `src/config/api.js` usa `http://192.168.0.232:3000/api` | Cambiar a `https://api.melodika.app/api` |
| 5 | Generar el build de producción | Se verificó que el código se empaqueta, pero no se compiló el archivo final para la tienda | Compilarlo con EAS |
| 6 | Repasar la app con ese build | Las pruebas de la Parte 1 usan el backend local | Repetir lo principal en celulares: cuenta, Google, fotos, chat, denuncia y una clase |
| 7 | Completar Play Console | No se pudo ver el panel | Ver la lista de abajo |
| 8 | Hacer la prueba cerrada de Google | Las cuentas personales nuevas necesitan [12 testers durante 14 días seguidos](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en) | Convocar de 15 a 20 personas y corregir lo que aparezca |
| 9 | Pedir el acceso a producción | La revisión suele tardar hasta 7 días | Pedirlo al terminar la prueba cerrada |

Con una cuenta personal nueva, los pasos 8 y 9 suman unas tres semanas desde que estén los 12 testers.

### Trámites en Play Console

- [ ] Seguridad de los datos, con los enlaces a la política de privacidad y a la página para borrar la cuenta
- [ ] Clasificación por edad y público objetivo, declarando el chat y la edad mínima de 13
- [ ] Usuario de prueba para los revisores, con instrucciones para probar el micrófono
- [ ] Ficha: capturas, descripción y gráfico destacado
- [ ] Países: salir primero solo en Argentina evita, por ahora, las reglas de edad de Brasil y Texas que describe el informe legal

## Lo que ya está bien

- **Tests:** pasan los 546 de la app. En el backend, la corrida dio un archivo con error porque este entorno no tiene las claves de Supabase; con valores de prueba, ese archivo también pasa.
- **Compilación:** el código de Android se empaqueta sin errores y el proyecto nativo se genera. No se compiló el archivo final para la tienda.
- **Versión de Android:** apunta a la API 36, la que [Google exige hoy](https://developer.android.com/google/play/requirements/target-sdk?hl=en).
- **Chat:** tiene denuncia, bloqueo y filtro de insultos.
- **Cuentas:** se pueden borrar desde la app. La página web de borrado está programada, pero depende de publicar el backend.
- **Edad mínima:** la app y el backend rechazan a menores de 13.
- **Seguridad básica:** no se encontraron claves en los archivos versionados que se revisaron, el token de larga duración se guarda cifrado y las tablas del esquema de referencia tienen activada la protección por filas.
