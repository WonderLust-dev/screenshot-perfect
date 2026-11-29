export type QrMode = "emergency" | "hospital_visit";
export type VisibilityPreset =
  | "emergency_only"
  | "standard_hospital_visit"
  | "full_disclosure"
  | "custom";

export type VisibilityField = {
  section: "identity" | "medical" | "emergency";
  key: string;
  label: string;
};

export const VISIBILITY_FIELDS: VisibilityField[] = [
  { section: "identity", key: "full_name", label: "Full name" },
  { section: "identity", key: "date_of_birth", label: "Date of birth" },
  { section: "identity", key: "phone", label: "Phone number" },
  { section: "identity", key: "government_id", label: "Government ID" },
  { section: "medical", key: "blood_group", label: "Blood group" },
  { section: "medical", key: "rh_factor", label: "Rh factor" },
  { section: "medical", key: "organ_donor_status", label: "Organ donor status" },
  { section: "medical", key: "allergies", label: "Allergies" },
  { section: "medical", key: "conditions", label: "Chronic conditions" },
  { section: "medical", key: "medications", label: "Current medications" },
  { section: "medical", key: "procedures", label: "Surgeries and hospitalizations" },
  { section: "medical", key: "vaccinations", label: "Vaccinations" },
  { section: "medical", key: "medical_devices", label: "Implants and devices" },
  { section: "medical", key: "disabilities", label: "Disabilities" },
  { section: "medical", key: "vision_hearing_aids", label: "Vision and hearing aids" },
  { section: "medical", key: "doctor_details", label: "Doctor details" },
  { section: "medical", key: "insurance", label: "Insurance" },
  { section: "medical", key: "dnr_instructions", label: "Special instructions" },
  { section: "medical", key: "preferred_hospital", label: "Preferred hospital" },
  { section: "medical", key: "mental_health_notes", label: "Mental health notes" },
  { section: "emergency", key: "contacts", label: "Emergency contacts" },
];

const DEFAULT_VISIBLE_FIELDS = new Set([
  "medical.blood_group",
  "medical.allergies",
  "emergency.contacts",
]);

const STANDARD_VISIBLE_FIELDS = new Set([
  "identity.full_name",
  "identity.date_of_birth",
  "medical.blood_group",
  "medical.rh_factor",
  "medical.allergies",
  "medical.conditions",
  "medical.medications",
  "medical.dnr_instructions",
  "medical.preferred_hospital",
  "emergency.contacts",
]);

export function visibilityFieldId(field: VisibilityField): string {
  return `${field.section}.${field.key}`;
}

export function isDefaultHospitalVisible(section: string, key: string): boolean {
  return DEFAULT_VISIBLE_FIELDS.has(`${section}.${key}`);
}

export function isPresetFieldVisible(preset: VisibilityPreset, field: VisibilityField): boolean {
  const fieldId = visibilityFieldId(field);
  if (preset === "emergency_only") return DEFAULT_VISIBLE_FIELDS.has(fieldId);
  if (preset === "standard_hospital_visit") return STANDARD_VISIBLE_FIELDS.has(fieldId);
  if (preset === "full_disclosure") return true;
  return isDefaultHospitalVisible(field.section, field.key);
}

export function validateQrSettings(mode: QrMode, pin: string): string | null {
  if (mode === "hospital_visit" && !/^\d{4,8}$/.test(pin)) {
    return "Hospital visit links need a 4–8 digit PIN.";
  }
  if (mode === "emergency" && pin.length > 0) {
    return "Emergency links do not use a PIN.";
  }
  return null;
}

export function generateQrToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let token = "";
  for (const byte of bytes) token += byte.toString(16).padStart(2, "0");
  return token;
}

export async function hashQrToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return toHex(new Uint8Array(digest));
}

export async function deriveQrPinHash(pin: string, saltHex: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(pin),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: fromHex(saltHex),
      iterations: 120_000,
      hash: "SHA-256",
    },
    key,
    256,
  );
  return toHex(new Uint8Array(derived));
}

function toHex(bytes: Uint8Array): string {
  let value = "";
  for (const byte of bytes) value += byte.toString(16).padStart(2, "0");
  return value;
}

function fromHex(value: string): Uint8Array {
  if (!/^(?:[0-9a-f]{2})+$/i.test(value)) throw new Error("Invalid hexadecimal value");
  const bytes = new Uint8Array(value.length / 2);
  for (let index = 0; index < bytes.length; index += 1) {
    const pair = value.slice(index * 2, index * 2 + 2);
    bytes[index] = Number.parseInt(pair, 16);
  }
  return bytes;
}

export type EmployeeImportRow = {
  employee_id: string;
  full_name: string;
  email: string;
  phone: string | null;
  department: string | null;
  designation: string | null;
  joining_date: string | null;
  location: string | null;
  manager: string | null;
};

export function parseEmployeeCsv(csv: string): { rows: EmployeeImportRow[]; errors: string[] } {
  const parsedRows = parseCsvRows(csv);
  const headerRow = parsedRows[0];
  if (!headerRow || headerRow.length === 0) {
    return { rows: [], errors: ["The CSV file is empty."] };
  }

  const headers = headerRow.map((header) => header.trim().toLowerCase().replace(/[\s-]+/g, "_"));
  const requiredHeaders = ["employee_id", "full_name", "email"];
  const missingHeaders = requiredHeaders.filter((header) => !headers.includes(header));
  if (missingHeaders.length > 0) {
    return { rows: [], errors: [`Missing columns: ${missingHeaders.join(", ")}`] };
  }

  const errors: string[] = [];
  const rows: EmployeeImportRow[] = [];
  for (const [index, values] of parsedRows.slice(1).entries()) {
    if (values.every((value) => value.trim() === "")) continue;
    const valueFor = (key: string) => {
      const position = headers.indexOf(key);
      return position < 0 ? "" : (values[position] ?? "").trim();
    };
    const employeeId = valueFor("employee_id");
    const fullName = valueFor("full_name");
    const email = valueFor("email");
    if (!employeeId || !fullName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.push(`Row ${index + 2}: employee ID, full name, and a valid email are required.`);
      continue;
    }
    rows.push({
      employee_id: employeeId,
      full_name: fullName,
      email: email.toLowerCase(),
      phone: valueFor("phone") || null,
      department: valueFor("department") || null,
      designation: valueFor("designation") || null,
      joining_date: valueFor("joining_date") || null,
      location: valueFor("location") || null,
      manager: valueFor("manager") || null,
    });
  }
  return { rows, errors };
}

export function employeesToCsv(
  employees: Array<Pick<EmployeeImportRow, "employee_id" | "full_name" | "email" | "phone" | "department" | "designation" | "joining_date" | "location" | "manager">>,
): string {
  const columns = [
    "employee_id",
    "full_name",
    "email",
    "phone",
    "department",
    "designation",
    "joining_date",
    "location",
    "manager",
  ] as const;
  const escape = (value: string | null) => `"${(value ?? "").replace(/"/g, '""')}"`;
  return [
    columns.join(","),
    ...employees.map((employee) => columns.map((column) => escape(employee[column])).join(",")),
  ].join("\r\n");
}

function parseCsvRows(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = "";
  let quoted = false;
  const source = csv.replace(/^\uFEFF/, "");

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index] ?? "";
    const nextCharacter = source[index + 1] ?? "";
    if (character === '"' && quoted && nextCharacter === '"') {
      value += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === "," && !quoted) {
      row.push(value);
      value = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      row.push(value);
      if (row.some((cell) => cell.trim() !== "")) rows.push(row);
      row = [];
      value = "";
      if (character === "\r" && nextCharacter === "\n") index += 1;
    } else {
      value += character;
    }
  }

  row.push(value);
  if (row.some((cell) => cell.trim() !== "")) rows.push(row);
  return rows;
}