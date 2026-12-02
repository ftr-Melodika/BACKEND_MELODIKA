# Actualizaciones

Lo más nuevo va arriba. Cada entrada lleva fecha y hora.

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
- Índice UNIQUE en `perfiles (cuenta_id, lower(nombre))` (requiere migración).
- Índice repetido `idx_progreso_curso`.
- Al eliminar una cuenta, los grupos que creó quedan sin creador y sin miembros (decidir si se borran).
- Diferencias del seed de cursos con `docs/temario-guitarra.md` (las atiende otra persona).
