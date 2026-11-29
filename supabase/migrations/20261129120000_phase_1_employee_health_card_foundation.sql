-- Additive Phase 1 foundation. This migration expects the existing public
-- schema from drizzle/migrations/0000_officehealth_data_foundation.sql and
-- drizzle/migrations/0001_link_employee_accounts.sql to already be installed.
-- It never recreates or removes existing tables or columns.

DO $baseline$
BEGIN
  IF to_regclass('public.profiles') IS NULL
    OR to_regclass('public.user_roles') IS NULL
    OR to_regclass('public.employees') IS NULL
    OR to_regclass('public.family_members') IS NULL
    OR to_regclass('public.personal_profiles') IS NULL
    OR to_regclass('public.medical_profiles') IS NULL
    OR to_regclass('public.allergies') IS NULL
    OR to_regclass('public.conditions') IS NULL
    OR to_regclass('public.medications') IS NULL
    OR to_regclass('public.procedures') IS NULL
    OR to_regclass('public.vaccinations') IS NULL
    OR to_regclass('public.medical_devices') IS NULL
    OR to_regclass('public.insurance_policies') IS NULL
    OR to_regclass('public.emergency_contacts') IS NULL
    OR to_regclass('public.documents') IS NULL
    OR to_regclass('public.audit_logs') IS NULL
  THEN
    RAISE EXCEPTION
      'Phase 1 requires the existing Drizzle database foundation to be installed first';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_type AS t
    JOIN pg_namespace AS n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public'
      AND t.typname = 'app_role'
  ) THEN
    RAISE EXCEPTION
      'Phase 1 requires public.app_role from the existing Drizzle database foundation';
  END IF;

  IF to_regprocedure('public.set_updated_at()') IS NULL
    OR to_regprocedure('public.capture_audit_log()') IS NULL
    OR to_regprocedure('public.has_role(uuid, public.app_role)') IS NULL
  THEN
    RAISE EXCEPTION
      'Phase 1 requires the existing timestamp, audit, and role helper functions';
  END IF;
END;
$baseline$;

CREATE TABLE public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'inactive')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE public.roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code ~ '^[a-z][a-z0-9_]*$'),
  display_name text NOT NULL,
  description text,
  is_system_role boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE public.permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code ~ '^[a-z][a-z0-9_.]*$'),
  display_name text NOT NULL,
  description text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE public.role_permissions (
  role_id uuid NOT NULL REFERENCES public.roles(id) ON DELETE RESTRICT,
  permission_id uuid NOT NULL REFERENCES public.permissions(id) ON DELETE RESTRICT,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  PRIMARY KEY (role_id, permission_id)
);

INSERT INTO public.roles (code, display_name, description, is_system_role)
VALUES
  ('super_admin', 'Super Admin', 'Full system administration', true),
  ('admin', 'Admin', 'Organization administration', true),
  ('employee', 'Employee', 'Employee self-service access', true),
  ('hospital_viewer', 'Hospital Viewer', 'Read-only emergency health card access', true);

INSERT INTO public.permissions (code, display_name, description)
VALUES
  ('organizations.manage', 'Manage organizations', 'Create and manage organizations'),
  ('roles.manage', 'Manage roles', 'Manage role assignments and permission grants'),
  ('employees.read', 'Read employees', 'Read employee directory records'),
  ('employees.write', 'Manage employees', 'Create and update employee records'),
  ('family_members.read', 'Read family members', 'Read employee family records'),
  ('family_members.write', 'Manage family members', 'Create and update family records'),
  ('health_records.read', 'Read health records', 'Read health card medical information'),
  ('health_records.write', 'Manage health records', 'Create and update health information'),
  ('id_cards.read', 'Read ID cards', 'Read issued health card metadata'),
  ('id_cards.write', 'Manage ID cards', 'Issue and update health cards'),
  ('audit_logs.read', 'Read audit logs', 'Read audit history');

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles AS r
CROSS JOIN public.permissions AS p
WHERE r.code = 'super_admin';

-- Admin role_permissions are intentionally not seeded. Admin access is
-- organization-scoped and requires an explicit per-user allow grant.

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles AS r
JOIN public.permissions AS p
  ON p.code IN ('employees.read', 'family_members.read', 'health_records.read', 'id_cards.read')
WHERE r.code = 'hospital_viewer';

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles AS r
JOIN public.permissions AS p
  ON p.code IN ('health_records.read', 'id_cards.read')
WHERE r.code = 'employee';

ALTER TABLE public.user_roles
  ADD COLUMN role_id uuid REFERENCES public.roles(id) ON DELETE RESTRICT,
  ADD COLUMN created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN deleted_at timestamptz;

UPDATE public.user_roles AS ur
SET role_id = r.id
FROM public.roles AS r
WHERE r.code = ur.role::text;

DO $role_backfill$
BEGIN
  IF EXISTS (SELECT 1 FROM public.user_roles WHERE role_id IS NULL) THEN
    RAISE EXCEPTION
      'Phase 1 could not map every existing user_roles.role value to public.roles';
  END IF;
END;
$role_backfill$;

ALTER TABLE public.user_roles
  ALTER COLUMN role_id SET NOT NULL,
  ADD CONSTRAINT user_roles_role_id_unique UNIQUE (user_id, role_id);

CREATE INDEX user_roles_role_id_idx ON public.user_roles (role_id);

CREATE OR REPLACE FUNCTION public.sync_user_role_catalog()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  role_code text;
BEGIN
  IF (
      TG_OP = 'UPDATE'
      AND NEW.role_id IS DISTINCT FROM OLD.role_id
      AND NEW.role IS NOT DISTINCT FROM OLD.role
    )
    OR (TG_OP = 'INSERT' AND NEW.role_id IS NOT NULL)
  THEN
    SELECT r.code INTO role_code
    FROM public.roles AS r
    WHERE r.id = NEW.role_id;

    IF role_code IS NULL THEN
      RAISE EXCEPTION 'The selected role_id does not exist in public.roles';
    END IF;

    NEW.role := role_code::public.app_role;
  ELSE
    SELECT r.id INTO NEW.role_id
    FROM public.roles AS r
    WHERE r.code = NEW.role::text;

    IF NEW.role_id IS NULL THEN
      RAISE EXCEPTION 'No public.roles entry exists for role code %', NEW.role;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER user_roles_sync_role_catalog
BEFORE INSERT OR UPDATE OF role, role_id ON public.user_roles
FOR EACH ROW EXECUTE FUNCTION public.sync_user_role_catalog();

ALTER TABLE public.employees
  ADD COLUMN organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  ADD COLUMN full_name_ciphertext bytea,
  ADD COLUMN email_ciphertext bytea,
  ADD COLUMN email_blind_index bytea,
  ADD COLUMN phone_ciphertext bytea,
  ADD COLUMN phone_blind_index bytea,
  ADD COLUMN government_id_ciphertext bytea,
  ADD COLUMN government_id_blind_index bytea,
  ADD COLUMN address_ciphertext bytea,
  ADD COLUMN date_of_birth_ciphertext bytea,
  ADD COLUMN medical_details_ciphertext bytea,
  ADD COLUMN created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.employees
  ADD CONSTRAINT employees_email_blind_index_length_check
    CHECK (email_blind_index IS NULL OR octet_length(email_blind_index) = 32),
  ADD CONSTRAINT employees_phone_blind_index_length_check
    CHECK (phone_blind_index IS NULL OR octet_length(phone_blind_index) = 32),
  ADD CONSTRAINT employees_government_id_blind_index_length_check
    CHECK (government_id_blind_index IS NULL OR octet_length(government_id_blind_index) = 32),
  ADD CONSTRAINT employees_id_user_id_unique UNIQUE (id, user_id);

CREATE INDEX employees_organization_id_idx
  ON public.employees (organization_id)
  WHERE organization_id IS NOT NULL AND deleted_at IS NULL;
CREATE UNIQUE INDEX employees_email_blind_index_unique
  ON public.employees (email_blind_index)
  WHERE email_blind_index IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX employees_phone_blind_index_idx
  ON public.employees (phone_blind_index)
  WHERE phone_blind_index IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX employees_government_id_blind_index_idx
  ON public.employees (government_id_blind_index)
  WHERE government_id_blind_index IS NOT NULL AND deleted_at IS NULL;

ALTER TABLE public.family_members
  ADD COLUMN employee_id uuid,
  ADD COLUMN full_name_ciphertext bytea,
  ADD COLUMN phone_ciphertext bytea,
  ADD COLUMN phone_blind_index bytea,
  ADD COLUMN date_of_birth_ciphertext bytea,
  ADD COLUMN medical_details_ciphertext bytea,
  ADD COLUMN created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD CONSTRAINT family_members_employee_owner_fkey
    FOREIGN KEY (employee_id, user_id)
    REFERENCES public.employees (id, user_id)
    ON DELETE RESTRICT,
  ADD CONSTRAINT family_members_phone_blind_index_length_check
    CHECK (phone_blind_index IS NULL OR octet_length(phone_blind_index) = 32);

CREATE INDEX family_members_employee_id_idx
  ON public.family_members (employee_id)
  WHERE employee_id IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX family_members_phone_blind_index_idx
  ON public.family_members (phone_blind_index)
  WHERE phone_blind_index IS NOT NULL AND deleted_at IS NULL;

ALTER TABLE public.profiles
  ADD COLUMN created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.personal_profiles
  ADD COLUMN date_of_birth_ciphertext bytea,
  ADD COLUMN current_address_ciphertext bytea,
  ADD COLUMN permanent_address_ciphertext bytea,
  ADD COLUMN phone_ciphertext bytea,
  ADD COLUMN phone_blind_index bytea,
  ADD COLUMN alternate_phone_ciphertext bytea,
  ADD COLUMN alternate_phone_blind_index bytea,
  ADD COLUMN personal_email_ciphertext bytea,
  ADD COLUMN personal_email_blind_index bytea,
  ADD COLUMN government_id_blind_index bytea,
  ADD COLUMN created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD CONSTRAINT personal_profiles_phone_blind_index_length_check
    CHECK (phone_blind_index IS NULL OR octet_length(phone_blind_index) = 32),
  ADD CONSTRAINT personal_profiles_alternate_phone_blind_index_length_check
    CHECK (alternate_phone_blind_index IS NULL OR octet_length(alternate_phone_blind_index) = 32),
  ADD CONSTRAINT personal_profiles_email_blind_index_length_check
    CHECK (personal_email_blind_index IS NULL OR octet_length(personal_email_blind_index) = 32),
  ADD CONSTRAINT personal_profiles_government_id_blind_index_length_check
    CHECK (government_id_blind_index IS NULL OR octet_length(government_id_blind_index) = 32);

CREATE INDEX personal_profiles_phone_blind_index_idx
  ON public.personal_profiles (phone_blind_index)
  WHERE phone_blind_index IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX personal_profiles_alternate_phone_blind_index_idx
  ON public.personal_profiles (alternate_phone_blind_index)
  WHERE alternate_phone_blind_index IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX personal_profiles_email_blind_index_idx
  ON public.personal_profiles (personal_email_blind_index)
  WHERE personal_email_blind_index IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX personal_profiles_government_id_blind_index_idx
  ON public.personal_profiles (government_id_blind_index)
  WHERE government_id_blind_index IS NOT NULL AND deleted_at IS NULL;

ALTER TABLE public.medical_profiles
  ADD COLUMN medical_details_ciphertext bytea,
  ADD COLUMN family_doctor_phone_ciphertext bytea,
  ADD COLUMN family_doctor_phone_blind_index bytea,
  ADD COLUMN created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD CONSTRAINT medical_profiles_doctor_phone_blind_index_length_check
    CHECK (
      family_doctor_phone_blind_index IS NULL
      OR octet_length(family_doctor_phone_blind_index) = 32
    );

CREATE INDEX medical_profiles_doctor_phone_blind_index_idx
  ON public.medical_profiles (family_doctor_phone_blind_index)
  WHERE family_doctor_phone_blind_index IS NOT NULL AND deleted_at IS NULL;

ALTER TABLE public.allergies
  ADD COLUMN sensitive_details_ciphertext bytea,
  ADD COLUMN created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.conditions
  ADD COLUMN sensitive_details_ciphertext bytea,
  ADD COLUMN created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.medications
  ADD COLUMN sensitive_details_ciphertext bytea,
  ADD COLUMN created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.procedures
  ADD COLUMN sensitive_details_ciphertext bytea,
  ADD COLUMN created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.vaccinations
  ADD COLUMN sensitive_details_ciphertext bytea,
  ADD COLUMN created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.medical_devices
  ADD COLUMN sensitive_details_ciphertext bytea,
  ADD COLUMN created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.insurance_policies
  ADD COLUMN sensitive_details_ciphertext bytea,
  ADD COLUMN created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.emergency_contacts
  ADD COLUMN name_ciphertext bytea,
  ADD COLUMN relation_ciphertext bytea,
  ADD COLUMN phone_ciphertext bytea,
  ADD COLUMN phone_blind_index bytea,
  ADD COLUMN created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD CONSTRAINT emergency_contacts_phone_blind_index_length_check
    CHECK (phone_blind_index IS NULL OR octet_length(phone_blind_index) = 32);

CREATE INDEX emergency_contacts_phone_blind_index_idx
  ON public.emergency_contacts (phone_blind_index)
  WHERE phone_blind_index IS NOT NULL AND deleted_at IS NULL;

ALTER TABLE public.documents
  ADD COLUMN file_name_ciphertext bytea,
  ADD COLUMN metadata_ciphertext bytea,
  ADD COLUMN created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE TABLE public.id_cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid REFERENCES public.employees(id) ON DELETE RESTRICT,
  family_member_id uuid REFERENCES public.family_members(id) ON DELETE RESTRICT,
  qr_token_digest bytea NOT NULL UNIQUE
    CHECK (octet_length(qr_token_digest) = 32),
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'suspended', 'revoked', 'expired')),
  issued_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT id_cards_one_owner_check
    CHECK ((employee_id IS NOT NULL) <> (family_member_id IS NOT NULL)),
  CONSTRAINT id_cards_expiry_after_issue_check
    CHECK (expires_at IS NULL OR expires_at > issued_at)
);

CREATE UNIQUE INDEX id_cards_employee_active_unique
  ON public.id_cards (employee_id)
  WHERE employee_id IS NOT NULL AND deleted_at IS NULL;
CREATE UNIQUE INDEX id_cards_family_member_active_unique
  ON public.id_cards (family_member_id)
  WHERE family_member_id IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX id_cards_status_expiry_idx
  ON public.id_cards (status, expires_at)
  WHERE deleted_at IS NULL;

COMMENT ON COLUMN public.employees.email_blind_index IS
  '32-byte HMAC-SHA-256 of application-normalized email; HMAC keys belong outside the database.';
COMMENT ON COLUMN public.employees.phone_blind_index IS
  '32-byte HMAC-SHA-256 of application-normalized phone; HMAC keys belong outside the database.';
COMMENT ON COLUMN public.id_cards.qr_token_digest IS
  '32-byte digest of the random QR token; store no raw bearer token in the database.';
COMMENT ON TABLE public.employees IS
  'Phase 1 adds ciphertext and blind-index columns; legacy plaintext columns remain for compatibility and are not backfilled.';
COMMENT ON TABLE public.personal_profiles IS
  'Phase 1 adds ciphertext and blind-index columns; legacy plaintext columns remain for compatibility and are not backfilled.';
COMMENT ON TABLE public.family_members IS
  'Phase 1 adds ciphertext and blind-index columns; legacy plaintext columns remain for compatibility and are not backfilled.';
COMMENT ON TABLE public.medical_profiles IS
  'Phase 1 adds ciphertext columns; legacy plaintext columns remain for compatibility and are not backfilled.';
COMMENT ON TABLE public.allergies IS
  'Phase 1 adds ciphertext storage; legacy plaintext fields remain for compatibility and are not backfilled.';
COMMENT ON TABLE public.conditions IS
  'Phase 1 adds ciphertext storage; legacy plaintext fields remain for compatibility and are not backfilled.';
COMMENT ON TABLE public.medications IS
  'Phase 1 adds ciphertext storage; legacy plaintext fields remain for compatibility and are not backfilled.';
COMMENT ON TABLE public.procedures IS
  'Phase 1 adds ciphertext storage; legacy plaintext fields remain for compatibility and are not backfilled.';
COMMENT ON TABLE public.vaccinations IS
  'Phase 1 adds ciphertext storage; legacy plaintext fields remain for compatibility and are not backfilled.';
COMMENT ON TABLE public.medical_devices IS
  'Phase 1 adds ciphertext storage; legacy plaintext fields remain for compatibility and are not backfilled.';
COMMENT ON TABLE public.insurance_policies IS
  'Phase 1 adds ciphertext storage; legacy plaintext fields remain for compatibility and are not backfilled.';
COMMENT ON TABLE public.emergency_contacts IS
  'Phase 1 adds ciphertext and blind-index columns; legacy plaintext fields remain for compatibility and are not backfilled.';
COMMENT ON TABLE public.documents IS
  'Phase 1 adds ciphertext storage; legacy plaintext fields remain for compatibility and are not backfilled.';
COMMENT ON TABLE public.id_cards IS
  'At most one current (non-soft-deleted) card per employee or family member.';
COMMENT ON TABLE public.audit_logs IS
  'Append-only audit history; intentionally has no updated_by or soft-delete column.';

CREATE OR REPLACE FUNCTION public.set_audit_actors()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_by := COALESCE(auth.uid(), NEW.created_by);
    NEW.updated_by := COALESCE(auth.uid(), NEW.updated_by);
  ELSE
    NEW.created_by := OLD.created_by;
    NEW.updated_by := COALESCE(auth.uid(), NEW.updated_by);
  END IF;

  RETURN NEW;
END;
$$;

DO $actor_triggers$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'profiles', 'user_roles', 'employees', 'family_members',
    'personal_profiles', 'medical_profiles', 'allergies', 'conditions',
    'medications', 'procedures', 'vaccinations', 'medical_devices',
    'insurance_policies', 'emergency_contacts', 'documents',
    'organizations', 'roles', 'permissions', 'role_permissions', 'id_cards'
  ] LOOP
    EXECUTE format(
      'CREATE TRIGGER set_audit_actors BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_audit_actors()',
      table_name
    );
  END LOOP;
END;
$actor_triggers$;

CREATE TRIGGER organizations_set_updated_at
BEFORE UPDATE ON public.organizations
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER roles_set_updated_at
BEFORE UPDATE ON public.roles
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER permissions_set_updated_at
BEFORE UPDATE ON public.permissions
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER role_permissions_set_updated_at
BEFORE UPDATE ON public.role_permissions
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER id_cards_set_updated_at
BEFORE UPDATE ON public.id_cards
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER user_roles_set_updated_at
BEFORE UPDATE ON public.user_roles
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DO $audit_triggers$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'user_roles', 'organizations', 'roles', 'permissions',
    'role_permissions', 'id_cards'
  ] LOOP
    EXECUTE format(
      'CREATE TRIGGER capture_audit AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.capture_audit_log()',
      table_name
    );
  END LOOP;
END;
$audit_triggers$;

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.id_cards ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.organizations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.roles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.permissions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.role_permissions TO authenticated;
GRANT SELECT ON public.id_cards TO authenticated;
GRANT ALL ON public.organizations, public.roles, public.permissions,
  public.role_permissions, public.id_cards TO service_role;

CREATE POLICY organizations_read ON public.organizations
FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'super_admin'::public.app_role)
  OR EXISTS (
    SELECT 1
    FROM public.employees AS e
    WHERE e.organization_id = organizations.id
      AND e.user_id = auth.uid()
      AND e.deleted_at IS NULL
  )
);
CREATE POLICY organizations_insert ON public.organizations
FOR INSERT TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'super_admin'::public.app_role));
CREATE POLICY organizations_update ON public.organizations
FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'super_admin'::public.app_role))
WITH CHECK (public.has_role(auth.uid(), 'super_admin'::public.app_role));
CREATE POLICY organizations_delete ON public.organizations
FOR DELETE TO authenticated
USING (public.has_role(auth.uid(), 'super_admin'::public.app_role));

CREATE POLICY roles_read ON public.roles
FOR SELECT TO authenticated
USING (deleted_at IS NULL);
CREATE POLICY roles_manage ON public.roles
FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'super_admin'::public.app_role))
WITH CHECK (public.has_role(auth.uid(), 'super_admin'::public.app_role));

CREATE POLICY permissions_read ON public.permissions
FOR SELECT TO authenticated
USING (deleted_at IS NULL);
CREATE POLICY permissions_manage ON public.permissions
FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'super_admin'::public.app_role))
WITH CHECK (public.has_role(auth.uid(), 'super_admin'::public.app_role));

CREATE POLICY role_permissions_read ON public.role_permissions
FOR SELECT TO authenticated
USING (deleted_at IS NULL);
CREATE POLICY role_permissions_manage ON public.role_permissions
FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'super_admin'::public.app_role))
WITH CHECK (public.has_role(auth.uid(), 'super_admin'::public.app_role));

CREATE POLICY id_cards_read_own ON public.id_cards
FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'super_admin'::public.app_role)
  OR EXISTS (
    SELECT 1 FROM public.employees AS e
    WHERE e.id = id_cards.employee_id
      AND e.user_id = auth.uid()
      AND e.deleted_at IS NULL
  )
  OR EXISTS (
    SELECT 1 FROM public.family_members AS fm
    WHERE fm.id = id_cards.family_member_id
      AND fm.user_id = auth.uid()
      AND fm.deleted_at IS NULL
  )
);

-- Preserve the existing auth-user profile and employee-link behavior, but no
-- longer grant super_admin based on an email address.
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name')
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'employee'::public.app_role)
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
