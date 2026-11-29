import { createClient } from "npm:@supabase/supabase-js@2";

import {
  decodeByteaCiphertext,
  decryptField,
  parseJsonRecord,
  type CryptoConfig,
} from "../_shared/crypto.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const defaultVisibleFields = new Set([
  "medical.blood_group",
  "medical.allergies",
  "emergency.contacts",
]);

type JsonRecord = Record<string, unknown>;
type HospitalAllergy = {
  kind: string;
  allergen: string;
  severity: string | null;
  reaction: string | null;
};
type HospitalRow = { label: string; value: string | null };
type HospitalPayload = {
  name?: string;
  dateOfBirth?: string;
  phone?: string;
  governmentId?: string;
  bloodGroup?: string;
  rhFactor?: string;
  organDonorStatus?: string;
  allergies?: HospitalAllergy[];
  conditions?: HospitalRow[];
  medications?: HospitalRow[];
  procedures?: HospitalRow[];
  vaccinations?: HospitalRow[];
  devices?: HospitalRow[];
  disabilities?: string;
  visionHearingAids?: string;
  doctorDetails?: string[];
  insurance?: HospitalRow[];
  specialInstructions?: string;
  preferredHospital?: string;
  mentalHealthNotes?: string;
  emergencyContacts?: Array<{ name: string; relation: string | null; phone: string }>;
};

class ServiceUnavailable extends Error {}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function fromHex(value: string): Uint8Array {
  if (value.length % 2 !== 0 || !/^[a-f0-9]*$/i.test(value)) {
    throw new Error("Invalid hash value.");
  }
  const bytes = new Uint8Array(value.length / 2);
  for (let index = 0; index < value.length; index += 2) {
    bytes[index / 2] = Number.parseInt(value.slice(index, index + 2), 16);
  }
  return bytes;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function constantTimeEqual(left: string, right: string): boolean {
  const a = fromHex(left);
  const b = fromHex(right);
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) difference |= a[index] ^ b[index];
  return difference === 0;
}

async function hashQrToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return toHex(new Uint8Array(digest));
}

async function deriveQrPinHash(pin: string, saltHex: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, [
    "deriveBits",
  ]);
  const derived = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: fromHex(saltHex), iterations: 120_000, hash: "SHA-256" },
    key,
    256,
  );
  return toHex(new Uint8Array(derived));
}

function getCryptoConfig(): CryptoConfig {
  const rawKeys = Deno.env.get("OFFICEHEALTH_DATA_ENCRYPTION_KEYS");
  const activeKeyVersion = Deno.env.get("OFFICEHEALTH_ACTIVE_KEY_VERSION");
  const blindIndexKey = Deno.env.get("OFFICEHEALTH_BLIND_INDEX_KEY");
  if (!rawKeys || !activeKeyVersion || !blindIndexKey) {
    throw new ServiceUnavailable();
  }

  let parsedKeys: unknown;
  try {
    parsedKeys = JSON.parse(rawKeys);
  } catch {
    throw new ServiceUnavailable();
  }
  if (!isRecord(parsedKeys) || !Object.values(parsedKeys).every((key) => typeof key === "string")) {
    throw new ServiceUnavailable();
  }

  return {
    encryptionKeys: parsedKeys as Record<string, string>,
    activeKeyVersion,
    blindIndexKey,
    legacyEncryptionKey: Deno.env.get("OFFICEHEALTH_LEGACY_DATA_ENCRYPTION_KEY"),
  };
}

function getAdminClient() {
  const url = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceRoleKey) throw new ServiceUnavailable();
  return createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Cache-Control": "no-store",
      "Content-Type": "application/json",
    },
  });
}

function isDefaultHospitalVisible(section: string, key: string): boolean {
  return defaultVisibleFields.has(`${section}.${key}`);
}

function valueAsString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function getStringField(record: JsonRecord | null, field: string): string | null {
  return record ? valueAsString(record[field]) : null;
}

async function decryptText(
  value: unknown,
  context: string,
  config: CryptoConfig,
): Promise<string | null> {
  if (typeof value !== "string" || value.length === 0) return null;
  return decryptField(value, context, config);
}

async function decryptBytea(
  value: unknown,
  context: string,
  config: CryptoConfig,
): Promise<string | null> {
  if (typeof value !== "string" || value.length === 0) return null;
  return decryptField(decodeByteaCiphertext(value), context, config);
}

async function decryptJsonBytea(
  value: unknown,
  context: string,
  config: CryptoConfig,
): Promise<JsonRecord | null> {
  const plaintext = await decryptBytea(value, context, config);
  return plaintext === null ? null : parseJsonRecord(plaintext);
}

async function hashAndResolve(request: Request) {
  const body: unknown = await request.json();
  if (
    !isRecord(body) ||
    typeof body.token !== "string" ||
    body.token.length < 40 ||
    body.token.length > 128
  ) {
    return response({ status: "invalid" });
  }
  if (body.pin !== undefined && (typeof body.pin !== "string" || body.pin.length > 8)) {
    return response({ status: "invalid" });
  }
  const pin = typeof body.pin === "string" ? body.pin : "";
  const config = getCryptoConfig();
  const admin = getAdminClient();

  const tokenHash = await hashQrToken(body.token);
  const { data: found, error: tokenError } = await admin.rpc("consume_qr_token", {
    _token_hash: tokenHash,
  });
  if (tokenError) return response({ status: "unavailable" });
  const token = found?.[0];
  if (!token) return response({ status: "invalid" });

  const requestIp =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const deviceInfo = request.headers.get("user-agent")?.slice(0, 400) ?? null;
  const recordAccess = async (granted: boolean, fields: string[]) => {
    const { error } = await admin.from("qr_access_logs").insert({
      owner_user_id: token.owner_user_id,
      qr_token_id: token.id,
      family_member_id: token.family_member_id,
      request_ip: requestIp ?? null,
      device_info: deviceInfo,
      hospital_name: null,
      reason: null,
      fields_served: fields,
      access_granted: granted,
    });
    if (error) console.error("Hospital QR access logging failed.");
  };

  if (token.mode === "hospital_visit" && !token.pin_hash) {
    await recordAccess(false, []);
    return response({ status: "invalid" });
  }
  if (token.pin_hash) {
    if (!pin) {
      await recordAccess(false, []);
      return response({ status: "pin_required" });
    }
    const candidate = await deriveQrPinHash(pin, token.pin_salt ?? "");
    if (!constantTimeEqual(candidate, token.pin_hash)) {
      await admin.rpc("record_qr_pin_attempt", { _token_id: token.id, _succeeded: false });
      await recordAccess(false, []);
      return response({ status: "pin_invalid" });
    }
    await admin.rpc("record_qr_pin_attempt", { _token_id: token.id, _succeeded: true });
  }

  const familyMemberId = token.family_member_id;
  const [visibilityResult, overridesResult] = await Promise.all([
    admin
      .from("field_visibility")
      .select("section, field_key, is_visible_via_qr")
      .eq("owner_user_id", token.owner_user_id)
      .is("family_member_id", familyMemberId),
    admin
      .from("qr_field_visibility")
      .select("section, field_key, is_visible")
      .eq("owner_user_id", token.owner_user_id)
      .eq("qr_token_id", token.id)
      .is("family_member_id", familyMemberId),
  ]);
  if (visibilityResult.error || overridesResult.error) {
    await recordAccess(false, []);
    return response({ status: "unavailable" });
  }

  const baseVisibility = new Map<string, boolean>();
  for (const row of visibilityResult.data) {
    baseVisibility.set(`${row.section}.${row.field_key}`, row.is_visible_via_qr);
  }
  const qrVisibility = new Map<string, boolean>();
  for (const row of overridesResult.data) {
    qrVisibility.set(`${row.section}.${row.field_key}`, row.is_visible);
  }
  const canShow = (section: string, key: string) => {
    const fieldId = `${section}.${key}`;
    if (token.mode === "emergency" && !isDefaultHospitalVisible(section, key)) return false;
    if (token.visibility_profile === "emergency_only" && !isDefaultHospitalVisible(section, key)) {
      return false;
    }
    return (
      qrVisibility.get(fieldId) ??
      baseVisibility.get(fieldId) ??
      isDefaultHospitalVisible(section, key)
    );
  };

  const [familyResult, employeeResult, profileResult, medicalResult] = await Promise.all([
    familyMemberId
      ? admin
          .from("family_members")
          .select(
            "full_name_ciphertext, date_of_birth_ciphertext, phone_ciphertext, medical_details_ciphertext, deleted_at",
          )
          .eq("id", familyMemberId)
          .eq("user_id", token.owner_user_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    familyMemberId
      ? Promise.resolve({ data: null, error: null })
      : admin
          .from("employees")
          .select("full_name_ciphertext")
          .eq("user_id", token.owner_user_id)
          .is("deleted_at", null)
          .maybeSingle(),
    familyMemberId
      ? Promise.resolve({ data: null, error: null })
      : admin
          .from("personal_profiles")
          .select("date_of_birth_ciphertext, phone_ciphertext, government_id_ciphertext")
          .eq("user_id", token.owner_user_id)
          .is("deleted_at", null)
          .maybeSingle(),
    admin
      .from("medical_profiles")
      .select(
        "id, medical_details_ciphertext, family_doctor_phone_ciphertext, mental_health_notes_ciphertext, family_member_id",
      )
      .eq("owner_user_id", token.owner_user_id)
      .is("family_member_id", familyMemberId)
      .is("deleted_at", null)
      .maybeSingle(),
  ]);
  if (familyResult.error || employeeResult.error || profileResult.error || medicalResult.error) {
    await recordAccess(false, []);
    return response({ status: "unavailable" });
  }
  if (familyMemberId && (!familyResult.data || familyResult.data.deleted_at)) {
    await recordAccess(false, []);
    return response({ status: "invalid" });
  }

  const family = familyResult.data;
  const selfProfile = profileResult.data;
  const medical = medicalResult.data;
  const [
    familyName,
    familyBirthDate,
    familyPhone,
    familyDetails,
    employeeName,
    dateOfBirth,
    phone,
    governmentId,
    medicalDetails,
    doctorPhone,
    mentalHealthNotes,
  ] = await Promise.all([
    decryptBytea(family?.full_name_ciphertext, "family_members.full_name", config),
    decryptBytea(family?.date_of_birth_ciphertext, "family_members.date_of_birth", config),
    decryptBytea(family?.phone_ciphertext, "family_members.phone", config),
    decryptJsonBytea(family?.medical_details_ciphertext, "family_members.medical_details", config),
    decryptBytea(employeeResult.data?.full_name_ciphertext, "employees.full_name", config),
    decryptBytea(selfProfile?.date_of_birth_ciphertext, "personal_profiles.date_of_birth", config),
    decryptBytea(selfProfile?.phone_ciphertext, "personal_profiles.phone", config),
    decryptText(selfProfile?.government_id_ciphertext, "personal_profiles.government_id", config),
    decryptJsonBytea(
      medical?.medical_details_ciphertext,
      "medical_profiles.medical_details",
      config,
    ),
    decryptBytea(
      medical?.family_doctor_phone_ciphertext,
      "medical_profiles.family_doctor_phone",
      config,
    ),
    decryptText(
      medical?.mental_health_notes_ciphertext,
      "medical_profiles.mental_health_notes",
      config,
    ),
  ]);

  const payload: HospitalPayload = {};
  const fieldsServed: string[] = [];
  if (canShow("identity", "full_name")) {
    const name = familyName ?? employeeName;
    if (name) {
      payload.name = name;
      fieldsServed.push("identity.full_name");
    }
  }
  if (canShow("identity", "date_of_birth")) {
    const birthDate = familyBirthDate ?? dateOfBirth;
    if (birthDate) {
      payload.dateOfBirth = birthDate;
      fieldsServed.push("identity.date_of_birth");
    }
  }
  if (canShow("identity", "phone")) {
    const phoneValue = familyPhone ?? phone;
    if (phoneValue) {
      payload.phone = phoneValue;
      fieldsServed.push("identity.phone");
    }
  }
  if (canShow("identity", "government_id") && governmentId) {
    payload.governmentId = governmentId;
    fieldsServed.push("identity.government_id");
  }

  const familyBloodGroup = getStringField(familyDetails, "blood_group");
  const bloodGroup = getStringField(medicalDetails, "blood_group") ?? familyBloodGroup;
  if (canShow("medical", "blood_group") && bloodGroup) {
    payload.bloodGroup = bloodGroup;
    fieldsServed.push("medical.blood_group");
  }
  const fieldMappings: Array<[string, keyof HospitalPayload, string]> = [
    ["rh_factor", "rhFactor", "rh_factor"],
    ["organ_donor_status", "organDonorStatus", "organ_donor_status"],
    ["disabilities", "disabilities", "disabilities"],
    ["vision_hearing_aids", "visionHearingAids", "vision_hearing_aids"],
    ["dnr_instructions", "specialInstructions", "dnr_instructions"],
    ["preferred_hospital", "preferredHospital", "preferred_hospital"],
  ];
  for (const [field, payloadKey, dataKey] of fieldMappings) {
    const value = getStringField(medicalDetails, dataKey);
    if (value && canShow("medical", field)) {
      Object.assign(payload, { [payloadKey]: value });
      fieldsServed.push(`medical.${field}`);
    }
  }
  if (canShow("medical", "doctor_details")) {
    const doctorDetails = [
      getStringField(medicalDetails, "family_doctor_name"),
      getStringField(medicalDetails, "family_doctor_phone") ?? doctorPhone,
      getStringField(medicalDetails, "family_doctor_hospital"),
    ].filter((value): value is string => value !== null);
    if (doctorDetails.length) {
      payload.doctorDetails = doctorDetails;
      fieldsServed.push("medical.doctor_details");
    }
  }
  if (canShow("medical", "mental_health_notes") && mentalHealthNotes) {
    payload.mentalHealthNotes = mentalHealthNotes;
    fieldsServed.push("medical.mental_health_notes");
  }

  const medicalProfileId = medical?.id ?? null;
  if (medicalProfileId && canShow("medical", "allergies")) {
    const { data: rows, error } = await admin
      .from("allergies")
      .select("sensitive_details_ciphertext")
      .eq("owner_user_id", token.owner_user_id)
      .eq("medical_profile_id", medicalProfileId)
      .is("deleted_at", null);
    if (error) {
      await recordAccess(false, fieldsServed);
      return response({ status: "unavailable" });
    }
    const allergies = await Promise.all(
      rows.map(async (row) =>
        decryptJsonBytea(row.sensitive_details_ciphertext, "allergies.details", config),
      ),
    );
    payload.allergies = allergies
      .filter((row): row is JsonRecord => row !== null)
      .map((row) => ({
        kind: valueAsString(row.kind) ?? "other",
        allergen: valueAsString(row.allergen) ?? "",
        severity: valueAsString(row.severity),
        reaction: valueAsString(row.reaction),
      }))
      .filter((row) => row.allergen.length > 0);
    if (payload.allergies.length) fieldsServed.push("medical.allergies");
  }

  const listRules = [
    { key: "conditions", table: "conditions", context: "conditions.details" },
    { key: "medications", table: "medications", context: "medications.details" },
    { key: "procedures", table: "procedures", context: "procedures.details" },
    { key: "vaccinations", table: "vaccinations", context: "vaccinations.details" },
    { key: "medical_devices", table: "medical_devices", context: "medical_devices.details" },
  ] as const;
  if (medicalProfileId) {
    for (const rule of listRules) {
      if (!canShow("medical", rule.key)) continue;
      const { data: rows, error } = await admin
        .from(rule.table)
        .select("sensitive_details_ciphertext")
        .eq("owner_user_id", token.owner_user_id)
        .eq("medical_profile_id", medicalProfileId)
        .is("deleted_at", null);
      if (error) {
        await recordAccess(false, fieldsServed);
        return response({ status: "unavailable" });
      }
      const records = await Promise.all(
        rows.map((row) => decryptJsonBytea(row.sensitive_details_ciphertext, rule.context, config)),
      );
      const values = records
        .filter((record): record is JsonRecord => record !== null)
        .map((record) => ({
          label: rule.key,
          value:
            Object.values(record)
              .filter(
                (item): item is string | number =>
                  typeof item === "string" || typeof item === "number",
              )
              .map(String)
              .filter(Boolean)
              .join(" · ") || null,
        }));
      if (rule.key === "conditions") payload.conditions = values;
      else if (rule.key === "medications") payload.medications = values;
      else if (rule.key === "procedures") payload.procedures = values;
      else if (rule.key === "vaccinations") payload.vaccinations = values;
      else payload.devices = values;
      if (values.length) fieldsServed.push(`medical.${rule.key}`);
    }
  }

  if (canShow("emergency", "contacts")) {
    const { data: contacts, error } = await admin
      .from("emergency_contacts")
      .select("name_ciphertext, relation_ciphertext, phone_ciphertext")
      .eq("owner_user_id", token.owner_user_id)
      .is("family_member_id", familyMemberId)
      .is("deleted_at", null)
      .order("priority_order", { ascending: true })
      .limit(10);
    if (error) {
      await recordAccess(false, fieldsServed);
      return response({ status: "unavailable" });
    }
    const encryptedContacts = await Promise.all(
      contacts.map(async (contact) => {
        const [name, relation, contactPhone] = await Promise.all([
          decryptBytea(contact.name_ciphertext, "emergency_contacts.name", config),
          decryptBytea(contact.relation_ciphertext, "emergency_contacts.relation", config),
          decryptBytea(contact.phone_ciphertext, "emergency_contacts.phone", config),
        ]);
        return name && contactPhone ? { name, relation, phone: contactPhone } : null;
      }),
    );
    payload.emergencyContacts = encryptedContacts.filter(
      (contact): contact is { name: string; relation: string | null; phone: string } =>
        contact !== null,
    );
    if (payload.emergencyContacts.length) fieldsServed.push("emergency.contacts");
  }

  if (medicalProfileId && canShow("medical", "insurance")) {
    const { data: policies, error } = await admin
      .from("insurance_policies")
      .select("sensitive_details_ciphertext")
      .eq("owner_user_id", token.owner_user_id)
      .is("family_member_id", familyMemberId)
      .is("deleted_at", null)
      .limit(5);
    if (error) {
      await recordAccess(false, fieldsServed);
      return response({ status: "unavailable" });
    }
    const records = await Promise.all(
      policies.map((policy) =>
        decryptJsonBytea(policy.sensitive_details_ciphertext, "insurance_policies.details", config),
      ),
    );
    payload.insurance = records
      .filter((record): record is JsonRecord => record !== null)
      .map((record) => ({
        label: valueAsString(record.provider) ?? "Insurance",
        value:
          [record.policy_number, record.tpa, record.valid_until, record.coverage]
            .filter(
              (value): value is string | number =>
                typeof value === "string" || typeof value === "number",
            )
            .map(String)
            .filter(Boolean)
            .join(" · ") || null,
      }));
    if (payload.insurance.length) fieldsServed.push("medical.insurance");
  }

  await recordAccess(true, fieldsServed);
  return response({ status: "ok", payload, fieldsServed });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return response({ status: "unavailable" }, 405);

  try {
    return await hashAndResolve(request);
  } catch (error) {
    if (!(error instanceof ServiceUnavailable)) {
      console.error("Hospital QR resolution failed.");
    }
    return response({ status: "unavailable" });
  }
});
