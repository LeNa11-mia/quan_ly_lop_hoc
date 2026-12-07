DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'curricula'
      AND column_name = 'name'
  ) AND NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'curricula'
      AND column_name = 'title'
  ) THEN
    ALTER TABLE public.curricula RENAME COLUMN name TO title;
  ELSIF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'curricula'
      AND column_name = 'title'
  ) THEN
    RAISE EXCEPTION 'Cannot repair public.curricula: neither name nor title column exists';
  END IF;
END
$$;

NOTIFY pgrst, 'reload schema';
