-- 013: borra un índice repetido. progreso_cursos_perfil_id_curso_id_key (UNIQUE) ya cubre las mismas
-- columnas (perfil_id, curso_id). No toca datos.
DROP INDEX IF EXISTS public.idx_progreso_curso;
