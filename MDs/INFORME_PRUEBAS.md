# Qué probar en Melodika · cambios del 3 al 24 de diciembre de 2026

Junta las pruebas de la app y del backend. Sale de los `ACTUALIZACIONES.md` y `PENDIENTES.md` de los dos repos. Si algo cambió varias veces, se prueba solo como quedó al final.

**Marcas:** 🔴 nunca probado en celular o con problemas conocidos · 🟡 cambió hace poco, revisar · ⚪ repaso rápido · 🎸 con guitarra · 🍎 iPhone · 🤖 Android · 📱📱 dos celulares y dos cuentas

**Si algo falla, anotá:** número del punto, celular, qué hiciste, qué pasó (con captura) y la línea de error de la terminal del backend, si hay.

## 0. Antes de empezar

- [ ] 0.1 Recompilar: `npm run android`, y build con EAS para iPhone (hay letras y paquetes nuevos).
- [ ] 0.2 Cortar y volver a correr `npm start` en el backend.
- [ ] 0.3 Celular y compu en la misma wifi. `SERVER_URL` (`src/config/api.js` de la app) con la IP actual de la compu (el 24/12: `192.168.0.232`).
- [ ] 0.4 Usar **cuentas y perfiles de prueba**: la base es la real y eliminar borra de verdad.
- Revisado el 24/12: migración 024 aplicada y `.env` del backend con todas las variables.

**Orden sugerido:** 1 (perfiles nuevos) → 2 → 3 y 4 con la guitarra → 5 → 6 → 7 con el segundo celular → 8 (correos) → 9 (modo avión).

## 1. Instalación limpia y tutorial 🔴 (🍎 y 🤖)

En iPhone ya se vieron problemas en el tutorial y no se volvió a confirmar.

- [ ] 1.1 Instalación limpia: el micrófono no se pide en el inicio de sesión. Nunca salen dos ventanas juntas. Si se omite, se vuelve a pedir al entrar a una práctica.
- [ ] 1.2 Crear perfil nuevo: "¡Bienvenido a Melodika!" y "¿Tenés la guitarra a mano?".
- [ ] 1.3 🎸 **Con guitarra:** permiso del micrófono → "Tocá cualquier cuerda" → Inicio (XP, racha, campanita, Seguir aprendiendo, avances, Comunidad y amigos, menú) → menú opción por opción ("Mis avances" se abre solo) → [Seguir] → "Tu primera clase" → afinar.
- [ ] 1.4 🎸 En la primera clase, "Siguiente" en "Qué hacer" pasa sola a la afinación. Probar también afinar las 6 cuerdas **antes** de tocar "Siguiente": no tiene que trabarse.
- [ ] 1.5 🎸 Al entrar después a "Las 6 cuerdas", "Para pausar, tocá la pantalla" sale una sola vez.
- [ ] 1.6 **Sin guitarra** (otro perfil): menú → [Ver cursos] → curso → "Las clases" → clase de muestra.
- [ ] 1.7 Muestra: las notas arrancan recién en "Mirá cómo avanza", se pausa tocando la pantalla y el último botón dice "Terminar".
- [ ] 1.8 Muestra: no pide micrófono ni suma XP. Lo pide una vez, al volver a Inicio.
- [ ] 1.9 "¿Salir del tutorial?" aparece con "Saltear tutorial" (también dentro del menú), "← Volver", el menú, "atrás" 🤖 y gesto de volver 🍎, en Inicio, Cursos, clase, muestra y "Tocá cualquier cuerda". [Seguir] continúa; [Salir] termina.
- [ ] 1.10 Tocar fuera de lo iluminado no hace nada; el menú no se desplaza con el dedo.
- [ ] 1.11 El marco amarillo coincide con lo iluminado, sin parpadeos ni rayas.
- [ ] 1.12 Ningún cartelito queda bajo la isla o la cámara (girar para los dos lados). En "En pausa" queda al costado del menú, sin taparlo.
- [ ] 1.13 Soporte → "Ver el tutorial": arranca en Inicio y no pregunta por la guitarra.
- [ ] 1.14 Modo zurdo en la clase de muestra.
- [ ] 1.15 Cerrar la app a mitad del tutorial: se vuelve a ofrecer.
- [ ] 1.16 Sin internet no se tiene que trabar (con la app compilada, no en Expo Go):
  - **A:** con un perfil nuevo, activá el modo avión justo antes de que abra Inicio. El tutorial tiene que seguir.
  - **B:** 📱📱 en el perfil 1, Comunidad → Agregar amigo → Compartir link y mandalo al otro celular. Ahí cerrá la app, abrí el link y, en la pantalla de elegir perfil, activá el modo avión y elegí uno. Tiene que mostrar un error con "Reintentar" y cargar al volver internet.

## 2. Inicio, menú, navegación y diseño 🟡

- [ ] 2.1 Inicio: [Seguir] abre el mapa del curso actual; [Ver cursos], la lista; "atrás" vuelve a Inicio.
- [ ] 2.2 Las tarjetitas de Logros, Progreso y Ranking abren su pantalla, con el texto entero.
- [ ] 2.3 El aviso de notificaciones aparece solo si hay solicitudes; la campanita está siempre.
- [ ] 2.4 "Tus grupos": "Los 3 más recientes", sin error. Tocar uno abre el chat; sin grupos, ofrece "Crear grupo".
- [ ] 2.5 Menú: tocar la foto abre Mi perfil; cada opción abre lo suyo. 
- [ ] 2.6 "← Volver" en cada pantalla (uno solo) y en la barra lateral de las clases.
- [ ] 2.7 🤖 "Atrás" desde Canciones y Afinador lleva a Inicio.
- [ ] 2.8 Mi perfil: Editar perfil → Guardar vuelve a Mi perfil; "Mis amigos" abre Solicitudes; "Cerrar sesión" (rojo) pide confirmación.
- [ ] 2.9 "Cambiar perfil" (menú y Mi perfil) pregunta antes y **no traba** el iPhone.
- [ ] 2.10 Terminar un curso, y Progreso → "Continuar con el curso", llevan a Cursos.
- [ ] 2.11 Ranking sin rankings: el aviso queda en el medio. Ranking de grupo: el título se lee entero.
- [ ] 2.12 Encabezados: título centrado, botones del mismo alto, "Hola" solo en Inicio.
- [ ] 2.13 Montserrat en los títulos y Lato en el resto, en todos los celulares.
- [ ] 2.14 Buscar textos cortados: botones, menú, XP y racha, tarjetas, clases, mástil, login, registro, buscadores, chat y animación de racha.

## 3. Clases y canciones 🎸 🔴

### Reconocimiento
- [ ] 3.1 Afinador: reconoce las 6 cuerdas.
- [ ] 3.2 Práctica: avanza tocando bien; no avanza tocando mal ni en silencio.
- [ ] 3.3 1ª cuerda (Mi agudo) **arriba** y 6ª abajo en acordes, notas, quiz, riffs y canciones. Repetir en modo zurdo (espejado).
- [ ] 3.4 Fallar 3 veces: aparece un consejo, sin números de traste. Probar **sin callar** la guitarra entre intentos.
- [ ] 3.5 Cambios de acordes: dos pasadas seguidas sin errores, cada cambio en 3 s o menos; si no, explica por qué vuelve a empezar.
- [ ] 3.6 Ritmo y riff reconocen los golpes, y el clic del metrónomo no cuenta.

### Cursos (13 cursos, 58 clases): al menos una de cada tipo

| ✔ | Punto | Clase | Qué mirar |
|---|---|---|---|
| ☐ | 3.7 | 1.1 Afinación | Aprueba cada cuerda afinada. "Saltear" a los 3 min (o enseguida sin micrófono) |
| ☐ | 3.8 | 1.2 y 1.3 Cuerdas al aire | Distingue 6ª de 1ª (las dos son Mi). En 1.3 cambia el orden cada vez |
| ☐ | 3.9 | 2.3, 3.2, 4.2 Notas al azar | Aprueba la nota correcta y rechaza otra |
| ☐ | 3.10 | 3.3 y 4.3 Nota por nota | Come As You Are y Oda a la alegría suenan bien |
| ☐ | 3.11 | 5.1 y 5.2 Ritmo | Palmas y cuerda 6, aprueba con 75 % a tiempo |
| ☐ | 3.12 | 5.3 y 5.4 A tiempo | El mástil avanza directo, sin paso previo nota por nota |
| ☐ | 3.13 | 6.1–6.4, 8.1, 9.1, 9.2 Acordes | Mim, Mi, Lam, La, Re, Sol, Do |
| ☐ | 3.14 | 10.1, 10.2, 11.1, 11.2 | Rem, Fa7M, Mi7 y Si7 (con meñique) |
| ☐ | 3.15 | 6.5, 6.6, 11.3, 11.4 Cambios | Detecta cada cambio |
| ☐ | 3.16 | 12.1–12.3 Abajo-arriba | Flechas según el patrón (12.3: D-D-UUDD). No distingue abajo de arriba: es normal |
| ☐ | 3.17 | 13 Cejilla | Cada Fa se reconoce. En 13.5 se usa el Fa más difícil aprobado |

### Canciones: comparar de oído con la grabación
Faltan confirmar estos datos. Anotar lo que no coincida.

| ✔ | Punto | Canción | Clases | Confirmar |
|---|---|---|---|---|
| ☐ | 3.18 | Será | 7.1 y 7.2 | 128 BPM |
| ☐ | 3.19 | Horse With No Name | 8.4 y 8.5 | 125 BPM |
| ☐ | 3.20 | El fantasma | 9.5 y 9.6 | 139 BPM |
| ☐ | 3.21 | When I Was Your Man | 10.5 y 10.6 | 73 BPM y **compases por acorde** |
| ☐ | 3.22 | Cuando no estás | 11.7 y 11.8 | 104 BPM |
| ☐ | 3.23 | Flaca | 11.6 y 12.4 | Un golpe por compás en 11.6; fogonero en 12.4 |

- [ ] 3.24 A x0.5 se puede practicar, pero **no aprueba** la clase.
- [ ] 3.25 Tocar una canción desde Canciones: reconoce, pausa y reanuda; el diagrama del acorde se ve bien.
- [ ] 3.26 Esperar 6 minutos en una canción: vuelve a medir el ruido (pide unos 2 s de silencio).

### Durante la clase
- [ ] 3.27 Saltear: cartelito arriba a la izquierda a los 20 s en práctica, riff y ritmo (se cierra con ✕). En cambios, recién a los 2 min o 5 pasadas falladas, con la pausa deshabilitada hasta entonces. En cejilla no aparece.
- [ ] 3.28 Cejilla: al terminar pregunta "¿Te salió la cejilla?". "No me salió" y "No me sale" ofrecen seguir y volver después, o seguir intentando.
- [ ] 3.29 Cejilla: tras 3 fallos, "Revisar cuerda por cuerda" dice cuál suena apagada.
- [ ] 3.30 Cambiar de app o recibir una llamada en un riff y un ritmo: quedan en pausa.
- [ ] 3.31 Terminar una clase que suba la racha: se ve la animación.
- [ ] 3.32 Apagar el backend antes del final: aparece "Reintentar" y no se pierde el progreso.
- [ ] 3.33 Quiz, video y teoría no piden micrófono. Sin permiso, riff y ritmo ofrecen "Dar permiso".

## 4. Lecciones pendientes (lo más nuevo) 🎸 🔴

- [ ] 4.1 Saltear una clase: queda amarilla con reloj en el mapa, deja avanzar y el curso **no** figura completado.
- [ ] 4.2 "No me sale" en la cejilla: deja seguir y queda pendiente.
- [ ] 4.3 Saltear lo que falta de un curso: se abre el siguiente, sin trofeo ni sumar en "Cursos terminados".
- [ ] 4.4 El curso actual es el primero sin aprobar (no te devuelve atrás).
- [ ] 4.5 La franja "¿Probamos…?" de Inicio aparece tras completar **3 clases** desde que salteaste.
- [ ] 4.6 [Más tarde]: se va y vuelve tras otras 3 clases. [Vamos]: abre la clase.
- [ ] 4.7 Completar la pendiente: se va el aviso y, si era la única, el curso pasa a completado.
- [ ] 4.8 Un curso bloqueado no deja completar sus clases.

## 5. Cuenta, perfil y sesión

- [ ] 5.1 ⚪ Registro: email, contraseña, nombre y fecha de nacimiento (sin apellido ni teléfono). Con menos de 13 años no deja.
- [ ] 5.2 ⚪ "Términos y condiciones" abre la web; el resto de la frase marca la casilla.
- [ ] 5.3 🟡 Crear perfil solo con username. Máximo 4. Dos con el mismo nombre: no deja.
- [ ] 5.4 ⚪ Foto: subir, cambiar y quitar. Editar solo el nombre no la pierde. Quitar país y género: siguen vacíos al volver a entrar.
- [ ] 5.5 🟡 Nombres con otros alfabetos: rechazados. Con tildes, ñ, ü, ç: aceptados.
- [ ] 5.6 🟡 Insulto grave en nombre, username, grupo (nombre y descripción), ranking y mensaje: "… tiene palabras que no están permitidas." "boludo" y "mierda" pasan.
- [ ] 5.7 🟡 Editar perfil sin internet: "Reintentar", y carga al volver. Sin avisos de "keys" repetidas.
- [ ] 5.8 🔴 "¿Quién va a tocar hoy?" con error del servidor (5xx): solo "Reintentar"; sin internet, también "Cerrar sesión".
- [ ] 5.9 ⚪ Borrar el único perfil: vuelve el botón para agregar uno.
- [ ] 5.10 🟡 Link de invitación con la app cerrada y abierta: primero pregunta qué perfil.
- [ ] 5.11 🟡 Mandar 6 mensajes al equipo (Contacto) en una hora: el 6º se rechaza.
- [ ] 5.12 🔴 📱📱 Cambiar la contraseña en un celular: el otro queda afuera y el actual sigue.

## 6. Solo iPhone y Android

- [ ] 6.1 🍎 Franja del teclado con "Listo" en formularios, chat, buscadores y ventanas de grupo, ranking y denuncia.
- [ ] 6.2 🍎 Abrir y cerrar varias veces el menú y las ventanas: la pantalla nunca deja de responder.
- [ ] 6.3 🍎 Iniciar sesión con Google.
- [ ] 6.4 🤖 Build de desarrollo: el color de fondo se ve bien.

## 7. Grupos y social 📱📱

- [ ] 7.1 🔴 Con Inicio abierto en A, B manda un mensaje: en unos 15 s el grupo sube, con puntito rosa y negrita. Se apaga al abrir el chat. Igual en Comunidad → Grupos.
- [ ] 7.2 🟡 Chat: salir, mandar más de 50 mensajes y volver (sin huecos ni repetidos).
- [ ] 7.3 🟡 Editar nombre y descripción; agregar miembros (solo amigos); buscar en mis grupos por grupo o integrante.
- [ ] 7.4 🟡 Dar y quitar admin, expulsar (también con el chat de B abierto). Al creador admin no se lo puede sacar. Al expulsado solo lo vuelve a sumar un admin.
- [ ] 7.5 🟡 "Solo admins envían": un miembro común no escribe ni invita al ranking. Probar "todos editan" y "todos agregan".
- [ ] 7.6 🟡 "Salir del grupo" se puede cancelar. El único admin no puede salir si quedan integrantes.
- [ ] 7.7 🟡 Con 3 cuentas: el único admin elimina su perfil y queda admin el integrante más antiguo.
- [ ] 7.8 ⚪ Foto del grupo: el otro celular la ve.
- [ ] 7.9 ⚪ Denunciar un mensaje y un perfil (repetir: avisa que ya está). El mail de aviso está en 8.2.
- [ ] 7.10 ⚪ Bloquear: corta la amistad, el bloqueado no encuentra tu perfil y en un grupo compartido dejás de ver sus mensajes. Desbloquear.
- [ ] 7.11 ⚪ Eliminar un perfil: sus mensajes quedan como "Usuario eliminado / Mensaje eliminado", su username queda libre y sus rankings pasan a otro.
- [ ] 7.12 ⚪ Solicitud de amistad: la campanita la cuenta en menos de 30 s y baja al aceptar.

## 8. Correos y web

Los enlaces de los correos abren lo que diga la plantilla de Supabase. `api.melodika.app` todavía no está publicado: verificar que apunten a una dirección que responda.

- [ ] 8.1 🔴 Recuperar contraseña: llega el correo y se puede cambiar.
- [ ] 8.2 🔴 Llegan los correos de contacto y de denuncia (sin decir quién denunció). Avast puede frenarlos.
- [ ] 8.3 🔴 Eliminar desde `/eliminar-cuenta` una cuenta de Google.
- [ ] 8.4 🔴 Usar un enlace de confirmar cuenta o de recuperar contraseña para eliminar: no borra y muestra error.
- [ ] 8.5 🟡 Pedir la eliminación 4 veces en una hora: el 4º se rechaza.
- [ ] 8.6 🟡 Supabase → Authentication → Email: "OTP Expiration" en 70 min o menos.

## 9. Errores y sin conexión 🟡

- [ ] 9.1 Modo avión en Inicio, rankings, solicitudes y perfil público: mensaje claro y "Reintentar", nunca un vacío falso ni texto técnico.
- [ ] 9.2 Al volver internet, recargan solas.
- [ ] 9.3 Backend apagado con internet: "Tuvimos un problema de nuestro lado" (en pantallas que no estaban cargadas).

## Opcional, en Swagger

- [ ] `PUT /api/perfiles/:id` en un perfil con nombre ofensivo viejo (hay que cargarlo en la base): mismo nombre → 200; otro ofensivo → 400.

## Problemas ya conocidos (no hace falta reportarlos)

- El cartel "Sin conexión" tapa el título.
- Octágono gris en el círculo de "Nuevo perfil".
- Google muestra la dirección de Supabase en vez de "Melodika".
- "Ahora no" en la ventana del micrófono manda a los ajustes del celular.
- Dos logros distintos se llaman "Primeros acordes".
- En el chat apaisado entran unas dos personas en la lista de miembros.
- El correo de recuperar contraseña llega con el asunto en inglés.
- "Tus grupos" y "Cómo me ven" dieron error 5xx: si vuelve, anotar hora y error del backend.

## Ya probado (por eso va como ⚪ o no está)

Registro, confirmación por correo y Google en Android (17/12) · eliminar desde la web una cuenta normal y una sin confirmar (17/12) · fotos de perfil y grupo (15/12) · denunciar, bloquear y mensajes de usuarios eliminados en el celular · cambiar la foto de un perfil con nombre ofensivo viejo · "Cambiar perfil" en iPhone (23/12). El tope de 50 por grupo y las acciones simultáneas los cubren las pruebas automáticas.
