ALTER TABLE public.attendance
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'present';

UPDATE public.attendance
SET status = 'present'
WHERE status IS NULL OR status NOT IN ('present', 'absent', 'late');

ALTER TABLE public.attendance
  ALTER COLUMN status SET DEFAULT 'present',
  ALTER COLUMN status SET NOT NULL;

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
