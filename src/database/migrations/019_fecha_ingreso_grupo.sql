-- Cuándo entró cada integrante al grupo. Sirve para elegir al más antiguo como admin si el único admin
-- elimina su cuenta o su perfil. Quienes ya estaban quedan todos con la fecha de esta migración.
ALTER TABLE public.chat_participantes
    ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
