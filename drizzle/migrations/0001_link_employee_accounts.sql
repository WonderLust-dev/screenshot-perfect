CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  new_role public.app_role;
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name'))
  ON CONFLICT (id) DO NOTHING;

  IF lower(COALESCE(NEW.email, '')) = lower('msms5476mmmm@gmail.com') THEN
    new_role := 'super_admin'::public.app_role;
  ELSE
    new_role := 'employee'::public.app_role;
  END IF;

  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, new_role)
  ON CONFLICT (user_id, role) DO NOTHING;

  IF NEW.email IS NOT NULL AND NEW.email_confirmed_at IS NOT NULL THEN
    UPDATE public.employees
    SET user_id = NEW.id
    WHERE lower(email) = lower(NEW.email)
      AND user_id IS NULL
      AND is_active = true
      AND deleted_at IS NULL;
  END IF;

  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.link_employee_on_directory_write()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  matched_user_id uuid;
BEGIN
  IF NEW.user_id IS NULL
    AND NEW.email IS NOT NULL
    AND NEW.is_active = true
    AND NEW.deleted_at IS NULL
  THEN
    SELECT u.id
    INTO matched_user_id
    FROM auth.users AS u
    WHERE lower(u.email) = lower(NEW.email)
      AND u.email_confirmed_at IS NOT NULL
    LIMIT 1;

    IF matched_user_id IS NOT NULL THEN
      NEW.user_id := matched_user_id;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.link_employee_on_directory_write() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS link_employee_on_directory_write ON public.employees;
CREATE TRIGGER link_employee_on_directory_write
BEFORE INSERT OR UPDATE OF email, is_active, deleted_at ON public.employees
FOR EACH ROW EXECUTE FUNCTION public.link_employee_on_directory_write();

UPDATE public.employees AS e
SET user_id = u.id
FROM auth.users AS u
WHERE e.user_id IS NULL
  AND e.is_active = true
  AND e.deleted_at IS NULL
  AND u.email_confirmed_at IS NOT NULL
  AND lower(e.email) = lower(u.email);