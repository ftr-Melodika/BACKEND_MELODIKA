-- 023: bucket de Supabase Storage para las fotos de perfiles y grupos.
-- Público para leer: la app muestra la foto con su URL. Para subir o borrar no hay políticas: solo el
-- backend, con la clave secreta (SUPABASE_SERVICE_KEY), que no pasa por RLS.
-- Rutas: perfiles/<perfilId>/<uuid>.<ext> y grupos/<grupoId>/<uuid>.<ext>, un nombre nuevo por subida.
-- Tope de 200 KB por archivo: la validación acepta hasta 200.000 caracteres en base64 (~146 KB).
-- No toca datos. Se puede correr más de una vez.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('fotos', 'fotos', true, 204800, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;
