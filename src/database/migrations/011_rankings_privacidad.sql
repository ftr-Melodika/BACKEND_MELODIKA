-- 011: edición y privacidad de rankings de grupo.
--   npm run migrar -- 011_rankings_privacidad.sql
-- nombre NULL = se muestra el nombre del grupo. En un ranking privado, entrar requiere
-- que quien lo creó acepte la solicitud.

ALTER TABLE public.grupo_rankings
    ADD COLUMN IF NOT EXISTS nombre text CHECK (char_length(nombre) <= 40),
    ADD COLUMN IF NOT EXISTS es_privado boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.ranking_solicitudes (
    chat_id    uuid NOT NULL REFERENCES public.grupo_rankings(chat_id) ON DELETE CASCADE,
    perfil_id  uuid NOT NULL REFERENCES public.perfiles(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (chat_id, perfil_id)
);

-- Sin políticas: solo entra el backend, no la API pública de Supabase
ALTER TABLE public.ranking_solicitudes ENABLE ROW LEVEL SECURITY;

-- Ordenar los datos anteriores a las reglas nuevas ------------------------------------------

-- 1) Quien ya no está en el grupo deja de participar en su ranking
DELETE FROM public.ranking_participantes rp
WHERE NOT EXISTS (
    SELECT 1 FROM public.chat_participantes cp
    WHERE cp.chat_id = rp.chat_id AND cp.perfil_id = rp.perfil_id
);

-- 2) Si quien lo creó ya no participa (o dio de baja su perfil), pasa al participante más antiguo
UPDATE public.grupo_rankings gr
SET creador_id = (
    SELECT rp.perfil_id
    FROM public.ranking_participantes rp
    JOIN public.perfiles p ON p.id = rp.perfil_id AND p.activo = true
    WHERE rp.chat_id = gr.chat_id
    ORDER BY rp.created_at ASC, rp.perfil_id ASC
    LIMIT 1
)
WHERE NOT EXISTS (
    SELECT 1
    FROM public.ranking_participantes rp
    JOIN public.perfiles p ON p.id = rp.perfil_id AND p.activo = true
    WHERE rp.chat_id = gr.chat_id AND rp.perfil_id = gr.creador_id
);

-- 3) Los rankings sin nadie se borran
DELETE FROM public.grupo_rankings gr
WHERE NOT EXISTS (
    SELECT 1
    FROM public.ranking_participantes rp
    JOIN public.perfiles p ON p.id = rp.perfil_id AND p.activo = true
    WHERE rp.chat_id = gr.chat_id
);
