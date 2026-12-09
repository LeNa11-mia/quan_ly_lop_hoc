-- Allow tutors to permanently delete their own classes.
DROP POLICY IF EXISTS "Tutors can delete their own classes" ON public.classes;

CREATE POLICY "Tutors can delete their own classes"
  ON public.classes
  FOR DELETE
  TO authenticated
  USING (tutor_id = auth.uid());
