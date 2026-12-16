-- 022: pedidos de eliminación de cuenta desde la web.
-- El correo de "eliminar cuenta" y el de "confirmar cuenta" usan el mismo tipo de código en Supabase:
-- con esta tabla, el código solo borra la cuenta si hubo un pedido reciente para ese correo.
-- Se guarda el hash SHA-256 del email en minúsculas (no el email). El pedido se anota solo si Supabase
-- mandó el correo (cuenta existente y sin límite de envíos); la respuesta es igual en todos los casos,
-- así que no revela si la cuenta existe. No toca datos. Se puede correr más de una vez.
CREATE TABLE IF NOT EXISTS public.solicitudes_eliminacion (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email_hash  text        NOT NULL,
    creada_en   timestamptz NOT NULL DEFAULT now(),
    vence_en    timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS solicitudes_eliminacion_email_hash
    ON public.solicitudes_eliminacion (email_hash);
CREATE INDEX IF NOT EXISTS solicitudes_eliminacion_vence_en
    ON public.solicitudes_eliminacion (vence_en);

-- Sin políticas: solo entra el backend, no la API pública de Supabase
ALTER TABLE public.solicitudes_eliminacion ENABLE ROW LEVEL SECURITY;
