# Screenshot Perfect

Implement exactly the screenshot and nothing else

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/8a9aa8f5-66ce-4a2a-b6a7-c3ca4027e97c).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Phase 2: field-level encryption

Sensitive-field encryption and decryption run only in the Supabase Edge Functions
`officehealth-sensitive-data` and `resolve-hospital-qr`. The TanStack server
functions forward authenticated requests; they do not hold encryption keys or
perform AES, HMAC, or decryption operations. The sensitive-data function uses
the caller's Supabase JWT, so its database reads and writes remain subject to
the existing RLS policies. QR resolution requires a valid QR token and applies
the saved visibility rules before returning data.

Before deploying either function, apply and verify the Phase 1 database
migration. In the Supabase Dashboard for the intended project, configure these
Edge Function secrets; never put their values in this repository, browser
environment variables, or `.env`:

| Secret | Required format and purpose |
| --- | --- |
| `OFFICEHEALTH_DATA_ENCRYPTION_KEYS` | JSON object mapping key IDs to base64-encoded, random 32-byte AES keys, for example `{"2026a":"<base64-key>"}` |
| `OFFICEHEALTH_ACTIVE_KEY_VERSION` | A key ID present in the key map; new ciphertext uses this key |
| `OFFICEHEALTH_BLIND_INDEX_KEY` | Base64-encoded, independent random key of at least 32 bytes for HMAC blind indexes |
| `OFFICEHEALTH_LEGACY_DATA_ENCRYPTION_KEY` | The old `OFFICEHEALTH_DATA_ENCRYPTION_KEY` value, temporarily required to read existing `v1` ciphertext |

Supabase supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and
`SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. The public QR-resolution
function uses the service-role key to validate the QR token through the
consume RPC and then retrieve the permitted payload after the visibility
checks; this key remains server-side and must not be copied into app code. If
the legacy encryption key is unavailable, existing `v1` values fail closed
and cannot be read.

New values use AES-256-GCM with a fresh 12-byte IV and authenticated field
context. The versioned envelope is
`v2.<key-id>.<iv-base64url>.<ciphertext-and-tag-base64url>`. Phase 1 `bytea`
columns store the UTF-8 envelope as PostgreSQL bytea; the pre-existing text
ciphertext columns store the same envelope directly. The reader also supports
the old `v1:<iv-base64>:<ciphertext-base64>` envelope for migration only. No
plaintext fallback is used: QR responses omit data that has no ciphertext.
Legacy plaintext records have not been backfilled into ciphertext, so they
remain ineligible for these encrypted read paths.
Phase 2 has not backfilled legacy plaintext records. Phase 3 adds database
guards that reject direct plaintext-sensitive inserts and plaintext changes,
but those guards do not migrate or delete legacy rows. Do not enter production
PII until the reviewed migration process and remaining Phase 4 integration
are complete and verified.

Exact-match lookup is available only for these HMAC blind-index fields:

- Employee email, phone, and government ID
- Family-member phone
- Personal-profile phone, alternate phone, email, and government ID
- Family-doctor phone and emergency-contact phone

Email indexes normalize Unicode and case; phone indexes normalize Unicode and
formatting while preserving a leading `+`; government-ID indexes remove spaces
and hyphens and uppercase the value. Search returns matching record IDs and
still obeys RLS. Names, birth dates, addresses, free-form medical details,
notes, document metadata, and other fields without a blind-index column are
not searchable. Blind indexes reveal equality and frequency and cannot support
prefix, substring, or range search.

For encryption-key rotation, add a new versioned key to the key map, make its
ID active, and retain previous keys for reads. This changes the key used for
new writes only. There is no bulk re-encryption or key-rotation endpoint in
this phase; existing ciphertext remains under its original key until a
separately reviewed migration process is implemented and run. Do not remove an
old key until that process has re-encrypted and verified every value that
depends on it. Legacy `v1` values also require an explicit rewrite to `v2`
before the legacy secret can be retired.

Blind-index rotation is not transparent: the schema currently has one index
column per field, and there is no bulk re-indexing endpoint in this phase.
Replacing `OFFICEHEALTH_BLIND_INDEX_KEY` without recomputing every indexed
value makes exact searches stop matching. Plan a maintenance window and a
separately reviewed re-indexing process before rotating that key.

After configuring secrets and applying Phase 1, deploy with the Supabase CLI
from the repository root:

```sh
supabase functions deploy officehealth-sensitive-data
supabase functions deploy resolve-hospital-qr
```

These deployment commands are documentation only; this repository change does
not deploy or modify a remote Supabase project.
