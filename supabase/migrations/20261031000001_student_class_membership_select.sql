DROP POLICY IF EXISTS "Students can view their own class memberships" ON public.class_students;

CREATE POLICY "Students can view their own class memberships"
  ON public.class_students
  FOR SELECT
  TO authenticated
  USING (student_id = (SELECT auth.uid()));