DO $$
DECLARE
  constraint_row record;
BEGIN
  FOR constraint_row IN
    SELECT constraint_info.conname
    FROM pg_constraint AS constraint_info
    WHERE constraint_info.conrelid = 'public.exam_questions'::regclass
      AND constraint_info.contype = 'c'
      AND pg_get_constraintdef(constraint_info.oid) ILIKE '%question_no%'
  LOOP
    EXECUTE format(
      'ALTER TABLE public.exam_questions DROP CONSTRAINT %I',
      constraint_row.conname
    );
  END LOOP;
END;
$$;

ALTER TABLE public.exam_questions
  ADD CONSTRAINT exam_questions_question_no_check
  CHECK (question_no BETWEEN 1 AND 34);

CREATE OR REPLACE FUNCTION public.replace_pdf_exam_questions(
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
      AND exam.pdf_path IS NOT NULL
      AND exam.status = 'draft'
      AND exam.created_by = (SELECT auth.uid())
      AND class.tutor_id = (SELECT auth.uid())
  ) THEN
    RAISE EXCEPTION 'Only the tutor of a draft PDF exam can edit its answer slots'
      USING ERRCODE = '42501';
  END IF;

  IF p_questions IS NULL OR jsonb_typeof(p_questions) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Questions must be an array containing exactly 34 answer slots';
  END IF;
  IF jsonb_array_length(p_questions) <> 34 THEN
    RAISE EXCEPTION 'A PDF exam must contain exactly 34 answer slots';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_questions) AS item(value)
    WHERE jsonb_typeof(item.value) <> 'object'
  ) THEN
    RAISE EXCEPTION 'Each answer slot must be a JSON object';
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
      OR question.question_no NOT BETWEEN 1 AND 34
      OR question.section IS NULL
      OR question.question_type IS NULL
      OR NULLIF(btrim(question.content), '') IS NULL
      OR NULLIF(btrim(question.correct_answer), '') IS NULL
      OR (
        question.question_no BETWEEN 1 AND 12
        AND (
          question.section <> 'I'
          OR question.question_type <> 'multiple_choice'
          OR question.options IS DISTINCT FROM '["A","B","C","D"]'::jsonb
          OR question.correct_answer NOT IN ('A', 'B', 'C', 'D')
        )
      )
      OR (
        question.question_no BETWEEN 13 AND 28
        AND (
          question.section <> 'II'
          OR question.question_type <> 'true_false'
          OR question.options IS DISTINCT FROM '["Đúng","Sai"]'::jsonb
          OR question.correct_answer NOT IN ('Đúng', 'Sai')
        )
      )
      OR (
        question.question_no BETWEEN 29 AND 34
        AND (
          question.section <> 'III'
          OR question.question_type <> 'short_answer'
          OR question.options IS NOT NULL
        )
      )
  ) THEN
    RAISE EXCEPTION 'One or more PDF answer slots contain invalid fields';
  END IF;

  SELECT count(*)::integer INTO question_count
  FROM jsonb_to_recordset(p_questions) AS question(question_no integer);

  IF (
    SELECT count(DISTINCT question.question_no)
    FROM jsonb_to_recordset(p_questions) AS question(question_no integer)
  ) <> question_count
  OR (
    SELECT min(question.question_no)
    FROM jsonb_to_recordset(p_questions) AS question(question_no integer)
  ) <> 1
  OR (
    SELECT max(question.question_no)
    FROM jsonb_to_recordset(p_questions) AS question(question_no integer)
  ) <> 34
  THEN
    RAISE EXCEPTION 'PDF answer slot numbers must be sequential from 1 to 34';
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
  pdf_path_value text;
  exam_question_count integer;
  first_question_no integer;
  last_question_no integer;
BEGIN
  SELECT exam.status, exam.pdf_path
  INTO exam_status, pdf_path_value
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

  IF pdf_path_value IS NOT NULL THEN
    IF exam_question_count <> 34 OR first_question_no <> 1 OR last_question_no <> 34 THEN
      RAISE EXCEPTION 'A PDF exam must contain all 34 answer slots before approval';
    END IF;
    IF EXISTS (
      SELECT 1
      FROM public.exam_questions AS question
      WHERE question.exam_id = p_exam_id
        AND (
          (question.question_no BETWEEN 1 AND 12 AND (question.section <> 'I' OR question.question_type <> 'multiple_choice'))
          OR (question.question_no BETWEEN 13 AND 28 AND (question.section <> 'II' OR question.question_type <> 'true_false'))
          OR (question.question_no BETWEEN 29 AND 34 AND (question.section <> 'III' OR question.question_type <> 'short_answer'))
        )
    ) THEN
      RAISE EXCEPTION 'PDF answer slot types do not match the required 12/16/6 format';
    END IF;
  ELSE
    IF exam_question_count NOT BETWEEN 1 AND 22
      OR first_question_no <> 1
      OR last_question_no <> exam_question_count
    THEN
      RAISE EXCEPTION 'A manually authored exam must contain between 1 and 22 sequential questions before approval';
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
  END IF;

  UPDATE public.exams SET status = 'approved' WHERE id = p_exam_id;
END;
$$;

REVOKE ALL ON FUNCTION public.replace_pdf_exam_questions(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.replace_pdf_exam_questions(uuid, jsonb) TO authenticated;
REVOKE ALL ON FUNCTION public.approve_exam(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_exam(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
