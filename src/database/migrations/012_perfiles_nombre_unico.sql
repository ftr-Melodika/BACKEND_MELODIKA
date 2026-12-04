-- 012: una cuenta no puede tener dos perfiles activos con el mismo nombre (sin importar mayúsculas).
-- Al crear ya se controlaba; esto cubre también el cambio de nombre. Los perfiles dados de baja no
-- cuentan, así su nombre se puede volver a usar. No toca datos.
CREATE UNIQUE INDEX IF NOT EXISTS perfiles_cuenta_nombre_unico
    ON public.perfiles (cuenta_id, lower(nombre))
    WHERE activo = true;
