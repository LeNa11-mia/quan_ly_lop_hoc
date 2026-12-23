-- Ensure the class-lessons storage bucket and safe SECURITY DEFINER RLS policies exist
-- so tutors can upload/delete homework & lesson files and enrolled students can download unlocked ones.

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('class-lessons', 'class-lessons', false, 26214400)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 26214400;

CREATE OR REPLACE FUNCTION public.can_manage_class_lesson_file(p_object_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.classes AS c
    WHERE c.id::text = (storage.foldername(p_object_name))[1]
      AND c.tutor_id = (SELECT auth.uid())
  );
$$;

CREATE OR REPLACE FUNCTION public.can_read_class_lesson_file(p_object_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.class_lessons AS lesson
    JOIN public.classes AS c ON c.id = lesson.class_id
    WHERE lesson.file_path = p_object_name
      AND lesson.class_id::text = (storage.foldername(p_object_name))[1]
      AND (
        c.tutor_id = (SELECT auth.uid())
        OR EXISTS (
          SELECT 1
          FROM public.class_students AS cs
          WHERE cs.class_id = lesson.class_id
            AND cs.student_id = (SELECT auth.uid())
            AND (
              (lesson.session_id IS NULL AND c.lessons_unlocked::text IN ('true', '1'))
              OR (
                lesson.session_id IS NOT NULL
                AND EXISTS (
                  SELECT 1
                  FROM public.sessions AS s
                  WHERE s.id = lesson.session_id
                    AND s.class_id = lesson.class_id
                    AND s.is_unlocked = true
                )
              )
            )
        )
      )
  );
$$;

REVOKE ALL ON FUNCTION public.can_manage_class_lesson_file(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_read_class_lesson_file(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_class_lesson_file(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_read_class_lesson_file(text) TO authenticated;

DROP POLICY IF EXISTS "Tutors can upload class lesson files" ON storage.objects;
DROP POLICY IF EXISTS "Limit lesson file uploads to class tutors" ON storage.objects;
CREATE POLICY "Tutors can upload class lesson files"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'class-lessons'
    AND public.can_manage_class_lesson_file(name)
  );

DROP POLICY IF EXISTS "Class members can read lesson files" ON storage.objects;
DROP POLICY IF EXISTS "Limit lesson file reads to enrolled class members" ON storage.objects;
CREATE POLICY "Class members can read lesson files"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'class-lessons'
    AND public.can_read_class_lesson_file(name)
  );

DROP POLICY IF EXISTS "Tutors can delete class lesson files" ON storage.objects;
DROP POLICY IF EXISTS "Limit lesson file deletes to class tutors" ON storage.objects;
CREATE POLICY "Tutors can delete class lesson files"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'class-lessons'
    AND public.can_manage_class_lesson_file(name)
  );

NOTIFY pgrst, 'reload schema';
