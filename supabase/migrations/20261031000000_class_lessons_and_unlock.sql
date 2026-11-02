ALTER TABLE public.classes
  ADD COLUMN IF NOT EXISTS delivery_mode text NOT NULL DEFAULT 'online',
  ADD COLUMN IF NOT EXISTS lessons_unlocked boolean NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'classes_delivery_mode_check'
      AND conrelid = 'public.classes'::regclass
  ) THEN
    ALTER TABLE public.classes
      ADD CONSTRAINT classes_delivery_mode_check
      CHECK (delivery_mode IN ('online', 'offline'));
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS public.class_lessons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  title text NOT NULL,
  file_name text NOT NULL,
  file_path text NOT NULL UNIQUE,
  content_type text,
  file_size bigint NOT NULL CHECK (file_size BETWEEN 0 AND 26214400),
  uploaded_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS class_lessons_class_id_created_at_idx
  ON public.class_lessons (class_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.is_class_tutor(p_class_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.classes AS c
    WHERE c.id = p_class_id
      AND c.tutor_id = (SELECT auth.uid())
  );
$$;

CREATE OR REPLACE FUNCTION public.can_view_class_lessons(p_class_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.class_students AS cs
    JOIN public.classes AS c ON c.id = cs.class_id
    WHERE cs.class_id = p_class_id
      AND cs.student_id = (SELECT auth.uid())
      AND c.lessons_unlocked = true
  );
$$;

REVOKE ALL ON FUNCTION public.is_class_tutor(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_view_class_lessons(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_class_tutor(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_view_class_lessons(uuid) TO authenticated;

ALTER TABLE public.class_lessons ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.class_lessons FROM PUBLIC, anon;
GRANT SELECT, INSERT, DELETE ON public.class_lessons TO authenticated;

DROP POLICY IF EXISTS "Tutors can view their class lessons" ON public.class_lessons;
CREATE POLICY "Tutors can view their class lessons"
  ON public.class_lessons FOR SELECT TO authenticated
  USING (public.is_class_tutor(class_id));

DROP POLICY IF EXISTS "Enrolled students can view unlocked class lessons" ON public.class_lessons;
CREATE POLICY "Enrolled students can view unlocked class lessons"
  ON public.class_lessons FOR SELECT TO authenticated
  USING (public.can_view_class_lessons(class_id));

DROP POLICY IF EXISTS "Tutors can upload their class lessons" ON public.class_lessons;
CREATE POLICY "Tutors can upload their class lessons"
  ON public.class_lessons FOR INSERT TO authenticated
  WITH CHECK (
    public.is_class_tutor(class_id)
    AND uploaded_by = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS "Tutors can delete their class lessons" ON public.class_lessons;
CREATE POLICY "Tutors can delete their class lessons"
  ON public.class_lessons FOR DELETE TO authenticated
  USING (public.is_class_tutor(class_id));

DROP POLICY IF EXISTS "Limit class lesson reads to the class" ON public.class_lessons;
CREATE POLICY "Limit class lesson reads to the class"
  ON public.class_lessons AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    public.is_class_tutor(class_id)
    OR public.can_view_class_lessons(class_id)
  );

DROP POLICY IF EXISTS "Limit class lesson uploads to the tutor" ON public.class_lessons;
CREATE POLICY "Limit class lesson uploads to the tutor"
  ON public.class_lessons AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    public.is_class_tutor(class_id)
    AND uploaded_by = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS "Limit class lesson deletes to the tutor" ON public.class_lessons;
CREATE POLICY "Limit class lesson deletes to the tutor"
  ON public.class_lessons AS RESTRICTIVE FOR DELETE TO authenticated
  USING (public.is_class_tutor(class_id));

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('class-lessons', 'class-lessons', false, 26214400)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 26214400;

DROP POLICY IF EXISTS "Tutors can upload class lesson files" ON storage.objects;
CREATE POLICY "Tutors can upload class lesson files"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'class-lessons'
    AND public.is_class_tutor(((storage.foldername(name))[1])::uuid)
  );

DROP POLICY IF EXISTS "Class members can read lesson files" ON storage.objects;
CREATE POLICY "Class members can read lesson files"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'class-lessons'
    AND EXISTS (
      SELECT 1
      FROM public.class_lessons AS lesson
      WHERE lesson.file_path = name
        AND lesson.class_id::text = (storage.foldername(name))[1]
        AND (
          public.is_class_tutor(lesson.class_id)
          OR public.can_view_class_lessons(lesson.class_id)
        )
    )
  );

DROP POLICY IF EXISTS "Tutors can delete class lesson files" ON storage.objects;
CREATE POLICY "Tutors can delete class lesson files"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'class-lessons'
    AND public.is_class_tutor(((storage.foldername(name))[1])::uuid)
  );

DROP POLICY IF EXISTS "Limit lesson file reads to enrolled class members" ON storage.objects;
CREATE POLICY "Limit lesson file reads to enrolled class members"
  ON storage.objects AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    bucket_id <> 'class-lessons'
    OR EXISTS (
      SELECT 1
      FROM public.class_lessons AS lesson
      WHERE lesson.file_path = name
        AND lesson.class_id::text = (storage.foldername(name))[1]
        AND (
          public.is_class_tutor(lesson.class_id)
          OR public.can_view_class_lessons(lesson.class_id)
        )
    )
  );

DROP POLICY IF EXISTS "Limit lesson file uploads to class tutors" ON storage.objects;
CREATE POLICY "Limit lesson file uploads to class tutors"
  ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id <> 'class-lessons'
    OR public.is_class_tutor(((storage.foldername(name))[1])::uuid)
  );

DROP POLICY IF EXISTS "Limit lesson file deletes to class tutors" ON storage.objects;
CREATE POLICY "Limit lesson file deletes to class tutors"
  ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated
  USING (
    bucket_id <> 'class-lessons'
    OR public.is_class_tutor(((storage.foldername(name))[1])::uuid)
  );
