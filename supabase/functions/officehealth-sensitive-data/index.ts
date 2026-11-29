import { createClient } from "npm:@supabase/supabase-js@2";

import {
  createBlindIndex,
  decodeByteaCiphertext,
  decryptField,
  encodeByteaCiphertext,
  encryptField,
  toPostgresBytea,
  type CryptoConfig,
} from "../_shared/crypto.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type JsonRecord = Record<string, unknown>;
type CipherStorage = "bytea" | "text";
type FieldSpec = {
  table: string;
  column: string;
  storage: CipherStorage;
  blindIndexColumn?: string;
  blindIndexField?: string;
};

class RequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const writeFields: Record<string, FieldSpec> = {
  "employees.full_name": { table: "employees", column: "full_name_ciphertext", storage: "bytea" },
  "employees.email": {
    table: "employees",
    column: "email_ciphertext",
    storage: "bytea",
    blindIndexColumn: "email_blind_index",
    blindIndexField: "employees.email",
  },
  "employees.phone": {
    table: "employees",
    column: "phone_ciphertext",
    storage: "bytea",
    blindIndexColumn: "phone_blind_index",
    blindIndexField: "employees.phone",
  },
  "employees.government_id": {
    table: "employees",
    column: "government_id_ciphertext",
    storage: "bytea",
    blindIndexColumn: "government_id_blind_index",
    blindIndexField: "employees.government_id",
  },
  "employees.address": { table: "employees", column: "address_ciphertext", storage: "bytea" },
  "employees.date_of_birth": {
    table: "employees",
    column: "date_of_birth_ciphertext",
    storage: "bytea",
  },
  "employees.medical_details": {
    table: "employees",
    column: "medical_details_ciphertext",
    storage: "bytea",
  },
  "family_members.full_name": {
    table: "family_members",
    column: "full_name_ciphertext",
    storage: "bytea",
  },
  "family_members.phone": {
    table: "family_members",
    column: "phone_ciphertext",
    storage: "bytea",
    blindIndexColumn: "phone_blind_index",
    blindIndexField: "family_members.phone",
  },
  "family_members.date_of_birth": {
    table: "family_members",
    column: "date_of_birth_ciphertext",
    storage: "bytea",
  },
  "family_members.medical_details": {
    table: "family_members",
    column: "medical_details_ciphertext",
    storage: "bytea",
  },
  "personal_profiles.date_of_birth": {
    table: "personal_profiles",
    column: "date_of_birth_ciphertext",
    storage: "bytea",
  },
  "personal_profiles.current_address": {
    table: "personal_profiles",
    column: "current_address_ciphertext",
    storage: "bytea",
  },
  "personal_profiles.permanent_address": {
    table: "personal_profiles",
    column: "permanent_address_ciphertext",
    storage: "bytea",
  },
  "personal_profiles.phone": {
    table: "personal_profiles",
    column: "phone_ciphertext",
    storage: "bytea",
    blindIndexColumn: "phone_blind_index",
    blindIndexField: "personal_profiles.phone",
  },
  "personal_profiles.alternate_phone": {
    table: "personal_profiles",
    column: "alternate_phone_ciphertext",
    storage: "bytea",
    blindIndexColumn: "alternate_phone_blind_index",
    blindIndexField: "personal_profiles.alternate_phone",
  },
  "personal_profiles.personal_email": {
    table: "personal_profiles",
    column: "personal_email_ciphertext",
    storage: "bytea",
    blindIndexColumn: "personal_email_blind_index",
    blindIndexField: "personal_profiles.personal_email",
  },
  "personal_profiles.government_id": {
    table: "personal_profiles",
    column: "government_id_ciphertext",
    storage: "text",
    blindIndexColumn: "government_id_blind_index",
    blindIndexField: "personal_profiles.government_id",
  },
  "medical_profiles.medical_details": {
    table: "medical_profiles",
    column: "medical_details_ciphertext",
    storage: "bytea",
  },
  "medical_profiles.family_doctor_phone": {
    table: "medical_profiles",
    column: "family_doctor_phone_ciphertext",
    storage: "bytea",
    blindIndexColumn: "family_doctor_phone_blind_index",
    blindIndexField: "medical_profiles.family_doctor_phone",
  },
  "medical_profiles.mental_health_notes": {
    table: "medical_profiles",
    column: "mental_health_notes_ciphertext",
    storage: "text",
  },
  "allergies.details": {
    table: "allergies",
    column: "sensitive_details_ciphertext",
    storage: "bytea",
  },
  "conditions.details": {
    table: "conditions",
    column: "sensitive_details_ciphertext",
    storage: "bytea",
  },
  "medications.details": {
    table: "medications",
    column: "sensitive_details_ciphertext",
    storage: "bytea",
  },
  "procedures.details": {
    table: "procedures",
    column: "sensitive_details_ciphertext",
    storage: "bytea",
  },
  "vaccinations.details": {
    table: "vaccinations",
    column: "sensitive_details_ciphertext",
    storage: "bytea",
  },
  "medical_devices.details": {
    table: "medical_devices",
    column: "sensitive_details_ciphertext",
    storage: "bytea",
  },
  "insurance_policies.details": {
    table: "insurance_policies",
    column: "sensitive_details_ciphertext",
    storage: "bytea",
  },
  "emergency_contacts.name": {
    table: "emergency_contacts",
    column: "name_ciphertext",
    storage: "bytea",
  },
  "emergency_contacts.relation": {
    table: "emergency_contacts",
    column: "relation_ciphertext",
    storage: "bytea",
  },
  "emergency_contacts.phone": {
    table: "emergency_contacts",
    column: "phone_ciphertext",
    storage: "bytea",
    blindIndexColumn: "phone_blind_index",
    blindIndexField: "emergency_contacts.phone",
  },
  "documents.file_name": {
    table: "documents",
    column: "file_name_ciphertext",
    storage: "bytea",
  },
  "documents.metadata": {
    table: "documents",
    column: "metadata_ciphertext",
    storage: "bytea",
  },
};

const searchableFields: Record<string, { table: string; column: string }> = {
  "employees.email": { table: "employees", column: "email_blind_index" },
  "employees.phone": { table: "employees", column: "phone_blind_index" },
  "employees.government_id": { table: "employees", column: "government_id_blind_index" },
  "family_members.phone": { table: "family_members", column: "phone_blind_index" },
  "personal_profiles.phone": { table: "personal_profiles", column: "phone_blind_index" },
  "personal_profiles.alternate_phone": {
    table: "personal_profiles",
    column: "alternate_phone_blind_index",
  },
  "personal_profiles.personal_email": {
    table: "personal_profiles",
    column: "personal_email_blind_index",
  },
  "personal_profiles.government_id": {
    table: "personal_profiles",
    column: "government_id_blind_index",
  },
  "medical_profiles.family_doctor_phone": {
    table: "medical_profiles",
    column: "family_doctor_phone_blind_index",
  },
  "emergency_contacts.phone": {
    table: "emergency_contacts",
    column: "phone_blind_index",
  },
};

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredString(value: unknown, maximum: number): string {
  if (typeof value !== "string" || value.length === 0 || value.length > maximum) {
    throw new RequestError(400, "Invalid request.");
  }
  return value;
}

function getCryptoConfig(): CryptoConfig {
  const rawKeys = Deno.env.get("OFFICEHEALTH_DATA_ENCRYPTION_KEYS");
  const activeKeyVersion = Deno.env.get("OFFICEHEALTH_ACTIVE_KEY_VERSION");
  const blindIndexKey = Deno.env.get("OFFICEHEALTH_BLIND_INDEX_KEY");
  if (!rawKeys || !activeKeyVersion || !blindIndexKey) {
    throw new RequestError(503, "Sensitive-data service is unavailable.");
  }

  let parsedKeys: unknown;
  try {
    parsedKeys = JSON.parse(rawKeys);
  } catch {
    throw new RequestError(503, "Sensitive-data service is unavailable.");
  }
  if (!isRecord(parsedKeys) || !Object.values(parsedKeys).every((key) => typeof key === "string")) {
    throw new RequestError(503, "Sensitive-data service is unavailable.");
  }

  return {
    encryptionKeys: parsedKeys as Record<string, string>,
    activeKeyVersion,
    blindIndexKey,
    legacyEncryptionKey: Deno.env.get("OFFICEHEALTH_LEGACY_DATA_ENCRYPTION_KEY"),
  };
}

function getSupabaseUrl(): string {
  const value = Deno.env.get("SUPABASE_URL");
  if (!value) throw new RequestError(503, "Sensitive-data service is unavailable.");
  return value;
}

async function getAuthenticatedClient(request: Request) {
  const authorization = request.headers.get("authorization");
  const apiKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (!authorization?.startsWith("Bearer ") || !apiKey) {
    throw new RequestError(401, "Authentication is required.");
  }
  const accessToken = authorization.slice("Bearer ".length).trim();
  if (!accessToken) throw new RequestError(401, "Authentication is required.");

  const client = createClient(getSupabaseUrl(), apiKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: authorization } },
  });
  const { data, error } = await client.auth.getUser(accessToken);
  if (error || !data.user) throw new RequestError(401, "Authentication is required.");
  return { client, userId: data.user.id };
}

function normalizeGovernmentId(value: string): string {
  const normalized = value.replace(/[\s-]/g, "");
  if (normalized.length < 4 || normalized.length > 64) {
    throw new RequestError(400, "Invalid request.");
  }
  return normalized;
}

function toStoredCiphertext(ciphertext: string, storage: CipherStorage): string {
  return storage === "text" ? ciphertext : encodeByteaCiphertext(ciphertext);
}

async function saveLegacyValue(
  client: ReturnType<typeof createClient>,
  userId: string,
  field: string,
  rawValue: string,
  config: CryptoConfig,
) {
  if (field === "government_id") {
    const value = normalizeGovernmentId(rawValue);
    const ciphertext = await encryptField(value, "personal_profiles.government_id", config);
    const blindIndex = await createBlindIndex(
      "personal_profiles.government_id",
      value,
      config.blindIndexKey,
    );
    const { error } = await client.from("personal_profiles").upsert(
      {
        user_id: userId,
        government_id_ciphertext: ciphertext,
        government_id_last4: null,
        government_id_blind_index: toPostgresBytea(blindIndex),
      },
      { onConflict: "user_id" },
    );
    if (error) throw new RequestError(500, "Unable to save the private ID value.");
    return { saved: true, last4: value.slice(-4) };
  }

  const ciphertext = await encryptField(rawValue, "medical_profiles.mental_health_notes", config);
  const { data: existing, error: readError } = await client
    .from("medical_profiles")
    .select("id")
    .eq("owner_user_id", userId)
    .is("family_member_id", null)
    .maybeSingle();
  if (readError) throw new RequestError(500, "Unable to save the private health note.");

  const result = existing
    ? await client
        .from("medical_profiles")
        .update({ mental_health_notes_ciphertext: ciphertext })
        .eq("id", existing.id)
    : await client.from("medical_profiles").insert({
        owner_user_id: userId,
        mental_health_notes_ciphertext: ciphertext,
      });
  if (result.error) throw new RequestError(500, "Unable to save the private health note.");
  return { saved: true };
}

async function readLegacyValues(
  client: ReturnType<typeof createClient>,
  userId: string,
  config: CryptoConfig,
) {
  const [{ data: personal, error: personalError }, { data: medical, error: medicalError }] =
    await Promise.all([
      client
        .from("personal_profiles")
        .select("government_id_ciphertext")
        .eq("user_id", userId)
        .maybeSingle(),
      client
        .from("medical_profiles")
        .select("mental_health_notes_ciphertext")
        .eq("owner_user_id", userId)
        .is("family_member_id", null)
        .maybeSingle(),
    ]);
  if (personalError || medicalError) throw new RequestError(500, "Unable to read private values.");

  const [governmentId, mentalHealthNotes] = await Promise.all([
    personal?.government_id_ciphertext
      ? decryptField(personal.government_id_ciphertext, "personal_profiles.government_id", config)
      : null,
    medical?.mental_health_notes_ciphertext
      ? decryptField(
          medical.mental_health_notes_ciphertext,
          "medical_profiles.mental_health_notes",
          config,
        )
      : null,
  ]);
  return {
    governmentId,
    governmentIdLast4: governmentId?.slice(-4) ?? null,
    mentalHealthNotes,
  };
}

async function saveField(
  client: ReturnType<typeof createClient>,
  userId: string,
  field: string,
  recordId: string | null,
  value: string,
  config: CryptoConfig,
) {
  const spec = writeFields[field];
  if (!spec) throw new RequestError(400, "Unsupported sensitive field.");

  const ciphertext = await encryptField(value, field, config);
  const update: Record<string, string> = {
    [spec.column]: toStoredCiphertext(ciphertext, spec.storage),
  };
  if (spec.blindIndexColumn && spec.blindIndexField) {
    const blindIndex = await createBlindIndex(spec.blindIndexField, value, config.blindIndexKey);
    update[spec.blindIndexColumn] = toPostgresBytea(blindIndex);
  }

  if (spec.table === "personal_profiles") {
    const { data: existing, error: readError } = await client
      .from("personal_profiles")
      .select("id")
      .eq("user_id", userId)
      .maybeSingle();
    if (readError) throw new RequestError(500, "Unable to save the private value.");

    const result = existing
      ? await client
          .from("personal_profiles")
          .update(update)
          .eq("id", existing.id)
          .select("id")
          .maybeSingle()
      : await client
          .from("personal_profiles")
          .insert({ user_id: userId, ...update })
          .select("id")
          .maybeSingle();
    if (result.error || !result.data) {
      throw new RequestError(500, "Unable to save the private value.");
    }
    return { saved: true };
  }

  if (!recordId || !/^[0-9a-f-]{36}$/i.test(recordId)) {
    throw new RequestError(400, "Invalid request.");
  }
  const result = await client
    .from(spec.table)
    .update(update)
    .eq("id", recordId)
    .select("id")
    .maybeSingle();
  if (result.error || !result.data) {
    throw new RequestError(404, "The private record was not found or is not accessible.");
  }
  return { saved: true };
}

async function searchExact(
  client: ReturnType<typeof createClient>,
  field: string,
  value: string,
  config: CryptoConfig,
) {
  const spec = searchableFields[field];
  if (!spec) throw new RequestError(400, "Unsupported exact-search field.");

  const index = await createBlindIndex(field, value, config.blindIndexKey);
  const { data, error } = await client
    .from(spec.table)
    .select("id")
    .eq(spec.column, toPostgresBytea(index))
    .is("deleted_at", null)
    .limit(100);
  if (error) throw new RequestError(500, "Unable to search private records.");
  return { ids: (data ?? []).map((row) => row.id) };
}

async function readField(
  client: ReturnType<typeof createClient>,
  userId: string,
  field: string,
  recordId: string | null,
  config: CryptoConfig,
) {
  const spec = writeFields[field];
  if (!spec) throw new RequestError(400, "Unsupported sensitive field.");

  const query = client.from(spec.table).select(spec.column);
  const result =
    spec.table === "personal_profiles"
      ? await query.eq("user_id", userId).maybeSingle()
      : recordId && /^[0-9a-f-]{36}$/i.test(recordId)
        ? await query.eq("id", recordId).maybeSingle()
        : null;
  if (!result) throw new RequestError(400, "Invalid request.");
  if (result.error || !result.data) {
    throw new RequestError(404, "The private record was not found or is not accessible.");
  }

  const storedValue = result.data[spec.column];
  if (storedValue === null || storedValue === undefined) return { value: null };
  if (typeof storedValue !== "string") {
    throw new RequestError(500, "Unable to read the private value.");
  }
  const ciphertext = spec.storage === "text" ? storedValue : decodeByteaCiphertext(storedValue);
  return { value: await decryptField(ciphertext, field, config) };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Cache-Control": "no-store",
      "Content-Type": "application/json",
    },
  });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405);

  try {
    const body: unknown = await request.json();
    if (!isRecord(body)) throw new RequestError(400, "Invalid request.");
    const { client, userId } = await getAuthenticatedClient(request);
    const config = getCryptoConfig();

    switch (body.action) {
      case "save_legacy": {
        if (body.field !== "government_id" && body.field !== "mental_health_notes") {
          throw new RequestError(400, "Invalid request.");
        }
        const value = requiredString(body.value, 4000).trim();
        if (!value) throw new RequestError(400, "Invalid request.");
        return jsonResponse(await saveLegacyValue(client, userId, body.field, value, config));
      }
      case "read_legacy":
        return jsonResponse(await readLegacyValues(client, userId, config));
      case "save_field": {
        const field = requiredString(body.field, 100);
        const recordId =
          body.recordId === undefined || body.recordId === null
            ? null
            : requiredString(body.recordId, 36);
        const value = requiredString(body.value, 50000);
        return jsonResponse(await saveField(client, userId, field, recordId, value, config));
      }
      case "read_field": {
        const field = requiredString(body.field, 100);
        const recordId =
          body.recordId === undefined || body.recordId === null
            ? null
            : requiredString(body.recordId, 36);
        return jsonResponse(await readField(client, userId, field, recordId, config));
      }
      case "exact_search": {
        const field = requiredString(body.field, 100);
        const value = requiredString(body.value, 1000).trim();
        if (!value) throw new RequestError(400, "Invalid request.");
        return jsonResponse(await searchExact(client, field, value, config));
      }
      default:
        throw new RequestError(400, "Unsupported operation.");
    }
  } catch (error) {
    if (error instanceof RequestError) return jsonResponse({ error: error.message }, error.status);
    console.error("Sensitive-data Edge Function failed.");
    return jsonResponse({ error: "Sensitive-data service is unavailable." }, 503);
  }
});
