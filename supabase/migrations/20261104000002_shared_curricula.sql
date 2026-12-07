CREATE TABLE IF NOT EXISTS public.curricula (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  grade_level integer,
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.lessons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  curriculum_id uuid NOT NULL REFERENCES public.curricula(id) ON DELETE CASCADE,
  order_no integer NOT NULL,
  title text NOT NULL,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT lessons_curriculum_order_unique UNIQUE (curriculum_id, order_no)
);

CREATE TABLE IF NOT EXISTS public.lesson_materials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_id uuid NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE,
  title text NOT NULL,
  type text NOT NULL CHECK (type IN ('document', 'homework')),
  file_url text,
  drive_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'curricula'
      AND column_name = 'name'
  ) AND NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'curricula'
      AND column_name = 'title'
  ) THEN
    ALTER TABLE public.curricula RENAME COLUMN name TO title;
  END IF;
END
$$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'lesson_materials'
      AND column_name = 'name'
  ) AND NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'lesson_materials'
      AND column_name = 'title'
  ) THEN
    ALTER TABLE public.lesson_materials RENAME COLUMN name TO title;
  END IF;
END
$$;

ALTER TABLE public.curricula
  ADD COLUMN IF NOT EXISTS grade_level integer,
  ADD COLUMN IF NOT EXISTS description text;

ALTER TABLE public.lessons
  ADD COLUMN IF NOT EXISTS description text;

ALTER TABLE public.lesson_materials
  ADD COLUMN IF NOT EXISTS title text,
  ADD COLUMN IF NOT EXISTS type text,
  ADD COLUMN IF NOT EXISTS drive_url text;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'lesson_materials'
      AND column_name = 'kind'
  ) THEN
    EXECUTE $sql$
      UPDATE public.lesson_materials
      SET type = CASE
        WHEN lower(COALESCE(type, kind, '')) IN ('homework', 'btvn', 'assignment')
          THEN 'homework'
        ELSE 'document'
      END
      WHERE type IS NULL OR type NOT IN ('document', 'homework')
    $sql$;
  ELSE
    UPDATE public.lesson_materials
    SET type = 'document'
    WHERE type IS NULL OR type NOT IN ('document', 'homework');
  END IF;
END
$$;

ALTER TABLE public.lesson_materials
  ALTER COLUMN type SET DEFAULT 'document',
  ALTER COLUMN type SET NOT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'lesson_materials'
      AND column_name = 'file_path'
  ) THEN
    ALTER TABLE public.lesson_materials ALTER COLUMN file_path DROP NOT NULL;
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.lesson_materials'::regclass
      AND conname = 'lesson_materials_type_check'
  ) THEN
    ALTER TABLE public.lesson_materials
      ADD CONSTRAINT lesson_materials_type_check
      CHECK (type IN ('document', 'homework'));
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.is_tutor()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
  FROM public.classes AS c
  WHERE c.tutor_id = (SELECT auth.uid())
  );
$$;

REVOKE ALL ON FUNCTION public.is_tutor() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_tutor() TO authenticated;

ALTER TABLE public.curricula ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_materials ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.curricula, public.lessons, public.lesson_materials FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.curricula, public.lessons, public.lesson_materials TO authenticated;

DROP POLICY IF EXISTS "Cho phep tat ca thao tac tren curricula" ON public.curricula;
DROP POLICY IF EXISTS "Cho phep tat ca thao tac tren lessons" ON public.lessons;
DROP POLICY IF EXISTS "Cho phep tat ca thao tac tren lesson_materials" ON public.lesson_materials;

DROP POLICY IF EXISTS "Authenticated users can view shared curricula" ON public.curricula;
CREATE POLICY "Authenticated users can view shared curricula"
  ON public.curricula
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Tutors can create shared curricula" ON public.curricula;
CREATE POLICY "Tutors can create shared curricula"
  ON public.curricula
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_tutor());

DROP POLICY IF EXISTS "Tutors can update shared curricula" ON public.curricula;
CREATE POLICY "Tutors can update shared curricula"
  ON public.curricula
  FOR UPDATE
  TO authenticated
  USING (public.is_tutor())
  WITH CHECK (public.is_tutor());

DROP POLICY IF EXISTS "Tutors can delete shared curricula" ON public.curricula;
CREATE POLICY "Tutors can delete shared curricula"
  ON public.curricula
  FOR DELETE
  TO authenticated
  USING (public.is_tutor());

DROP POLICY IF EXISTS "Authenticated users can view shared lessons" ON public.lessons;
CREATE POLICY "Authenticated users can view shared lessons"
  ON public.lessons
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Tutors can create shared lessons" ON public.lessons;
CREATE POLICY "Tutors can create shared lessons"
  ON public.lessons
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_tutor());

DROP POLICY IF EXISTS "Tutors can update shared lessons" ON public.lessons;
CREATE POLICY "Tutors can update shared lessons"
  ON public.lessons
  FOR UPDATE
  TO authenticated
  USING (public.is_tutor())
  WITH CHECK (public.is_tutor());

DROP POLICY IF EXISTS "Tutors can delete shared lessons" ON public.lessons;
CREATE POLICY "Tutors can delete shared lessons"
  ON public.lessons
  FOR DELETE
  TO authenticated
  USING (public.is_tutor());

DROP POLICY IF EXISTS "Authenticated users can view shared lesson materials" ON public.lesson_materials;
CREATE POLICY "Authenticated users can view shared lesson materials"
  ON public.lesson_materials
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Tutors can create shared lesson materials" ON public.lesson_materials;
CREATE POLICY "Tutors can create shared lesson materials"
  ON public.lesson_materials
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_tutor());

DROP POLICY IF EXISTS "Tutors can update shared lesson materials" ON public.lesson_materials;
CREATE POLICY "Tutors can update shared lesson materials"
  ON public.lesson_materials
  FOR UPDATE
  TO authenticated
  USING (public.is_tutor())
  WITH CHECK (public.is_tutor());

DROP POLICY IF EXISTS "Tutors can delete shared lesson materials" ON public.lesson_materials;
CREATE POLICY "Tutors can delete shared lesson materials"
  ON public.lesson_materials
  FOR DELETE
  TO authenticated
  USING (public.is_tutor());

NOTIFY pgrst, 'reload schema';
