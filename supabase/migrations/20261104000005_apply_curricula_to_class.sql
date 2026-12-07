ALTER TABLE public.class_lessons
  ADD COLUMN IF NOT EXISTS session_id uuid REFERENCES public.sessions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS material_type text,
  ADD COLUMN IF NOT EXISTS drive_url text,
  ADD COLUMN IF NOT EXISTS uploaded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.class_lessons
  ALTER COLUMN file_name DROP NOT NULL,
  ALTER COLUMN file_path DROP NOT NULL,
  ALTER COLUMN file_size DROP NOT NULL;

CREATE TABLE IF NOT EXISTS public.class_curriculum_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  curriculum_id uuid NOT NULL REFERENCES public.curricula(id) ON DELETE CASCADE,
  applied_by uuid NOT NULL REFERENCES auth.users(id),
  applied_at timestamptz NOT NULL DEFAULT now(),
  session_count integer NOT NULL CHECK (session_count > 0),
  CONSTRAINT class_curriculum_applications_class_curriculum_unique UNIQUE (class_id, curriculum_id)
);

ALTER TABLE public.class_curriculum_applications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.class_curriculum_applications FROM PUBLIC, anon;
GRANT SELECT ON public.class_curriculum_applications TO authenticated;

DROP POLICY IF EXISTS "Tutors can view applied curricula for their classes"
  ON public.class_curriculum_applications;
CREATE POLICY "Tutors can view applied curricula for their classes"
  ON public.class_curriculum_applications
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.classes AS class
      WHERE class.id = class_curriculum_applications.class_id
        AND class.tutor_id = (SELECT auth.uid())
    )
  );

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

NOTIFY pgrst, 'reload schema';
