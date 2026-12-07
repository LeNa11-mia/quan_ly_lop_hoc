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

REVOKE ALL ON FUNCTION public.replace_pdf_exam_questions(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.replace_pdf_exam_questions(uuid, jsonb) TO authenticated;

NOTIFY pgrst, 'reload schema';
