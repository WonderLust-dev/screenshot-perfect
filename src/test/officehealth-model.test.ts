import { describe, expect, it } from "vitest";

import {
  deriveQrPinHash,
  generateQrToken,
  isDefaultHospitalVisible,
  parseEmployeeCsv,
  validateQrSettings,
  VISIBILITY_FIELDS,
} from "@/lib/officehealth-model";

describe("OfficeHealth sharing rules", () => {
  it("defaults only blood group, allergies, and emergency contacts to hospital-visible", () => {
    const defaultVisible = VISIBILITY_FIELDS.filter((field) =>
      isDefaultHospitalVisible(field.section, field.key),
    ).map((field) => `${field.section}.${field.key}`);

    expect(defaultVisible.sort()).toEqual([
      "emergency.contacts",
      "medical.allergies",
      "medical.blood_group",
    ]);
  });

  it("requires a 4–8 digit PIN for hospital visit links and none for emergency links", () => {
    expect(validateQrSettings("hospital_visit", "1234")).toBeNull();
    expect(validateQrSettings("hospital_visit", "123")).not.toBeNull();
    expect(validateQrSettings("emergency", "")).toBeNull();
    expect(validateQrSettings("emergency", "1234")).not.toBeNull();
  });

  it("generates a non-guessable 32-byte QR token and derives a salted PIN hash", async () => {
    const token = generateQrToken();
    expect(token).toHaveLength(64);
    expect(token).toMatch(/^[a-f0-9]{64}$/);

    const first = await deriveQrPinHash("4321", "00112233445566778899aabbccddeeff");
    const second = await deriveQrPinHash("4321", "ffeeddccbbaa99887766554433221100");
    expect(first).toHaveLength(64);
    expect(first).not.toBe(second);
  });
});

describe("Employee CSV import", () => {
  it("parses quoted commas and normalizes email addresses", () => {
    const result = parseEmployeeCsv(
      'employee_id,full_name,email,department\nE-01,"Singh, Manish",MANISH@example.com,People',
    );

    expect(result.errors).toEqual([]);
    expect(result.rows).toEqual([
      {
        employee_id: "E-01",
        full_name: "Singh, Manish",
        email: "manish@example.com",
        phone: null,
        department: "People",
        designation: null,
        joining_date: null,
        location: null,
        manager: null,
      },
    ]);
  });
});