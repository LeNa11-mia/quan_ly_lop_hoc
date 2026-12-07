CREATE OR REPLACE FUNCTION public.get_tutor_class_students(p_class_id uuid)
RETURNS TABLE (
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
  WHERE class_student.class_id = p_class_id
    AND class.tutor_id = (SELECT auth.uid());
$$;

REVOKE ALL ON FUNCTION public.get_tutor_class_students(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_tutor_class_students(uuid) TO authenticated;

DROP POLICY IF EXISTS "Tutors can view profiles of their students" ON public.profiles;