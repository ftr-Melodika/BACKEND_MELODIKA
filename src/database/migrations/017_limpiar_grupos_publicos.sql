-- 017: borra lo que quedó de los grupos públicos y privados, los códigos y los pedidos de ingreso.
-- BORRA columnas y una tabla. Al escribirla no tenían datos (0 privados, 0 códigos, 0 pedidos).
-- Los rankings tienen su propio público/privado (grupo_rankings.es_privado): no se toca.
DROP TABLE IF EXISTS public.chat_solicitudes;
ALTER TABLE public.chats DROP CONSTRAINT IF EXISTS chats_privado_con_codigo;
ALTER TABLE public.chats DROP CONSTRAINT IF EXISTS chats_codigo_formato;
DROP INDEX IF EXISTS public.chats_codigo_unico;
ALTER TABLE public.chats DROP COLUMN IF EXISTS es_privado;
ALTER TABLE public.chats DROP COLUMN IF EXISTS codigo;
ALTER TABLE public.chats DROP COLUMN IF EXISTS requiere_aprobacion;
