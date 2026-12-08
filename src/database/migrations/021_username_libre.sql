-- 021: el username de un perfil dado de baja queda libre para volver a usarse.
-- Antes era único entre todos los perfiles; ahora solo entre los activos (sin importar mayúsculas).
-- No toca datos. Se puede correr más de una vez sin romper nada.
ALTER TABLE public.perfiles DROP CONSTRAINT IF EXISTS perfiles_username_key;

DROP INDEX IF EXISTS public.perfiles_username_lower_unico;

CREATE UNIQUE INDEX IF NOT EXISTS perfiles_username_activo_unico
    ON public.perfiles (lower(username))
    WHERE activo = true;
