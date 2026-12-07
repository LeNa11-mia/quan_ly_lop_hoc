DROP POLICY IF EXISTS "Tutors can view profiles of their students" ON public.profiles;

CREATE POLICY "Tutors can view profiles of their students"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.class_students AS class_student
      WHERE class_student.student_id = profiles.id
        AND public.is_class_tutor(class_student.class_id)
    )
  );