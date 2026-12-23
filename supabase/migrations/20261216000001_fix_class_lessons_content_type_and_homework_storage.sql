-- 1. Add missing content_type column to public.class_lessons (used when uploading lesson/homework files)
ALTER TABLE public.class_lessons
  ADD COLUMN IF NOT EXISTS content_type text;

-- 2. Ensure homework_submissions bucket and its missing storage.objects RLS policies exist
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('homework_submissions', 'homework_submissions', false, 26214400)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 26214400;

CREATE OR REPLACE FUNCTION public.can_submit_homework_file(
  p_class_id text,
  p_lesson_id text,
  p_student_id text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p_student_id = (SELECT auth.uid())::text
    AND EXISTS (
      SELECT 1
      FROM public.class_students AS student
      JOIN public.sessions AS lesson ON lesson.class_id = student.class_id
      WHERE student.class_id::text = p_class_id
        AND student.student_id = (SELECT auth.uid())
        AND lesson.id::text = p_lesson_id
    );
$$;

CREATE OR REPLACE FUNCTION public.can_view_homework_file(
  p_class_id text,
  p_lesson_id text,
  p_student_id text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.class_students AS student
    JOIN public.sessions AS lesson ON lesson.class_id = student.class_id
    JOIN public.classes AS class ON class.id = student.class_id
    WHERE student.class_id::text = p_class_id
      AND student.student_id::text = p_student_id
      AND lesson.id::text = p_lesson_id
      AND (
        p_student_id = (SELECT auth.uid())::text
        OR class.tutor_id = (SELECT auth.uid())
      )
  );
$$;

REVOKE ALL ON FUNCTION public.can_submit_homework_file(text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_view_homework_file(text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_submit_homework_file(text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_view_homework_file(text, text, text) TO authenticated;

DROP POLICY IF EXISTS "Students can upload homework submissions" ON storage.objects;
DROP POLICY IF EXISTS "Limit homework submission uploads" ON storage.objects;
CREATE POLICY "Students can upload homework submissions"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'homework_submissions'
    AND (storage.foldername(name))[3] = (SELECT auth.uid())::text
    AND public.can_submit_homework_file(
      (storage.foldername(name))[1],
      (storage.foldername(name))[2],
      (storage.foldername(name))[3]
    )
  );

DROP POLICY IF EXISTS "Students can view homework submissions" ON storage.objects;
DROP POLICY IF EXISTS "Limit homework submission reads" ON storage.objects;
CREATE POLICY "Students can view homework submissions"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'homework_submissions'
    AND public.can_view_homework_file(
      (storage.foldername(name))[1],
      (storage.foldername(name))[2],
      (storage.foldername(name))[3]
    )
  );

DROP POLICY IF EXISTS "Students can delete their homework submissions" ON storage.objects;
DROP POLICY IF EXISTS "Limit homework submission deletes" ON storage.objects;
CREATE POLICY "Students can delete their homework submissions"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'homework_submissions'
    AND (storage.foldername(name))[3] = (SELECT auth.uid())::text
    AND public.can_submit_homework_file(
      (storage.foldername(name))[1],
      (storage.foldername(name))[2],
      (storage.foldername(name))[3]
    )
  );

-- 3. Track grade_student_submission RPC in migrations with explicit search_path & tutor ownership check
CREATE OR REPLACE FUNCTION public.grade_student_submission(
  p_submission_id uuid,
  p_score numeric,
  p_feedback text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF (SELECT auth.uid()) IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.student_submissions AS sub
    JOIN public.classes AS c ON c.id = sub.class_id
    WHERE sub.id = p_submission_id
      AND c.tutor_id = (SELECT auth.uid())
  ) THEN
    RAISE EXCEPTION 'Bạn không có quyền chấm bài nộp này.'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.homework_grades (submission_id, score, feedback, graded_by, graded_at)
  VALUES (p_submission_id, p_score, NULLIF(btrim(p_feedback), ''), (SELECT auth.uid()), now())
  ON CONFLICT (submission_id)
  DO UPDATE SET
    score = EXCLUDED.score,
    feedback = EXCLUDED.feedback,
    graded_by = EXCLUDED.graded_by,
    graded_at = now();

  UPDATE public.student_submissions
  SET status = 'graded'
  WHERE id = p_submission_id;
END;
$$;

REVOKE ALL ON FUNCTION public.grade_student_submission(uuid, numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.grade_student_submission(uuid, numeric, text) TO authenticated;

NOTIFY pgrst, 'reload schema';
