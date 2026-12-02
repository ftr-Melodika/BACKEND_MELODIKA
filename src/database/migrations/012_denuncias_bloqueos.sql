-- 012: denunciar mensajes del chat de grupos y bloquear perfiles (lo exige Google Play
-- para apps con contenido de usuarios).
--   npm run migrar -- 012_denuncias_bloqueos.sql
-- Bloquear es en una sola dirección: quien bloquea deja de ver los mensajes del bloqueado.
-- Las denuncias quedan guardadas para que el equipo las revise (estado 'pendiente').

CREATE TABLE IF NOT EXISTS public.bloqueos (
    bloqueador_id uuid NOT NULL REFERENCES public.perfiles(id) ON DELETE CASCADE,
    bloqueado_id  uuid NOT NULL REFERENCES public.perfiles(id) ON DELETE CASCADE,
    created_at    timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (bloqueador_id, bloqueado_id),
    CONSTRAINT bloqueos_no_a_si_mismo CHECK (bloqueador_id <> bloqueado_id)
);

CREATE TABLE IF NOT EXISTS public.denuncias (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    denunciante_id uuid REFERENCES public.perfiles(id) ON DELETE SET NULL,
    denunciado_id  uuid REFERENCES public.perfiles(id) ON DELETE SET NULL,
    chat_id        uuid REFERENCES public.chats(id) ON DELETE SET NULL,
    mensaje_id     uuid REFERENCES public.mensajes(id) ON DELETE SET NULL,
    -- Copia del texto: si el mensaje se borra, la denuncia se puede seguir revisando
    contenido      text NOT NULL,
    motivo         text NOT NULL CHECK (motivo IN ('spam', 'acoso', 'odio', 'sexual', 'violencia', 'otro')),
    detalle        text CHECK (char_length(detalle) <= 500),
    estado         text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'revisada', 'descartada')),
    created_at     timestamptz NOT NULL DEFAULT now()
);

-- Un perfil denuncia cada mensaje una sola vez
CREATE UNIQUE INDEX IF NOT EXISTS denuncias_una_por_mensaje
    ON public.denuncias (denunciante_id, mensaje_id) WHERE mensaje_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS denuncias_pendientes ON public.denuncias (created_at) WHERE estado = 'pendiente';

-- Sin políticas: solo entra el backend, no la API pública de Supabase
ALTER TABLE public.bloqueos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.denuncias ENABLE ROW LEVEL SECURITY;
