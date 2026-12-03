-- ==============================================================================
-- BLINDAJE DE RESEÑAS Y STORAGE (BUCKET 'comercios')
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
  SELECT COALESCE(
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.rol = 'admin'::user_role
    )
    OR lower(auth.jwt() ->> 'email') IN (
      'tomasabarreto6@gmail.com',
      'barretojuanagustin@gmail.com',
      'allendeveraagustin@gmail.com'
    ),
    false
  );
$$;

-- 2. Reseñas: default 'pendiente', trigger anti-bypass y RLS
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

DROP POLICY IF EXISTS "Publico lee resenas aprobadas" ON public.resenas;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.resenas;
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

-- 3. Storage bucket 'comercios': validación de propiedad por carpeta y límites
DROP POLICY IF EXISTS "Authenticated Delete comercios" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated Update comercios" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated Upload comercios" ON storage.objects;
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