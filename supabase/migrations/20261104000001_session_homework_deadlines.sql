ALTER TABLE public.sessions
  ADD COLUMN IF NOT EXISTS homework_title text,
  ADD COLUMN IF NOT EXISTS homework_description text,
  ADD COLUMN IF NOT EXISTS homework_deadline timestamptz;

CREATE OR REPLACE FUNCTION public.set_session_homework(
  p_session_id uuid,
  p_homework_title text,
  p_homework_description text,
  p_homework_deadline timestamptz
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.sessions AS session
  SET homework_title = p_homework_title,
      homework_description = p_homework_description,
      homework_deadline = p_homework_deadline
  FROM public.classes AS class
  WHERE session.id = p_session_id
    AND class.id = session.class_id
    AND class.tutor_id = (SELECT auth.uid());

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Buổi học không tồn tại hoặc bạn không có quyền cập nhật.';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.set_session_homework(uuid, text, text, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_session_homework(uuid, text, text, timestamptz) TO authenticated;
