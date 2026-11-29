-- Executable pgTAP RLS coverage for Phase 3.
-- Run against a local Supabase/Postgres database after applying the Phase 1
-- and Phase 3 migrations. This test suite does not connect to or mutate remote
-- Supabase; it is intended for local/CI use.

BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(25);

CREATE TEMP TABLE phase3_test_state (
  key text PRIMARY KEY,
  value uuid NOT NULL
);

INSERT INTO auth.users (id, email, email_confirmed_at)
VALUES
  ('10000000-0000-0000-0000-000000000001', 'super.phase3@example.test', now()),
  ('10000000-0000-0000-0000-000000000002', 'admin.phase3@example.test', now()),
  ('10000000-0000-0000-0000-000000000003', 'employee.phase3@example.test', now()),
  ('10000000-0000-0000-0000-000000000004', 'cross.phase3@example.test', now()),
  ('10000000-0000-0000-0000-000000000005', 'nogrant.phase3@example.test', now());

INSERT INTO public.profiles (id, display_name)
VALUES
  ('10000000-0000-0000-0000-000000000001', 'Super'),
  ('10000000-0000-0000-0000-000000000002', 'Admin'),
  ('10000000-0000-0000-0000-000000000003', 'Employee'),
  ('10000000-0000-0000-0000-000000000004', 'Cross'),
  ('10000000-0000-0000-0000-000000000005', 'No Grant')
ON CONFLICT (id) DO UPDATE
SET display_name = EXCLUDED.display_name;

DELETE FROM public.user_roles
WHERE user_id IN (
  '10000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000003',
  '10000000-0000-0000-0000-000000000004',
  '10000000-0000-0000-0000-000000000005'
);
INSERT INTO public.user_roles (user_id, role)
VALUES
  ('10000000-0000-0000-0000-000000000001', 'super_admin'),
  ('10000000-0000-0000-0000-000000000002', 'admin'),
  ('10000000-0000-0000-0000-000000000003', 'employee'),
  ('10000000-0000-0000-0000-000000000004', 'employee'),
  ('10000000-0000-0000-0000-000000000005', 'admin');

INSERT INTO public.organizations (id, name, slug)
VALUES
  ('20000000-0000-0000-0000-000000000001', 'Org One', 'org-one'),
  ('20000000-0000-0000-0000-000000000002', 'Org Two', 'org-two');

INSERT INTO public.user_organization_assignments (user_id, organization_id)
VALUES (
  '10000000-0000-0000-0000-000000000002',
  '20000000-0000-0000-0000-000000000001'
), (
  '10000000-0000-0000-0000-000000000005',
  '20000000-0000-0000-0000-000000000001'
), (
  '10000000-0000-0000-0000-000000000003',
  '20000000-0000-0000-0000-000000000001'
);

INSERT INTO public.user_permission_grants (
  user_id, permission_id, organization_id, effect
)
SELECT
  '10000000-0000-0000-0000-000000000002',
  p.id,
  '20000000-0000-0000-0000-000000000001',
  'allow'
FROM public.permissions AS p
WHERE p.code IN (
  'employees.read',
  'employees.write',
  'family_members.read',
  'family_members.write',
  'id_cards.read',
  'id_cards.write'
);

INSERT INTO public.user_permission_grants (
  user_id, permission_id, organization_id, effect
)
SELECT
  '10000000-0000-0000-0000-000000000003',
  p.id,
  '20000000-0000-0000-0000-000000000001',
  'allow'
FROM public.permissions AS p
WHERE p.code = 'health_records.write';

INSERT INTO public.employees (
  id, user_id, employee_id, organization_id,
  full_name_ciphertext, email_ciphertext
)
VALUES
  (
    '30000000-0000-0000-0000-000000000001',
    '10000000-0000-0000-0000-000000000003',
    'EMP-ONE',
    '20000000-0000-0000-0000-000000000001',
    '\x01',
    '\x02'
  ),
  (
    '30000000-0000-0000-0000-000000000002',
    '10000000-0000-0000-0000-000000000004',
    'EMP-TWO',
    '20000000-0000-0000-0000-000000000002',
    '\x03',
    '\x04'
  );

INSERT INTO public.family_members (
  id, user_id, employee_id, full_name_ciphertext, relation
)
VALUES
  (
    '50000000-0000-0000-0000-000000000001',
    '10000000-0000-0000-0000-000000000003',
    '30000000-0000-0000-0000-000000000001',
    '\x10',
    'spouse'
  ),
  (
    '50000000-0000-0000-0000-000000000002',
    '10000000-0000-0000-0000-000000000004',
    '30000000-0000-0000-0000-000000000002',
    '\x20',
    'child'
  );

INSERT INTO public.personal_profiles (id, user_id)
VALUES (
  '40000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000003'
);

INSERT INTO public.id_cards (
  id, employee_id, qr_token_digest
)
VALUES (
  '60000000-0000-0000-0000-000000000001',
  '30000000-0000-0000-0000-000000000001',
  decode(repeat('11', 32), 'hex')
);

INSERT INTO public.audit_logs (
  actor_user_id, owner_user_id, target_table, target_id, operation
)
VALUES (
  '10000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000003',
  'employees',
  '30000000-0000-0000-0000-000000000001',
  'insert'
);

SELECT is(public.is_super_admin('10000000-0000-0000-0000-000000000001'), true, 'super admin helper grants full access');
SELECT is(public.is_org_assigned('10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001'), true, 'admin is assigned to org one');
SELECT is(public.is_org_assigned('10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002'), false, 'admin is denied org two');
SELECT is(public.has_permission('10000000-0000-0000-0000-000000000002', 'employees.read', '20000000-0000-0000-0000-000000000001'), true, 'explicit org grant enables read');
SELECT is(public.has_permission('10000000-0000-0000-0000-000000000002', 'employees.read', '20000000-0000-0000-0000-000000000002'), false, 'cross-org permission is denied');
SELECT is(public.has_permission('10000000-0000-0000-0000-000000000003', 'self_entry', NULL), false, 'employee does not receive self_entry by default');
SELECT is(public.has_permission('10000000-0000-0000-0000-000000000005', 'employees.read', '20000000-0000-0000-0000-000000000001'), false, 'admin without explicit grant cannot read employees');

UPDATE public.user_roles
SET deleted_at = now()
WHERE user_id = '10000000-0000-0000-0000-000000000002'
  AND role = 'admin';
SELECT is(public.has_role('10000000-0000-0000-0000-000000000002', 'admin'), false, 'revoked admin role fails has_role');
UPDATE public.user_roles
SET deleted_at = NULL
WHERE user_id = '10000000-0000-0000-0000-000000000002'
  AND role = 'admin';

SET LOCAL role authenticated;

SELECT set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000003', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);

SELECT lives_ok(
  $$SELECT id FROM public.personal_profiles WHERE id = '40000000-0000-0000-0000-000000000001'$$,
  'employee can read own personal profile'
);

SELECT set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
SELECT throws_ok(
  $$UPDATE public.personal_profiles
    SET phone = 'plaintext-phone'
    WHERE id = '40000000-0000-0000-0000-000000000001'$$,
  '23514',
  NULL,
  'plaintext direct update is rejected'
);

SELECT set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000003', true);
SELECT is(
  (SELECT count(*)::integer FROM public.employees),
  1,
  'employee can see only their own employee record'
);

SELECT lives_ok(
  $$UPDATE public.personal_profiles
    SET date_of_birth_ciphertext = decode('04','hex')
    WHERE id = '40000000-0000-0000-0000-000000000001'$$,
  'employee health_records.write grant does not bypass employee self_entry'
);
SELECT is(
  (SELECT date_of_birth_ciphertext FROM public.personal_profiles
   WHERE id = '40000000-0000-0000-0000-000000000001'),
  NULL,
  'employee health write grant leaves self profile unchanged'
);

SELECT is(
  (SELECT count(*)::integer FROM public.family_members),
  1,
  'employee can see their linked family record'
);

SELECT set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000004', true);
SELECT is(
  (SELECT count(*)::integer FROM public.family_members),
  1,
  'cross-owner employee cannot see another employee family record'
);

SELECT set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000002', true);

SELECT is(
  (SELECT count(*)::integer FROM public.employees),
  1,
  'admin can see only employees in their assigned organization'
);

SELECT set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);

SELECT is(
  (SELECT count(*)::integer FROM public.employees),
  2,
  'super admin can see all employees'
);

SELECT set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
SELECT throws_ok(
  $$INSERT INTO public.employees (
      employee_id, user_id, organization_id, full_name, email
    ) VALUES (
      'EMP-PLAINTEXT', '10000000-0000-0000-0000-000000000003',
      '20000000-0000-0000-0000-000000000001',
      'Plain Name', 'plain@example.test'
    )$$,
  '23514',
  NULL,
  'plaintext employee insert is rejected'
);

SELECT set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000003', true);
SELECT throws_ok(
  $$INSERT INTO public.audit_logs (
      actor_user_id, owner_user_id, target_table, target_id, operation
    ) VALUES (
      '10000000-0000-0000-0000-000000000003',
      '10000000-0000-0000-0000-000000000003',
      'employees',
      '30000000-0000-0000-0000-000000000001',
      'insert'
    )$$,
  '42501',
  NULL,
  'authenticated clients cannot append audit logs directly'
);

SELECT set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000002', true);
SELECT lives_ok(
  $$UPDATE public.employees
    SET employee_id = 'EMP-CROSS'
    WHERE id = '30000000-0000-0000-0000-000000000002'$$,
  'admin cross-org update affects no rows'
);
SELECT set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
SELECT is(
  (SELECT employee_id FROM public.employees WHERE id = '30000000-0000-0000-0000-000000000002'),
  'EMP-TWO',
  'admin cannot change an employee in another organization'
);

SELECT set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000003', true);
SELECT is(
  public.has_permission(auth.uid(), 'self_entry', NULL),
  false,
  'employee cannot write self-entry data until explicitly granted'
);

SELECT set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
INSERT INTO public.user_permission_grants (
  user_id, permission_id, organization_id, effect
)
SELECT
  '10000000-0000-0000-0000-000000000003',
  p.id,
  NULL,
  'allow'
FROM public.permissions AS p
WHERE p.code = 'self_entry';

SELECT set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000003', true);
SELECT is(
  public.has_permission(auth.uid(), 'self_entry', NULL),
  true,
  'explicit self-entry grant enables employee writes'
);

SELECT set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000002', true);
SELECT lives_ok(
  $$INSERT INTO public.id_cards (employee_id, qr_token_digest)
    VALUES ('30000000-0000-0000-0000-000000000001', decode(repeat('22',32),'hex'))$$,
  'assigned admin with ID-card grant can create card for org-one employee'
);

SELECT throws_ok(
  $$INSERT INTO public.id_cards (employee_id, qr_token_digest)
    VALUES ('30000000-0000-0000-0000-000000000002', decode(repeat('33',32),'hex'))$$,
  '42501',
  NULL,
  'admin cannot create card for cross-org employee'
);

SELECT * FROM finish();
ROLLBACK;
