-- ==============================================================================
-- BLINDAJE COMPLETO: ADMIN, ROLES, RESEÑAS Y STORAGE
-- Fecha: 2026-12-02
-- ==============================================================================

-- 1. Helper de administradores (sin parámetros, SECURITY DEFINER, search_path fijo)
CREATE OR REPLACE FUNCTION public.es_admin_nogoyork()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.rol = 'admin'::user_role
  );
$$;

-- 2. Blindaje de alta de usuarios y protección de profiles.rol
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rol_solicitado text := lower(COALESCE(new.raw_user_meta_data->>'rol', 'comerciante'));
  v_rol_seguro user_role;
BEGIN
  IF v_rol_solicitado IN ('comerciante', 'usuario') THEN
    v_rol_seguro := v_rol_solicitado::user_role;
  ELSE
    v_rol_seguro := 'comerciante'::user_role;
  END IF;

  INSERT INTO public.profiles (id, email, rol, nombre)
  VALUES (
    new.id,
    new.email,
    v_rol_seguro,
    COALESCE(new.raw_user_meta_data->>'nombre', split_part(new.email, '@', 1))
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email;

  RETURN new;
END;
$$;

CREATE OR REPLACE FUNCTION public.proteger_rol_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    IF TG_OP = 'INSERT' AND NEW.rol = 'admin'::user_role THEN
      NEW.rol := 'comerciante'::user_role;
    END IF;
    RETURN NEW;
  END IF;

  IF NOT public.es_admin_nogoyork() THEN
    IF TG_OP = 'INSERT' AND NEW.rol = 'admin'::user_role THEN
      NEW.rol := 'comerciante'::user_role;
    ELSIF TG_OP = 'UPDATE' AND NEW.rol IS DISTINCT FROM OLD.rol THEN
      RAISE EXCEPTION 'No tenés permisos para modificar el rol de usuario';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_proteger_rol_profile ON public.profiles;
CREATE TRIGGER trg_proteger_rol_profile
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.proteger_rol_profile();

-- 3. Reseñas: default 'pendiente', trigger anti-bypass y RLS
ALTER TABLE public.resenas
  ALTER COLUMN estado SET DEFAULT 'pendiente';

CREATE OR REPLACE FUNCTION public.forzar_resena_pendiente()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.es_admin_nogoyork() THEN
    IF TG_OP = 'INSERT' THEN
      NEW.estado := 'pendiente';
    ELSIF TG_OP = 'UPDATE' THEN
      NEW.estado := OLD.estado;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_forzar_resena_pendiente ON public.resenas;
CREATE TRIGGER trg_forzar_resena_pendiente
  BEFORE INSERT OR UPDATE ON public.resenas
  FOR EACH ROW
  EXECUTE FUNCTION public.forzar_resena_pendiente();

ALTER TABLE public.resenas ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  pol record;
BEGIN
  FOR pol IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'resenas'
      AND cmd = 'SELECT'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.resenas', pol.policyname);
  END LOOP;
END $$;

CREATE POLICY "Publico lee resenas aprobadas"
  ON public.resenas
  FOR SELECT
  USING (estado = 'aprobado' OR public.es_admin_nogoyork());

DROP POLICY IF EXISTS "Usuarios insertan resenas pendientes" ON public.resenas;
CREATE POLICY "Usuarios insertan resenas pendientes"
  ON public.resenas
  FOR INSERT
  WITH CHECK (estado = 'pendiente' OR public.es_admin_nogoyork());

DROP POLICY IF EXISTS "Admin modera resenas" ON public.resenas;
CREATE POLICY "Admin modera resenas"
  ON public.resenas
  FOR UPDATE
  USING (public.es_admin_nogoyork())
  WITH CHECK (public.es_admin_nogoyork());

DROP POLICY IF EXISTS "Admin elimina resenas" ON public.resenas;
CREATE POLICY "Admin elimina resenas"
  ON public.resenas
  FOR DELETE
  USING (public.es_admin_nogoyork());

-- 4. Storage buckets ('comercios' y 'curriculums') y políticas por carpeta
UPDATE storage.buckets
SET file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
WHERE id = 'comercios';

UPDATE storage.buckets
SET allowed_mime_types = ARRAY[
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/jpeg',
  'image/png',
  'image/webp'
]
WHERE id = 'curriculums';

DROP POLICY IF EXISTS "Public Access comercios" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated Delete comercios" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated Update comercios" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated Upload comercios" ON storage.objects;
DROP POLICY IF EXISTS "Dueno o admin lee objetos comercios" ON storage.objects;
DROP POLICY IF EXISTS "Dueno o admin sube a comercios" ON storage.objects;
DROP POLICY IF EXISTS "Dueno o admin actualiza en comercios" ON storage.objects;
DROP POLICY IF EXISTS "Dueno o admin elimina en comercios" ON storage.objects;

CREATE OR REPLACE FUNCTION public.puede_gestionar_objeto_comercios(object_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.es_admin_nogoyork()
    OR (
      (storage.foldername(object_name))[1] = 'oficios'
      AND EXISTS (
        SELECT 1
        FROM public.oficios o
        WHERE o.id::text = (storage.foldername(object_name))[2]
          AND o.propietario_id = auth.uid()
      )
    )
    OR EXISTS (
      SELECT 1
      FROM public.comercios c
      WHERE c.propietario_id = auth.uid()
        AND (
          c.id::text = (storage.foldername(object_name))[1]
          OR (
            (storage.foldername(object_name))[1] = 'comercios'
            AND c.id::text = (storage.foldername(object_name))[2]
          )
        )
    );
$$;

CREATE POLICY "Dueno o admin lee objetos comercios"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'comercios'
    AND public.puede_gestionar_objeto_comercios(name)
  );

CREATE POLICY "Dueno o admin sube a comercios"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'comercios'
    AND public.puede_gestionar_objeto_comercios(name)
  );

CREATE POLICY "Dueno o admin actualiza en comercios"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'comercios'
    AND public.puede_gestionar_objeto_comercios(name)
  )
  WITH CHECK (
    bucket_id = 'comercios'
    AND public.puede_gestionar_objeto_comercios(name)
  );

CREATE POLICY "Dueno o admin elimina en comercios"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'comercios'
    AND public.puede_gestionar_objeto_comercios(name)
  );