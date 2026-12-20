-- 024: lecciones salteadas que quedan pendientes. Solo agrega columnas a progreso_ejercicios.
-- `motivo`: por qué se salteó. `omitida_en`: cuándo. `clases_desde_aviso`: lecciones completadas
-- desde que se salteó o desde el último «Más tarde».
ALTER TABLE progreso_ejercicios ADD COLUMN IF NOT EXISTS motivo text CHECK (motivo IN ('salteada', 'noMeSalio'));
ALTER TABLE progreso_ejercicios ADD COLUMN IF NOT EXISTS omitida_en timestamptz;
ALTER TABLE progreso_ejercicios ADD COLUMN IF NOT EXISTS clases_desde_aviso integer NOT NULL DEFAULT 0;

-- Lo que ya estaba omitido pasa a ser una pendiente salteada
UPDATE progreso_ejercicios SET motivo = 'salteada', omitida_en = updated_at
WHERE omitida = true AND motivo IS NULL;
