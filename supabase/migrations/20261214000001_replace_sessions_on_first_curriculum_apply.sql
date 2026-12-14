-- When applying a curriculum to a class that does not have any curriculum applied yet,
-- replace (delete) the class's existing manual sessions and their session-scoped materials/records
-- instead of appending curriculum sessions on top of old sessions.

CREATE OR REPLACE FUNCTION public.apply_curriculum_to_class(
  p_class_id uuid,
  p_curriculum_id uuid,
  p_start_date date DEFAULT CURRENT_DATE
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
  had_no_curriculum boolean := false;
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

  SELECT count(*)::integer
  INTO total_lessons
  FROM public.lessons
  WHERE curriculum_id = p_curriculum_id;

  IF total_lessons = 0 THEN
    RAISE EXCEPTION 'This curriculum has no lessons to apply';
  END IF;

  SELECT NOT EXISTS (
    SELECT 1
    FROM public.class_curriculum_applications AS app
    WHERE app.class_id = p_class_id
  )
  INTO had_no_curriculum;

  IF had_no_curriculum THEN
    IF to_regclass('public.homework_grades') IS NOT NULL
      AND to_regclass('public.student_submissions') IS NOT NULL THEN
      DELETE FROM public.homework_grades
      WHERE submission_id IN (
        SELECT sub.id
        FROM public.student_submissions AS sub
        WHERE sub.class_id = p_class_id
          AND sub.lesson_id IN (
            SELECT s.id FROM public.sessions AS s WHERE s.class_id = p_class_id
          )
      );
    END IF;

    IF to_regclass('public.student_submissions') IS NOT NULL THEN
      DELETE FROM public.student_submissions
      WHERE class_id = p_class_id
        AND lesson_id IN (
          SELECT s.id FROM public.sessions AS s WHERE s.class_id = p_class_id
        );
    END IF;

    IF to_regclass('public.attendance') IS NOT NULL THEN
      DELETE FROM public.attendance
      WHERE session_id IN (
        SELECT s.id FROM public.sessions AS s WHERE s.class_id = p_class_id
      );
    END IF;

    DELETE FROM public.class_lessons
    WHERE class_id = p_class_id
      AND session_id IS NOT NULL;

    DELETE FROM public.sessions
    WHERE class_id = p_class_id;
  END IF;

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
    INSERT INTO public.sessions (
      class_id,
      title,
      session_date,
      note
    )
    VALUES (
      p_class_id,
      'Buổi ' || curriculum_lesson.order_no || ': ' || curriculum_lesson.title,
      p_start_date + ((curriculum_lesson.week_offset - 1) * 7),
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

    inserted_sessions := inserted_sessions + 1;
  END LOOP;

  RETURN inserted_sessions;
END;
$$;

REVOKE ALL ON FUNCTION public.apply_curriculum_to_class(uuid, uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_curriculum_to_class(uuid, uuid, date) TO authenticated;

CREATE OR REPLACE FUNCTION public.apply_curriculum_to_class_schedule(
  p_class_id uuid,
  p_curriculum_id uuid,
  p_start_date date,
  p_weekdays integer[],
  p_start_time time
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
  had_no_curriculum boolean := false;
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

  IF p_start_date IS NULL
    OR p_weekdays IS NULL
    OR cardinality(p_weekdays) = 0
    OR EXISTS (
      SELECT 1 FROM unnest(p_weekdays) AS selected_weekday(day)
      WHERE selected_weekday.day NOT BETWEEN 1 AND 7
    ) THEN
    RAISE EXCEPTION 'A start date and at least one valid weekday are required';
  END IF;

  SELECT count(*)::integer
  INTO total_lessons
  FROM public.lessons
  WHERE curriculum_id = p_curriculum_id;

  IF total_lessons = 0 THEN
    RAISE EXCEPTION 'This curriculum has no lessons to apply';
  END IF;

  SELECT NOT EXISTS (
    SELECT 1
    FROM public.class_curriculum_applications AS app
    WHERE app.class_id = p_class_id
  )
  INTO had_no_curriculum;

  IF had_no_curriculum THEN
    IF to_regclass('public.homework_grades') IS NOT NULL
      AND to_regclass('public.student_submissions') IS NOT NULL THEN
      DELETE FROM public.homework_grades
      WHERE submission_id IN (
        SELECT sub.id
        FROM public.student_submissions AS sub
        WHERE sub.class_id = p_class_id
          AND sub.lesson_id IN (
            SELECT s.id FROM public.sessions AS s WHERE s.class_id = p_class_id
          )
      );
    END IF;

    IF to_regclass('public.student_submissions') IS NOT NULL THEN
      DELETE FROM public.student_submissions
      WHERE class_id = p_class_id
        AND lesson_id IN (
          SELECT s.id FROM public.sessions AS s WHERE s.class_id = p_class_id
        );
    END IF;

    IF to_regclass('public.attendance') IS NOT NULL THEN
      DELETE FROM public.attendance
      WHERE session_id IN (
        SELECT s.id FROM public.sessions AS s WHERE s.class_id = p_class_id
      );
    END IF;

    DELETE FROM public.class_lessons
    WHERE class_id = p_class_id
      AND session_id IS NOT NULL;

    DELETE FROM public.sessions
    WHERE class_id = p_class_id;
  END IF;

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
    SELECT lesson.id, lesson.order_no, lesson.title, lesson.description
    FROM public.lessons AS lesson
    WHERE lesson.curriculum_id = p_curriculum_id
    ORDER BY lesson.order_no, lesson.id
  LOOP
    WHILE NOT (extract(isodow FROM session_date)::integer = ANY(p_weekdays)) LOOP
      session_date := session_date + 1;
    END LOOP;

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

    session_date := session_date + 1;
    inserted_sessions := inserted_sessions + 1;
  END LOOP;

  RETURN inserted_sessions;
END;
$$;

REVOKE ALL ON FUNCTION public.apply_curriculum_to_class_schedule(uuid, uuid, date, integer[], time)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_curriculum_to_class_schedule(uuid, uuid, date, integer[], time)
  TO authenticated;

NOTIFY pgrst, 'reload schema';
