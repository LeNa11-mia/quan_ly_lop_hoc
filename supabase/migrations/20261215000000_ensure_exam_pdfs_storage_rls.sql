-- Ensure exam-pdfs storage bucket and SECURITY DEFINER RLS policies exist
-- so tutors can upload, read, and delete PDFs for their draft exams.

ALTER TABLE public.exams
  ADD COLUMN IF NOT EXISTS pdf_path text;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'exam-pdfs',
  'exam-pdfs',
  false,
  20971520,
  ARRAY['application/pdf']
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE OR REPLACE FUNCTION public.can_upload_exam_pdf(p_object_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.exams AS exam
    JOIN public.classes AS class ON class.id = exam.class_id
    WHERE exam.id::text = (storage.foldername(p_object_name))[1]
      AND exam.status = 'draft'
      AND class.tutor_id = (SELECT auth.uid())
  );
$$;

CREATE OR REPLACE FUNCTION public.can_read_exam_pdf(p_object_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.exams AS exam
    JOIN public.classes AS class ON class.id = exam.class_id
    WHERE exam.id::text = (storage.foldername(p_object_name))[1]
      AND (
        class.tutor_id = (SELECT auth.uid())
        OR (
          exam.status = 'published'
          AND EXISTS (
            SELECT 1
            FROM public.class_students AS class_student
            WHERE class_student.class_id = exam.class_id
              AND class_student.student_id = (SELECT auth.uid())
          )
        )
      )
  );
$$;

REVOKE ALL ON FUNCTION public.can_upload_exam_pdf(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_read_exam_pdf(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_upload_exam_pdf(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_read_exam_pdf(text) TO authenticated;

DROP POLICY IF EXISTS "Tutors upload PDFs for draft exams" ON storage.objects;
CREATE POLICY "Tutors upload PDFs for draft exams"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'exam-pdfs'
    AND public.can_upload_exam_pdf(name)
  );

DROP POLICY IF EXISTS "Tutors and enrolled students read exam PDFs" ON storage.objects;
CREATE POLICY "Tutors and enrolled students read exam PDFs"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'exam-pdfs'
    AND public.can_read_exam_pdf(name)
  );

DROP POLICY IF EXISTS "Tutors delete PDFs for draft exams" ON storage.objects;
CREATE POLICY "Tutors delete PDFs for draft exams"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'exam-pdfs'
    AND public.can_upload_exam_pdf(name)
  );

NOTIFY pgrst, 'reload schema';
