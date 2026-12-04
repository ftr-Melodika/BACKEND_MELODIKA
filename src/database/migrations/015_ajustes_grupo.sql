-- 015: ajustes de grupo al estilo WhatsApp (foto y permisos) y pedidos para entrar.
-- Los valores por defecto dejan todo como estaba. No toca datos.
ALTER TABLE public.chats ADD COLUMN IF NOT EXISTS foto_url text;
ALTER TABLE public.chats ADD COLUMN IF NOT EXISTS solo_admins_envian boolean NOT NULL DEFAULT false;
ALTER TABLE public.chats ADD COLUMN IF NOT EXISTS todos_editan boolean NOT NULL DEFAULT false;
ALTER TABLE public.chats ADD COLUMN IF NOT EXISTS todos_agregan boolean NOT NULL DEFAULT false;
ALTER TABLE public.chats ADD COLUMN IF NOT EXISTS requiere_aprobacion boolean NOT NULL DEFAULT false;

-- Personas esperando que un admin las deje entrar
CREATE TABLE IF NOT EXISTS public.chat_solicitudes (
    chat_id    uuid NOT NULL REFERENCES public.chats(id) ON DELETE CASCADE,
    perfil_id  uuid NOT NULL REFERENCES public.perfiles(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (chat_id, perfil_id)
);

-- Solo entra el backend: sin políticas, la API pública de Supabase no ve nada
ALTER TABLE public.chat_solicitudes ENABLE ROW LEVEL SECURITY;
