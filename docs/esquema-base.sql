-- Estructura del esquema "public" de Melodika, tomada de la base el 2026-12-08.
-- Es SOLO DE REFERENCIA: no es una migración y no hay que ejecutarla. No incluye datos.
-- Para cambiar la base se crea una migración nueva en src/database/migrations/.

-- ===== Tipos =====
CREATE TYPE public.estado_amistad AS ENUM ('pendiente', 'aceptada', 'rechazada');
CREATE TYPE public.nivel_dificultad AS ENUM ('principiante', 'intermedio', 'avanzado');
CREATE TYPE public.rol_usuario AS ENUM ('alumno', 'admin', 'profesor');
CREATE TYPE public.tipo_camino AS ENUM ('general', 'solista', 'banda');
CREATE TYPE public.tipo_notificacion AS ENUM ('amistad', 'mensaje', 'logro', 'sistema');

-- ===== Funciones =====
CREATE OR REPLACE FUNCTION public.actualizar_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
    new.updated_at = now();
    return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  insert into public.cuentas (
    auth_id,
    nombre,
    apellido,
    telefono,
    plan_premium,
    rol
  )
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'nombre', ''),
    coalesce(new.raw_user_meta_data->>'apellido', ''),
    coalesce(new.raw_user_meta_data->>'telefono', ''),
    false,
    'alumno'
  );
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.practica_posiciones_validas(pos jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
AS $function$
      SELECT CASE WHEN jsonb_typeof(pos) = 'array' THEN
        jsonb_array_length(pos) > 0 AND NOT jsonb_path_exists(pos,
          '$[*] ? (!(@.cuerda.type() == "number") || !(@.traste.type() == "number") || @.cuerda < 1 || @.cuerda > 6 || @.traste < 0 || @.cuerda.floor() != @.cuerda || @.traste.floor() != @.traste || @.dedo.type() != "number" || @.dedo < 1 || @.dedo > 4)')
      ELSE false END
    $function$;

CREATE OR REPLACE FUNCTION public.practica_recorte_valido(r jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
AS $function$
  SELECT jsonb_typeof(r) = 'object'
    AND jsonb_typeof(r->'x') = 'number' AND jsonb_typeof(r->'y') = 'number'
    AND jsonb_typeof(r->'ancho') = 'number' AND jsonb_typeof(r->'alto') = 'number'
    AND (r->>'x')::numeric BETWEEN 0 AND 1 AND (r->>'y')::numeric BETWEEN 0 AND 1
    AND (r->>'ancho')::numeric > 0 AND (r->>'ancho')::numeric <= 1
    AND (r->>'alto')::numeric > 0 AND (r->>'alto')::numeric <= 1
$function$;

CREATE OR REPLACE FUNCTION public.practica_tempo_valido(t jsonb, cantidad_pasos integer)
 RETURNS boolean
 LANGUAGE plpgsql
 IMMUTABLE
AS $function$
    BEGIN
      IF jsonb_typeof(t) IS DISTINCT FROM 'object' THEN RETURN false; END IF;
      IF jsonb_typeof(t->'bpm') IS DISTINCT FROM 'number' OR (t->>'bpm')::numeric NOT BETWEEN 30 AND 240 THEN RETURN false; END IF;
      IF jsonb_typeof(t->'duraciones') IS DISTINCT FROM 'array' OR jsonb_array_length(t->'duraciones') <> cantidad_pasos THEN RETURN false; END IF;
      IF jsonb_path_exists(t->'duraciones', '$[*] ? (@.type() != "number" || @ <= 0)') THEN RETURN false; END IF;
      IF t ? 'aprobar' AND (jsonb_typeof(t->'aprobar') <> 'number' OR (t->>'aprobar')::numeric NOT BETWEEN 0.1 AND 1) THEN RETURN false; END IF;
      IF t ? 'escalon' AND (jsonb_typeof(t->'escalon') <> 'number' OR (t->>'escalon')::numeric <= 0 OR (t->>'escalon')::numeric >= 1) THEN RETURN false; END IF;
      RETURN true;
    END
$function$;

CREATE OR REPLACE FUNCTION public.practica_valida(p jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 IMMUTABLE
AS $function$
    DECLARE paso jsonb; preg jsonb; cu jsonb; n int; vistas int[] := '{}'; num int;
            compas numeric; subdivision numeric; etapa jsonb; consigna jsonb;
    BEGIN
      IF p IS NULL THEN RETURN true; END IF;
      IF jsonb_typeof(p) <> 'object' THEN RETURN false; END IF;
      IF p->>'tipo' IN ('nota', 'acorde') THEN
        IF jsonb_typeof(p->'nombre') IS DISTINCT FROM 'string' THEN RETURN false; END IF;
        RETURN public.practica_posiciones_validas(p->'posiciones');
      ELSIF p->>'tipo' = 'secuencia' THEN
        IF p ? 'nombre' AND jsonb_typeof(p->'nombre') <> 'string' THEN RETURN false; END IF;
        IF jsonb_typeof(p->'pasos') IS DISTINCT FROM 'array' THEN RETURN false; END IF;
        IF jsonb_array_length(p->'pasos') < 3 THEN RETURN false; END IF;
        IF p ? 'tempo' AND NOT public.practica_tempo_valido(p->'tempo', jsonb_array_length(p->'pasos')) THEN RETURN false; END IF;
        FOR paso IN SELECT value FROM jsonb_array_elements(p->'pasos') LOOP
          IF jsonb_typeof(paso) IS DISTINCT FROM 'object' THEN RETURN false; END IF;
          IF COALESCE(paso->>'tipo', '') NOT IN ('nota', 'acorde') THEN RETURN false; END IF;
          IF paso->>'tipo' = 'acorde' AND jsonb_typeof(paso->'nombre') IS DISTINCT FROM 'string' THEN RETURN false; END IF;
          IF NOT public.practica_posiciones_validas(paso->'posiciones') THEN RETURN false; END IF;
        END LOOP;
        RETURN true;
      ELSIF p->>'tipo' = 'quiz' THEN
        IF p ? 'nombre' AND jsonb_typeof(p->'nombre') <> 'string' THEN RETURN false; END IF;
        IF p ? 'imagen' AND jsonb_typeof(p->'imagen') <> 'string' THEN RETURN false; END IF;
        IF jsonb_typeof(p->'preguntas') IS DISTINCT FROM 'array' THEN RETURN false; END IF;
        IF jsonb_array_length(p->'preguntas') < 1 THEN RETURN false; END IF;
        FOR preg IN SELECT value FROM jsonb_array_elements(p->'preguntas') LOOP
          IF jsonb_typeof(preg) IS DISTINCT FROM 'object' THEN RETURN false; END IF;
          IF jsonb_typeof(preg->'pregunta') IS DISTINCT FROM 'string' THEN RETURN false; END IF;
          IF jsonb_typeof(preg->'opciones') IS DISTINCT FROM 'array' THEN RETURN false; END IF;
          n := jsonb_array_length(preg->'opciones');
          IF n < 2 THEN RETURN false; END IF;
          IF jsonb_path_exists(preg->'opciones', '$[*] ? (@.type() != "string")') THEN RETURN false; END IF;
          IF jsonb_typeof(preg->'correcta') IS DISTINCT FROM 'number' THEN RETURN false; END IF;
          IF (preg->>'correcta')::numeric <> floor((preg->>'correcta')::numeric)
             OR (preg->>'correcta')::numeric < 0 OR (preg->>'correcta')::numeric >= n THEN RETURN false; END IF;
          IF preg ? 'explicacion' AND jsonb_typeof(preg->'explicacion') <> 'string' THEN RETURN false; END IF;
          IF preg ? 'imagen' AND jsonb_typeof(preg->'imagen') <> 'string' THEN RETURN false; END IF;
          IF preg ? 'recorte' AND NOT public.practica_recorte_valido(preg->'recorte') THEN RETURN false; END IF;
          IF preg ? 'marcador' AND jsonb_typeof(preg->'marcador') <> 'object' THEN RETURN false; END IF;
        END LOOP;
        RETURN true;
      ELSIF p->>'tipo' = 'afinacion' THEN
        IF p ? 'nombre' AND jsonb_typeof(p->'nombre') <> 'string' THEN RETURN false; END IF;
        IF p ? 'toleranciaCents' AND (jsonb_typeof(p->'toleranciaCents') <> 'number'
           OR (p->>'toleranciaCents')::numeric NOT BETWEEN 1 AND 50) THEN RETURN false; END IF;
        IF p ? 'msEstable' AND (jsonb_typeof(p->'msEstable') <> 'number'
           OR (p->>'msEstable')::numeric NOT BETWEEN 200 AND 10000) THEN RETURN false; END IF;
        IF jsonb_typeof(p->'cuerdas') IS DISTINCT FROM 'array' THEN RETURN false; END IF;
        IF jsonb_array_length(p->'cuerdas') < 1 THEN RETURN false; END IF;
        FOR cu IN SELECT value FROM jsonb_array_elements(p->'cuerdas') LOOP
          IF jsonb_typeof(cu) IS DISTINCT FROM 'object' THEN RETURN false; END IF;
          IF jsonb_typeof(cu->'cuerda') IS DISTINCT FROM 'number' THEN RETURN false; END IF;
          IF (cu->>'cuerda')::numeric <> floor((cu->>'cuerda')::numeric)
             OR (cu->>'cuerda')::numeric NOT BETWEEN 1 AND 6 THEN RETURN false; END IF;
          num := (cu->>'cuerda')::int;
          IF num = ANY(vistas) THEN RETURN false; END IF;
          vistas := vistas || num;
          IF cu ? 'nota' AND jsonb_typeof(cu->'nota') <> 'string' THEN RETURN false; END IF;
          IF cu ? 'frecuencia' AND (jsonb_typeof(cu->'frecuencia') <> 'number'
             OR (cu->>'frecuencia')::numeric NOT BETWEEN 40 AND 1000) THEN RETURN false; END IF;
        END LOOP;
        RETURN true;
      ELSIF p->>'tipo' = 'ritmo' THEN
        IF p ? 'nombre' AND jsonb_typeof(p->'nombre') <> 'string' THEN RETURN false; END IF;
        IF jsonb_typeof(p->'compas') IS DISTINCT FROM 'number' THEN RETURN false; END IF;
        compas := (p->>'compas')::numeric;
        IF compas <> floor(compas) OR compas NOT BETWEEN 1 AND 12 THEN RETURN false; END IF;
        subdivision := 1;
        IF p ? 'subdivision' THEN
          IF jsonb_typeof(p->'subdivision') <> 'number' THEN RETURN false; END IF;
          subdivision := (p->>'subdivision')::numeric;
          IF subdivision <> floor(subdivision) OR subdivision NOT BETWEEN 1 AND 4 THEN RETURN false; END IF;
        END IF;
        IF p ? 'patron' THEN
          IF jsonb_typeof(p->'patron') <> 'array' THEN RETURN false; END IF;
          IF jsonb_array_length(p->'patron') <> compas * subdivision THEN RETURN false; END IF;
          IF jsonb_path_exists(p->'patron', '$[*] ? (@.type() != "number" || (@ != 0 && @ != 1))') THEN RETURN false; END IF;
          IF NOT jsonb_path_exists(p->'patron', '$[*] ? (@ == 1)') THEN RETURN false; END IF;
        END IF;
        IF jsonb_typeof(p->'etapas') IS DISTINCT FROM 'array' THEN RETURN false; END IF;
        IF jsonb_array_length(p->'etapas') < 1 THEN RETURN false; END IF;
        FOR etapa IN SELECT value FROM jsonb_array_elements(p->'etapas') LOOP
          IF jsonb_typeof(etapa) IS DISTINCT FROM 'object' THEN RETURN false; END IF;
          IF jsonb_typeof(etapa->'bpm') IS DISTINCT FROM 'number'
             OR (etapa->>'bpm')::numeric NOT BETWEEN 30 AND 240 THEN RETURN false; END IF;
          IF jsonb_typeof(etapa->'compases') IS DISTINCT FROM 'number'
             OR (etapa->>'compases')::numeric <> floor((etapa->>'compases')::numeric)
             OR (etapa->>'compases')::numeric NOT BETWEEN 1 AND 200 THEN RETURN false; END IF;
        END LOOP;
        IF p ? 'cuenta' AND (jsonb_typeof(p->'cuenta') <> 'number'
           OR (p->>'cuenta')::numeric <> floor((p->>'cuenta')::numeric)
           OR (p->>'cuenta')::numeric NOT BETWEEN 0 AND 4) THEN RETURN false; END IF;
        IF p ? 'clicQueDesaparece' AND jsonb_typeof(p->'clicQueDesaparece') <> 'boolean' THEN RETURN false; END IF;
        IF p ? 'aprobar' AND (jsonb_typeof(p->'aprobar') <> 'number'
           OR (p->>'aprobar')::numeric NOT BETWEEN 0.1 AND 1) THEN RETURN false; END IF;
        RETURN true;
      ELSIF p->>'tipo' = 'cancion' THEN
        IF p ? 'nombre' AND jsonb_typeof(p->'nombre') <> 'string' THEN RETURN false; END IF;
        IF jsonb_typeof(p->'cancionId') IS DISTINCT FROM 'string' OR p->>'cancionId' = '' THEN RETURN false; END IF;
        IF COALESCE(p->>'fase', '') NOT IN ('aprender', 'tocar') THEN RETURN false; END IF;
        IF p ? 'bpm' AND (jsonb_typeof(p->'bpm') <> 'number' OR (p->>'bpm')::numeric NOT BETWEEN 30 AND 240) THEN RETURN false; END IF;
        IF p ? 'aprobar' AND (jsonb_typeof(p->'aprobar') <> 'number' OR (p->>'aprobar')::numeric NOT BETWEEN 0.1 AND 1) THEN RETURN false; END IF;
        IF p ? 'escalon' AND (jsonb_typeof(p->'escalon') <> 'number' OR (p->>'escalon')::numeric <= 0 OR (p->>'escalon')::numeric >= 1) THEN RETURN false; END IF;
        RETURN true;
      ELSIF p->>'tipo' = 'consignas' THEN
        IF p ? 'nombre' AND jsonb_typeof(p->'nombre') <> 'string' THEN RETURN false; END IF;
        IF jsonb_typeof(p->'consignas') IS DISTINCT FROM 'array' THEN RETURN false; END IF;
        IF jsonb_array_length(p->'consignas') < 1 THEN RETURN false; END IF;
        FOR consigna IN SELECT value FROM jsonb_array_elements(p->'consignas') LOOP
          IF jsonb_typeof(consigna) IS DISTINCT FROM 'object' THEN RETURN false; END IF;
          IF consigna->>'tipo' = 'consignas' THEN RETURN false; END IF;
          IF jsonb_typeof(consigna->'instruccion') IS DISTINCT FROM 'string' OR consigna->>'instruccion' = '' THEN RETURN false; END IF;
          IF NOT public.practica_valida(consigna) THEN RETURN false; END IF;
        END LOOP;
        RETURN true;
      ELSIF p->>'tipo' = 'notasAlAzar' THEN
        IF p ? 'nombre' AND jsonb_typeof(p->'nombre') <> 'string' THEN RETURN false; END IF;
        IF jsonb_typeof(p->'cantidad') IS DISTINCT FROM 'number'
           OR (p->>'cantidad')::numeric <> floor((p->>'cantidad')::numeric)
           OR (p->>'cantidad')::numeric NOT BETWEEN 1 AND 50 THEN RETURN false; END IF;
        IF jsonb_typeof(p->'cuerdas') IS DISTINCT FROM 'array' OR jsonb_array_length(p->'cuerdas') < 1 THEN RETURN false; END IF;
        IF jsonb_path_exists(p->'cuerdas', '$[*] ? (@.type() != "number" || @ < 1 || @ > 6 || @ != @.floor())') THEN RETURN false; END IF;
        IF jsonb_typeof(p->'trastes') IS DISTINCT FROM 'array' OR jsonb_array_length(p->'trastes') < 1 THEN RETURN false; END IF;
        IF jsonb_path_exists(p->'trastes', '$[*] ? (@.type() != "number" || @ < 0 || @ > 12 || @ != @.floor())') THEN RETURN false; END IF;
        IF p ? 'dedo' AND (jsonb_typeof(p->'dedo') <> 'number' OR (p->>'dedo')::numeric NOT BETWEEN 1 AND 4
           OR (p->>'dedo')::numeric <> floor((p->>'dedo')::numeric)) THEN RETURN false; END IF;
        IF p ? 'dedoPorTraste' AND jsonb_typeof(p->'dedoPorTraste') <> 'boolean' THEN RETURN false; END IF;
        -- Tiene que decir con qué dedo se pisa: uno fijo o el número del traste
        IF NOT (p ? 'dedo') AND COALESCE((p->>'dedoPorTraste')::boolean, false) = false THEN RETURN false; END IF;
        IF p ? 'vecesPorTraste' THEN
          IF jsonb_typeof(p->'vecesPorTraste') <> 'number' OR (p->>'vecesPorTraste')::numeric < 1
             OR (p->>'vecesPorTraste')::numeric <> floor((p->>'vecesPorTraste')::numeric) THEN RETURN false; END IF;
          IF (p->>'cantidad')::numeric <> jsonb_array_length(p->'trastes') * (p->>'vecesPorTraste')::numeric THEN RETURN false; END IF;
        END IF;
        RETURN true;
      END IF;
      RETURN false;
    END
$function$;

CREATE OR REPLACE FUNCTION public.rls_auto_enable()
 RETURNS event_trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        EXECUTE format('alter table if exists %s enable row level security', cmd.object_identity);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$;

-- ===== Tablas =====

CREATE TABLE public.amistades (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    perfil_1_id uuid NOT NULL,
    perfil_2_id uuid NOT NULL,
    estado estado_amistad DEFAULT 'pendiente'::estado_amistad,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT amistades_pkey PRIMARY KEY (id),
    CONSTRAINT amistades_perfil_1_id_fkey FOREIGN KEY (perfil_1_id) REFERENCES perfiles(id) ON DELETE CASCADE,
    CONSTRAINT amistades_perfil_2_id_fkey FOREIGN KEY (perfil_2_id) REFERENCES perfiles(id) ON DELETE CASCADE
);
ALTER TABLE public.amistades ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_amistades_perfil_1 ON public.amistades USING btree (perfil_1_id);
CREATE INDEX idx_amistades_perfil_2 ON public.amistades USING btree (perfil_2_id);
CREATE UNIQUE INDEX amistades_par_unico ON public.amistades USING btree (LEAST(perfil_1_id, perfil_2_id), GREATEST(perfil_1_id, perfil_2_id));

CREATE TABLE public.bloqueos (
    cuenta_id uuid NOT NULL,
    cuenta_bloqueada_id uuid NOT NULL,
    perfil_bloqueado_id uuid NOT NULL,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT bloqueos_pkey PRIMARY KEY (cuenta_id, cuenta_bloqueada_id),
    CONSTRAINT bloqueos_cuenta_bloqueada_id_fkey FOREIGN KEY (cuenta_bloqueada_id) REFERENCES cuentas(id) ON DELETE CASCADE,
    CONSTRAINT bloqueos_cuenta_id_fkey FOREIGN KEY (cuenta_id) REFERENCES cuentas(id) ON DELETE CASCADE,
    CONSTRAINT bloqueos_no_a_si_mismo CHECK ((cuenta_id <> cuenta_bloqueada_id))
);
ALTER TABLE public.bloqueos ENABLE ROW LEVEL SECURITY;
CREATE INDEX bloqueos_cuenta_bloqueada ON public.bloqueos USING btree (cuenta_bloqueada_id);

CREATE TABLE public.caminos (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    nombre character varying(100) NOT NULL,
    tipo tipo_camino NOT NULL,
    instrumento_id uuid,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT caminos_pkey PRIMARY KEY (id),
    CONSTRAINT caminos_instrumento_id_fkey FOREIGN KEY (instrumento_id) REFERENCES instrumentos(id)
);
ALTER TABLE public.caminos ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.cancion_versiones (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    cancion_id uuid NOT NULL,
    instrumento_id uuid,
    nivel nivel_dificultad NOT NULL,
    nombre character varying(150),
    audio_url text,
    video_url text,
    total_notas integer DEFAULT 0,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT cancion_versiones_pkey PRIMARY KEY (id),
    CONSTRAINT cancion_versiones_cancion_id_fkey FOREIGN KEY (cancion_id) REFERENCES canciones(id) ON DELETE CASCADE,
    CONSTRAINT cancion_versiones_instrumento_id_fkey FOREIGN KEY (instrumento_id) REFERENCES instrumentos(id)
);
ALTER TABLE public.cancion_versiones ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.canciones (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    titulo character varying(150) NOT NULL,
    artista character varying(150),
    imagen_url text,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT canciones_pkey PRIMARY KEY (id)
);
ALTER TABLE public.canciones ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.canciones_estrellas (
    perfil_id uuid NOT NULL,
    cancion_id text NOT NULL,
    estrellas smallint NOT NULL,
    actualizada_en timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT canciones_estrellas_pkey PRIMARY KEY (perfil_id, cancion_id),
    CONSTRAINT canciones_estrellas_cancion_id_fkey FOREIGN KEY (cancion_id) REFERENCES canciones_practica(id) ON DELETE CASCADE,
    CONSTRAINT canciones_estrellas_perfil_id_fkey FOREIGN KEY (perfil_id) REFERENCES perfiles(id) ON DELETE CASCADE,
    CONSTRAINT canciones_estrellas_estrellas_check CHECK (((estrellas >= 1) AND (estrellas <= 3)))
);
ALTER TABLE public.canciones_estrellas ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.canciones_favoritas (
    perfil_id uuid NOT NULL,
    cancion_id text NOT NULL,
    creada_en timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT canciones_favoritas_pkey PRIMARY KEY (perfil_id, cancion_id),
    CONSTRAINT canciones_favoritas_cancion_id_fkey FOREIGN KEY (cancion_id) REFERENCES canciones_practica(id) ON DELETE CASCADE,
    CONSTRAINT canciones_favoritas_perfil_id_fkey FOREIGN KEY (perfil_id) REFERENCES perfiles(id) ON DELETE CASCADE
);
ALTER TABLE public.canciones_favoritas ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.canciones_practica (
    id text NOT NULL,
    titulo text NOT NULL,
    artista text NOT NULL,
    bpm integer NOT NULL,
    capo integer NOT NULL DEFAULT 0,
    progresion jsonb NOT NULL,
    formas jsonb NOT NULL,
    nota_rasgueo text,
    consejo text NOT NULL,
    orden integer NOT NULL DEFAULT 0,
    genero text,
    portada text,
    dificultad text,
    CONSTRAINT canciones_practica_pkey PRIMARY KEY (id),
    CONSTRAINT canciones_practica_bpm_check CHECK (((bpm >= 40) AND (bpm <= 220))),
    CONSTRAINT canciones_practica_capo_check CHECK (((capo >= 0) AND (capo <= 7))),
    CONSTRAINT canciones_practica_dificultad_valida CHECK ((dificultad = ANY (ARRAY['facil'::text, 'intermedia'::text, 'dificil'::text]))),
    CONSTRAINT canciones_practica_formas_check CHECK ((jsonb_typeof(formas) = 'object'::text)),
    CONSTRAINT canciones_practica_progresion_check CHECK (((jsonb_typeof(progresion) = 'array'::text) AND (jsonb_array_length(progresion) > 0)))
);
ALTER TABLE public.canciones_practica ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.chat_expulsados (
    chat_id uuid NOT NULL,
    perfil_id uuid NOT NULL,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT chat_expulsados_pkey PRIMARY KEY (chat_id, perfil_id),
    CONSTRAINT chat_expulsados_chat_id_fkey FOREIGN KEY (chat_id) REFERENCES chats(id) ON DELETE CASCADE,
    CONSTRAINT chat_expulsados_perfil_id_fkey FOREIGN KEY (perfil_id) REFERENCES perfiles(id) ON DELETE CASCADE
);
ALTER TABLE public.chat_expulsados ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.chat_participantes (
    chat_id uuid NOT NULL,
    perfil_id uuid NOT NULL,
    rol text NOT NULL DEFAULT 'miembro'::text,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT chat_participantes_pkey PRIMARY KEY (chat_id, perfil_id),
    CONSTRAINT chat_participantes_chat_id_fkey FOREIGN KEY (chat_id) REFERENCES chats(id) ON DELETE CASCADE,
    CONSTRAINT chat_participantes_perfil_id_fkey FOREIGN KEY (perfil_id) REFERENCES perfiles(id) ON DELETE CASCADE,
    CONSTRAINT chat_participantes_rol_valido CHECK ((rol = ANY (ARRAY['admin'::text, 'miembro'::text])))
);
ALTER TABLE public.chat_participantes ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_chat_participantes_perfil ON public.chat_participantes USING btree (perfil_id);

CREATE TABLE public.chats (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    created_at timestamp with time zone DEFAULT now(),
    es_grupo boolean NOT NULL DEFAULT false,
    nombre text,
    descripcion text,
    creador_id uuid,
    foto_url text,
    solo_admins_envian boolean NOT NULL DEFAULT false,
    todos_editan boolean NOT NULL DEFAULT false,
    todos_agregan boolean NOT NULL DEFAULT false,
    CONSTRAINT chats_pkey PRIMARY KEY (id),
    CONSTRAINT chats_creador_id_fkey FOREIGN KEY (creador_id) REFERENCES perfiles(id) ON DELETE SET NULL,
    CONSTRAINT chats_grupo_con_nombre CHECK (((NOT es_grupo) OR (nombre IS NOT NULL)))
);
ALTER TABLE public.chats ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.cuentas (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    auth_id uuid NOT NULL,
    nombre character varying(100) NOT NULL,
    apellido character varying(100) NOT NULL,
    telefono character varying(30),
    plan_premium boolean DEFAULT false,
    rol rol_usuario DEFAULT 'alumno'::rol_usuario,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    CONSTRAINT cuentas_auth_id_key UNIQUE (auth_id),
    CONSTRAINT cuentas_pkey PRIMARY KEY (id),
    CONSTRAINT cuentas_auth_id_fkey FOREIGN KEY (auth_id) REFERENCES auth.users(id) ON DELETE CASCADE
);
ALTER TABLE public.cuentas ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.curso_prerequisitos (
    curso_id uuid NOT NULL,
    prerequisito_id uuid NOT NULL,
    CONSTRAINT curso_prerequisitos_pkey PRIMARY KEY (curso_id, prerequisito_id),
    CONSTRAINT curso_prerequisitos_curso_id_fkey FOREIGN KEY (curso_id) REFERENCES cursos(id) ON DELETE CASCADE,
    CONSTRAINT curso_prerequisitos_prerequisito_id_fkey FOREIGN KEY (prerequisito_id) REFERENCES cursos(id) ON DELETE CASCADE
);
ALTER TABLE public.curso_prerequisitos ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.cursos (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    nombre character varying(150) NOT NULL,
    descripcion text,
    instrumento_id uuid,
    camino_id uuid,
    nivel nivel_dificultad NOT NULL,
    orden integer NOT NULL,
    obligatorio boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    CONSTRAINT cursos_pkey PRIMARY KEY (id),
    CONSTRAINT cursos_camino_id_fkey FOREIGN KEY (camino_id) REFERENCES caminos(id),
    CONSTRAINT cursos_instrumento_id_fkey FOREIGN KEY (instrumento_id) REFERENCES instrumentos(id)
);
ALTER TABLE public.cursos ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_cursos_instrumento ON public.cursos USING btree (instrumento_id);

CREATE TABLE public.denuncias (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    tipo text NOT NULL,
    denunciante_id uuid,
    denunciado_id uuid,
    chat_id uuid,
    mensaje_id uuid,
    contenido text,
    perfil_nombre text,
    perfil_username text,
    perfil_avatar text,
    motivo text NOT NULL,
    detalle text,
    estado text NOT NULL DEFAULT 'pendiente'::text,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT denuncias_pkey PRIMARY KEY (id),
    CONSTRAINT denuncias_chat_id_fkey FOREIGN KEY (chat_id) REFERENCES chats(id) ON DELETE SET NULL,
    CONSTRAINT denuncias_denunciado_id_fkey FOREIGN KEY (denunciado_id) REFERENCES perfiles(id) ON DELETE SET NULL,
    CONSTRAINT denuncias_denunciante_id_fkey FOREIGN KEY (denunciante_id) REFERENCES perfiles(id) ON DELETE SET NULL,
    CONSTRAINT denuncias_mensaje_id_fkey FOREIGN KEY (mensaje_id) REFERENCES mensajes(id) ON DELETE SET NULL,
    CONSTRAINT denuncias_detalle_check CHECK ((char_length(detalle) <= 500)),
    CONSTRAINT denuncias_estado_check CHECK ((estado = ANY (ARRAY['pendiente'::text, 'revisada'::text, 'descartada'::text]))),
    CONSTRAINT denuncias_motivo_check CHECK ((motivo = ANY (ARRAY['spam'::text, 'acoso'::text, 'odio'::text, 'sexual'::text, 'violencia'::text, 'otro'::text]))),
    CONSTRAINT denuncias_tipo_check CHECK ((tipo = ANY (ARRAY['mensaje'::text, 'perfil'::text])))
);
ALTER TABLE public.denuncias ENABLE ROW LEVEL SECURITY;
CREATE INDEX denuncias_denunciado ON public.denuncias USING btree (denunciado_id);
CREATE INDEX denuncias_fecha ON public.denuncias USING btree (created_at);
CREATE INDEX denuncias_mensaje ON public.denuncias USING btree (mensaje_id);
CREATE UNIQUE INDEX denuncias_una_por_mensaje ON public.denuncias USING btree (denunciante_id, mensaje_id) WHERE (tipo = 'mensaje'::text);
CREATE UNIQUE INDEX denuncias_una_por_perfil ON public.denuncias USING btree (denunciante_id, denunciado_id) WHERE ((tipo = 'perfil'::text) AND (estado = 'pendiente'::text));

CREATE TABLE public.ejercicios (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    curso_id uuid NOT NULL,
    nombre character varying(150) NOT NULL,
    descripcion text,
    orden integer NOT NULL,
    xp_recompensa integer DEFAULT 0,
    created_at timestamp with time zone DEFAULT now(),
    tipo text,
    youtube_id text,
    duracion_segundos integer,
    cuerda integer,
    traste_objetivo integer,
    nota_esperada text,
    dot_left text,
    dot_bottom text,
    texto_teoria text,
    texto_destacado text,
    instrucciones jsonb DEFAULT '[]'::jsonb,
    practica jsonb,
    clave text,
    CONSTRAINT ejercicios_pkey PRIMARY KEY (id),
    CONSTRAINT ejercicios_curso_id_fkey FOREIGN KEY (curso_id) REFERENCES cursos(id) ON DELETE CASCADE,
    CONSTRAINT ejercicios_practica_valida CHECK (practica_valida(practica))
);
ALTER TABLE public.ejercicios ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_ejercicios_curso ON public.ejercicios USING btree (curso_id);
CREATE UNIQUE INDEX ejercicios_clave_unica ON public.ejercicios USING btree (clave);

CREATE TABLE public.eventos (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    perfil_id uuid,
    nombre character varying(150) NOT NULL,
    datos jsonb,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT eventos_pkey PRIMARY KEY (id),
    CONSTRAINT eventos_perfil_id_fkey FOREIGN KEY (perfil_id) REFERENCES perfiles(id) ON DELETE CASCADE
);
ALTER TABLE public.eventos ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_eventos_perfil ON public.eventos USING btree (perfil_id);
CREATE INDEX idx_eventos_perfil_nombre_fecha ON public.eventos USING btree (perfil_id, nombre, created_at DESC);

CREATE TABLE public.generos (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    nombre character varying(100) NOT NULL,
    CONSTRAINT generos_nombre_key UNIQUE (nombre),
    CONSTRAINT generos_pkey PRIMARY KEY (id)
);
ALTER TABLE public.generos ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.grupo_rankings (
    chat_id uuid NOT NULL,
    creador_id uuid,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    nombre text,
    es_privado boolean NOT NULL DEFAULT false,
    CONSTRAINT grupo_rankings_pkey PRIMARY KEY (chat_id),
    CONSTRAINT grupo_rankings_chat_id_fkey FOREIGN KEY (chat_id) REFERENCES chats(id) ON DELETE CASCADE,
    CONSTRAINT grupo_rankings_creador_id_fkey FOREIGN KEY (creador_id) REFERENCES perfiles(id) ON DELETE SET NULL,
    CONSTRAINT grupo_rankings_nombre_check CHECK ((char_length(nombre) <= 40))
);
ALTER TABLE public.grupo_rankings ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.instrumentos (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    nombre character varying(50) NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT instrumentos_nombre_key UNIQUE (nombre),
    CONSTRAINT instrumentos_pkey PRIMARY KEY (id)
);
ALTER TABLE public.instrumentos ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.intentos_canciones (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    perfil_id uuid NOT NULL,
    cancion_version_id uuid NOT NULL,
    notas_correctas integer DEFAULT 0,
    notas_totales integer DEFAULT 0,
    precision numeric(5,2) DEFAULT 0,
    puntaje integer DEFAULT 0,
    grabacion_url text,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT intentos_canciones_pkey PRIMARY KEY (id),
    CONSTRAINT intentos_canciones_cancion_version_id_fkey FOREIGN KEY (cancion_version_id) REFERENCES cancion_versiones(id) ON DELETE CASCADE,
    CONSTRAINT intentos_canciones_perfil_id_fkey FOREIGN KEY (perfil_id) REFERENCES perfiles(id) ON DELETE CASCADE
);
ALTER TABLE public.intentos_canciones ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_intentos_perfil ON public.intentos_canciones USING btree (perfil_id);

CREATE TABLE public.invitaciones_amistad (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    perfil_id uuid NOT NULL,
    token text NOT NULL,
    activo boolean NOT NULL DEFAULT true,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT invitaciones_amistad_token_key UNIQUE (token),
    CONSTRAINT invitaciones_amistad_pkey PRIMARY KEY (id),
    CONSTRAINT invitaciones_amistad_perfil_id_fkey FOREIGN KEY (perfil_id) REFERENCES perfiles(id) ON DELETE CASCADE,
    CONSTRAINT invitaciones_amistad_token_check CHECK ((token ~ '^[A-Za-z0-9_-]{22}$'::text))
);
ALTER TABLE public.invitaciones_amistad ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX invitaciones_amistad_activa_unica ON public.invitaciones_amistad USING btree (perfil_id) WHERE activo;

CREATE TABLE public.logros (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    nombre character varying(150) NOT NULL,
    descripcion text,
    icono_url text,
    xp_recompensa integer DEFAULT 0,
    CONSTRAINT logros_pkey PRIMARY KEY (id)
);
ALTER TABLE public.logros ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.mensajes (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    chat_id uuid NOT NULL,
    remitente_id uuid,
    contenido text NOT NULL,
    leido boolean DEFAULT false,
    created_at timestamp with time zone DEFAULT now(),
    tipo text NOT NULL DEFAULT 'texto'::text,
    CONSTRAINT mensajes_pkey PRIMARY KEY (id),
    CONSTRAINT mensajes_chat_id_fkey FOREIGN KEY (chat_id) REFERENCES chats(id) ON DELETE CASCADE,
    CONSTRAINT mensajes_remitente_id_fkey FOREIGN KEY (remitente_id) REFERENCES perfiles(id) ON DELETE SET NULL
);
ALTER TABLE public.mensajes ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_mensajes_chat ON public.mensajes USING btree (chat_id);
CREATE INDEX idx_mensajes_chat_orden ON public.mensajes USING btree (chat_id, created_at, id);

CREATE TABLE public.notificaciones (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    perfil_id uuid NOT NULL,
    tipo tipo_notificacion NOT NULL,
    titulo character varying(150) NOT NULL,
    descripcion text,
    leida boolean DEFAULT false,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT notificaciones_pkey PRIMARY KEY (id),
    CONSTRAINT notificaciones_perfil_id_fkey FOREIGN KEY (perfil_id) REFERENCES perfiles(id) ON DELETE CASCADE
);
ALTER TABLE public.notificaciones ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_notificaciones_perfil ON public.notificaciones USING btree (perfil_id);

CREATE TABLE public.perfil_generos (
    perfil_id uuid NOT NULL,
    genero_id uuid NOT NULL,
    CONSTRAINT perfil_generos_pkey PRIMARY KEY (perfil_id, genero_id),
    CONSTRAINT perfil_generos_genero_id_fkey FOREIGN KEY (genero_id) REFERENCES generos(id) ON DELETE CASCADE,
    CONSTRAINT perfil_generos_perfil_id_fkey FOREIGN KEY (perfil_id) REFERENCES perfiles(id) ON DELETE CASCADE
);
ALTER TABLE public.perfil_generos ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.perfil_instrumentos (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    perfil_id uuid NOT NULL,
    instrumento_id uuid NOT NULL,
    nivel nivel_dificultad DEFAULT 'principiante'::nivel_dificultad,
    xp integer DEFAULT 0,
    porcentaje_completado numeric(5,2) DEFAULT 0,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT perfil_instrumentos_perfil_id_instrumento_id_key UNIQUE (perfil_id, instrumento_id),
    CONSTRAINT perfil_instrumentos_pkey PRIMARY KEY (id),
    CONSTRAINT perfil_instrumentos_instrumento_id_fkey FOREIGN KEY (instrumento_id) REFERENCES instrumentos(id) ON DELETE CASCADE,
    CONSTRAINT perfil_instrumentos_perfil_id_fkey FOREIGN KEY (perfil_id) REFERENCES perfiles(id) ON DELETE CASCADE
);
ALTER TABLE public.perfil_instrumentos ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.perfil_logros (
    perfil_id uuid NOT NULL,
    logro_id uuid NOT NULL,
    obtenido_at timestamp with time zone DEFAULT now(),
    CONSTRAINT perfil_logros_pkey PRIMARY KEY (perfil_id, logro_id),
    CONSTRAINT perfil_logros_logro_id_fkey FOREIGN KEY (logro_id) REFERENCES logros(id) ON DELETE CASCADE,
    CONSTRAINT perfil_logros_perfil_id_fkey FOREIGN KEY (perfil_id) REFERENCES perfiles(id) ON DELETE CASCADE
);
ALTER TABLE public.perfil_logros ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.perfiles (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    cuenta_id uuid NOT NULL,
    nombre text NOT NULL,
    username text NOT NULL,
    avatar_url text,
    pais character varying(100),
    xp integer DEFAULT 0,
    racha integer DEFAULT 0,
    instrumento_actual_id uuid,
    activo boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    fecha_nacimiento date,
    genero text,
    es_publico boolean NOT NULL DEFAULT true,
    es_zurdo boolean NOT NULL DEFAULT false,
    CONSTRAINT perfiles_pkey PRIMARY KEY (id),
    CONSTRAINT perfiles_cuenta_id_fkey FOREIGN KEY (cuenta_id) REFERENCES cuentas(id) ON DELETE CASCADE,
    CONSTRAINT perfiles_instrumento_actual_id_fkey FOREIGN KEY (instrumento_actual_id) REFERENCES instrumentos(id),
    CONSTRAINT maximo_3_perfiles CHECK (true)
);
ALTER TABLE public.perfiles ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_perfiles_cuenta ON public.perfiles USING btree (cuenta_id);
CREATE UNIQUE INDEX perfiles_cuenta_nombre_unico ON public.perfiles USING btree (cuenta_id, lower(nombre)) WHERE (activo = true);
CREATE UNIQUE INDEX perfiles_username_activo_unico ON public.perfiles USING btree (lower(username)) WHERE (activo = true);

CREATE TABLE public.progreso_cursos (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    perfil_id uuid NOT NULL,
    curso_id uuid NOT NULL,
    porcentaje numeric(5,2) DEFAULT 0,
    completado boolean DEFAULT false,
    ultimo_ejercicio_id uuid,
    updated_at timestamp with time zone DEFAULT now(),
    CONSTRAINT progreso_cursos_perfil_id_curso_id_key UNIQUE (perfil_id, curso_id),
    CONSTRAINT progreso_cursos_pkey PRIMARY KEY (id),
    CONSTRAINT progreso_cursos_curso_id_fkey FOREIGN KEY (curso_id) REFERENCES cursos(id) ON DELETE CASCADE,
    CONSTRAINT progreso_cursos_perfil_id_fkey FOREIGN KEY (perfil_id) REFERENCES perfiles(id) ON DELETE CASCADE,
    CONSTRAINT progreso_cursos_ultimo_ejercicio_id_fkey FOREIGN KEY (ultimo_ejercicio_id) REFERENCES ejercicios(id)
);
ALTER TABLE public.progreso_cursos ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.progreso_ejercicios (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    perfil_id uuid NOT NULL,
    ejercicio_id uuid NOT NULL,
    completado boolean DEFAULT false,
    puntaje integer DEFAULT 0,
    updated_at timestamp with time zone DEFAULT now(),
    omitida boolean NOT NULL DEFAULT false,
    CONSTRAINT progreso_ejercicios_perfil_id_ejercicio_id_key UNIQUE (perfil_id, ejercicio_id),
    CONSTRAINT progreso_ejercicios_pkey PRIMARY KEY (id),
    CONSTRAINT progreso_ejercicios_ejercicio_id_fkey FOREIGN KEY (ejercicio_id) REFERENCES ejercicios(id) ON DELETE CASCADE,
    CONSTRAINT progreso_ejercicios_perfil_id_fkey FOREIGN KEY (perfil_id) REFERENCES perfiles(id) ON DELETE CASCADE
);
ALTER TABLE public.progreso_ejercicios ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_progreso_ejercicio ON public.progreso_ejercicios USING btree (perfil_id, ejercicio_id);

CREATE TABLE public.ranking_participantes (
    chat_id uuid NOT NULL,
    perfil_id uuid NOT NULL,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT ranking_participantes_pkey PRIMARY KEY (chat_id, perfil_id),
    CONSTRAINT ranking_participantes_chat_id_fkey FOREIGN KEY (chat_id) REFERENCES grupo_rankings(chat_id) ON DELETE CASCADE,
    CONSTRAINT ranking_participantes_perfil_id_fkey FOREIGN KEY (perfil_id) REFERENCES perfiles(id) ON DELETE CASCADE
);
ALTER TABLE public.ranking_participantes ENABLE ROW LEVEL SECURITY;
CREATE INDEX ranking_participantes_perfil_idx ON public.ranking_participantes USING btree (perfil_id);

CREATE TABLE public.ranking_solicitudes (
    chat_id uuid NOT NULL,
    perfil_id uuid NOT NULL,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT ranking_solicitudes_pkey PRIMARY KEY (chat_id, perfil_id),
    CONSTRAINT ranking_solicitudes_chat_id_fkey FOREIGN KEY (chat_id) REFERENCES grupo_rankings(chat_id) ON DELETE CASCADE,
    CONSTRAINT ranking_solicitudes_perfil_id_fkey FOREIGN KEY (perfil_id) REFERENCES perfiles(id) ON DELETE CASCADE
);
ALTER TABLE public.ranking_solicitudes ENABLE ROW LEVEL SECURITY;

-- ===== Disparadores (incluye los que actúan sobre auth.users) =====
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user();
CREATE TRIGGER trigger_cuentas_updated_at BEFORE UPDATE ON public.cuentas FOR EACH ROW EXECUTE FUNCTION actualizar_updated_at();
CREATE TRIGGER trigger_cursos_updated_at BEFORE UPDATE ON public.cursos FOR EACH ROW EXECUTE FUNCTION actualizar_updated_at();
CREATE TRIGGER trigger_perfiles_updated_at BEFORE UPDATE ON public.perfiles FOR EACH ROW EXECUTE FUNCTION actualizar_updated_at();

-- ===== Políticas de acceso (RLS) =====
-- Ninguna: con RLS activado y sin políticas, la clave pública de Supabase no puede leer ni escribir. Solo accede el backend.
