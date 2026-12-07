CREATE TABLE IF NOT EXISTS public.student_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL,
  student_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  log_type text NOT NULL DEFAULT 'violation',
  title text NOT NULL,
  description text,
  points_deducted integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT student_logs_log_type_check
    CHECK (log_type IN ('violation', 'praise', 'note')),
  CONSTRAINT student_logs_class_id_fkey
    FOREIGN KEY (class_id) REFERENCES public.classes(id) ON DELETE CASCADE
);

ALTER TABLE public.student_logs
  ADD COLUMN IF NOT EXISTS title text,
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS log_type text DEFAULT 'violation',
  ADD COLUMN IF NOT EXISTS points_deducted integer DEFAULT 0,
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now();

UPDATE public.student_logs
SET title = COALESCE(NULLIF(btrim(title), ''), 'Ghi nhận'),
    log_type = CASE
      WHEN log_type IN ('violation', 'praise', 'note') THEN log_type
      ELSE 'note'
    END,
    points_deducted = COALESCE(points_deducted, 0),
    created_at = COALESCE(created_at, now());

ALTER TABLE public.student_logs
  ALTER COLUMN title SET DEFAULT 'Ghi nhận',
  ALTER COLUMN title SET NOT NULL,
  ALTER COLUMN log_type SET DEFAULT 'violation',
  ALTER COLUMN log_type SET NOT NULL,
  ALTER COLUMN points_deducted SET DEFAULT 0,
  ALTER COLUMN points_deducted SET NOT NULL,
  ALTER COLUMN created_at SET DEFAULT now(),
  ALTER COLUMN created_at SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'student_logs_class_id_fkey'
      AND conrelid = 'public.student_logs'::regclass
  ) THEN
    ALTER TABLE public.student_logs
      ADD CONSTRAINT student_logs_class_id_fkey
      FOREIGN KEY (class_id) REFERENCES public.classes(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'student_logs_log_type_check'
      AND conrelid = 'public.student_logs'::regclass
  ) THEN
    ALTER TABLE public.student_logs
      ADD CONSTRAINT student_logs_log_type_check
      CHECK (log_type IN ('violation', 'praise', 'note'));
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS student_logs_class_id_created_at_idx
  ON public.student_logs (class_id, created_at DESC);

CREATE INDEX IF NOT EXISTS student_logs_student_id_created_at_idx
  ON public.student_logs (student_id, created_at DESC);

ALTER TABLE public.student_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.student_logs FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_logs TO authenticated;

DROP POLICY IF EXISTS "Cho phep xem nhat ky loi" ON public.student_logs;
DROP POLICY IF EXISTS "Cho phep gia su nhap nhat ky loi" ON public.student_logs;
DROP POLICY IF EXISTS "Tutors and students can view allowed student logs" ON public.student_logs;
DROP POLICY IF EXISTS "Tutors can create student logs in their classes" ON public.student_logs;
DROP POLICY IF EXISTS "Tutors can update student logs in their classes" ON public.student_logs;
DROP POLICY IF EXISTS "Tutors can delete student logs in their classes" ON public.student_logs;

CREATE POLICY "Tutors and students can view allowed student logs"
  ON public.student_logs
  FOR SELECT
  TO authenticated
  USING (
    public.is_class_tutor(class_id)
    OR student_id = (SELECT auth.uid())
  );

CREATE POLICY "Tutors can create student logs in their classes"
  ON public.student_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_class_tutor(class_id)
    AND EXISTS (
      SELECT 1
      FROM public.class_students AS class_student
      WHERE class_student.class_id = student_logs.class_id
        AND class_student.student_id = student_logs.student_id
    )
    AND created_by = (SELECT auth.uid())
  );

CREATE POLICY "Tutors can update student logs in their classes"
  ON public.student_logs
  FOR UPDATE
  TO authenticated
  USING (public.is_class_tutor(class_id))
  WITH CHECK (
    public.is_class_tutor(class_id)
    AND EXISTS (
      SELECT 1
      FROM public.class_students AS class_student
      WHERE class_student.class_id = student_logs.class_id
        AND class_student.student_id = student_logs.student_id
    )
  );

CREATE POLICY "Tutors can delete student logs in their classes"
  ON public.student_logs
  FOR DELETE
  TO authenticated
  USING (public.is_class_tutor(class_id));

NOTIFY pgrst, 'reload schema';
