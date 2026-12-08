-- Session times are wall-clock times, independent of the session date/time zone.
-- Normalize older deployments where these columns were created as timestamps.
DO $$
DECLARE
  start_type regtype;
  end_type regtype;
BEGIN
  SELECT atttypid::regtype
  INTO start_type
  FROM pg_attribute
  WHERE attrelid = 'public.sessions'::regclass
    AND attname = 'start_time'
    AND NOT attisdropped;

  IF start_type = 'timestamp with time zone'::regtype THEN
    ALTER TABLE public.sessions
      ALTER COLUMN start_time TYPE time
      USING (start_time AT TIME ZONE 'Asia/Ho_Chi_Minh')::time;
  ELSIF start_type = 'timestamp without time zone'::regtype THEN
    ALTER TABLE public.sessions
      ALTER COLUMN start_time TYPE time
      USING start_time::time;
  END IF;

  SELECT atttypid::regtype
  INTO end_type
  FROM pg_attribute
  WHERE attrelid = 'public.sessions'::regclass
    AND attname = 'end_time'
    AND NOT attisdropped;

  IF end_type = 'timestamp with time zone'::regtype THEN
    ALTER TABLE public.sessions
      ALTER COLUMN end_time TYPE time
      USING (end_time AT TIME ZONE 'Asia/Ho_Chi_Minh')::time;
  ELSIF end_type = 'timestamp without time zone'::regtype THEN
    ALTER TABLE public.sessions
      ALTER COLUMN end_time TYPE time
      USING end_time::time;
  END IF;
END
$$;

NOTIFY pgrst, 'reload schema';
