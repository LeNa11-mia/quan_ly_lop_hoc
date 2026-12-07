ALTER TABLE public.class_lessons
  ADD COLUMN IF NOT EXISTS title text;

UPDATE public.class_lessons
SET title = 'Tài liệu'
WHERE title IS NULL OR btrim(title) = '';

ALTER TABLE public.class_lessons
  ALTER COLUMN title SET DEFAULT 'Tài liệu',
  ALTER COLUMN title SET NOT NULL;