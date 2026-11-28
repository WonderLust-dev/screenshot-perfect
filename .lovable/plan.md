# OfficeHealth Card

Build the employee health-card application in the staged order requested, starting with a locked-down data foundation.

## Delivery stages

1. **Data foundation:** Enable Lovable Cloud; create normalized profile, employee-directory, family, medical, consent, visibility, QR, access-log, and audit structures; add indexes, update/audit behavior, restrictive RLS, and role storage separate from profile data.
2. **Access and directory:** Add employee/admin sign-in and role-aware screens, consent capture, employee invitations and directory management, CSV import/export, search/filter, and privacy-safe dashboard metrics.
3. **Employee records:** Add profile and family-member editing, medical sections, emergency contacts, insurance and private document handling, with validation and completion status.
4. **Privacy and sharing:** Add field/person visibility settings, presets and hospital preview; implement revocable, expiring QR links with optional limits/PIN and a public read-only hospital view that returns only consented fields.
5. **Operations and handoff:** Add access history, scan notifications where supported, export/delete flows, security-focused tests, setup/deployment instructions, and final responsive/accessibility checks.

## Security and implementation decisions

- Keep official directory fields separate from health and family records; admins must not receive medical-data access, and anonymous users must not query tables directly.
- Store roles in a dedicated role table. Require explicit health-data consent, owner-scoped policies, and server-validated QR tokens before returning any hospital-view data.
- Use Lovable Cloud for persistence, authentication, and private storage. Use TanStack Start server functions and server routes for app/server endpoints, rather than Supabase Edge Functions, which this project stack does not support.
- Treat regulatory readiness as privacy/security-oriented product behavior, not a certification or legal-compliance claim.
