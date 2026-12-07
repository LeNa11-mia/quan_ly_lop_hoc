ALTER TABLE public.sessions
  ADD COLUMN IF NOT EXISTS end_time time,
  ADD COLUMN IF NOT EXISTS session_status text NOT NULL DEFAULT 'scheduled',
  ADD COLUMN IF NOT EXISTS is_unlocked boolean NOT NULL DEFAULT false;

UPDATE public.sessions AS session
SET is_unlocked = class.lessons_unlocked::text IN ('true', '1')
FROM public.classes AS class
WHERE session.class_id = class.id
  AND session.is_unlocked = false
  AND class.lessons_unlocked::text IN ('true', '1');

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'sessions_session_status_check'
      AND conrelid = 'public.sessions'::regclass
  ) THEN
    ALTER TABLE public.sessions
      ADD CONSTRAINT sessions_session_status_check
      CHECK (session_status IN ('scheduled', 'completed', 'cancelled', 'rescheduled'));
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.is_class_tutor(p_class_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.classes AS class
    WHERE class.id = p_class_id
      AND class.tutor_id = (SELECT auth.uid())
  );
$$;

REVOKE ALL ON FUNCTION public.is_class_tutor(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_class_tutor(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.can_view_class_lesson(
  p_class_id uuid,
  p_session_id uuid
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
    JOIN public.classes AS class ON class.id = student.class_id
    WHERE student.class_id = p_class_id
      AND student.student_id = (SELECT auth.uid())
      AND (
        (p_session_id IS NULL AND class.lessons_unlocked::text IN ('true', '1'))
        OR (
          p_session_id IS NOT NULL
          AND EXISTS (
            SELECT 1
            FROM public.sessions AS session
            WHERE session.id = p_session_id
              AND session.class_id = p_class_id
              AND session.is_unlocked = true
          )
        )
      )
  );
$$;

REVOKE ALL ON FUNCTION public.can_view_class_lesson(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_view_class_lesson(uuid, uuid) TO authenticated;

DROP POLICY IF EXISTS "Enrolled students can view unlocked class lessons" ON public.class_lessons;
CREATE POLICY "Enrolled students can view unlocked class lessons"
  ON public.class_lessons FOR SELECT TO authenticated
  USING (public.can_view_class_lesson(class_id, session_id));

DROP POLICY IF EXISTS "Limit class lesson reads to the class" ON public.class_lessons;
CREATE POLICY "Limit class lesson reads to the class"
  ON public.class_lessons AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    public.is_class_tutor(class_id)
    OR public.can_view_class_lesson(class_id, session_id)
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
          OR public.can_view_class_lesson(lesson.class_id, lesson.session_id)
        )
    )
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
          OR public.can_view_class_lesson(lesson.class_id, lesson.session_id)
        )
    )
  );

CREATE OR REPLACE FUNCTION public.update_class_session(
  p_session_id uuid,
  p_title text,
  p_session_date date,
  p_start_time time,
  p_end_time time,
  p_session_status text,
  p_is_unlocked boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Authentication is required'
      USING ERRCODE = '42501';
  END IF;

  IF p_session_status NOT IN ('scheduled', 'completed', 'cancelled', 'rescheduled') THEN
    RAISE EXCEPTION 'Invalid session status';
  END IF;

  UPDATE public.sessions AS session
  SET title = btrim(p_title),
      session_date = p_session_date,
      start_time = p_start_time,
      end_time = p_end_time,
      session_status = p_session_status,
      is_unlocked = p_is_unlocked
  FROM public.classes AS class
  WHERE session.id = p_session_id
    AND class.id = session.class_id
    AND class.tutor_id = (SELECT auth.uid())
    AND btrim(p_title) <> ''
    AND p_session_date IS NOT NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Session not found or you do not have permission to update it';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.update_class_session(uuid, text, date, time, time, text, boolean)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_class_session(uuid, text, date, time, time, text, boolean)
  TO authenticated;

NOTIFY pgrst, 'reload schema';
