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
        OR EXISTS (
          SELECT 1
          FROM jsonb_array_elements(
            CASE
              WHEN jsonb_typeof(question.options) = 'array' THEN question.options
              ELSE '[]'::jsonb
            END
          ) AS option_value(value)
          WHERE jsonb_typeof(option_value.value) <> 'string'
            OR NULLIF(btrim(option_value.value #>> '{}'), '') IS NULL
        )
        OR (
          SELECT count(DISTINCT btrim(option_value.value #>> '{}'))
          FROM jsonb_array_elements(
            CASE
              WHEN jsonb_typeof(question.options) = 'array' THEN question.options
              ELSE '[]'::jsonb
            END
          ) AS option_value(value)
        ) <> 4
        OR NOT (question.options @> jsonb_build_array(btrim(question.correct_answer)))
      ))
      OR (question.question_type = 'true_false' AND btrim(question.correct_answer) NOT IN ('Đúng', 'Sai'))
      OR (question.question_type = 'short_answer' AND question.options IS NOT NULL)
      OR (question.question_type = 'multiple_choice' AND question.section <> 'I')
      OR (question.question_type = 'true_false' AND question.section <> 'II')
      OR (question.question_type = 'short_answer' AND question.section <> 'III')
  ) THEN
    RAISE EXCEPTION 'One or more questions contain invalid fields';
  END IF;

  SELECT count(*)::integer INTO question_count
  FROM jsonb_to_recordset(p_questions) AS question(question_no integer);

  IF (
    SELECT count(DISTINCT question.question_no)
    FROM jsonb_to_recordset(p_questions) AS question(question_no integer)
  ) <> question_count
  OR (
    SELECT min(question.question_no) FROM jsonb_to_recordset(p_questions) AS question(question_no integer)
  ) <> 1
  OR (
    SELECT max(question.question_no) FROM jsonb_to_recordset(p_questions) AS question(question_no integer)
  ) <> question_count
  THEN
    RAISE EXCEPTION 'Question numbers must be unique and sequential starting at 1';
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
  first_question_no integer;
  last_question_no integer;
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

  SELECT count(*)::integer, min(question_no), max(question_no)
  INTO exam_question_count, first_question_no, last_question_no
  FROM public.exam_questions
  WHERE exam_id = p_exam_id;

  IF exam_question_count NOT BETWEEN 1 AND 22
    OR first_question_no <> 1
    OR last_question_no <> exam_question_count
  THEN
    RAISE EXCEPTION 'An exam must contain between 1 and 22 sequential questions before approval';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.exam_questions AS question
    WHERE question.exam_id = p_exam_id
      AND (
        (question.question_type = 'multiple_choice' AND question.section <> 'I')
        OR (question.question_type = 'true_false' AND question.section <> 'II')
        OR (question.question_type = 'short_answer' AND question.section <> 'III')
      )
  ) THEN
    RAISE EXCEPTION 'Question sections must match their question types';
  END IF;

  UPDATE public.exams SET status = 'approved' WHERE id = p_exam_id;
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
    IF jsonb_typeof(p_answers) <> 'object' OR octet_length(p_answers::text) > 65536 THEN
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
  IF total_count = 0 THEN
    RAISE EXCEPTION 'This exam has no questions and cannot be graded';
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

NOTIFY pgrst, 'reload schema';
