-- Keep only curriculum sessions whenever a tutor applies a curriculum.
-- The legacy class creation flow made 26 sessions named exactly "Buổi N";
-- remove that old generated set once for classes that already have a curriculum.
DO $$
DECLARE
  generated_session_ids uuid[];
BEGIN
  SELECT array_agg(session.id)
  INTO generated_session_ids
  FROM public.sessions AS session
  WHERE session.title ~ '^Buổi [0-9]+$'
    AND 26 = (
      SELECT count(*)
      FROM public.sessions AS generated
      WHERE generated.class_id = session.class_id
        AND generated.title ~ '^Buổi [0-9]+$'
    )
    AND EXISTS (
      SELECT 1
      FROM public.class_curriculum_applications AS application
      WHERE application.class_id = session.class_id
    );

  IF COALESCE(cardinality(generated_session_ids), 0) > 0 THEN
    IF to_regclass('public.homework_grades') IS NOT NULL
      AND to_regclass('public.student_submissions') IS NOT NULL THEN
      DELETE FROM public.homework_grades AS grade
      WHERE grade.submission_id IN (
        SELECT submission.id
        FROM public.student_submissions AS submission
        WHERE submission.lesson_id = ANY(generated_session_ids)
      );
    END IF;

    IF to_regclass('public.student_submissions') IS NOT NULL THEN
      DELETE FROM public.student_submissions AS submission
      WHERE submission.lesson_id = ANY(generated_session_ids);
    END IF;

    IF to_regclass('public.attendance') IS NOT NULL THEN
      DELETE FROM public.attendance
      WHERE session_id = ANY(generated_session_ids);
    END IF;

    DELETE FROM public.class_lessons
    WHERE session_id = ANY(generated_session_ids);

    DELETE FROM public.sessions
    WHERE id = ANY(generated_session_ids);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.replace_class_sessions_with_curriculum(
  p_class_id uuid,
  p_curriculum_id uuid,
  p_start_date date,
  p_weekdays integer[] DEFAULT NULL,
  p_start_time time DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  curriculum_lesson record;
  new_session_id uuid;
  total_lessons integer;
  inserted_sessions integer := 0;
  session_date date;
BEGIN
  IF (SELECT auth.uid()) IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.classes AS class
    WHERE class.id = p_class_id
      AND class.tutor_id = (SELECT auth.uid())
  ) THEN
    RAISE EXCEPTION 'Only the tutor of this class can apply a curriculum'
      USING ERRCODE = '42501';
  END IF;

  IF p_start_date IS NULL THEN
    RAISE EXCEPTION 'The curriculum start date is required';
  END IF;

  IF p_weekdays IS NOT NULL AND (
    cardinality(p_weekdays) = 0
    OR EXISTS (
      SELECT 1 FROM unnest(p_weekdays) AS selected_weekday(day)
      WHERE selected_weekday.day NOT BETWEEN 1 AND 7
    )
  ) THEN
    RAISE EXCEPTION 'At least one valid curriculum weekday is required';
  END IF;

  SELECT count(*)::integer
  INTO total_lessons
  FROM public.lessons
  WHERE curriculum_id = p_curriculum_id;

  IF total_lessons = 0 THEN
    RAISE EXCEPTION 'This curriculum has no lessons to apply';
  END IF;

  IF to_regclass('public.homework_grades') IS NOT NULL
    AND to_regclass('public.student_submissions') IS NOT NULL THEN
    DELETE FROM public.homework_grades
    WHERE submission_id IN (
      SELECT submission.id
      FROM public.student_submissions AS submission
      WHERE submission.class_id = p_class_id
        AND submission.lesson_id IN (
          SELECT session.id FROM public.sessions AS session WHERE session.class_id = p_class_id
        )
    );
  END IF;

  IF to_regclass('public.student_submissions') IS NOT NULL THEN
    DELETE FROM public.student_submissions
    WHERE class_id = p_class_id
      AND lesson_id IN (
        SELECT session.id FROM public.sessions AS session WHERE session.class_id = p_class_id
      );
  END IF;

  IF to_regclass('public.attendance') IS NOT NULL THEN
    DELETE FROM public.attendance
    WHERE session_id IN (
      SELECT session.id FROM public.sessions AS session WHERE session.class_id = p_class_id
    );
  END IF;

  DELETE FROM public.class_lessons
  WHERE class_id = p_class_id
    AND session_id IS NOT NULL;

  DELETE FROM public.sessions
  WHERE class_id = p_class_id;

  DELETE FROM public.class_curriculum_applications
  WHERE class_id = p_class_id;

  INSERT INTO public.class_curriculum_applications (
    class_id,
    curriculum_id,
    applied_by,
    session_count
  )
  VALUES (
    p_class_id,
    p_curriculum_id,
    (SELECT auth.uid()),
    total_lessons
  );

  session_date := p_start_date;
  FOR curriculum_lesson IN
    SELECT
      lesson.id,
      lesson.order_no,
      lesson.title,
      lesson.description,
      row_number() OVER (ORDER BY lesson.order_no, lesson.id)::integer AS week_offset
    FROM public.lessons AS lesson
    WHERE lesson.curriculum_id = p_curriculum_id
    ORDER BY lesson.order_no, lesson.id
  LOOP
    IF p_weekdays IS NULL THEN
      session_date := p_start_date + ((curriculum_lesson.week_offset - 1) * 7);
    ELSE
      WHILE NOT (extract(isodow FROM session_date)::integer = ANY(p_weekdays)) LOOP
        session_date := session_date + 1;
      END LOOP;
    END IF;

    INSERT INTO public.sessions (
      class_id,
      title,
      session_date,
      start_time,
      note
    )
    VALUES (
      p_class_id,
      'Buổi ' || curriculum_lesson.order_no || ': ' || curriculum_lesson.title,
      session_date,
      p_start_time,
      curriculum_lesson.description
    )
    RETURNING id INTO new_session_id;

    INSERT INTO public.class_lessons (
      class_id,
      session_id,
      title,
      file_name,
      file_path,
      file_size,
      drive_url,
      material_type,
      uploaded_by
    )
    SELECT
      p_class_id,
      new_session_id,
      material.title,
      NULL,
      NULL,
      NULL,
      material.drive_url,
      material.type,
      (SELECT auth.uid())
    FROM public.lesson_materials AS material
    WHERE material.lesson_id = curriculum_lesson.id
      AND material.drive_url IS NOT NULL
      AND btrim(material.drive_url) <> '';

    IF p_weekdays IS NOT NULL THEN
      session_date := session_date + 1;
    END IF;
    inserted_sessions := inserted_sessions + 1;
  END LOOP;

  RETURN inserted_sessions;
END;
$$;

CREATE OR REPLACE FUNCTION public.apply_curriculum_to_class(
  p_class_id uuid,
  p_curriculum_id uuid,
  p_start_date date DEFAULT CURRENT_DATE
)
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT public.replace_class_sessions_with_curriculum(
    p_class_id, p_curriculum_id, p_start_date, NULL::integer[], NULL::time
  );
$$;

CREATE OR REPLACE FUNCTION public.apply_curriculum_to_class_schedule(
  p_class_id uuid,
  p_curriculum_id uuid,
  p_start_date date,
  p_weekdays integer[],
  p_start_time time
)
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT public.replace_class_sessions_with_curriculum(
    p_class_id, p_curriculum_id, p_start_date, p_weekdays, p_start_time
  );
$$;

REVOKE ALL ON FUNCTION public.replace_class_sessions_with_curriculum(uuid, uuid, date, integer[], time)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.apply_curriculum_to_class(uuid, uuid, date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.apply_curriculum_to_class_schedule(uuid, uuid, date, integer[], time)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_curriculum_to_class(uuid, uuid, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.apply_curriculum_to_class_schedule(uuid, uuid, date, integer[], time)
  TO authenticated;

NOTIFY pgrst, 'reload schema';
