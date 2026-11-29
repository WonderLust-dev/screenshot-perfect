-- Set DATABASE_URL to the explicitly selected Supabase database, then run in PowerShell:
--   psql -v ON_ERROR_STOP=1 "$env:DATABASE_URL" -f .\supabase\seeds\001_bootstrap_super_admin.sql
-- Enter the UUID of an existing auth.users row when prompted. This script
-- never chooses a user by email and is safe to run more than once.

\prompt 'Existing auth.users UUID to grant Super Admin: ' bootstrap_user_id

BEGIN;

SELECT 1 / CASE
  WHEN EXISTS (
    SELECT 1
    FROM auth.users
    WHERE id = :'bootstrap_user_id'::uuid
  ) THEN 1
  ELSE 0
END AS selected_auth_user_exists;

INSERT INTO public.profiles (id, display_name)
SELECT
  u.id,
  COALESCE(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name')
FROM auth.users AS u
WHERE u.id = :'bootstrap_user_id'::uuid
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.user_roles (user_id, role, role_id)
SELECT u.id, 'super_admin'::public.app_role, r.id
FROM auth.users AS u
JOIN public.roles AS r ON r.code = 'super_admin'
WHERE u.id = :'bootstrap_user_id'::uuid
ON CONFLICT (user_id, role)
DO UPDATE SET role_id = EXCLUDED.role_id;

COMMIT;
