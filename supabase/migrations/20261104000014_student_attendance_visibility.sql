CREATE OR REPLACE FUNCTION public.get_student_class_attendance(p_class_id uuid)
RETURNS TABLE (
  session_id uuid,
  status text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT attendance.session_id, attendance.status
  FROM public.attendance AS attendance
  JOIN public.sessions AS session ON session.id = attendance.session_id
  WHERE session.class_id = p_class_id
    AND EXISTS (
      SELECT 1
      FROM public.class_students AS class_student
      WHERE class_student.class_id = p_class_id
        AND class_student.student_id = (SELECT auth.uid())
    );
$$;

REVOKE ALL ON FUNCTION public.get_student_class_attendance(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_student_class_attendance(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
