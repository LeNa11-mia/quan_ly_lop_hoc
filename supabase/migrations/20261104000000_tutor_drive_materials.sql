ALTER TABLE public.class_lessons
  ADD COLUMN IF NOT EXISTS drive_url text;

ALTER TABLE public.class_lessons
  ALTER COLUMN file_name DROP NOT NULL,
  ALTER COLUMN file_path DROP NOT NULL,
  ALTER COLUMN file_size DROP NOT NULL;
