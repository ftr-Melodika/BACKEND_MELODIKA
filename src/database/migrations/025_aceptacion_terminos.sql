-- 025: aceptación de los términos y condiciones. Solo agrega columnas a cuentas.
-- `terminos_version`: qué texto aceptó. `terminos_aceptados_en`: cuándo. NULL = todavía no aceptó.
ALTER TABLE cuentas ADD COLUMN IF NOT EXISTS terminos_version text;
ALTER TABLE cuentas ADD COLUMN IF NOT EXISTS terminos_aceptados_en timestamptz;
