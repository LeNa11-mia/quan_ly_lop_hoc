ALTER TABLE public.tuition_fees
  DROP CONSTRAINT IF EXISTS tuition_fees_student_id_fkey;

ALTER TABLE public.tuition_fees
  ADD CONSTRAINT tuition_fees_student_id_fkey
  FOREIGN KEY (student_id)
  REFERENCES auth.users(id)
  ON DELETE CASCADE;
