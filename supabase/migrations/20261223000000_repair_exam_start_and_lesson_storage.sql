-- Restore storage buckets required for tutor lesson and homework attachments.
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES
  ('class-lessons', 'class-lessons', false, 26214400),
  ('homework_submissions', 'homework_submissions', false, 26214400)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 26214400;

-- Keep the auth.users foreign key intact, but return a useful message if the
-- signed-in student's identity has become invalid before creating an attempt.
CREATE OR REPLACE FUNCTION public.start_student_exam(p_exam_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  exam_row public.exams%ROWTYPE;
  submission_row public.exam_submissions%ROWTYPE;
  question_list jsonb;
  current_student_id uuid := (SELECT auth.uid());
BEGIN
  SELECT exam.* INTO exam_row
  FROM public.exams AS exam
  JOIN public.class_students AS class_student ON class_student.class_id = exam.class_id
  WHERE exam.id = p_exam_id
    AND class_student.student_id = current_student_id
    AND exam.status = 'published'
  FOR UPDATE OF exam;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Exam not found or you are not enrolled in its class'
      USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.exam_submissions AS existing_submission
    WHERE existing_submission.exam_id = p_exam_id
      AND existing_submission.student_id = current_student_id
  ) THEN
    IF now() < exam_row.opens_at OR now() > exam_row.deadline_at THEN
      RAISE EXCEPTION 'This exam is not currently open';
    END IF;

    BEGIN
      INSERT INTO public.exam_submissions (exam_id, student_id, ends_at)
      VALUES (
        p_exam_id,
        current_student_id,
        LEAST(now() + make_interval(mins => exam_row.duration_minutes), exam_row.deadline_at)
      );
    EXCEPTION WHEN foreign_key_violation THEN
      RAISE EXCEPTION 'The signed-in student account is not linked to an active auth user. Sign out and sign back in. If the error continues, ask the tutor to check the student account linked to this class.'
        USING ERRCODE = '23503';
    END;
  END IF;

  SELECT * INTO submission_row
  FROM public.exam_submissions
  WHERE exam_id = p_exam_id
    AND student_id = current_student_id
  FOR UPDATE;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', question.id,
        'question_no', question.question_no,
        'section', question.section,
        'question_type', question.question_type,
        'content', question.content,
        'options', question.options
      )
      ORDER BY question.question_no
    ),
    '[]'::jsonb
  )
  INTO question_list
  FROM public.exam_questions AS question
  WHERE question.exam_id = p_exam_id;

  RETURN jsonb_build_object(
    'exam', jsonb_build_object(
      'id', exam_row.id,
      'title', exam_row.title,
      'duration_minutes', exam_row.duration_minutes,
      'deadline_at', exam_row.deadline_at
    ),
    'submission', jsonb_build_object(
      'id', submission_row.id,
      'answers', submission_row.answers,
      'started_at', submission_row.started_at,
      'ends_at', submission_row.ends_at,
      'submitted_at', submission_row.submitted_at,
      'status', submission_row.status
    ),
    'questions', question_list
  );
END;
$$;

NOTIFY pgrst, 'reload schema';
