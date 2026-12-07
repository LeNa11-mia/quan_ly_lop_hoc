CREATE TABLE IF NOT EXISTS public.exam_keys (
  question_id uuid PRIMARY KEY REFERENCES public.exam_questions(id) ON DELETE CASCADE,
  exam_id uuid NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  answer text NOT NULL,
  accepted_answers jsonb NOT NULL DEFAULT '[]'::jsonb,
  explanation text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT exam_keys_accepted_answers_array
    CHECK (jsonb_typeof(accepted_answers) = 'array')
);

INSERT INTO public.exam_keys (question_id, exam_id, answer, explanation)
SELECT question.id, question.exam_id, question.correct_answer, question.explanation
FROM public.exam_questions AS question
ON CONFLICT (question_id) DO UPDATE
SET exam_id = EXCLUDED.exam_id,
    answer = EXCLUDED.answer,
    explanation = EXCLUDED.explanation;

ALTER TABLE public.exam_keys ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.exam_keys FROM PUBLIC, anon;
GRANT SELECT ON public.exam_keys TO authenticated;

DROP POLICY IF EXISTS "Tutors can view keys for their exams" ON public.exam_keys;
CREATE POLICY "Tutors can view keys for their exams"
  ON public.exam_keys
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.exams AS exam
      JOIN public.classes AS class ON class.id = exam.class_id
      WHERE exam.id = exam_keys.exam_id
        AND class.tutor_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Students can view keys after submitting" ON public.exam_keys;
CREATE POLICY "Students can view keys after submitting"
  ON public.exam_keys
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.exam_submissions AS submission
      WHERE submission.exam_id = exam_keys.exam_id
        AND submission.student_id = (SELECT auth.uid())
        AND submission.status = 'graded'
    )
  );

CREATE OR REPLACE FUNCTION public.sync_exam_key()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.exam_keys WHERE question_id = OLD.id;
    RETURN OLD;
  END IF;

  INSERT INTO public.exam_keys (question_id, exam_id, answer, explanation)
  VALUES (NEW.id, NEW.exam_id, NEW.correct_answer, NEW.explanation)
  ON CONFLICT (question_id) DO UPDATE
  SET exam_id = EXCLUDED.exam_id,
      answer = EXCLUDED.answer,
      explanation = EXCLUDED.explanation;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sync_exam_key_after_question_change ON public.exam_questions;
CREATE TRIGGER sync_exam_key_after_question_change
  AFTER INSERT OR UPDATE OF exam_id, correct_answer, explanation OR DELETE
  ON public.exam_questions
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_exam_key();

CREATE TABLE IF NOT EXISTS public.exam_submission_question_overrides (
  submission_id uuid NOT NULL REFERENCES public.exam_submissions(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.exam_questions(id) ON DELETE CASCADE,
  is_correct boolean NOT NULL,
  graded_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (submission_id, question_id)
);

ALTER TABLE public.exam_submission_question_overrides ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.exam_submission_question_overrides FROM PUBLIC, anon;
GRANT SELECT ON public.exam_submission_question_overrides TO authenticated;

DROP POLICY IF EXISTS "Tutors can view manual exam grades" ON public.exam_submission_question_overrides;
CREATE POLICY "Tutors can view manual exam grades"
  ON public.exam_submission_question_overrides
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.exam_submissions AS submission
      JOIN public.exams AS exam ON exam.id = submission.exam_id
      JOIN public.classes AS class ON class.id = exam.class_id
      WHERE submission.id = exam_submission_question_overrides.submission_id
        AND class.tutor_id = (SELECT auth.uid())
    )
  );

CREATE OR REPLACE FUNCTION public.publish_exam(
  p_exam_id uuid,
  p_class_id uuid,
  p_source_session_id uuid,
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
  WHERE exam.id = p_exam_id
    AND exam.created_by = (SELECT auth.uid())
  FOR UPDATE OF exam;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Exam not found or you do not own it'
      USING ERRCODE = '42501';
  END IF;
  IF exam_status <> 'approved' THEN
    RAISE EXCEPTION 'Only approved exams can be published';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.classes AS class
    WHERE class.id = p_class_id
      AND class.tutor_id = (SELECT auth.uid())
      AND COALESCE(class.is_archived, false) = false
  ) THEN
    RAISE EXCEPTION 'Choose an active class owned by this tutor'
      USING ERRCODE = '42501';
  END IF;
  IF p_source_session_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM public.sessions AS session
    WHERE session.id = p_source_session_id
      AND session.class_id = p_class_id
  ) THEN
    RAISE EXCEPTION 'The selected session does not belong to the selected class';
  END IF;
  IF p_opens_at IS NULL OR p_deadline_at IS NULL OR p_deadline_at <= p_opens_at THEN
    RAISE EXCEPTION 'The deadline must be later than the exam opening time';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.exam_submissions AS submission
    WHERE submission.exam_id = p_exam_id
  ) THEN
    RAISE EXCEPTION 'An exam with student attempts cannot be reassigned';
  END IF;

  UPDATE public.exams
  SET class_id = p_class_id,
      source_session_id = p_source_session_id,
      opens_at = p_opens_at,
      deadline_at = p_deadline_at,
      status = 'published'
  WHERE id = p_exam_id;
END;
$$;

REVOKE ALL ON FUNCTION public.publish_exam(uuid, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.publish_exam(uuid, uuid, uuid, timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.publish_exam(uuid, uuid, uuid, timestamptz, timestamptz) TO authenticated;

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
  FROM public.exam_questions AS question
  JOIN public.exam_keys AS answer_key ON answer_key.question_id = question.id
  WHERE question.exam_id = p_exam_id;
  IF total_count = 0 THEN
    RAISE EXCEPTION 'This exam has no answer keys and cannot be graded';
  END IF;

  FOR question_row IN
    SELECT question.id, answer_key.answer, answer_key.accepted_answers
    FROM public.exam_questions AS question
    JOIN public.exam_keys AS answer_key ON answer_key.question_id = question.id
    WHERE question.exam_id = p_exam_id
  LOOP
    answer_text := submission_row.answers ->> question_row.id::text;
    normalized_answer := regexp_replace(lower(btrim(COALESCE(answer_text, ''))), '[[:space:][:punct:]]', '', 'g');
    normalized_key := regexp_replace(lower(btrim(question_row.answer)), '[[:space:][:punct:]]', '', 'g');
    IF normalized_answer <> '' AND (
      normalized_answer = normalized_key
      OR EXISTS (
        SELECT 1
        FROM jsonb_array_elements_text(question_row.accepted_answers) AS accepted(value)
        WHERE normalized_answer = regexp_replace(lower(btrim(accepted.value)), '[[:space:][:punct:]]', '', 'g')
      )
    ) THEN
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
        'correct_answer', answer_key.answer,
        'student_answer', submission_row.answers ->> question.id::text,
        'is_correct', COALESCE(
          manual_grade.is_correct,
          regexp_replace(lower(btrim(COALESCE(submission_row.answers ->> question.id::text, ''))), '[[:space:][:punct:]]', '', 'g')
          = ANY (
            ARRAY(
              SELECT regexp_replace(lower(btrim(candidate.answer)), '[[:space:][:punct:]]', '', 'g')
              FROM (
                SELECT answer_key.answer
                UNION ALL
                SELECT jsonb_array_elements_text(answer_key.accepted_answers)
              ) AS candidate(answer)
            )
          )
        ),
        'explanation', answer_key.explanation
      )
      ORDER BY question.question_no
    ),
    '[]'::jsonb
  )
  INTO result_questions
  FROM public.exam_questions AS question
  JOIN public.exam_keys AS answer_key ON answer_key.question_id = question.id
  LEFT JOIN public.exam_submission_question_overrides AS manual_grade
    ON manual_grade.submission_id = submission_row.id
    AND manual_grade.question_id = question.id
  WHERE question.exam_id = p_exam_id;

  RETURN jsonb_build_object(
    'score', submission_row.score,
    'submitted_at', submission_row.submitted_at,
    'questions', result_questions
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.grade_exam_short_answer(
  p_submission_id uuid,
  p_question_id uuid,
  p_is_correct boolean
)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  submission_row public.exam_submissions%ROWTYPE;
  exam_id_value uuid;
  correct_count integer := 0;
  total_count integer;
  final_score numeric(5, 2);
BEGIN
  SELECT submission.* INTO submission_row
  FROM public.exam_submissions AS submission
  JOIN public.exams AS exam ON exam.id = submission.exam_id
  JOIN public.classes AS class ON class.id = exam.class_id
  WHERE submission.id = p_submission_id
    AND class.tutor_id = (SELECT auth.uid())
  FOR UPDATE OF submission;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Submission not found or you do not own its class'
      USING ERRCODE = '42501';
  END IF;
  IF submission_row.status <> 'graded' THEN
    RAISE EXCEPTION 'Only submitted exams can be manually graded';
  END IF;

  SELECT question.exam_id INTO exam_id_value
  FROM public.exam_questions AS question
  WHERE question.id = p_question_id
    AND question.question_type = 'short_answer';
  IF NOT FOUND OR exam_id_value <> submission_row.exam_id THEN
    RAISE EXCEPTION 'The question is not a short-answer question in this exam';
  END IF;

  INSERT INTO public.exam_submission_question_overrides (
    submission_id, question_id, is_correct, graded_by, updated_at
  )
  VALUES (p_submission_id, p_question_id, p_is_correct, (SELECT auth.uid()), now())
  ON CONFLICT (submission_id, question_id) DO UPDATE
  SET is_correct = EXCLUDED.is_correct,
      graded_by = EXCLUDED.graded_by,
      updated_at = EXCLUDED.updated_at;

  SELECT count(*)::integer INTO total_count
  FROM public.exam_questions AS question
  JOIN public.exam_keys AS answer_key ON answer_key.question_id = question.id
  WHERE question.exam_id = submission_row.exam_id;

  SELECT count(*)::integer INTO correct_count
  FROM public.exam_questions AS question
  JOIN public.exam_keys AS answer_key ON answer_key.question_id = question.id
  LEFT JOIN public.exam_submission_question_overrides AS manual_grade
    ON manual_grade.submission_id = p_submission_id
    AND manual_grade.question_id = question.id
  WHERE question.exam_id = submission_row.exam_id
    AND COALESCE(
      manual_grade.is_correct,
      regexp_replace(lower(btrim(COALESCE(submission_row.answers ->> question.id::text, ''))), '[[:space:][:punct:]]', '', 'g')
      = ANY (
        ARRAY(
          SELECT regexp_replace(lower(btrim(candidate.answer)), '[[:space:][:punct:]]', '', 'g')
          FROM (
            SELECT answer_key.answer
            UNION ALL
            SELECT jsonb_array_elements_text(answer_key.accepted_answers)
          ) AS candidate(answer)
        )
      )
    );

  final_score := round((correct_count::numeric / total_count) * 10, 2);
  UPDATE public.exam_submissions SET score = final_score WHERE id = p_submission_id;
  RETURN final_score;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_student_exam(uuid, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_student_exam_result(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.grade_exam_short_answer(uuid, uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_student_exam(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_student_exam_result(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.grade_exam_short_answer(uuid, uuid, boolean) TO authenticated;

NOTIFY pgrst, 'reload schema';
