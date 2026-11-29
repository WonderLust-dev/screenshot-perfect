-- Additive Phase 3 authorization foundation.
-- Keeps role_permissions as role defaults and adds per-user grants/denies plus
-- organization assignments. It assumes the Phase 1 migration is installed.

DO $baseline$
BEGIN
  IF to_regclass('public.organizations') IS NULL
    OR to_regclass('public.roles') IS NULL
    OR to_regclass('public.permissions') IS NULL
    OR to_regclass('public.role_permissions') IS NULL
    OR to_regclass('public.employees') IS NULL
  THEN
    RAISE EXCEPTION 'Phase 3 requires the Phase 1 database foundation';
  END IF;
END;
$baseline$;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles AS ur
    WHERE ur.user_id = _user_id
      AND ur.role = _role
      AND ur.deleted_at IS NULL
  );
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

CREATE TABLE IF NOT EXISTS public.user_organization_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  granted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  revoked_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  deleted_at timestamptz,
  UNIQUE (user_id, organization_id)
);

CREATE TABLE IF NOT EXISTS public.user_permission_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  permission_id uuid NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
  organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  effect text NOT NULL CHECK (effect IN ('allow', 'deny')),
  granted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  revoked_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  deleted_at timestamptz
);

CREATE INDEX IF NOT EXISTS user_permission_grants_lookup_idx
  ON public.user_permission_grants (user_id, permission_id, organization_id)
  WHERE revoked_at IS NULL AND deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS user_organization_assignments_lookup_idx
  ON public.user_organization_assignments (user_id, organization_id)
  WHERE revoked_at IS NULL AND deleted_at IS NULL;

INSERT INTO public.permissions (code, display_name, description)
VALUES (
  'self_entry',
  'Self entry',
  'Allows an employee to create or edit their own and family health records'
)
ON CONFLICT (code) DO UPDATE
SET display_name = EXCLUDED.display_name,
    description = EXCLUDED.description,
    updated_at = now();

CREATE OR REPLACE FUNCTION public.is_super_admin(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles AS ur
    WHERE ur.user_id = _user_id
      AND ur.deleted_at IS NULL
      AND ur.role = 'super_admin'::public.app_role
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles AS ur
    WHERE ur.user_id = _user_id
      AND ur.deleted_at IS NULL
      AND ur.role = 'admin'::public.app_role
  );
$$;

CREATE OR REPLACE FUNCTION public.is_org_assigned(_user_id uuid, _organization_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT public.is_super_admin(_user_id)
    OR EXISTS (
      SELECT 1
      FROM public.user_organization_assignments AS uoa
      WHERE uoa.user_id = _user_id
        AND uoa.organization_id = _organization_id
        AND uoa.revoked_at IS NULL
        AND uoa.deleted_at IS NULL
    );
$$;

CREATE OR REPLACE FUNCTION public.has_permission(
  _user_id uuid,
  _permission_code text,
  _organization_id uuid DEFAULT NULL
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE
    WHEN public.is_super_admin(_user_id) THEN true
    WHEN EXISTS (
      SELECT 1
      FROM public.user_permission_grants AS upg
      JOIN public.permissions AS p ON p.id = upg.permission_id
      WHERE upg.user_id = _user_id
        AND p.code = _permission_code
        AND upg.effect = 'deny'
        AND upg.revoked_at IS NULL
        AND upg.deleted_at IS NULL
        AND (
          upg.organization_id IS NULL
          OR upg.organization_id = _organization_id
        )
    ) THEN false
    WHEN EXISTS (
      SELECT 1
      FROM public.user_permission_grants AS upg
      JOIN public.permissions AS p ON p.id = upg.permission_id
      WHERE upg.user_id = _user_id
        AND p.code = _permission_code
        AND upg.effect = 'allow'
        AND upg.revoked_at IS NULL
        AND upg.deleted_at IS NULL
        AND (
          upg.organization_id IS NULL
          OR upg.organization_id = _organization_id
        )
    ) THEN true
    ELSE EXISTS (
      SELECT 1
      FROM public.user_roles AS ur
      JOIN public.roles AS r ON r.id = ur.role_id
      JOIN public.role_permissions AS rp ON rp.role_id = r.id
      JOIN public.permissions AS p ON p.id = rp.permission_id
      WHERE ur.user_id = _user_id
        AND ur.deleted_at IS NULL
        AND r.deleted_at IS NULL
        AND rp.deleted_at IS NULL
        AND p.deleted_at IS NULL
        AND r.code <> 'admin'
        AND p.code = _permission_code
    )
  END;
$$;

REVOKE EXECUTE ON FUNCTION public.is_super_admin(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_org_assigned(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.has_permission(uuid, text, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_super_admin(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_org_assigned(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_permission(uuid, text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO authenticated, service_role;

-- Replace the email-derived bootstrap with employee-only default assignment.
-- Super Admin must be assigned explicitly through an authenticated/SQL seed
-- after an auth user is selected.
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  employee_role_id uuid;
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name')
  )
  ON CONFLICT (id) DO NOTHING;

  SELECT id INTO employee_role_id
  FROM public.roles
  WHERE code = 'employee'
    AND deleted_at IS NULL;

  INSERT INTO public.user_roles (user_id, role, role_id)
  VALUES (NEW.id, 'employee'::public.app_role, employee_role_id)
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

-- The legacy plaintext columns remain readable for compatibility, but direct
-- inserts and changed plaintext writes are rejected. Legacy rows can still be
-- updated only when the plaintext value itself is unchanged. Migration data
-- must be moved to the ciphertext columns, then plaintext values should be
-- cleared or retained only under a separately reviewed data-migration plan.
CREATE OR REPLACE FUNCTION public.reject_plaintext_sensitive_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  pair text;
  plain_name text;
  cipher_name text;
  plain_value jsonb;
  old_plain_value jsonb;
BEGIN
  FOREACH pair IN ARRAY TG_ARGV LOOP
    plain_name := split_part(pair, ':', 1);
    cipher_name := split_part(pair, ':', 2);
    plain_value := to_jsonb(NEW) -> plain_name;
    old_plain_value := CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) -> plain_name ELSE 'null'::jsonb END;

    IF TG_OP = 'INSERT' AND plain_value IS NOT NULL AND plain_value <> 'null'::jsonb THEN
      RAISE EXCEPTION 'Direct plaintext writes to %.% are not allowed', TG_TABLE_SCHEMA, TG_TABLE_NAME
        USING ERRCODE = '23514';
    END IF;

    IF TG_OP = 'UPDATE' AND plain_value IS DISTINCT FROM old_plain_value THEN
      RAISE EXCEPTION 'Direct plaintext writes to %.% are not allowed', TG_TABLE_SCHEMA, TG_TABLE_NAME
        USING ERRCODE = '23514';
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.reject_plaintext_sensitive_write() FROM PUBLIC, anon, authenticated;

-- Drop existing policies before replacing them. Policies are table-specific
-- below; no policy uses another policy or helper with an RLS-dependent table.
DO $policies$
DECLARE
  policy_record record;
BEGIN
  FOR policy_record IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
  LOOP
    EXECUTE format(
      'DROP POLICY IF EXISTS %I ON %I.%I',
      policy_record.policyname,
      policy_record.schemaname,
      policy_record.tablename
    );
  END LOOP;
END;
$policies$;

ALTER TABLE public.user_permission_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_organization_assignments ENABLE ROW LEVEL SECURITY;

CREATE POLICY super_admin_manage_permission_grants ON public.user_permission_grants
FOR ALL TO authenticated
USING (public.is_super_admin(auth.uid()))
WITH CHECK (public.is_super_admin(auth.uid()));
CREATE POLICY users_read_permission_grants ON public.user_permission_grants
FOR SELECT TO authenticated
USING (user_id = auth.uid());

CREATE POLICY super_admin_manage_org_assignments ON public.user_organization_assignments
FOR ALL TO authenticated
USING (public.is_super_admin(auth.uid()))
WITH CHECK (public.is_super_admin(auth.uid()));
CREATE POLICY users_read_org_assignments ON public.user_organization_assignments
FOR SELECT TO authenticated
USING (user_id = auth.uid());

-- RLS for role and profile/catalog tables.
CREATE POLICY super_admin_all_user_roles ON public.user_roles FOR ALL TO authenticated
USING (public.is_super_admin(auth.uid()))
WITH CHECK (public.is_super_admin(auth.uid()));
CREATE POLICY own_user_roles ON public.user_roles FOR SELECT TO authenticated
USING (user_id = auth.uid());

CREATE POLICY super_admin_all_profiles ON public.profiles FOR ALL TO authenticated
USING (public.is_super_admin(auth.uid()))
WITH CHECK (public.is_super_admin(auth.uid()));
CREATE POLICY own_profile ON public.profiles FOR ALL TO authenticated
USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE POLICY super_admin_all_organizations ON public.organizations FOR ALL TO authenticated
USING (public.is_super_admin(auth.uid()))
WITH CHECK (public.is_super_admin(auth.uid()));
CREATE POLICY assigned_org_read ON public.organizations FOR SELECT TO authenticated
USING (public.is_org_assigned(auth.uid(), id));

CREATE POLICY super_admin_all_roles ON public.roles FOR ALL TO authenticated
USING (public.is_super_admin(auth.uid())) WITH CHECK (public.is_super_admin(auth.uid()));
CREATE POLICY roles_read ON public.roles FOR SELECT TO authenticated
USING (deleted_at IS NULL);
CREATE POLICY super_admin_all_permissions ON public.permissions FOR ALL TO authenticated
USING (public.is_super_admin(auth.uid())) WITH CHECK (public.is_super_admin(auth.uid()));
CREATE POLICY permissions_read ON public.permissions FOR SELECT TO authenticated
USING (deleted_at IS NULL);
CREATE POLICY super_admin_all_role_permissions ON public.role_permissions FOR ALL TO authenticated
USING (public.is_super_admin(auth.uid())) WITH CHECK (public.is_super_admin(auth.uid()));
CREATE POLICY role_permissions_read ON public.role_permissions FOR SELECT TO authenticated
USING (deleted_at IS NULL);

-- Employees and family records.
CREATE POLICY super_admin_all_employees ON public.employees FOR ALL TO authenticated
USING (public.is_super_admin(auth.uid()))
WITH CHECK (public.is_super_admin(auth.uid()));
CREATE POLICY employee_read_own_employee ON public.employees FOR SELECT TO authenticated
USING (user_id = auth.uid() AND deleted_at IS NULL);
CREATE POLICY employee_insert_own_employee ON public.employees FOR INSERT TO authenticated
WITH CHECK (
  user_id = auth.uid()
  AND public.has_permission(auth.uid(), 'self_entry', organization_id)
);
CREATE POLICY employee_update_own_employee ON public.employees FOR UPDATE TO authenticated
USING (user_id = auth.uid() AND public.has_permission(auth.uid(), 'self_entry', organization_id))
WITH CHECK (user_id = auth.uid() AND public.has_permission(auth.uid(), 'self_entry', organization_id));
CREATE POLICY admin_read_employees ON public.employees FOR SELECT TO authenticated
USING (
  public.is_admin(auth.uid())
  AND deleted_at IS NULL
  AND organization_id IS NOT NULL
  AND public.has_permission(auth.uid(), 'employees.read', organization_id)
  AND public.is_org_assigned(auth.uid(), organization_id)
);
CREATE POLICY admin_write_employees ON public.employees FOR INSERT TO authenticated
WITH CHECK (
  public.is_admin(auth.uid())
  AND organization_id IS NOT NULL
  AND public.has_permission(auth.uid(), 'employees.write', organization_id)
  AND public.is_org_assigned(auth.uid(), organization_id)
);
CREATE POLICY admin_update_employees ON public.employees FOR UPDATE TO authenticated
USING (
  public.is_admin(auth.uid())
  AND deleted_at IS NULL
  AND organization_id IS NOT NULL
  AND public.has_permission(auth.uid(), 'employees.write', organization_id)
  AND public.is_org_assigned(auth.uid(), organization_id)
)
WITH CHECK (
  public.is_admin(auth.uid())
  AND organization_id IS NOT NULL
  AND public.has_permission(auth.uid(), 'employees.write', organization_id)
  AND public.is_org_assigned(auth.uid(), organization_id)
);
CREATE POLICY admin_delete_employees ON public.employees FOR DELETE TO authenticated
USING (
  public.is_admin(auth.uid())
  AND organization_id IS NOT NULL
  AND public.has_permission(auth.uid(), 'employees.write', organization_id)
  AND public.is_org_assigned(auth.uid(), organization_id)
);

CREATE OR REPLACE FUNCTION public.protect_employee_organization_link()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'UPDATE'
    AND NEW.organization_id IS DISTINCT FROM OLD.organization_id
    AND NOT public.is_super_admin(auth.uid())
  THEN
    IF NOT (
      public.is_admin(auth.uid())
      AND public.has_permission(auth.uid(), 'employees.write', NEW.organization_id)
      AND public.is_org_assigned(auth.uid(), NEW.organization_id)
    ) THEN
      RAISE EXCEPTION 'Organization link can only be changed with an explicit grant'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.protect_employee_organization_link() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER protect_employee_organization_link
BEFORE UPDATE ON public.employees
FOR EACH ROW EXECUTE FUNCTION public.protect_employee_organization_link();

CREATE POLICY super_admin_all_family_members ON public.family_members FOR ALL TO authenticated
USING (public.is_super_admin(auth.uid()))
WITH CHECK (public.is_super_admin(auth.uid()));
CREATE POLICY employee_read_own_family ON public.family_members FOR SELECT TO authenticated
USING (
  deleted_at IS NULL
  AND (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.employees AS e
      WHERE e.id = family_members.employee_id
        AND e.user_id = auth.uid()
        AND e.deleted_at IS NULL
    )
  )
);
CREATE POLICY employee_insert_own_family ON public.family_members FOR INSERT TO authenticated
WITH CHECK (
  user_id = auth.uid()
  AND public.has_permission(auth.uid(), 'self_entry', NULL)
);
CREATE POLICY employee_update_own_family ON public.family_members FOR UPDATE TO authenticated
USING (
  user_id = auth.uid()
  AND public.has_permission(auth.uid(), 'self_entry', NULL)
)
WITH CHECK (
  user_id = auth.uid()
  AND public.has_permission(auth.uid(), 'self_entry', NULL)
);
CREATE POLICY admin_read_family ON public.family_members FOR SELECT TO authenticated
USING (
  public.is_admin(auth.uid())
  AND deleted_at IS NULL
  AND EXISTS (
    SELECT 1 FROM public.employees AS e
    WHERE e.id = family_members.employee_id
      AND e.deleted_at IS NULL
      AND e.organization_id IS NOT NULL
      AND public.has_permission(auth.uid(), 'family_members.read', e.organization_id)
      AND public.is_org_assigned(auth.uid(), e.organization_id)
  )
);
CREATE POLICY admin_write_family ON public.family_members FOR INSERT TO authenticated
WITH CHECK (
  public.is_admin(auth.uid())
  AND
  EXISTS (
    SELECT 1
    FROM public.employees AS e
    WHERE e.id = family_members.employee_id
      AND e.organization_id IS NOT NULL
      AND public.has_permission(auth.uid(), 'family_members.write', e.organization_id)
      AND public.is_org_assigned(auth.uid(), e.organization_id)
  )
);
CREATE POLICY admin_update_family ON public.family_members FOR UPDATE TO authenticated
USING (
  public.is_admin(auth.uid())
  AND
  EXISTS (
    SELECT 1
    FROM public.employees AS e
    WHERE e.id = family_members.employee_id
      AND e.organization_id IS NOT NULL
      AND public.has_permission(auth.uid(), 'family_members.write', e.organization_id)
      AND public.is_org_assigned(auth.uid(), e.organization_id)
  )
) WITH CHECK (
  public.is_admin(auth.uid())
  AND
  EXISTS (
    SELECT 1
    FROM public.employees AS e
    WHERE e.id = family_members.employee_id
      AND e.organization_id IS NOT NULL
      AND public.has_permission(auth.uid(), 'family_members.write', e.organization_id)
      AND public.is_org_assigned(auth.uid(), e.organization_id)
  )
);
CREATE POLICY admin_delete_family ON public.family_members FOR DELETE TO authenticated
USING (
  public.is_admin(auth.uid())
  AND
  EXISTS (
    SELECT 1
    FROM public.employees AS e
    WHERE e.id = family_members.employee_id
      AND e.organization_id IS NOT NULL
      AND public.has_permission(auth.uid(), 'family_members.write', e.organization_id)
      AND public.is_org_assigned(auth.uid(), e.organization_id)
  )
);

-- Health and support tables: owner, super admin, and org-scoped granted admin.
DO $health_policies$
DECLARE
  table_name text;
  owner_column text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'personal_profiles', 'medical_profiles', 'allergies', 'conditions',
    'medications', 'procedures', 'vaccinations', 'medical_devices',
    'insurance_policies', 'emergency_contacts', 'documents',
    'field_visibility'
  ] LOOP
    owner_column := CASE
      WHEN table_name IN ('personal_profiles', 'consents') THEN 'user_id'
      ELSE 'owner_user_id'
    END;

    EXECUTE format(
      'CREATE POLICY super_admin_all_%I ON public.%I FOR ALL TO authenticated USING (public.is_super_admin(auth.uid())) WITH CHECK (public.is_super_admin(auth.uid()))',
      table_name, table_name
    );

    EXECUTE format(
      'CREATE POLICY employee_read_own_%I ON public.%I FOR SELECT TO authenticated
       USING (%I = auth.uid())',
      table_name, table_name, owner_column
    );
    EXECUTE format(
      'CREATE POLICY employee_insert_own_%I ON public.%I FOR INSERT TO authenticated
       WITH CHECK (
         %I = auth.uid()
         AND public.has_permission(auth.uid(), ''self_entry'', NULL)
       )',
      table_name, table_name, owner_column
    );
    EXECUTE format(
      'CREATE POLICY employee_update_own_%I ON public.%I FOR UPDATE TO authenticated
       USING (
         %I = auth.uid()
         AND public.has_permission(auth.uid(), ''self_entry'', NULL)
       )
       WITH CHECK (
         %I = auth.uid()
         AND public.has_permission(auth.uid(), ''self_entry'', NULL)
       )',
      table_name, table_name, owner_column, owner_column
    );

    EXECUTE format(
      'CREATE POLICY admin_read_health_%I ON public.%I FOR SELECT TO authenticated
       USING (
         public.is_admin(auth.uid())
         AND public.has_permission(auth.uid(), ''health_records.read'', (
           SELECT e.organization_id FROM public.employees AS e
           WHERE e.user_id = %I AND e.deleted_at IS NULL
         ))
         AND public.is_org_assigned(auth.uid(), (
           SELECT e.organization_id FROM public.employees AS e
           WHERE e.user_id = %I AND e.deleted_at IS NULL
         ))
       )',
      table_name, table_name, owner_column, owner_column
    );

    EXECUTE format(
      'CREATE POLICY admin_insert_health_%I ON public.%I FOR INSERT TO authenticated
       WITH CHECK (
         public.is_admin(auth.uid())
         AND EXISTS (
           SELECT 1 FROM public.employees AS e
           WHERE e.user_id = %I
             AND e.deleted_at IS NULL
             AND e.organization_id IS NOT NULL
             AND public.has_permission(auth.uid(), ''health_records.write'', e.organization_id)
             AND public.is_org_assigned(auth.uid(), e.organization_id)
         )
       )',
      table_name, table_name, owner_column
    );
    EXECUTE format(
      'CREATE POLICY admin_update_health_%I ON public.%I FOR UPDATE TO authenticated
       USING (
         public.is_admin(auth.uid())
         AND EXISTS (
           SELECT 1 FROM public.employees AS e
           WHERE e.user_id = %I
             AND e.deleted_at IS NULL
             AND e.organization_id IS NOT NULL
             AND public.has_permission(auth.uid(), ''health_records.write'', e.organization_id)
             AND public.is_org_assigned(auth.uid(), e.organization_id)
         )
       )
       WITH CHECK (
         public.is_admin(auth.uid())
         AND EXISTS (
           SELECT 1 FROM public.employees AS e
           WHERE e.user_id = %I
             AND e.deleted_at IS NULL
             AND e.organization_id IS NOT NULL
             AND public.has_permission(auth.uid(), ''health_records.write'', e.organization_id)
             AND public.is_org_assigned(auth.uid(), e.organization_id)
         )
       )',
      table_name, table_name, owner_column, owner_column
    );
    EXECUTE format(
      'CREATE POLICY admin_delete_health_%I ON public.%I FOR DELETE TO authenticated
       USING (
         public.is_admin(auth.uid())
         AND EXISTS (
           SELECT 1 FROM public.employees AS e
           WHERE e.user_id = %I
             AND e.deleted_at IS NULL
             AND e.organization_id IS NOT NULL
             AND public.has_permission(auth.uid(), ''health_records.write'', e.organization_id)
             AND public.is_org_assigned(auth.uid(), e.organization_id)
         )
       )',
      table_name, table_name, owner_column
    );
  END LOOP;
END;
$health_policies$;

-- Consent records are identity-controlled. Admin health permissions do not
-- grant consent changes.
CREATE POLICY super_admin_all_consents ON public.consents FOR ALL TO authenticated
USING (public.is_super_admin(auth.uid()))
WITH CHECK (public.is_super_admin(auth.uid()));
CREATE POLICY employee_read_own_consent ON public.consents FOR SELECT TO authenticated
USING (user_id = auth.uid());
CREATE POLICY employee_insert_own_consent ON public.consents FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid());
CREATE POLICY employee_update_own_consent ON public.consents FOR UPDATE TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

-- ID cards remain employee/family-owned; admins require card permission and
-- organization assignment for their linked employee/family record.
CREATE POLICY super_admin_all_id_cards ON public.id_cards FOR ALL TO authenticated
USING (public.is_super_admin(auth.uid()))
WITH CHECK (public.is_super_admin(auth.uid()));
CREATE POLICY employee_read_own_id_card ON public.id_cards FOR SELECT TO authenticated
USING (
  deleted_at IS NULL
  AND (
    EXISTS (
      SELECT 1 FROM public.employees AS e
      WHERE e.id = id_cards.employee_id
        AND e.user_id = auth.uid()
        AND e.deleted_at IS NULL
    )
    OR EXISTS (
      SELECT 1 FROM public.family_members AS fm
      WHERE fm.id = id_cards.family_member_id
        AND (fm.user_id = auth.uid() OR EXISTS (
          SELECT 1 FROM public.employees AS e
          WHERE e.id = fm.employee_id
            AND e.user_id = auth.uid()
            AND e.deleted_at IS NULL
        ))
        AND fm.deleted_at IS NULL
    )
  )
);
CREATE POLICY admin_read_id_cards ON public.id_cards FOR SELECT TO authenticated
USING (
  public.is_admin(auth.uid())
  AND deleted_at IS NULL
  AND (
    EXISTS (
      SELECT 1 FROM public.employees AS e
      WHERE e.id = id_cards.employee_id
        AND e.deleted_at IS NULL
        AND e.is_active = true
        AND e.organization_id IS NOT NULL
        AND public.has_permission(auth.uid(), 'id_cards.read', e.organization_id)
        AND public.is_org_assigned(auth.uid(), e.organization_id)
    )
    OR EXISTS (
      SELECT 1
      FROM public.family_members AS fm
      JOIN public.employees AS e ON e.id = fm.employee_id
      WHERE fm.id = id_cards.family_member_id
        AND fm.deleted_at IS NULL
        AND e.deleted_at IS NULL
        AND e.is_active = true
        AND e.organization_id IS NOT NULL
        AND public.has_permission(auth.uid(), 'id_cards.read', e.organization_id)
        AND public.is_org_assigned(auth.uid(), e.organization_id)
    )
  )
);
CREATE POLICY admin_write_id_cards ON public.id_cards FOR INSERT TO authenticated
WITH CHECK (
  public.is_admin(auth.uid())
  AND (
    id_cards.employee_id IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.employees AS e
      WHERE e.id = id_cards.employee_id
        AND e.deleted_at IS NULL
        AND e.is_active = true
        AND e.organization_id IS NOT NULL
        AND public.has_permission(auth.uid(), 'id_cards.write', e.organization_id)
        AND public.is_org_assigned(auth.uid(), e.organization_id)
    )
  )
  OR (
    id_cards.family_member_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.family_members AS fm
      JOIN public.employees AS e ON e.id = fm.employee_id
      WHERE fm.id = id_cards.family_member_id
        AND fm.deleted_at IS NULL
        AND e.deleted_at IS NULL
        AND e.is_active = true
        AND e.organization_id IS NOT NULL
        AND public.has_permission(auth.uid(), 'id_cards.write', e.organization_id)
        AND public.is_org_assigned(auth.uid(), e.organization_id)
    )
  )
);
        FROM public.family_members AS fm
        JOIN public.employees AS e ON e.id = fm.employee_id
        WHERE fm.id = id_cards.family_member_id
      )
    END
  )
);
CREATE POLICY admin_update_id_cards ON public.id_cards FOR UPDATE TO authenticated
USING (
  public.is_admin(auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.employees AS e
    WHERE e.id = id_cards.employee_id
      AND e.deleted_at IS NULL
      AND e.is_active = true
      AND e.organization_id IS NOT NULL
      AND public.has_permission(auth.uid(), 'id_cards.write', e.organization_id)
      AND public.is_org_assigned(auth.uid(), e.organization_id)
  )
  OR EXISTS (
    SELECT 1
    FROM public.family_members AS fm
    JOIN public.employees AS e ON e.id = fm.employee_id
    WHERE fm.id = id_cards.family_member_id
      AND fm.deleted_at IS NULL
      AND e.deleted_at IS NULL
      AND e.is_active = true
      AND e.organization_id IS NOT NULL
      AND public.has_permission(auth.uid(), 'id_cards.write', e.organization_id)
      AND public.is_org_assigned(auth.uid(), e.organization_id)
  )
) WITH CHECK (
  public.is_admin(auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.employees AS e
    WHERE e.id = id_cards.employee_id
      AND e.deleted_at IS NULL
      AND e.is_active = true
      AND e.organization_id IS NOT NULL
      AND public.has_permission(auth.uid(), 'id_cards.write', e.organization_id)
      AND public.is_org_assigned(auth.uid(), e.organization_id)
  )
  OR EXISTS (
    SELECT 1
    FROM public.family_members AS fm
    JOIN public.employees AS e ON e.id = fm.employee_id
    WHERE fm.id = id_cards.family_member_id
      AND fm.deleted_at IS NULL
      AND e.deleted_at IS NULL
      AND e.is_active = true
      AND e.organization_id IS NOT NULL
      AND public.has_permission(auth.uid(), 'id_cards.write', e.organization_id)
      AND public.is_org_assigned(auth.uid(), e.organization_id)
  )
);
CREATE POLICY admin_delete_id_cards ON public.id_cards FOR DELETE TO authenticated
USING (
  public.is_admin(auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.employees AS e
    WHERE e.id = id_cards.employee_id
      AND e.deleted_at IS NULL
      AND e.is_active = true
      AND e.organization_id IS NOT NULL
      AND public.has_permission(auth.uid(), 'id_cards.write', e.organization_id)
      AND public.is_org_assigned(auth.uid(), e.organization_id)
  )
  OR EXISTS (
    SELECT 1
    FROM public.family_members AS fm
    JOIN public.employees AS e ON e.id = fm.employee_id
    WHERE fm.id = id_cards.family_member_id
      AND fm.deleted_at IS NULL
      AND e.deleted_at IS NULL
      AND e.is_active = true
      AND e.organization_id IS NOT NULL
      AND public.has_permission(auth.uid(), 'id_cards.write', e.organization_id)
      AND public.is_org_assigned(auth.uid(), e.organization_id)
  )
);

-- QR records are owner-controlled; service_role performs token resolution.
CREATE POLICY super_admin_all_qr_tokens ON public.qr_tokens FOR ALL TO authenticated
USING (public.is_super_admin(auth.uid()))
WITH CHECK (public.is_super_admin(auth.uid()));
CREATE POLICY employee_manage_own_qr ON public.qr_tokens FOR ALL TO authenticated
USING (owner_user_id = auth.uid())
WITH CHECK (
  owner_user_id = auth.uid()
  AND public.has_permission(auth.uid(), 'self_entry', NULL)
);

CREATE POLICY super_admin_all_qr_field_visibility ON public.qr_field_visibility FOR ALL TO authenticated
USING (public.is_super_admin(auth.uid()))
WITH CHECK (public.is_super_admin(auth.uid()));
CREATE POLICY employee_manage_own_qr_visibility ON public.qr_field_visibility FOR ALL TO authenticated
USING (owner_user_id = auth.uid())
WITH CHECK (
  owner_user_id = auth.uid()
  AND public.has_permission(auth.uid(), 'self_entry', NULL)
);

CREATE POLICY super_admin_read_qr_access_logs ON public.qr_access_logs FOR SELECT TO authenticated
USING (public.is_super_admin(auth.uid()));
CREATE POLICY employee_read_own_qr_access_logs ON public.qr_access_logs FOR SELECT TO authenticated
USING (owner_user_id = auth.uid());
REVOKE INSERT, UPDATE, DELETE ON public.qr_access_logs FROM authenticated;

CREATE POLICY super_admin_all_notifications ON public.notifications FOR ALL TO authenticated
USING (public.is_super_admin(auth.uid()))
WITH CHECK (public.is_super_admin(auth.uid()));
CREATE POLICY employee_read_notifications ON public.notifications FOR SELECT TO authenticated
USING (user_id = auth.uid());
CREATE POLICY employee_update_notifications ON public.notifications FOR UPDATE TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

CREATE POLICY super_admin_all_departments ON public.departments FOR ALL TO authenticated
USING (public.is_super_admin(auth.uid()))
WITH CHECK (public.is_super_admin(auth.uid()));
CREATE POLICY read_departments ON public.departments FOR SELECT TO authenticated
USING (deleted_at IS NULL);
CREATE POLICY granted_admin_manage_departments ON public.departments FOR ALL TO authenticated
USING (
  public.is_admin(auth.uid())
  AND public.has_permission(auth.uid(), 'employees.write', NULL)
)
WITH CHECK (
  public.is_admin(auth.uid())
  AND public.has_permission(auth.uid(), 'employees.write', NULL)
);

-- Audit logs are append-only for the application role. Reads are limited to
-- the actor/owner or granted audit permission; the existing trigger is the
-- append mechanism and writes as service_role.
CREATE POLICY super_admin_read_audit_logs ON public.audit_logs FOR SELECT TO authenticated
USING (
  public.is_super_admin(auth.uid())
  OR actor_user_id = auth.uid()
  OR owner_user_id = auth.uid()
  OR (
    public.has_permission(auth.uid(), 'audit_logs.read', NULL)
    AND is_admin_event
  )
);
REVOKE INSERT, UPDATE, DELETE ON public.audit_logs FROM authenticated;

-- Ensure RLS is enabled on every public table and revoke anonymous access.
DO $rls$
DECLARE
  table_name text;
BEGIN
  FOR table_name IN
    SELECT c.relname
    FROM pg_class AS c
    JOIN pg_namespace AS n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind = 'r'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon', table_name);
  END LOOP;
END;
$rls$;

-- Narrow direct-write guard for sensitive plaintext columns. Each pair is
-- plaintext_column:ciphertext_column. The trigger rejects INSERT plaintext
-- values and rejects UPDATE changes to plaintext values, while legacy rows
-- remain readable and unchanged fields can still be updated.
DO $guards$
DECLARE
  guard_def record;
BEGIN
  FOR guard_def IN
    SELECT *
    FROM (VALUES
      ('employees', ARRAY['full_name:full_name_ciphertext','email:email_ciphertext','phone:phone_ciphertext','joining_date:joining_date','department:department','designation:designation','location:location','manager:manager']),
      ('family_members', ARRAY['full_name:full_name_ciphertext','phone:phone_ciphertext','date_of_birth:date_of_birth_ciphertext','medical_details:medical_details_ciphertext']),
      ('personal_profiles', ARRAY['date_of_birth:date_of_birth_ciphertext','current_address:current_address_ciphertext','permanent_address:permanent_address_ciphertext','phone:phone_ciphertext','alternate_phone:alternate_phone_ciphertext','personal_email:personal_email_ciphertext']),
      ('medical_profiles', ARRAY['blood_group:medical_details_ciphertext','rh_factor:medical_details_ciphertext','organ_donor_status:medical_details_ciphertext','disabilities:medical_details_ciphertext','vision_hearing_aids:medical_details_ciphertext','pregnancy_status:medical_details_ciphertext','gynecological_notes:medical_details_ciphertext','smoking_status:medical_details_ciphertext','alcohol_use:medical_details_ciphertext','family_medical_history:medical_details_ciphertext','family_doctor_name:medical_details_ciphertext','family_doctor_phone:family_doctor_phone_ciphertext','dnr_instructions:medical_details_ciphertext','preferred_hospital:medical_details_ciphertext']),
      ('allergies', ARRAY['allergen:sensitive_details_ciphertext','reaction:sensitive_details_ciphertext']),
      ('conditions', ARRAY['condition_name:sensitive_details_ciphertext','notes:sensitive_details_ciphertext']),
      ('medications', ARRAY['name:sensitive_details_ciphertext','dose:sensitive_details_ciphertext','prescribing_doctor:sensitive_details_ciphertext']),
      ('procedures', ARRAY['procedure_type:sensitive_details_ciphertext','name:sensitive_details_ciphertext','notes:sensitive_details_ciphertext']),
      ('vaccinations', ARRAY['vaccine:sensitive_details_ciphertext','dose_number:sensitive_details_ciphertext','notes:sensitive_details_ciphertext']),
      ('medical_devices', ARRAY['device_name:sensitive_details_ciphertext','notes:sensitive_details_ciphertext']),
      ('insurance_policies', ARRAY['provider:sensitive_details_ciphertext','policy_number:sensitive_details_ciphertext','tpa:sensitive_details_ciphertext','coverage:sensitive_details_ciphertext']),
      ('emergency_contacts', ARRAY['name:name_ciphertext','relation:relation_ciphertext','phone:phone_ciphertext']),
      ('documents', ARRAY['file_name:file_name_ciphertext','metadata:metadata_ciphertext']),
      ('qr_access_logs', ARRAY['hospital_name:hospital_name','reason:reason'])
    ) AS t(table_name, pairs)
  LOOP
    EXECUTE format(
      'DROP TRIGGER IF EXISTS reject_plaintext_sensitive_write ON public.%I',
      guard_def.table_name
    );
    EXECUTE format(
      'CREATE TRIGGER reject_plaintext_sensitive_write
       BEFORE INSERT OR UPDATE ON public.%I
       FOR EACH ROW EXECUTE FUNCTION public.reject_plaintext_sensitive_write(%s)',
      guard_def.table_name,
      (
        SELECT string_agg(quote_literal(pair), ',')
        FROM unnest(guard_def.pairs) AS pair
      )
    );
  END LOOP;
END;
$guards$;

-- Required directory fields can be set to NULL for ciphertext-only writes.
-- The plaintext guard above rejects direct inserts of any plaintext value.
ALTER TABLE public.employees
  ALTER COLUMN full_name DROP NOT NULL,
  ALTER COLUMN email DROP NOT NULL;
ALTER TABLE public.family_members
  ALTER COLUMN full_name DROP NOT NULL;
ALTER TABLE public.emergency_contacts
  ALTER COLUMN phone DROP NOT NULL;
ALTER TABLE public.emergency_contacts
  ALTER COLUMN name DROP NOT NULL;
ALTER TABLE public.family_members
  ALTER COLUMN relation DROP NOT NULL;
ALTER TABLE public.allergies
  ALTER COLUMN allergen DROP NOT NULL;
ALTER TABLE public.conditions
  ALTER COLUMN condition_name DROP NOT NULL;
ALTER TABLE public.medications
  ALTER COLUMN name DROP NOT NULL;
ALTER TABLE public.procedures
  ALTER COLUMN name DROP NOT NULL,
  ALTER COLUMN procedure_type DROP NOT NULL;
ALTER TABLE public.vaccinations
  ALTER COLUMN vaccine DROP NOT NULL;
ALTER TABLE public.medical_devices
  ALTER COLUMN device_name DROP NOT NULL;
ALTER TABLE public.documents
  ALTER COLUMN file_name DROP NOT NULL;

-- Explicit grant surface for authenticated application clients.
GRANT SELECT ON public.user_permission_grants, public.user_organization_assignments TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.user_permission_grants, public.user_organization_assignments TO authenticated;
GRANT ALL ON public.user_permission_grants, public.user_organization_assignments TO service_role;

COMMENT ON TABLE public.user_permission_grants IS
  'Per-user permission allow/deny overrides. organization_id is the scope; NULL is global.';
COMMENT ON TABLE public.user_organization_assignments IS
  'Per-user organization assignment for organization-scoped admin access.';
