import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import {
  deriveQrPinHash,
  isDefaultHospitalVisible,
  VISIBILITY_FIELDS,
  type VisibilityField,
} from "@/lib/officehealth-model";

type HospitalAllergy = {
  kind: string;
  allergen: string;
  severity: string | null;
  reaction: string | null;
};

type HospitalRow = {
  label: string;
  value: string | null;
};

export type HospitalPayload = {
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

export type HospitalResolution =
  | { status: "invalid" | "unavailable" }
  | { status: "pin_required" }
  | { status: "pin_invalid" }
  | { status: "ok"; payload: HospitalPayload; fieldsServed: string[] };

function bytesToHex(bytes: Uint8Array): string {
  let value = "";
  for (const byte of bytes) value += byte.toString(16).padStart(2, "0");
  return value;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

async function getEncryptionKey(): Promise<CryptoKey> {
  const secret = process.env["OFFICEHEALTH_DATA_ENCRYPTION_KEY"];
  if (!secret) throw new Error("Sensitive data encryption is unavailable.");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

async function encryptValue(value: string): Promise<string> {
  const key = await getEncryptionKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(value),
  );
  return `v1:${toBase64(iv)}:${toBase64(new Uint8Array(encrypted))}`;
}

async function decryptValue(value: string): Promise<string> {
  const [version, ivText, cipherText] = value.split(":");
  if (version !== "v1" || !ivText || !cipherText) throw new Error("Encrypted value is malformed.");
  const clearText = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromBase64(ivText) },
    await getEncryptionKey(),
    fromBase64(cipherText),
  );
  return new TextDecoder().decode(clearText);
}

export const saveMySensitiveValue = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        field: z.enum(["government_id", "mental_health_notes"]),
        value: z.string().trim().min(1).max(4000),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase: userDb, userId } = context;
    const value = data.field === "government_id" ? data.value.replace(/[\s-]/g, "") : data.value;
    if (data.field === "government_id" && (value.length < 4 || value.length > 64)) {
      throw new Error("Enter a valid ID value.");
    }

    const ciphertext = await encryptValue(value);
    if (data.field === "government_id") {
      const { data: existing, error: readError } = await userDb
        .from("personal_profiles")
        .select("id")
        .eq("user_id", userId)
        .maybeSingle();
      if (readError) throw new Error("Unable to save the private ID value.");

      const result = existing
        ? await userDb
            .from("personal_profiles")
            .update({ government_id_ciphertext: ciphertext, government_id_last4: value.slice(-4) })
            .eq("id", existing.id)
        : await userDb.from("personal_profiles").insert({
            user_id: userId,
            government_id_ciphertext: ciphertext,
            government_id_last4: value.slice(-4),
          });
      if (result.error) throw new Error("Unable to save the private ID value.");
      return { saved: true, last4: value.slice(-4) };
    }

    const { data: existing, error: readError } = await userDb
      .from("medical_profiles")
      .select("id")
      .eq("owner_user_id", userId)
      .is("family_member_id", null)
      .maybeSingle();
    if (readError) throw new Error("Unable to save the private health note.");

    const result = existing
      ? await userDb
          .from("medical_profiles")
          .update({ mental_health_notes_ciphertext: ciphertext })
          .eq("id", existing.id)
      : await userDb.from("medical_profiles").insert({
          owner_user_id: userId,
          mental_health_notes_ciphertext: ciphertext,
        });
    if (result.error) throw new Error("Unable to save the private health note.");
    return { saved: true };
  });

export const readMySensitiveValues = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase: userDb, userId } = context;
    const [{ data: personal, error: personalError }, { data: medical, error: medicalError }] =
      await Promise.all([
        userDb
          .from("personal_profiles")
          .select("government_id_ciphertext, government_id_last4")
          .eq("user_id", userId)
          .maybeSingle(),
        userDb
          .from("medical_profiles")
          .select("mental_health_notes_ciphertext")
          .eq("owner_user_id", userId)
          .is("family_member_id", null)
          .maybeSingle(),
      ]);
    if (personalError || medicalError) throw new Error("Unable to read private values.");

    const governmentId = personal?.government_id_ciphertext
      ? await decryptValue(personal.government_id_ciphertext)
      : null;
    const mentalHealthNotes = medical?.mental_health_notes_ciphertext
      ? await decryptValue(medical.mental_health_notes_ciphertext)
      : null;
    return {
      governmentId,
      governmentIdLast4: personal?.government_id_last4 ?? null,
      mentalHealthNotes,
    };
  });

export const inviteDirectoryEmployee = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ email: z.string().trim().email().max(254) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    const { data: isSuperAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "super_admin",
    });
    if (!isAdmin && !isSuperAdmin) throw new Error("You do not have permission to send invitations.");

    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { error } = await supabaseAdmin.auth.admin.inviteUserByEmail(data.email, {
        redirectTo: getRequestHeader("origin") ?? undefined,
      });
      if (error) {
        console.error("Employee invitation failed:", error.message);
        throw new Error("The invitation could not be sent. Check the email and try again.");
      }
      return { sent: true };
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("The invitation could not")) throw error;
      console.error("Employee invitation service unavailable.");
      throw new Error("The invitation service is temporarily unavailable.");
    }
  });

const qrResolveInput = z.object({
  token: z.string().min(40).max(128),
  pin: z.string().max(8).optional(),
  hospitalName: z.string().trim().max(120).optional(),
  reason: z.string().trim().max(240).optional(),
});

export const resolveHospitalQr = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => qrResolveInput.parse(input))
  .handler(async ({ data }): Promise<HospitalResolution> => {
    try {
      const tokenDigest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(data.token));
      const tokenHash = bytesToHex(new Uint8Array(tokenDigest));
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: found, error: tokenError } = await supabaseAdmin.rpc("consume_qr_token", {
        _token_hash: tokenHash,
      });
      if (tokenError) {
        console.error("Hospital QR validation failed.");
        return { status: "unavailable" };
      }
      const token = found[0];
      if (!token) return { status: "invalid" };

      const requestIp =
        getRequestHeader("cf-connecting-ip") ?? getRequestHeader("x-forwarded-for")?.split(",")[0]?.trim();
      const deviceInfo = getRequestHeader("user-agent")?.slice(0, 400) ?? null;
      const recordAccess = async (granted: boolean, fields: string[]) => {
        const { error } = await supabaseAdmin.from("qr_access_logs").insert({
          owner_user_id: token.owner_user_id,
          qr_token_id: token.id,
          family_member_id: token.family_member_id,
          request_ip: requestIp ?? null,
          device_info: deviceInfo,
          hospital_name: data.hospitalName ?? null,
          reason: data.reason ?? null,
          fields_served: fields,
          access_granted: granted,
        });
        if (error) console.error("Hospital QR access logging failed.");
      };

      if (token.mode === "hospital_visit" && !token.pin_hash) {
        await recordAccess(false, []);
        return { status: "invalid" };
      }
      if (token.pin_hash) {
        if (!data.pin) {
          await recordAccess(false, []);
          return { status: "pin_required" };
        }
        const candidate = await deriveQrPinHash(data.pin, token.pin_salt ?? "");
        if (candidate !== token.pin_hash) {
          await supabaseAdmin.rpc("record_qr_pin_attempt", { _token_id: token.id, _succeeded: false });
          await recordAccess(false, []);
          return { status: "pin_invalid" };
        }
        await supabaseAdmin.rpc("record_qr_pin_attempt", { _token_id: token.id, _succeeded: true });
      }

      const familyMemberId = token.family_member_id;
      const [visibilityResult, overridesResult] = await Promise.all([
        supabaseAdmin
          .from("field_visibility")
          .select("section, field_key, is_visible_via_qr")
          .eq("owner_user_id", token.owner_user_id)
          .is("family_member_id", familyMemberId),
        supabaseAdmin
          .from("qr_field_visibility")
          .select("section, field_key, is_visible")
          .eq("owner_user_id", token.owner_user_id)
          .eq("qr_token_id", token.id)
          .is("family_member_id", familyMemberId),
      ]);
      if (visibilityResult.error || overridesResult.error) {
        await recordAccess(false, []);
        return { status: "unavailable" };
      }

      const baseVisibility = new Map<string, boolean>();
      for (const row of visibilityResult.data) {
        baseVisibility.set(`${row.section}.${row.field_key}`, row.is_visible_via_qr);
      }
      const qrVisibility = new Map<string, boolean>();
      for (const row of overridesResult.data) {
        qrVisibility.set(`${row.section}.${row.field_key}`, row.is_visible);
      }
      const canShow = (field: VisibilityField) => {
        const fieldId = `${field.section}.${field.key}`;
        if (token.mode === "emergency" && !isDefaultHospitalVisible(field.section, field.key)) return false;
        if (token.visibility_profile === "emergency_only" && !isDefaultHospitalVisible(field.section, field.key)) {
          return false;
        }
        return qrVisibility.get(fieldId) ?? baseVisibility.get(fieldId) ?? isDefaultHospitalVisible(field.section, field.key);
      };

      const [familyResult, employeeResult, profileResult, medicalResult] = await Promise.all([
        familyMemberId
          ? supabaseAdmin
              .from("family_members")
              .select("full_name, relation, date_of_birth, blood_group, phone, deleted_at")
              .eq("id", familyMemberId)
              .eq("user_id", token.owner_user_id)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        familyMemberId
          ? Promise.resolve({ data: null, error: null })
          : supabaseAdmin
              .from("employees")
              .select("full_name")
              .eq("user_id", token.owner_user_id)
              .is("deleted_at", null)
              .maybeSingle(),
        familyMemberId
          ? Promise.resolve({ data: null, error: null })
          : supabaseAdmin
              .from("personal_profiles")
              .select("date_of_birth, phone, government_id_ciphertext")
              .eq("user_id", token.owner_user_id)
              .is("deleted_at", null)
              .maybeSingle(),
        supabaseAdmin
          .from("medical_profiles")
          .select("blood_group, rh_factor, organ_donor_status, disabilities, vision_hearing_aids, family_doctor_name, family_doctor_phone, family_doctor_hospital, dnr_instructions, preferred_hospital, mental_health_notes_ciphertext, family_member_id")
          .eq("owner_user_id", token.owner_user_id)
          .is("family_member_id", familyMemberId)
          .is("deleted_at", null)
          .maybeSingle(),
      ]);
      if (familyResult.error || employeeResult.error || profileResult.error || medicalResult.error) {
        await recordAccess(false, []);
        return { status: "unavailable" };
      }
      const family = familyResult.data;
      if (familyMemberId && (!family || family.deleted_at)) {
        await recordAccess(false, []);
        return { status: "invalid" };
      }

      const payload: HospitalPayload = {};
      const fieldsServed: string[] = [];
      const selfProfile = profileResult.data;
      const medical = medicalResult.data;
      if (canShow({ section: "identity", key: "full_name", label: "Full name" })) {
        if (family?.full_name) payload.name = family.full_name;
        else if (employeeResult.data?.full_name) payload.name = employeeResult.data.full_name;
        if (payload.name) fieldsServed.push("identity.full_name");
      }
      if (canShow({ section: "identity", key: "date_of_birth", label: "Date of birth" })) {
        const dateOfBirth = family?.date_of_birth ?? selfProfile?.date_of_birth ?? null;
        if (dateOfBirth) {
          payload.dateOfBirth = dateOfBirth;
          fieldsServed.push("identity.date_of_birth");
        }
      }
      if (canShow({ section: "identity", key: "phone", label: "Phone number" })) {
        const phone = family?.phone ?? selfProfile?.phone ?? null;
        if (phone) {
          payload.phone = phone;
          fieldsServed.push("identity.phone");
        }
      }
      if (canShow({ section: "identity", key: "government_id", label: "Government ID" }) && selfProfile?.government_id_ciphertext) {
        payload.governmentId = await decryptValue(selfProfile.government_id_ciphertext);
        fieldsServed.push("identity.government_id");
      }

      if (canShow({ section: "medical", key: "blood_group", label: "Blood group" })) {
        const bloodGroup = medical?.blood_group ?? family?.blood_group ?? null;
        if (bloodGroup) {
          payload.bloodGroup = bloodGroup;
          fieldsServed.push("medical.blood_group");
        }
      }
      if (medical && canShow({ section: "medical", key: "rh_factor", label: "Rh factor" }) && medical.rh_factor) {
        payload.rhFactor = medical.rh_factor;
        fieldsServed.push("medical.rh_factor");
      }
      if (medical && canShow({ section: "medical", key: "organ_donor_status", label: "Organ donor status" }) && medical.organ_donor_status) {
        payload.organDonorStatus = medical.organ_donor_status;
        fieldsServed.push("medical.organ_donor_status");
      }

      const medicalProfileId = medicalResult.data ? (await supabaseAdmin
        .from("medical_profiles")
        .select("id")
        .eq("owner_user_id", token.owner_user_id)
        .is("family_member_id", familyMemberId)
        .is("deleted_at", null)
        .maybeSingle()).data?.id : null;
      if (medicalProfileId && canShow({ section: "medical", key: "allergies", label: "Allergies" })) {
        const { data: rows, error } = await supabaseAdmin
          .from("allergies")
          .select("kind, allergen, severity, reaction")
          .eq("owner_user_id", token.owner_user_id)
          .eq("medical_profile_id", medicalProfileId)
          .is("deleted_at", null);
        if (error) {
          await recordAccess(false, fieldsServed);
          return { status: "unavailable" };
        }
        payload.allergies = rows.map((row) => ({
          kind: row.kind,
          allergen: row.allergen,
          severity: row.severity,
          reaction: row.reaction,
        }));
        fieldsServed.push("medical.allergies");
      }

      if (medicalProfileId) {
        const listRules = [
          { key: "conditions", table: "conditions", select: "condition_name, diagnosis_date, notes", target: "conditions" },
          { key: "medications", table: "medications", select: "name, dose, frequency, prescribing_doctor", target: "medications" },
          { key: "procedures", table: "procedures", select: "procedure_type, name, occurred_on, notes", target: "procedures" },
          { key: "vaccinations", table: "vaccinations", select: "vaccine, administered_on, dose_number", target: "vaccinations" },
          { key: "medical_devices", table: "medical_devices", select: "device_name, implanted_on, notes", target: "devices" },
        ] as const;
        for (const rule of listRules) {
          if (!canShow({ section: "medical", key: rule.key, label: rule.key })) continue;
          const result = await supabaseAdmin
            .from(rule.table)
            .select(rule.select)
            .eq("owner_user_id", token.owner_user_id)
            .eq("medical_profile_id", medicalProfileId)
            .is("deleted_at", null);
          if (result.error) {
            await recordAccess(false, fieldsServed);
            return { status: "unavailable" };
          }
          const rows = result.data.map((row) => ({ label: rule.key, value: Object.values(row).filter(Boolean).join(" · ") || null }));
          if (rule.target === "conditions") payload.conditions = rows;
          else if (rule.target === "medications") payload.medications = rows;
          else if (rule.target === "procedures") payload.procedures = rows;
          else if (rule.target === "vaccinations") payload.vaccinations = rows;
          else payload.devices = rows;
          fieldsServed.push(`medical.${rule.key}`);
        }
      }

      if (medical && canShow({ section: "medical", key: "disabilities", label: "Disabilities" }) && medical.disabilities) {
        payload.disabilities = medical.disabilities;
        fieldsServed.push("medical.disabilities");
      }
      if (medical && canShow({ section: "medical", key: "vision_hearing_aids", label: "Vision and hearing aids" }) && medical.vision_hearing_aids) {
        payload.visionHearingAids = medical.vision_hearing_aids;
        fieldsServed.push("medical.vision_hearing_aids");
      }
      if (medical && canShow({ section: "medical", key: "doctor_details", label: "Doctor details" })) {
        const details = [medical.family_doctor_name, medical.family_doctor_phone, medical.family_doctor_hospital].filter(
          (value): value is string => Boolean(value),
        );
        if (details.length > 0) {
          payload.doctorDetails = details;
          fieldsServed.push("medical.doctor_details");
        }
      }
      if (medical && canShow({ section: "medical", key: "dnr_instructions", label: "Special instructions" }) && medical.dnr_instructions) {
        payload.specialInstructions = medical.dnr_instructions;
        fieldsServed.push("medical.dnr_instructions");
      }
      if (medical && canShow({ section: "medical", key: "preferred_hospital", label: "Preferred hospital" }) && medical.preferred_hospital) {
        payload.preferredHospital = medical.preferred_hospital;
        fieldsServed.push("medical.preferred_hospital");
      }
      if (medical && canShow({ section: "medical", key: "mental_health_notes", label: "Mental health notes" }) && medical.mental_health_notes_ciphertext) {
        payload.mentalHealthNotes = await decryptValue(medical.mental_health_notes_ciphertext);
        fieldsServed.push("medical.mental_health_notes");
      }

      if (canShow({ section: "emergency", key: "contacts", label: "Emergency contacts" })) {
        const { data: contacts, error } = await supabaseAdmin
          .from("emergency_contacts")
          .select("name, relation, phone")
          .eq("owner_user_id", token.owner_user_id)
          .is("family_member_id", familyMemberId)
          .is("deleted_at", null)
          .order("priority_order", { ascending: true })
          .limit(10);
        if (error) {
          await recordAccess(false, fieldsServed);
          return { status: "unavailable" };
        }
        payload.emergencyContacts = contacts;
        if (contacts.length > 0) fieldsServed.push("emergency.contacts");
      }

      if (medicalProfileId && canShow({ section: "medical", key: "insurance", label: "Insurance" })) {
        const { data: policies, error } = await supabaseAdmin
          .from("insurance_policies")
          .select("provider, policy_number, tpa, valid_until, coverage")
          .eq("owner_user_id", token.owner_user_id)
          .is("family_member_id", familyMemberId)
          .is("deleted_at", null)
          .limit(5);
        if (error) {
          await recordAccess(false, fieldsServed);
          return { status: "unavailable" };
        }
        payload.insurance = policies.map((row) => ({
          label: row.provider ?? "Insurance",
          value: [row.policy_number, row.tpa, row.valid_until, row.coverage].filter(Boolean).join(" · ") || null,
        }));
        if (policies.length > 0) fieldsServed.push("medical.insurance");
      }

      await recordAccess(true, fieldsServed);
      return { status: "ok", payload, fieldsServed };
    } catch (error) {
      console.error("Hospital QR resolution failed:", error instanceof Error ? error.message : "unknown error");
      return { status: "unavailable" };
    }
  });