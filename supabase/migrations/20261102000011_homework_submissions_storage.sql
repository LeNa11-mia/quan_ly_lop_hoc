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
CREATE POLICY "Students can upload homework submissions"
  ON storage.objects FOR INSERT TO authenticated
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
CREATE POLICY "Students can view homework submissions"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'homework_submissions'
    AND public.can_view_homework_file(
      (storage.foldername(name))[1],
      (storage.foldername(name))[2],
      (storage.foldername(name))[3]
    )
  );

DROP POLICY IF EXISTS "Students can delete their homework submissions" ON storage.objects;
CREATE POLICY "Students can delete their homework submissions"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'homework_submissions'
    AND (storage.foldername(name))[3] = (SELECT auth.uid())::text
    AND public.can_submit_homework_file(
      (storage.foldername(name))[1],
      (storage.foldername(name))[2],
      (storage.foldername(name))[3]
    )
  );

DROP POLICY IF EXISTS "Limit homework submission uploads" ON storage.objects;
CREATE POLICY "Limit homework submission uploads"
  ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id <> 'homework_submissions'
    OR (
      (storage.foldername(name))[3] = (SELECT auth.uid())::text
      AND public.can_submit_homework_file(
        (storage.foldername(name))[1],
        (storage.foldername(name))[2],
        (storage.foldername(name))[3]
      )
    )
  );

DROP POLICY IF EXISTS "Limit homework submission reads" ON storage.objects;
CREATE POLICY "Limit homework submission reads"
  ON storage.objects AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    bucket_id <> 'homework_submissions'
    OR public.can_view_homework_file(
      (storage.foldername(name))[1],
      (storage.foldername(name))[2],
      (storage.foldername(name))[3]
    )
  );

DROP POLICY IF EXISTS "Limit homework submission deletes" ON storage.objects;
CREATE POLICY "Limit homework submission deletes"
  ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated
  USING (
    bucket_id <> 'homework_submissions'
    OR (
      (storage.foldername(name))[3] = (SELECT auth.uid())::text
      AND public.can_submit_homework_file(
        (storage.foldername(name))[1],
        (storage.foldername(name))[2],
        (storage.foldername(name))[3]
      )
    )
  );
