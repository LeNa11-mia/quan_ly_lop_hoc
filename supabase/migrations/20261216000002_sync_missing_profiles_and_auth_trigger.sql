-- 1. Allow 'tutor' in public.profiles.role alongside 'admin' and 'student'
ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_role_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('admin', 'tutor', 'student'));

-- 2. Backfill missing public.profiles rows for all existing auth.users accounts
INSERT INTO public.profiles (id, full_name, email, role)
SELECT
  u.id,
  COALESCE(NULLIF(btrim(u.raw_user_meta_data->>'full_name'), ''), u.email, ''),
  u.email,
  CASE
    WHEN lower(COALESCE(u.raw_user_meta_data->>'role', '')) IN ('admin', 'tutor', 'student')
      THEN lower(u.raw_user_meta_data->>'role')
    ELSE 'student'
  END
FROM auth.users AS u
LEFT JOIN public.profiles AS p ON p.id = u.id
WHERE p.id IS NULL
ON CONFLICT (id) DO NOTHING;

-- 3. Attach the missing on_auth_user_created trigger so future signups always create a profile
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

NOTIFY pgrst, 'reload schema';
