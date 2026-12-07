CREATE TABLE IF NOT EXISTS public.exams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  curriculum_id uuid REFERENCES public.curricula(id) ON DELETE SET NULL,
  class_id uuid REFERENCES public.classes(id) ON DELETE CASCADE,
  source_session_id uuid REFERENCES public.sessions(id) ON DELETE SET NULL,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  title text NOT NULL,
  duration_minutes integer NOT NULL DEFAULT 45 CHECK (duration_minutes BETWEEN 1 AND 300),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'published')),
  opens_at timestamptz,
  deadline_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.exams
  ADD COLUMN IF NOT EXISTS curriculum_id uuid REFERENCES public.curricula(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS class_id uuid REFERENCES public.classes(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS source_session_id uuid REFERENCES public.sessions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS duration_minutes integer NOT NULL DEFAULT 45,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'draft',
  ADD COLUMN IF NOT EXISTS opens_at timestamptz,
  ADD COLUMN IF NOT EXISTS deadline_at timestamptz;

CREATE TABLE IF NOT EXISTS public.exam_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id uuid NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  question_no integer NOT NULL CHECK (question_no BETWEEN 1 AND 22),
  section text NOT NULL CHECK (section IN ('I', 'II', 'III')),
  question_type text NOT NULL CHECK (question_type IN ('multiple_choice', 'true_false', 'short_answer')),
  content text NOT NULL,
  options jsonb,
  correct_answer text NOT NULL,
  explanation text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT exam_questions_exam_question_no_unique UNIQUE (exam_id, question_no)
);

ALTER TABLE public.exam_questions
  ADD COLUMN IF NOT EXISTS section text NOT NULL DEFAULT 'I',
  ADD COLUMN IF NOT EXISTS question_type text NOT NULL DEFAULT 'multiple_choice',
  ADD COLUMN IF NOT EXISTS options jsonb,
  ADD COLUMN IF NOT EXISTS correct_answer text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS explanation text;

CREATE TABLE IF NOT EXISTS public.exam_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id uuid NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  score numeric(5, 2),
  started_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz NOT NULL,
  submitted_at timestamptz,
  status text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'graded')),
  CONSTRAINT exam_submissions_exam_student_unique UNIQUE (exam_id, student_id)
);

ALTER TABLE public.exam_submissions
  ADD COLUMN IF NOT EXISTS ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS score numeric(5, 2),
  ADD COLUMN IF NOT EXISTS submitted_at timestamptz,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'in_progress';

UPDATE public.exam_submissions AS submission
SET ends_at = submission.started_at + make_interval(mins => exam.duration_minutes)
FROM public.exams AS exam
WHERE exam.id = submission.exam_id
  AND submission.ends_at IS NULL;

ALTER TABLE public.exam_submissions
  ALTER COLUMN ends_at SET NOT NULL;

CREATE INDEX IF NOT EXISTS exams_class_status_idx
  ON public.exams (class_id, status, opens_at);
CREATE INDEX IF NOT EXISTS exam_questions_exam_no_idx
  ON public.exam_questions (exam_id, question_no);
CREATE INDEX IF NOT EXISTS exam_submissions_student_exam_idx
  ON public.exam_submissions (student_id, exam_id);

ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_submissions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.exams, public.exam_questions, public.exam_submissions FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exams TO authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.exam_questions, public.exam_submissions FROM authenticated;
GRANT SELECT ON public.exam_questions TO authenticated;
GRANT SELECT ON public.exam_submissions TO authenticated;

DO $$
DECLARE
  existing_policy record;
BEGIN
  FOR existing_policy IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('exams', 'exam_questions', 'exam_submissions')
  LOOP
    EXECUTE format(
      'DROP POLICY %I ON %I.%I',
      existing_policy.policyname,
      existing_policy.schemaname,
      existing_policy.tablename
    );
  END LOOP;
END;
$$;

DROP POLICY IF EXISTS "Cho phep truy van exams" ON public.exams;
DROP POLICY IF EXISTS "Cho phep truy van exam_questions" ON public.exam_questions;
DROP POLICY IF EXISTS "Cho phep truy van exam_submissions" ON public.exam_submissions;
DROP POLICY IF EXISTS "Tutors manage exams for their classes" ON public.exams;
CREATE POLICY "Tutors manage exams for their classes"
  ON public.exams
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.classes AS class
      WHERE class.id = exams.class_id
        AND class.tutor_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    status = 'draft'
    AND created_by = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.classes AS class
      WHERE class.id = exams.class_id
        AND class.tutor_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Students can view published exams in their classes" ON public.exams;
CREATE POLICY "Students can view published exams in their classes"
  ON public.exams
  FOR SELECT
  TO authenticated
  USING (
    status = 'published'
    AND EXISTS (
      SELECT 1
      FROM public.class_students AS class_student
      WHERE class_student.class_id = exams.class_id
        AND class_student.student_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Tutors manage questions for their exams" ON public.exam_questions;
CREATE POLICY "Tutors can view questions for their exams"
  ON public.exam_questions
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.exams AS exam
      JOIN public.classes AS class ON class.id = exam.class_id
      WHERE exam.id = exam_questions.exam_id
        AND class.tutor_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Students can view their own exam submissions" ON public.exam_submissions;
CREATE POLICY "Students can view their own exam submissions"
  ON public.exam_submissions
  FOR SELECT
  TO authenticated
  USING (student_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Tutors can view submissions for their exams" ON public.exam_submissions;
CREATE POLICY "Tutors can view submissions for their exams"
  ON public.exam_submissions
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.exams AS exam
      JOIN public.classes AS class ON class.id = exam.class_id
      WHERE exam.id = exam_submissions.exam_id
        AND class.tutor_id = (SELECT auth.uid())
    )
  );

CREATE OR REPLACE FUNCTION public.replace_draft_exam_questions(
  p_exam_id uuid,
  p_questions jsonb
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  question_count integer;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.exams AS exam
    JOIN public.classes AS class ON class.id = exam.class_id
    WHERE exam.id = p_exam_id
      AND class.tutor_id = (SELECT auth.uid())
      AND exam.status = 'draft'
  ) THEN
    RAISE EXCEPTION 'Only the tutor of a draft exam can edit its questions'
      USING ERRCODE = '42501';
  END IF;

  IF p_questions IS NULL OR jsonb_typeof(p_questions) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Questions must be an array containing between 1 and 22 items';
  END IF;

  IF jsonb_array_length(p_questions) NOT BETWEEN 1 AND 22 THEN
    RAISE EXCEPTION 'Questions must be an array containing between 1 and 22 items';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_questions) AS item(value)
    WHERE jsonb_typeof(item.value) <> 'object'
  ) THEN
    RAISE EXCEPTION 'Each question must be a JSON object';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_to_recordset(p_questions) AS question(
      question_no integer,
      section text,
      question_type text,
      content text,
      options jsonb,
      correct_answer text,
      explanation text
    )
    WHERE question.question_no IS NULL
      OR question.question_no NOT BETWEEN 1 AND 22
      OR question.section IS NULL
      OR question.section NOT IN ('I', 'II', 'III')
      OR question.question_type IS NULL
      OR question.question_type NOT IN ('multiple_choice', 'true_false', 'short_answer')
      OR NULLIF(btrim(question.content), '') IS NULL
      OR NULLIF(btrim(question.correct_answer), '') IS NULL
      OR (question.question_type = 'multiple_choice' AND (
        jsonb_typeof(question.options) IS DISTINCT FROM 'array'
        OR CASE
          WHEN jsonb_typeof(question.options) = 'array'
          THEN jsonb_array_length(question.options) <> 4
          ELSE true
        END
        OR NOT (question.options @> jsonb_build_array(btrim(question.correct_answer)))
      ))
      OR (question.question_type = 'true_false' AND btrim(question.correct_answer) NOT IN ('Đúng', 'Sai'))
      OR (question.question_type = 'short_answer' AND question.options IS NOT NULL)
      OR (question.question_type = 'multiple_choice' AND question.section <> 'I')
      OR (question.question_type = 'true_false' AND question.section <> 'II')
      OR (question.question_type = 'short_answer' AND question.section <> 'III')
      OR (question.question_no BETWEEN 1 AND 10 AND question.question_type <> 'multiple_choice')
      OR (question.question_no BETWEEN 11 AND 20 AND question.question_type <> 'true_false')
      OR (question.question_no BETWEEN 21 AND 22 AND question.question_type <> 'short_answer')
  ) THEN
    RAISE EXCEPTION 'One or more questions contain invalid fields';
  END IF;

  SELECT count(*)::integer INTO question_count
  FROM jsonb_to_recordset(p_questions) AS question(question_no integer);

  IF (
    SELECT count(DISTINCT question.question_no)
    FROM jsonb_to_recordset(p_questions) AS question(question_no integer)
  ) <> question_count THEN
    RAISE EXCEPTION 'Question numbers must be unique';
  END IF;

  DELETE FROM public.exam_questions WHERE exam_id = p_exam_id;

  INSERT INTO public.exam_questions (
    exam_id,
    question_no,
    section,
    question_type,
    content,
    options,
    correct_answer,
    explanation
  )
  SELECT
    p_exam_id,
    question.question_no,
    question.section,
    question.question_type,
    btrim(question.content),
    question.options,
    btrim(question.correct_answer),
    NULLIF(btrim(question.explanation), '')
  FROM jsonb_to_recordset(p_questions) AS question(
    question_no integer,
    section text,
    question_type text,
    content text,
    options jsonb,
    correct_answer text,
    explanation text
  );

  RETURN question_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.approve_exam(p_exam_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  exam_status text;
  exam_question_count integer;
BEGIN
  SELECT exam.status INTO exam_status
  FROM public.exams AS exam
  JOIN public.classes AS class ON class.id = exam.class_id
  WHERE exam.id = p_exam_id
    AND class.tutor_id = (SELECT auth.uid())
  FOR UPDATE OF exam;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Exam not found or you do not own its class'
      USING ERRCODE = '42501';
  END IF;
  IF exam_status <> 'draft' THEN
    RAISE EXCEPTION 'Only draft exams can be approved';
  END IF;

  SELECT count(*)::integer INTO exam_question_count
  FROM public.exam_questions
  WHERE exam_id = p_exam_id;
  IF exam_question_count <> 22 THEN
    RAISE EXCEPTION 'An exam must contain exactly 22 questions before approval';
  END IF;
  IF (
    SELECT count(*) FROM public.exam_questions
    WHERE exam_id = p_exam_id AND section = 'I' AND question_type = 'multiple_choice'
  ) <> 10 OR (
    SELECT count(*) FROM public.exam_questions
    WHERE exam_id = p_exam_id AND section = 'II' AND question_type = 'true_false'
  ) <> 10 OR (
    SELECT count(*) FROM public.exam_questions
    WHERE exam_id = p_exam_id AND section = 'III' AND question_type = 'short_answer'
  ) <> 2 THEN
    RAISE EXCEPTION 'Exam format must be 10 multiple-choice, 10 true/false, and 2 short-answer questions';
  END IF;

  UPDATE public.exams SET status = 'approved' WHERE id = p_exam_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.publish_exam(
  p_exam_id uuid,
  p_opens_at timestamptz,
  p_deadline_at timestamptz
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  exam_status text;
BEGIN
  SELECT exam.status INTO exam_status
  FROM public.exams AS exam
  JOIN public.classes AS class ON class.id = exam.class_id
  WHERE exam.id = p_exam_id
    AND class.tutor_id = (SELECT auth.uid())
  FOR UPDATE OF exam;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Exam not found or you do not own its class'
      USING ERRCODE = '42501';
  END IF;
  IF exam_status <> 'approved' THEN
    RAISE EXCEPTION 'Only approved exams can be published';
  END IF;
  IF p_opens_at IS NULL OR p_deadline_at IS NULL OR p_deadline_at <= p_opens_at THEN
    RAISE EXCEPTION 'The deadline must be later than the exam opening time';
  END IF;

  UPDATE public.exams
  SET status = 'published',
      opens_at = p_opens_at,
      deadline_at = p_deadline_at
  WHERE id = p_exam_id;
END;
$$;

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
BEGIN
  SELECT exam.* INTO exam_row
  FROM public.exams AS exam
  JOIN public.class_students AS class_student ON class_student.class_id = exam.class_id
  WHERE exam.id = p_exam_id
    AND class_student.student_id = (SELECT auth.uid())
    AND exam.status = 'published'
  FOR UPDATE OF exam;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Exam not found or you are not enrolled in its class'
      USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.exam_submissions AS existing_submission
    WHERE existing_submission.exam_id = p_exam_id
      AND existing_submission.student_id = (SELECT auth.uid())
  ) THEN
    IF now() < exam_row.opens_at OR now() > exam_row.deadline_at THEN
      RAISE EXCEPTION 'This exam is not currently open';
    END IF;

    INSERT INTO public.exam_submissions (exam_id, student_id, ends_at)
    VALUES (
      p_exam_id,
      (SELECT auth.uid()),
      LEAST(now() + make_interval(mins => exam_row.duration_minutes), exam_row.deadline_at)
    );
  END IF;

  SELECT * INTO submission_row
  FROM public.exam_submissions
  WHERE exam_id = p_exam_id
    AND student_id = (SELECT auth.uid())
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

CREATE OR REPLACE FUNCTION public.save_student_exam_answers(
  p_exam_id uuid,
  p_answers jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  submission_row public.exam_submissions%ROWTYPE;
BEGIN
  IF p_answers IS NULL OR jsonb_typeof(p_answers) <> 'object' OR octet_length(p_answers::text) > 65536 THEN
    RAISE EXCEPTION 'Exam answers have an invalid format or are too large';
  END IF;

  SELECT * INTO submission_row
  FROM public.exam_submissions
  WHERE exam_id = p_exam_id
    AND student_id = (SELECT auth.uid())
  FOR UPDATE;

  IF NOT FOUND OR submission_row.status <> 'in_progress' THEN
    RAISE EXCEPTION 'There is no active attempt for this exam'
      USING ERRCODE = '42501';
  END IF;
  IF now() >= submission_row.ends_at THEN
    RAISE EXCEPTION 'The exam time has expired';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_object_keys(p_answers) AS answer(question_id)
    WHERE NOT EXISTS (
      SELECT 1
      FROM public.exam_questions AS question
      WHERE question.exam_id = p_exam_id
        AND question.id::text = answer.question_id
    )
  ) THEN
    RAISE EXCEPTION 'Answers contain question IDs not belonging to this exam';
  END IF;

  UPDATE public.exam_submissions
  SET answers = p_answers
  WHERE id = submission_row.id;
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_student_exam(
  p_exam_id uuid,
  p_answers jsonb DEFAULT NULL
)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  submission_row public.exam_submissions%ROWTYPE;
  question_row record;
  answer_text text;
  normalized_answer text;
  normalized_key text;
  correct_count integer := 0;
  total_count integer;
  final_score numeric(5, 2);
BEGIN
  SELECT * INTO submission_row
  FROM public.exam_submissions
  WHERE exam_id = p_exam_id
    AND student_id = (SELECT auth.uid())
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No attempt found for this exam'
      USING ERRCODE = '42501';
  END IF;

  IF submission_row.status = 'graded' THEN
    RETURN submission_row.score;
  END IF;

  IF p_answers IS NOT NULL AND now() < submission_row.ends_at THEN
    IF p_answers IS NULL OR jsonb_typeof(p_answers) <> 'object' OR octet_length(p_answers::text) > 65536 THEN
      RAISE EXCEPTION 'Exam answers have an invalid format or are too large';
    END IF;

    IF EXISTS (
      SELECT 1
      FROM jsonb_object_keys(p_answers) AS answer(question_id)
      WHERE NOT EXISTS (
        SELECT 1
        FROM public.exam_questions AS question
        WHERE question.exam_id = p_exam_id
          AND question.id::text = answer.question_id
      )
    ) THEN
      RAISE EXCEPTION 'Answers contain question IDs not belonging to this exam';
    END IF;

    submission_row.answers := p_answers;
  END IF;

  SELECT count(*)::integer INTO total_count
  FROM public.exam_questions
  WHERE exam_id = p_exam_id;
  IF total_count <> 22 THEN
    RAISE EXCEPTION 'This exam does not contain 22 questions and cannot be graded';
  END IF;

  FOR question_row IN
    SELECT question.id, question.correct_answer
    FROM public.exam_questions AS question
    WHERE question.exam_id = p_exam_id
  LOOP
    answer_text := submission_row.answers ->> question_row.id::text;
    normalized_answer := regexp_replace(lower(btrim(COALESCE(answer_text, ''))), '[[:space:][:punct:]]', '', 'g');
    normalized_key := regexp_replace(lower(btrim(question_row.correct_answer)), '[[:space:][:punct:]]', '', 'g');
    IF normalized_answer <> '' AND normalized_answer = normalized_key THEN
      correct_count := correct_count + 1;
    END IF;
  END LOOP;

  final_score := round((correct_count::numeric / total_count) * 10, 2);

  UPDATE public.exam_submissions
  SET answers = submission_row.answers,
      score = final_score,
      submitted_at = now(),
      status = 'graded'
  WHERE id = submission_row.id;

  RETURN final_score;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_student_exam_result(p_exam_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  submission_row public.exam_submissions%ROWTYPE;
  result_questions jsonb;
BEGIN
  SELECT * INTO submission_row
  FROM public.exam_submissions
  WHERE exam_id = p_exam_id
    AND student_id = (SELECT auth.uid());

  IF NOT FOUND OR submission_row.status <> 'graded' THEN
    RAISE EXCEPTION 'The graded result is not available'
      USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', question.id,
        'question_no', question.question_no,
        'section', question.section,
        'question_type', question.question_type,
        'content', question.content,
        'options', question.options,
        'correct_answer', question.correct_answer,
        'student_answer', submission_row.answers ->> question.id::text,
        'is_correct',
          regexp_replace(lower(btrim(COALESCE(submission_row.answers ->> question.id::text, ''))), '[[:space:][:punct:]]', '', 'g')
          = regexp_replace(lower(btrim(question.correct_answer)), '[[:space:][:punct:]]', '', 'g'),
        'explanation', question.explanation
      )
      ORDER BY question.question_no
    ),
    '[]'::jsonb
  )
  INTO result_questions
  FROM public.exam_questions AS question
  WHERE question.exam_id = p_exam_id;

  RETURN jsonb_build_object(
    'score', submission_row.score,
    'submitted_at', submission_row.submitted_at,
    'questions', result_questions
  );
END;
$$;

REVOKE ALL ON FUNCTION public.replace_draft_exam_questions(uuid, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.approve_exam(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.publish_exam(uuid, timestamptz, timestamptz) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.start_student_exam(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_student_exam_answers(uuid, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_student_exam(uuid, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_student_exam_result(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.replace_draft_exam_questions(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.approve_exam(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.publish_exam(uuid, timestamptz, timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION public.start_student_exam(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_student_exam_answers(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_student_exam(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_student_exam_result(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
