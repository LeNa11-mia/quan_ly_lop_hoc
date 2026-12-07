CREATE TABLE IF NOT EXISTS public.tuition_fees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  month_year text NOT NULL,
  total_sessions integer NOT NULL CHECK (total_sessions >= 0),
  fee_per_session integer NOT NULL CHECK (fee_per_session >= 0),
  total_amount bigint NOT NULL CHECK (total_amount >= 0),
  status text NOT NULL DEFAULT 'pending',
  paid_at timestamptz,
  created_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tuition_fees_status_check CHECK (status IN ('pending', 'paid')),
  CONSTRAINT tuition_fees_student_month_unique UNIQUE (class_id, student_id, month_year)
);

CREATE INDEX IF NOT EXISTS tuition_fees_class_created_at_idx
  ON public.tuition_fees (class_id, created_at DESC);

CREATE INDEX IF NOT EXISTS tuition_fees_student_created_at_idx
  ON public.tuition_fees (student_id, created_at DESC);

ALTER TABLE public.tuition_fees ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tuition_fees FROM PUBLIC, anon;
GRANT SELECT, UPDATE ON public.tuition_fees TO authenticated;
REVOKE UPDATE ON public.tuition_fees FROM authenticated;
GRANT UPDATE (status, paid_at) ON public.tuition_fees TO authenticated;

DROP POLICY IF EXISTS "Tutors and students can view allowed tuition fees" ON public.tuition_fees;
DROP POLICY IF EXISTS "Tutors can update tuition status in their classes" ON public.tuition_fees;

CREATE POLICY "Tutors and students can view allowed tuition fees"
  ON public.tuition_fees
  FOR SELECT
  TO authenticated
  USING (
    public.is_class_tutor(class_id)
    OR student_id = (SELECT auth.uid())
  );

CREATE POLICY "Tutors can update tuition status in their classes"
  ON public.tuition_fees
  FOR UPDATE
  TO authenticated
  USING (public.is_class_tutor(class_id))
  WITH CHECK (public.is_class_tutor(class_id));

CREATE OR REPLACE FUNCTION public.upsert_student_tuition(
  p_class_id uuid,
  p_student_id uuid,
  p_month_year text,
  p_total_sessions integer,
  p_fee_per_session integer
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  tuition_id uuid;
  total_amount bigint;
BEGIN
  IF NOT public.is_class_tutor(p_class_id) THEN
    RAISE EXCEPTION 'Only the class tutor can create tuition fees'
      USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.class_students AS class_student
    WHERE class_student.class_id = p_class_id
      AND class_student.student_id = p_student_id
  ) THEN
    RAISE EXCEPTION 'Student is not enrolled in this class';
  END IF;

  IF p_total_sessions < 0 OR p_fee_per_session < 0 OR btrim(p_month_year) = '' THEN
    RAISE EXCEPTION 'Invalid tuition fee values';
  END IF;

  total_amount := p_total_sessions::bigint * p_fee_per_session::bigint;

  INSERT INTO public.tuition_fees (
    class_id,
    student_id,
    month_year,
    total_sessions,
    fee_per_session,
    total_amount,
    status,
    paid_at,
    created_by
  )
  VALUES (
    p_class_id,
    p_student_id,
    p_month_year,
    p_total_sessions,
    p_fee_per_session,
    total_amount,
    'pending',
    NULL,
    (SELECT auth.uid())
  )
  ON CONFLICT (class_id, student_id, month_year)
  DO UPDATE SET
    total_sessions = EXCLUDED.total_sessions,
    fee_per_session = EXCLUDED.fee_per_session,
    total_amount = EXCLUDED.total_amount,
    status = CASE
      WHEN public.tuition_fees.total_sessions = EXCLUDED.total_sessions
       AND public.tuition_fees.fee_per_session = EXCLUDED.fee_per_session
        THEN public.tuition_fees.status
      ELSE 'pending'
    END,
    paid_at = CASE
      WHEN public.tuition_fees.total_sessions = EXCLUDED.total_sessions
       AND public.tuition_fees.fee_per_session = EXCLUDED.fee_per_session
        THEN public.tuition_fees.paid_at
      ELSE NULL
    END,
    created_by = (SELECT auth.uid())
  RETURNING id INTO tuition_id;

  RETURN tuition_id;
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_student_tuition(uuid, uuid, text, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upsert_student_tuition(uuid, uuid, text, integer, integer) TO authenticated;

NOTIFY pgrst, 'reload schema';
