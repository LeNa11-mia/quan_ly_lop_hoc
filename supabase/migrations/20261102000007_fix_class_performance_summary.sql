ALTER TABLE public.attendance
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'present';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'attendance_status_check'
      AND conrelid = 'public.attendance'::regclass
  ) THEN
    ALTER TABLE public.attendance
      ADD CONSTRAINT attendance_status_check
      CHECK (status IN ('present', 'absent', 'late'));
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.get_class_performance_summary(p_class_id uuid)
RETURNS TABLE (
  student_id uuid,
  full_name text,
  email text,
  total_present integer,
  total_absent integer,
  total_late integer,
  avg_score numeric,
  total_submissions integer,
  violation_count integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH enrolled_students AS (
    SELECT class_student.student_id
    FROM public.class_students AS class_student
    WHERE class_student.class_id = p_class_id
  ),
  attendance_summary AS (
    SELECT
      attendance.student_id,
      COUNT(*) FILTER (WHERE attendance.status = 'present')::integer AS total_present,
      COUNT(*) FILTER (WHERE attendance.status = 'absent')::integer AS total_absent,
      COUNT(*) FILTER (WHERE attendance.status = 'late')::integer AS total_late
    FROM public.attendance AS attendance
    JOIN public.sessions AS session ON session.id = attendance.session_id
    WHERE session.class_id = p_class_id
    GROUP BY attendance.student_id
  ),
  latest_grades AS (
    SELECT DISTINCT ON (grade.submission_id)
      grade.submission_id,
      grade.score
    FROM public.homework_grades AS grade
    ORDER BY grade.submission_id, grade.graded_at DESC
  ),
  homework_summary AS (
    SELECT
      submission.student_id,
      COUNT(DISTINCT submission.id)::integer AS total_submissions,
      COALESCE(ROUND(AVG(latest_grade.score)::numeric, 2), 0) AS avg_score
    FROM public.student_submissions AS submission
    LEFT JOIN latest_grades AS latest_grade ON latest_grade.submission_id = submission.id
    WHERE submission.class_id = p_class_id
    GROUP BY submission.student_id
  ),
  violation_summary AS (
    SELECT
      student_log.student_id,
      COUNT(*)::integer AS violation_count
    FROM public.student_logs AS student_log
    WHERE student_log.class_id = p_class_id
      AND student_log.log_type = 'violation'
    GROUP BY student_log.student_id
  )
  SELECT
    enrolled.student_id,
    COALESCE(
      NULLIF(profile.full_name, ''),
      NULLIF(auth_user.raw_user_meta_data ->> 'full_name', ''),
      'Học sinh'
    ) AS full_name,
    COALESCE(profile.email, auth_user.email, '') AS email,
    COALESCE(attendance.total_present, 0)::integer,
    COALESCE(attendance.total_absent, 0)::integer,
    COALESCE(attendance.total_late, 0)::integer,
    COALESCE(homework.avg_score, 0)::numeric,
    COALESCE(homework.total_submissions, 0)::integer,
    COALESCE(violation.violation_count, 0)::integer
  FROM enrolled_students AS enrolled
  JOIN auth.users AS auth_user ON auth_user.id = enrolled.student_id
  LEFT JOIN public.profiles AS profile ON profile.id = enrolled.student_id
  LEFT JOIN attendance_summary AS attendance ON attendance.student_id = enrolled.student_id
  LEFT JOIN homework_summary AS homework ON homework.student_id = enrolled.student_id
  LEFT JOIN violation_summary AS violation ON violation.student_id = enrolled.student_id
  WHERE public.is_class_tutor(p_class_id);
$$;

REVOKE ALL ON FUNCTION public.get_class_performance_summary(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_class_performance_summary(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
