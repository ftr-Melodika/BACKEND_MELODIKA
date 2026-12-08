-- 020: clave fija por lección. El seed de cursos empareja las lecciones por esta clave y no por el
-- nombre (que lleva el número de la clase), así renumerar o renombrar no borra el progreso de nadie.
--   npm run migrar -- 020_ejercicios_clave.sql
-- Se puede correr más de una vez sin romper nada. No toca datos existentes: la clave queda vacía hasta
-- el próximo npm run seed:cursos, que la completa emparejando por nombre.
ALTER TABLE public.ejercicios ADD COLUMN IF NOT EXISTS clave text;

-- Admite varias filas sin clave (NULL), pero no dos lecciones con la misma
CREATE UNIQUE INDEX IF NOT EXISTS ejercicios_clave_unica ON public.ejercicios (clave);
