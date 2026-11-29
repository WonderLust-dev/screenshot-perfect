import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabase } from "@/integrations/supabase/client";

const hospitalAllergySchema = z.object({
  kind: z.string(),
  allergen: z.string(),
  severity: z.string().nullable(),
  reaction: z.string().nullable(),
});

const hospitalRowSchema = z.object({
  label: z.string(),
  value: z.string().nullable(),
});

const hospitalPayloadSchema = z
  .object({
    name: z.string(),
    dateOfBirth: z.string(),
    phone: z.string(),
    governmentId: z.string(),
    bloodGroup: z.string(),
    rhFactor: z.string(),
    organDonorStatus: z.string(),
    allergies: z.array(hospitalAllergySchema),
    conditions: z.array(hospitalRowSchema),
    medications: z.array(hospitalRowSchema),
    procedures: z.array(hospitalRowSchema),
    vaccinations: z.array(hospitalRowSchema),
    devices: z.array(hospitalRowSchema),
    disabilities: z.string(),
    visionHearingAids: z.string(),
    doctorDetails: z.array(z.string()),
    insurance: z.array(hospitalRowSchema),
    specialInstructions: z.string(),
    preferredHospital: z.string(),
    mentalHealthNotes: z.string(),
    emergencyContacts: z.array(
      z.object({ name: z.string(), relation: z.string().nullable(), phone: z.string() }),
    ),
  })
  .partial();

const hospitalResolutionSchema = z.discriminatedUnion("status", [
  z.object({ status: z.enum(["invalid", "unavailable"]) }),
  z.object({ status: z.literal("pin_required") }),
  z.object({ status: z.literal("pin_invalid") }),
  z.object({
    status: z.literal("ok"),
    payload: hospitalPayloadSchema,
    fieldsServed: z.array(z.string()),
  }),
]);

export type HospitalPayload = z.infer<typeof hospitalPayloadSchema>;
export type HospitalResolution = z.infer<typeof hospitalResolutionSchema>;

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
    const value = data.field === "government_id" ? data.value.replace(/[\s-]/g, "") : data.value;
    if (data.field === "government_id" && (value.length < 4 || value.length > 64)) {
      throw new Error("Enter a valid ID value.");
    }

    const { data: result, error } = await context.supabase.functions.invoke(
      "officehealth-sensitive-data",
      { body: { action: "save_legacy", field: data.field, value } },
    );
    const parsed = z
      .object({ saved: z.literal(true), last4: z.string().optional() })
      .safeParse(result);
    if (error || !parsed.success) {
      throw new Error(
        data.field === "government_id"
          ? "Unable to save the private ID value."
          : "Unable to save the private health note.",
      );
    }
    return parsed.data;
  });

export const readMySensitiveValues = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.functions.invoke("officehealth-sensitive-data", {
      body: { action: "read_legacy" },
    });
    const parsed = z
      .object({
        governmentId: z.string().nullable(),
        governmentIdLast4: z.string().nullable(),
        mentalHealthNotes: z.string().nullable(),
      })
      .safeParse(data);
    if (error || !parsed.success) throw new Error("Unable to read private values.");
    return parsed.data;
  });

export const saveMyEncryptedField = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        field: z.string().min(1).max(100),
        recordId: z.string().uuid().optional(),
        value: z.string().min(1).max(50000),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.functions.invoke(
      "officehealth-sensitive-data",
      {
        body: {
          action: "save_field",
          field: data.field,
          recordId: data.recordId,
          value: data.value,
        },
      },
    );
    const parsed = z.object({ saved: z.literal(true) }).safeParse(result);
    if (error || !parsed.success) throw new Error("Unable to save the private value.");
    return parsed.data;
  });

export const readMyEncryptedField = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        field: z.string().min(1).max(100),
        recordId: z.string().uuid().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.functions.invoke(
      "officehealth-sensitive-data",
      {
        body: {
          action: "read_field",
          field: data.field,
          recordId: data.recordId,
        },
      },
    );
    const parsed = z.object({ value: z.string().nullable() }).safeParse(result);
    if (error || !parsed.success) throw new Error("Unable to read the private value.");
    return parsed.data;
  });

export const searchMyEncryptedField = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        field: z.string().min(1).max(100),
        value: z.string().trim().min(1).max(1000),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.functions.invoke(
      "officehealth-sensitive-data",
      { body: { action: "exact_search", field: data.field, value: data.value } },
    );
    const parsed = z.object({ ids: z.array(z.string().uuid()).max(100) }).safeParse(result);
    if (error || !parsed.success) throw new Error("Unable to search private records.");
    return parsed.data;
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
    if (!isAdmin && !isSuperAdmin)
      throw new Error("You do not have permission to send invitations.");

    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { error } = await supabaseAdmin.auth.admin.inviteUserByEmail(data.email, {
        redirectTo: getRequestHeader("origin") ?? undefined,
      });
      if (error) {
        console.error("Employee invitation failed.");
        throw new Error("The invitation could not be sent. Check the email and try again.");
      }
      return { sent: true };
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("The invitation could not"))
        throw error;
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
    const { data: result, error } = await supabase.functions.invoke("resolve-hospital-qr", {
      body: data,
    });
    const parsed = hospitalResolutionSchema.safeParse(result);
    if (error || !parsed.success) {
      console.error("Hospital QR resolution failed.");
      return { status: "unavailable" };
    }
    return parsed.data;
  });
