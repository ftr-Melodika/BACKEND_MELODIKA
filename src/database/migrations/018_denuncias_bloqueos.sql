-- 018: denunciar mensajes y personas, y bloquear (lo exige Google Play para apps con contenido de usuarios).
--   npm run migrar -- 018_denuncias_bloqueos.sql
-- Solo crea dos tablas: no toca datos. Hay que aplicarla ANTES de usar el código que las consulta
-- (sin ella fallan las rutas de grupos y amistades, y eliminar perfil o cuenta).

-- El bloqueo va de cuenta a cuenta: alcanza a todos los perfiles, también a los que se creen después
CREATE TABLE IF NOT EXISTS public.bloqueos (
    cuenta_id           uuid NOT NULL REFERENCES public.cuentas(id) ON DELETE CASCADE,
    cuenta_bloqueada_id uuid NOT NULL REFERENCES public.cuentas(id) ON DELETE CASCADE,
    -- El perfil que se eligió bloquear, para mostrarlo en la lista. Sin clave foránea: si ese perfil
    -- se elimina, el bloqueo sigue y se puede deshacer con el mismo id
    perfil_bloqueado_id uuid NOT NULL,
    created_at          timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (cuenta_id, cuenta_bloqueada_id),
    CONSTRAINT bloqueos_no_a_si_mismo CHECK (cuenta_id <> cuenta_bloqueada_id)
);
CREATE INDEX IF NOT EXISTS bloqueos_cuenta_bloqueada ON public.bloqueos (cuenta_bloqueada_id);

-- Se borran solas a los 90 días (moderacion/services/purgaDenuncias.js)
CREATE TABLE IF NOT EXISTS public.denuncias (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tipo            text NOT NULL CHECK (tipo IN ('mensaje', 'perfil')),
    denunciante_id  uuid REFERENCES public.perfiles(id) ON DELETE SET NULL,
    denunciado_id   uuid REFERENCES public.perfiles(id) ON DELETE SET NULL,
    chat_id         uuid REFERENCES public.chats(id) ON DELETE SET NULL,
    mensaje_id      uuid REFERENCES public.mensajes(id) ON DELETE SET NULL,
    -- Copias de lo denunciado: se pueden revisar aunque después lo cambien o lo borren
    contenido       text,
    perfil_nombre   text,
    perfil_username text,
    perfil_avatar   text,
    motivo          text NOT NULL CHECK (motivo IN ('spam', 'acoso', 'odio', 'sexual', 'violencia', 'otro')),
    detalle         text CHECK (char_length(detalle) <= 500),
    estado          text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'revisada', 'descartada')),
    created_at      timestamptz NOT NULL DEFAULT now()
);

-- Cada perfil denuncia un mensaje una sola vez, y a una persona una vez mientras no se haya revisado
CREATE UNIQUE INDEX IF NOT EXISTS denuncias_una_por_mensaje
    ON public.denuncias (denunciante_id, mensaje_id) WHERE tipo = 'mensaje';
CREATE UNIQUE INDEX IF NOT EXISTS denuncias_una_por_perfil
    ON public.denuncias (denunciante_id, denunciado_id) WHERE tipo = 'perfil' AND estado = 'pendiente';
CREATE INDEX IF NOT EXISTS denuncias_denunciado ON public.denuncias (denunciado_id);
CREATE INDEX IF NOT EXISTS denuncias_mensaje ON public.denuncias (mensaje_id);
CREATE INDEX IF NOT EXISTS denuncias_fecha ON public.denuncias (created_at);

-- Sin políticas: solo entra el backend, no la API pública de Supabase
ALTER TABLE public.bloqueos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.denuncias ENABLE ROW LEVEL SECURITY;
