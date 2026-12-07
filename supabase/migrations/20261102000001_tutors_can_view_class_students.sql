DROP POLICY IF EXISTS "Tutors can view students in their classes" ON public.class_students;

CREATE POLICY "Tutors can view students in their classes"
  ON public.class_students
  FOR SELECT
  TO authenticated
  USING (public.is_class_tutor(class_id));