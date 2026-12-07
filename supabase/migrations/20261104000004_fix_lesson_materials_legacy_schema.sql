DO $$
BEGIN
  IF to_regclass('public.lesson_materials') IS NULL THEN
    RAISE EXCEPTION 'Cannot repair public.lesson_materials: table does not exist';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'lesson_materials'
      AND column_name = 'name'
  ) AND NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'lesson_materials'
      AND column_name = 'title'
  ) THEN
    ALTER TABLE public.lesson_materials RENAME COLUMN name TO title;
  ELSIF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'lesson_materials'
      AND column_name = 'title'
  ) THEN
    RAISE EXCEPTION 'Cannot repair public.lesson_materials: neither name nor title column exists';
  END IF;
END
$$;

ALTER TABLE public.lesson_materials
  ADD COLUMN IF NOT EXISTS type text,
  ADD COLUMN IF NOT EXISTS drive_url text;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'lesson_materials'
      AND column_name = 'kind'
  ) THEN
    EXECUTE $sql$
      UPDATE public.lesson_materials
      SET type = CASE
        WHEN lower(COALESCE(type, kind, '')) IN ('homework', 'btvn', 'assignment')
          THEN 'homework'
        ELSE 'document'
      END
      WHERE type IS NULL OR type NOT IN ('document', 'homework')
    $sql$;
  ELSE
    UPDATE public.lesson_materials
    SET type = 'document'
    WHERE type IS NULL OR type NOT IN ('document', 'homework');
  END IF;
END
$$;

ALTER TABLE public.lesson_materials
  ALTER COLUMN type SET DEFAULT 'document',
  ALTER COLUMN type SET NOT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'lesson_materials'
      AND column_name = 'file_path'
  ) THEN
    ALTER TABLE public.lesson_materials ALTER COLUMN file_path DROP NOT NULL;
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.lesson_materials'::regclass
      AND conname = 'lesson_materials_type_check'
  ) THEN
    ALTER TABLE public.lesson_materials
      ADD CONSTRAINT lesson_materials_type_check
      CHECK (type IN ('document', 'homework'));
  END IF;
END
$$;

NOTIFY pgrst, 'reload schema';
