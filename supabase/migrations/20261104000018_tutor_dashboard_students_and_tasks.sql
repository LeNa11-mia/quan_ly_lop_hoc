CREATE OR REPLACE FUNCTION public.get_tutor_students_for_classes(p_class_ids uuid[])
RETURNS TABLE (
  class_id uuid,
  id uuid,
  full_name text,
  email text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    class_student.class_id,
    auth_user.id,
    COALESCE(
      NULLIF(profile.full_name, ''),
      NULLIF(auth_user.raw_user_meta_data ->> 'full_name', ''),
      'Học sinh'
    ),
    COALESCE(profile.email, auth_user.email, '')
  FROM public.class_students AS class_student
  JOIN public.classes AS class ON class.id = class_student.class_id
  JOIN auth.users AS auth_user ON auth_user.id = class_student.student_id
  LEFT JOIN public.profiles AS profile ON profile.id = class_student.student_id
  WHERE class_student.class_id = ANY(COALESCE(p_class_ids, ARRAY[]::uuid[]))
    AND class.tutor_id = (SELECT auth.uid());
$$;

REVOKE ALL ON FUNCTION public.get_tutor_students_for_classes(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_tutor_students_for_classes(uuid[]) TO authenticated;

CREATE TABLE IF NOT EXISTS public.tutor_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tutor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 160),
  is_done boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS tutor_tasks_owner_created_idx
  ON public.tutor_tasks (tutor_id, created_at DESC);

ALTER TABLE public.tutor_tasks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tutor_tasks FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tutor_tasks TO authenticated;

DROP POLICY IF EXISTS "Tutors manage their own tasks" ON public.tutor_tasks;
CREATE POLICY "Tutors manage their own tasks"
  ON public.tutor_tasks
  FOR ALL
  TO authenticated
  USING (tutor_id = (SELECT auth.uid()))
  WITH CHECK (tutor_id = (SELECT auth.uid()));

NOTIFY pgrst, 'reload schema';
