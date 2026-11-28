CREATE TYPE public.app_role AS ENUM ('super_admin', 'admin', 'employee', 'hospital_viewer');
CREATE TYPE public.family_relation AS ENUM ('spouse', 'child', 'father', 'mother', 'sibling', 'other');
CREATE TYPE public.allergy_kind AS ENUM ('drug', 'food', 'environmental', 'other');
CREATE TYPE public.qr_link_mode AS ENUM ('emergency', 'hospital_visit');
CREATE TYPE public.visibility_preset AS ENUM ('emergency_only', 'standard_hospital_visit', 'full_disclosure', 'custom');

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL DEFAULT 'employee',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  );
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own roles and super admins read all" ON public.user_roles
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT public.has_role((SELECT auth.uid()), 'super_admin'::public.app_role)));
CREATE POLICY "Super admins manage roles" ON public.user_roles
  FOR ALL TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'super_admin'::public.app_role)))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'super_admin'::public.app_role)));
CREATE INDEX user_roles_user_id_idx ON public.user_roles (user_id);

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text,
  avatar_url text,
  preferred_language text NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'hi', 'gu')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own profile" ON public.profiles
  FOR ALL TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

CREATE TABLE public.departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.departments TO authenticated;
GRANT ALL ON public.departments TO service_role;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users can read departments" ON public.departments
  FOR SELECT TO authenticated USING (deleted_at IS NULL);
CREATE POLICY "Admins manage departments" ON public.departments
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)) OR (SELECT public.has_role((SELECT auth.uid()), 'super_admin'::public.app_role)));
CREATE POLICY "Admins update departments" ON public.departments
  FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)) OR (SELECT public.has_role((SELECT auth.uid()), 'super_admin'::public.app_role)))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)) OR (SELECT public.has_role((SELECT auth.uid()), 'super_admin'::public.app_role)));
CREATE POLICY "Admins delete departments" ON public.departments
  FOR DELETE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)) OR (SELECT public.has_role((SELECT auth.uid()), 'super_admin'::public.app_role)));

CREATE TABLE public.employees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  employee_id text NOT NULL UNIQUE,
  full_name text NOT NULL,
  email text NOT NULL UNIQUE,
  phone text,
  department text,
  designation text,
  joining_date date,
  location text,
  manager text,
  is_active boolean NOT NULL DEFAULT true,
  invited_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.employees TO authenticated;
GRANT ALL ON public.employees TO service_role;
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Employees see own directory row and admins see directory" ON public.employees
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)) OR (SELECT public.has_role((SELECT auth.uid()), 'super_admin'::public.app_role)));
CREATE POLICY "Admins add directory rows" ON public.employees
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)) OR (SELECT public.has_role((SELECT auth.uid()), 'super_admin'::public.app_role)));
CREATE POLICY "Admins update directory rows" ON public.employees
  FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)) OR (SELECT public.has_role((SELECT auth.uid()), 'super_admin'::public.app_role)))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)) OR (SELECT public.has_role((SELECT auth.uid()), 'super_admin'::public.app_role)));
CREATE POLICY "Admins delete directory rows" ON public.employees
  FOR DELETE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)) OR (SELECT public.has_role((SELECT auth.uid()), 'super_admin'::public.app_role)));
CREATE INDEX employees_user_id_idx ON public.employees (user_id);
CREATE INDEX employees_department_idx ON public.employees (department);
CREATE INDEX employees_active_idx ON public.employees (is_active) WHERE deleted_at IS NULL;

CREATE TABLE public.consents (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  health_data_consent boolean NOT NULL DEFAULT false,
  consent_version text NOT NULL DEFAULT '2026-01',
  accepted_at timestamptz,
  withdrawn_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.consents TO authenticated;
GRANT ALL ON public.consents TO service_role;
CREATE OR REPLACE FUNCTION public.has_health_consent(_user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.consents
    WHERE user_id = _user_id AND health_data_consent = true AND withdrawn_at IS NULL
  );
$$;
REVOKE EXECUTE ON FUNCTION public.has_health_consent(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_health_consent(uuid) TO authenticated, service_role;
ALTER TABLE public.consents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read their consent" ON public.consents
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY "Users record their own consent" ON public.consents
  FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY "Users update or withdraw their own consent" ON public.consents
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));
CREATE INDEX consents_active_user_idx ON public.consents (user_id) WHERE health_data_consent = true AND withdrawn_at IS NULL;

CREATE TABLE public.personal_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  date_of_birth date,
  gender text,
  marital_status text,
  nationality text,
  height_cm numeric(5,2),
  weight_kg numeric(5,2),
  government_id_ciphertext text,
  government_id_last4 text,
  current_address text,
  permanent_address text,
  phone text,
  alternate_phone text,
  personal_email text,
  photo_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.personal_profiles TO authenticated;
GRANT ALL ON public.personal_profiles TO service_role;
ALTER TABLE public.personal_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners access their consented personal details" ON public.personal_profiles
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()) AND (SELECT public.has_health_consent((SELECT auth.uid()))))
  WITH CHECK (user_id = (SELECT auth.uid()) AND (SELECT public.has_health_consent((SELECT auth.uid()))));
CREATE INDEX personal_profiles_user_id_idx ON public.personal_profiles (user_id);

CREATE TABLE public.family_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  relation public.family_relation NOT NULL,
  date_of_birth date,
  gender text,
  blood_group text,
  phone text,
  is_dependent boolean NOT NULL DEFAULT false,
  photo_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  UNIQUE (id, user_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.family_members TO authenticated;
GRANT ALL ON public.family_members TO service_role;
ALTER TABLE public.family_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners access family members after consent" ON public.family_members
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()) AND (SELECT public.has_health_consent((SELECT auth.uid()))))
  WITH CHECK (user_id = (SELECT auth.uid()) AND (SELECT public.has_health_consent((SELECT auth.uid()))));
CREATE INDEX family_members_user_created_idx ON public.family_members (user_id, created_at DESC);

CREATE TABLE public.medical_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  family_member_id uuid,
  blood_group text,
  rh_factor text,
  organ_donor_status text,
  disabilities text,
  vision_hearing_aids text,
  pregnancy_status text,
  gynecological_notes text,
  mental_health_notes_ciphertext text,
  smoking_status text,
  alcohol_use text,
  family_medical_history text,
  family_doctor_name text,
  family_doctor_phone text,
  family_doctor_hospital text,
  dnr_instructions text,
  preferred_hospital text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  UNIQUE (id, owner_user_id),
  FOREIGN KEY (family_member_id, owner_user_id) REFERENCES public.family_members(id, user_id) ON DELETE CASCADE
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.medical_profiles TO authenticated;
GRANT ALL ON public.medical_profiles TO service_role;
ALTER TABLE public.medical_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners access consented medical profiles" ON public.medical_profiles
  FOR ALL TO authenticated
  USING (owner_user_id = (SELECT auth.uid()) AND (SELECT public.has_health_consent((SELECT auth.uid()))))
  WITH CHECK (owner_user_id = (SELECT auth.uid()) AND (SELECT public.has_health_consent((SELECT auth.uid()))));
CREATE UNIQUE INDEX medical_profiles_one_self_per_owner_idx ON public.medical_profiles (owner_user_id) WHERE family_member_id IS NULL;
CREATE UNIQUE INDEX medical_profiles_one_per_family_idx ON public.medical_profiles (family_member_id) WHERE family_member_id IS NOT NULL;
CREATE INDEX medical_profiles_owner_idx ON public.medical_profiles (owner_user_id);

CREATE TABLE public.allergies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  medical_profile_id uuid NOT NULL,
  kind public.allergy_kind NOT NULL,
  allergen text NOT NULL,
  severity text,
  reaction text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  FOREIGN KEY (medical_profile_id, owner_user_id) REFERENCES public.medical_profiles(id, owner_user_id) ON DELETE CASCADE
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.allergies TO authenticated;
GRANT ALL ON public.allergies TO service_role;
ALTER TABLE public.allergies ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners access consented allergies" ON public.allergies
  FOR ALL TO authenticated
  USING (owner_user_id = (SELECT auth.uid()) AND (SELECT public.has_health_consent((SELECT auth.uid()))))
  WITH CHECK (owner_user_id = (SELECT auth.uid()) AND (SELECT public.has_health_consent((SELECT auth.uid()))));
CREATE INDEX allergies_owner_profile_idx ON public.allergies (owner_user_id, medical_profile_id);

CREATE TABLE public.conditions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  medical_profile_id uuid NOT NULL,
  condition_name text NOT NULL,
  diagnosis_date date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  FOREIGN KEY (medical_profile_id, owner_user_id) REFERENCES public.medical_profiles(id, owner_user_id) ON DELETE CASCADE
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.conditions TO authenticated;
GRANT ALL ON public.conditions TO service_role;
ALTER TABLE public.conditions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners access consented conditions" ON public.conditions
  FOR ALL TO authenticated
  USING (owner_user_id = (SELECT auth.uid()) AND (SELECT public.has_health_consent((SELECT auth.uid()))))
  WITH CHECK (owner_user_id = (SELECT auth.uid()) AND (SELECT public.has_health_consent((SELECT auth.uid()))));
CREATE INDEX conditions_owner_profile_idx ON public.conditions (owner_user_id, medical_profile_id);

CREATE TABLE public.medications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  medical_profile_id uuid NOT NULL,
  name text NOT NULL,
  dose text,
  frequency text,
  prescribing_doctor text,
  start_date date,
  end_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  FOREIGN KEY (medical_profile_id, owner_user_id) REFERENCES public.medical_profiles(id, owner_user_id) ON DELETE CASCADE
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.medications TO authenticated;
GRANT ALL ON public.medications TO service_role;
ALTER TABLE public.medications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners access consented medications" ON public.medications
  FOR ALL TO authenticated
  USING (owner_user_id = (SELECT auth.uid()) AND (SELECT public.has_health_consent((SELECT auth.uid()))))
  WITH CHECK (owner_user_id = (SELECT auth.uid()) AND (SELECT public.has_health_consent((SELECT auth.uid()))));
CREATE INDEX medications_owner_profile_idx ON public.medications (owner_user_id, medical_profile_id);

CREATE TABLE public.procedures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  medical_profile_id uuid NOT NULL,
  procedure_type text NOT NULL,
  name text NOT NULL,
  occurred_on date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  FOREIGN KEY (medical_profile_id, owner_user_id) REFERENCES public.medical_profiles(id, owner_user_id) ON DELETE CASCADE
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.procedures TO authenticated;
GRANT ALL ON public.procedures TO service_role;
ALTER TABLE public.procedures ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners access consented procedures" ON public.procedures
  FOR ALL TO authenticated
  USING (owner_user_id = (SELECT auth.uid()) AND (SELECT public.has_health_consent((SELECT auth.uid()))))
  WITH CHECK (owner_user_id = (SELECT auth.uid()) AND (SELECT public.has_health_consent((SELECT auth.uid()))));
CREATE INDEX procedures_owner_profile_idx ON public.procedures (owner_user_id, medical_profile_id);

CREATE TABLE public.vaccinations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  medical_profile_id uuid NOT NULL,
  vaccine text NOT NULL,
  administered_on date,
  dose_number text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  FOREIGN KEY (medical_profile_id, owner_user_id) REFERENCES public.medical_profiles(id, owner_user_id) ON DELETE CASCADE
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vaccinations TO authenticated;
GRANT ALL ON public.vaccinations TO service_role;
ALTER TABLE public.vaccinations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners access consented vaccinations" ON public.vaccinations
  FOR ALL TO authenticated
  USING (owner_user_id = (SELECT auth.uid()) AND (SELECT public.has_health_consent((SELECT auth.uid()))))
  WITH CHECK (owner_user_id = (SELECT auth.uid()) AND (SELECT public.has_health_consent((SELECT auth.uid()))));
CREATE INDEX vaccinations_owner_profile_idx ON public.vaccinations (owner_user_id, medical_profile_id);

CREATE TABLE public.medical_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  medical_profile_id uuid NOT NULL,
  device_name text NOT NULL,
  implanted_on date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  FOREIGN KEY (medical_profile_id, owner_user_id) REFERENCES public.medical_profiles(id, owner_user_id) ON DELETE CASCADE
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.medical_devices TO authenticated;
GRANT ALL ON public.medical_devices TO service_role;
ALTER TABLE public.medical_devices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners access consented devices" ON public.medical_devices
  FOR ALL TO authenticated
  USING (owner_user_id = (SELECT auth.uid()) AND (SELECT public.has_health_consent((SELECT auth.uid()))))
  WITH CHECK (owner_user_id = (SELECT auth.uid()) AND (SELECT public.has_health_consent((SELECT auth.uid()))));
CREATE INDEX medical_devices_owner_profile_idx ON public.medical_devices (owner_user_id, medical_profile_id);

CREATE TABLE public.insurance_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  family_member_id uuid,
  provider text,
  policy_number text,
  tpa text,
  valid_from date,
  valid_until date,
  coverage text,
  card_document_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  FOREIGN KEY (family_member_id, owner_user_id) REFERENCES public.family_members(id, user_id) ON DELETE CASCADE
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.insurance_policies TO authenticated;
GRANT ALL ON public.insurance_policies TO service_role;
ALTER TABLE public.insurance_policies ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners access consented insurance" ON public.insurance_policies
  FOR ALL TO authenticated
  USING (owner_user_id = (SELECT auth.uid()) AND (SELECT public.has_health_consent((SELECT auth.uid()))))
  WITH CHECK (owner_user_id = (SELECT auth.uid()) AND (SELECT public.has_health_consent((SELECT auth.uid()))));
CREATE INDEX insurance_owner_idx ON public.insurance_policies (owner_user_id);

CREATE TABLE public.emergency_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  family_member_id uuid,
  name text NOT NULL,
  relation text,
  phone text NOT NULL,
  priority_order integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  FOREIGN KEY (family_member_id, owner_user_id) REFERENCES public.family_members(id, user_id) ON DELETE CASCADE
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.emergency_contacts TO authenticated;
GRANT ALL ON public.emergency_contacts TO service_role;
ALTER TABLE public.emergency_contacts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners access consented emergency contacts" ON public.emergency_contacts
  FOR ALL TO authenticated
  USING (owner_user_id = (SELECT auth.uid()) AND (SELECT public.has_health_consent((SELECT auth.uid()))))
  WITH CHECK (owner_user_id = (SELECT auth.uid()) AND (SELECT public.has_health_consent((SELECT auth.uid()))));
CREATE INDEX emergency_contacts_owner_priority_idx ON public.emergency_contacts (owner_user_id, priority_order);

CREATE TABLE public.documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  family_member_id uuid,
  document_type text NOT NULL,
  file_name text NOT NULL,
  object_path text NOT NULL UNIQUE,
  mime_type text NOT NULL,
  size_bytes bigint,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  FOREIGN KEY (family_member_id, owner_user_id) REFERENCES public.family_members(id, user_id) ON DELETE CASCADE
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.documents TO authenticated;
GRANT ALL ON public.documents TO service_role;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners access consented documents" ON public.documents
  FOR ALL TO authenticated
  USING (owner_user_id = (SELECT auth.uid()) AND (SELECT public.has_health_consent((SELECT auth.uid()))))
  WITH CHECK (owner_user_id = (SELECT auth.uid()) AND (SELECT public.has_health_consent((SELECT auth.uid()))));
CREATE INDEX documents_owner_idx ON public.documents (owner_user_id);

CREATE TABLE public.field_visibility (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  family_member_id uuid,
  section text NOT NULL,
  field_key text NOT NULL,
  is_visible_via_qr boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  FOREIGN KEY (family_member_id, owner_user_id) REFERENCES public.family_members(id, user_id) ON DELETE CASCADE
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.field_visibility TO authenticated;
GRANT ALL ON public.field_visibility TO service_role;
ALTER TABLE public.field_visibility ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners manage consented field visibility" ON public.field_visibility
  FOR ALL TO authenticated
  USING (owner_user_id = (SELECT auth.uid()) AND (SELECT public.has_health_consent((SELECT auth.uid()))))
  WITH CHECK (owner_user_id = (SELECT auth.uid()) AND (SELECT public.has_health_consent((SELECT auth.uid()))));
CREATE UNIQUE INDEX field_visibility_unique_idx ON public.field_visibility (owner_user_id, COALESCE(family_member_id, '00000000-0000-0000-0000-000000000000'::uuid), section, field_key);
CREATE INDEX field_visibility_owner_idx ON public.field_visibility (owner_user_id);

CREATE TABLE public.qr_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  family_member_id uuid,
  token_hash text NOT NULL UNIQUE,
  mode public.qr_link_mode NOT NULL DEFAULT 'emergency',
  visibility_profile public.visibility_preset NOT NULL DEFAULT 'emergency_only',
  pin_salt text,
  pin_hash text,
  pin_attempt_count integer NOT NULL DEFAULT 0,
  pin_locked_until timestamptz,
  expires_at timestamptz,
  max_scans integer,
  scan_count integer NOT NULL DEFAULT 0,
  last_scanned_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  FOREIGN KEY (family_member_id, owner_user_id) REFERENCES public.family_members(id, user_id) ON DELETE CASCADE,
  UNIQUE (id, owner_user_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.qr_tokens TO authenticated;
GRANT ALL ON public.qr_tokens TO service_role;
ALTER TABLE public.qr_tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners manage consented QR links" ON public.qr_tokens
  FOR ALL TO authenticated
  USING (owner_user_id = (SELECT auth.uid()) AND (SELECT public.has_health_consent((SELECT auth.uid()))))
  WITH CHECK (owner_user_id = (SELECT auth.uid()) AND (SELECT public.has_health_consent((SELECT auth.uid()))));
CREATE INDEX qr_tokens_owner_created_idx ON public.qr_tokens (owner_user_id, created_at DESC);
CREATE INDEX qr_tokens_active_idx ON public.qr_tokens (expires_at, revoked_at) WHERE revoked_at IS NULL AND deleted_at IS NULL;

CREATE TABLE public.qr_field_visibility (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  qr_token_id uuid NOT NULL,
  family_member_id uuid,
  section text NOT NULL,
  field_key text NOT NULL,
  is_visible boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (qr_token_id, owner_user_id) REFERENCES public.qr_tokens(id, owner_user_id) ON DELETE CASCADE,
  FOREIGN KEY (family_member_id, owner_user_id) REFERENCES public.family_members(id, user_id) ON DELETE CASCADE
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.qr_field_visibility TO authenticated;
GRANT ALL ON public.qr_field_visibility TO service_role;
ALTER TABLE public.qr_field_visibility ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners manage consented QR field overrides" ON public.qr_field_visibility
  FOR ALL TO authenticated
  USING (owner_user_id = (SELECT auth.uid()) AND (SELECT public.has_health_consent((SELECT auth.uid()))))
  WITH CHECK (owner_user_id = (SELECT auth.uid()) AND (SELECT public.has_health_consent((SELECT auth.uid()))));
CREATE UNIQUE INDEX qr_field_visibility_unique_idx ON public.qr_field_visibility (qr_token_id, COALESCE(family_member_id, '00000000-0000-0000-0000-000000000000'::uuid), section, field_key);
CREATE INDEX qr_field_visibility_token_idx ON public.qr_field_visibility (qr_token_id);

CREATE TABLE public.qr_access_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  qr_token_id uuid REFERENCES public.qr_tokens(id) ON DELETE SET NULL,
  family_member_id uuid,
  scanned_at timestamptz NOT NULL DEFAULT now(),
  request_ip inet,
  device_info text,
  hospital_name text,
  reason text,
  fields_served text[] NOT NULL DEFAULT ARRAY[]::text[],
  access_granted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (family_member_id, owner_user_id) REFERENCES public.family_members(id, user_id) ON DELETE SET NULL
);
GRANT SELECT ON public.qr_access_logs TO authenticated;
GRANT ALL ON public.qr_access_logs TO service_role;
ALTER TABLE public.qr_access_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read their access history" ON public.qr_access_logs
  FOR SELECT TO authenticated USING (owner_user_id = (SELECT auth.uid()));
CREATE INDEX qr_access_logs_owner_scanned_idx ON public.qr_access_logs (owner_user_id, scanned_at DESC);
CREATE INDEX qr_access_logs_token_idx ON public.qr_access_logs (qr_token_id);

CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid,
  owner_user_id uuid,
  target_table text NOT NULL,
  target_id uuid,
  operation text NOT NULL,
  changed_fields text[] NOT NULL DEFAULT ARRAY[]::text[],
  is_admin_event boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.audit_logs TO authenticated;
GRANT ALL ON public.audit_logs TO service_role;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own audit trail and admins read admin actions" ON public.audit_logs
  FOR SELECT TO authenticated
  USING (actor_user_id = (SELECT auth.uid()) OR owner_user_id = (SELECT auth.uid()) OR ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)) AND is_admin_event) OR ((SELECT public.has_role((SELECT auth.uid()), 'super_admin'::public.app_role)) AND is_admin_event));
CREATE INDEX audit_logs_owner_created_idx ON public.audit_logs (owner_user_id, created_at DESC);
CREATE INDEX audit_logs_admin_created_idx ON public.audit_logs (created_at DESC) WHERE is_admin_event = true;

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  notification_type text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  access_log_id uuid REFERENCES public.qr_access_logs(id) ON DELETE SET NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
GRANT SELECT, UPDATE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read and update their own notifications" ON public.notifications
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY "Users mark own notifications read" ON public.notifications
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));
CREATE INDEX notifications_user_created_idx ON public.notifications (user_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.capture_audit_log()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  before_row jsonb;
  after_row jsonb;
  owner_text text;
  target_text text;
  changed_keys text[];
  actor uuid;
  admin_action boolean := false;
BEGIN
  actor := (SELECT auth.uid());
  IF TG_OP = 'DELETE' THEN
    before_row := to_jsonb(OLD);
    after_row := '{}'::jsonb;
  ELSIF TG_OP = 'INSERT' THEN
    before_row := '{}'::jsonb;
    after_row := to_jsonb(NEW);
  ELSE
    before_row := to_jsonb(OLD);
    after_row := to_jsonb(NEW);
  END IF;

  owner_text := COALESCE(after_row ->> 'owner_user_id', after_row ->> 'user_id');
  IF owner_text IS NULL AND TG_TABLE_NAME = 'profiles' THEN
    owner_text := after_row ->> 'id';
  END IF;
  target_text := COALESCE(after_row ->> 'id', before_row ->> 'id');

  SELECT COALESCE(array_agg(k), ARRAY[]::text[])
    INTO changed_keys
    FROM (
      SELECT jsonb_object_keys(after_row) AS k
      UNION
      SELECT jsonb_object_keys(before_row) AS k
    ) AS keys
    WHERE before_row -> k IS DISTINCT FROM after_row -> k
      AND k NOT IN ('created_at', 'updated_at');

  IF actor IS NOT NULL THEN
    admin_action := public.has_role(actor, 'admin'::public.app_role)
      OR public.has_role(actor, 'super_admin'::public.app_role);
  END IF;

  INSERT INTO public.audit_logs (
    actor_user_id, owner_user_id, target_table, target_id, operation, changed_fields, is_admin_event
  ) VALUES (
    actor,
    CASE WHEN owner_text IS NULL THEN NULL ELSE owner_text::uuid END,
    TG_TABLE_NAME,
    CASE WHEN target_text IS NULL THEN NULL ELSE target_text::uuid END,
    lower(TG_OP),
    changed_keys,
    admin_action
  );

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.capture_audit_log() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.capture_audit_log() TO service_role;

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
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
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.consume_qr_token(_token_hash text)
RETURNS TABLE (
  id uuid,
  owner_user_id uuid,
  family_member_id uuid,
  mode public.qr_link_mode,
  visibility_profile public.visibility_preset,
  pin_salt text,
  pin_hash text,
  pin_attempt_count integer,
  pin_locked_until timestamptz,
  max_scans integer,
  scan_count integer
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  RETURN QUERY
  UPDATE public.qr_tokens AS q
  SET scan_count = q.scan_count + 1,
      last_scanned_at = now(),
      updated_at = now()
  WHERE q.token_hash = _token_hash
    AND q.revoked_at IS NULL
    AND q.deleted_at IS NULL
    AND (q.expires_at IS NULL OR q.expires_at > now())
    AND (q.max_scans IS NULL OR q.scan_count < q.max_scans)
    AND (q.pin_locked_until IS NULL OR q.pin_locked_until < now())
    AND EXISTS (
      SELECT 1 FROM public.consents c
      WHERE c.user_id = q.owner_user_id
        AND c.health_data_consent = true
        AND c.withdrawn_at IS NULL
    )
  RETURNING q.id, q.owner_user_id, q.family_member_id, q.mode,
    q.visibility_profile, q.pin_salt, q.pin_hash, q.pin_attempt_count,
    q.pin_locked_until, q.max_scans, q.scan_count;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.consume_qr_token(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_qr_token(text) TO service_role;

CREATE OR REPLACE FUNCTION public.record_qr_pin_attempt(_token_id uuid, _succeeded boolean)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  current_attempts integer;
BEGIN
  UPDATE public.qr_tokens AS q
  SET pin_attempt_count = CASE WHEN _succeeded THEN 0 ELSE q.pin_attempt_count + 1 END,
      pin_locked_until = CASE
        WHEN _succeeded THEN NULL
        WHEN q.pin_attempt_count + 1 >= 5 THEN now() + interval '15 minutes'
        ELSE q.pin_locked_until
      END,
      updated_at = now()
  WHERE q.id = _token_id AND q.revoked_at IS NULL AND q.deleted_at IS NULL
  RETURNING q.pin_attempt_count INTO current_attempts;
  RETURN FOUND;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.record_qr_pin_attempt(uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_qr_pin_attempt(uuid, boolean) TO service_role;

DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'profiles', 'departments', 'employees', 'consents', 'personal_profiles',
    'family_members', 'medical_profiles', 'allergies', 'conditions', 'medications',
    'procedures', 'vaccinations', 'medical_devices', 'insurance_policies',
    'emergency_contacts', 'documents', 'field_visibility', 'qr_tokens',
    'qr_field_visibility', 'notifications'
  ] LOOP
    EXECUTE format('CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()', table_name);
  END LOOP;

  FOREACH table_name IN ARRAY ARRAY[
    'profiles', 'departments', 'employees', 'consents', 'personal_profiles',
    'family_members', 'medical_profiles', 'allergies', 'conditions', 'medications',
    'procedures', 'vaccinations', 'medical_devices', 'insurance_policies',
    'emergency_contacts', 'documents', 'field_visibility', 'qr_tokens', 'qr_field_visibility'
  ] LOOP
    EXECUTE format('CREATE TRIGGER capture_audit AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.capture_audit_log()', table_name);
  END LOOP;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

INSERT INTO public.profiles (id, display_name)
SELECT u.id, COALESCE(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name')
FROM auth.users AS u
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.user_roles (user_id, role)
SELECT u.id,
  CASE WHEN lower(COALESCE(u.email, '')) = lower('msms5476mmmm@gmail.com')
       THEN 'super_admin'::public.app_role
       ELSE 'employee'::public.app_role
  END
FROM auth.users AS u
ON CONFLICT (user_id, role) DO NOTHING;

CREATE POLICY "Owners manage their private health documents" ON storage.objects
  FOR ALL TO authenticated
  USING (
    bucket_id = 'officehealth-private'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND (SELECT public.has_health_consent((SELECT auth.uid())))
  )
  WITH CHECK (
    bucket_id = 'officehealth-private'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND (SELECT public.has_health_consent((SELECT auth.uid())))
  );