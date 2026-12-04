-- 014: personas que un admin sacó de un grupo. No pueden volver a entrar solas (ni siquiera con el
-- código) hasta que un admin las agregue de nuevo. No toca datos.
CREATE TABLE IF NOT EXISTS public.chat_expulsados (
    chat_id    uuid NOT NULL REFERENCES public.chats(id) ON DELETE CASCADE,
    perfil_id  uuid NOT NULL REFERENCES public.perfiles(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (chat_id, perfil_id)
);

-- Solo entra el backend: sin políticas, la API pública de Supabase no ve nada
ALTER TABLE public.chat_expulsados ENABLE ROW LEVEL SECURITY;
