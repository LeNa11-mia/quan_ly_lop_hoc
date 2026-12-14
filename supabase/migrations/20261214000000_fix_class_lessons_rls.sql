-- Fix RLS policies on public.class_lessons so class tutors can add, view, and delete
-- session-specific and class-wide materials (including Google Drive links).

ALTER TABLE public.class_lessons
  ADD COLUMN IF NOT EXISTS title text DEFAULT 'Tài liệu',
  ADD COLUMN IF NOT EXISTS session_id uuid REFERENCES public.sessions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS material_type text,
  ADD COLUMN IF NOT EXISTS drive_url text,
  ADD COLUMN IF NOT EXISTS uploaded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.class_lessons
  ALTER COLUMN file_name DROP NOT NULL,
  ALTER COLUMN file_path DROP NOT NULL,
  ALTER COLUMN file_size DROP NOT NULL;

CREATE OR REPLACE FUNCTION public.is_class_tutor(p_class_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.classes AS c
    WHERE c.id = p_class_id
      AND c.tutor_id = (SELECT auth.uid())
  );
$$;

REVOKE ALL ON FUNCTION public.is_class_tutor(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_class_tutor(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.is_class_session(p_class_id uuid, p_session_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p_session_id IS NULL OR EXISTS (
    SELECT 1
    FROM public.sessions AS s
    WHERE s.id = p_session_id
      AND s.class_id = p_class_id
  );
$$;

REVOKE ALL ON FUNCTION public.is_class_session(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_class_session(uuid, uuid) TO authenticated;

ALTER TABLE public.class_lessons ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.class_lessons FROM PUBLIC, anon;
GRANT SELECT, INSERT, DELETE ON public.class_lessons TO authenticated;

DO $$
DECLARE
  pol record;
BEGIN
  FOR pol IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'class_lessons'
      AND cmd IN ('INSERT', 'DELETE')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.class_lessons', pol.policyname);
  END LOOP;
END
$$;

DROP POLICY IF EXISTS "Tutors can view their class lessons" ON public.class_lessons;
CREATE POLICY "Tutors can view their class lessons"
  ON public.class_lessons
  FOR SELECT
  TO authenticated
  USING (public.is_class_tutor(class_id));

CREATE POLICY "Tutors can upload their class lessons"
  ON public.class_lessons
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_class_tutor(class_id)
    AND (uploaded_by IS NULL OR uploaded_by = (SELECT auth.uid()))
    AND public.is_class_session(class_id, session_id)
  );

CREATE POLICY "Tutors can delete their class lessons"
  ON public.class_lessons
  FOR DELETE
  TO authenticated
  USING (public.is_class_tutor(class_id));

NOTIFY pgrst, 'reload schema';
