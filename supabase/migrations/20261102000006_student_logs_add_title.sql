ALTER TABLE public.student_logs
  ADD COLUMN IF NOT EXISTS title text;

UPDATE public.student_logs
SET title = 'Ghi nhận'
WHERE title IS NULL OR btrim(title) = '';

ALTER TABLE public.student_logs
  ALTER COLUMN title SET DEFAULT 'Ghi nhận',
  ALTER COLUMN title SET NOT NULL;
