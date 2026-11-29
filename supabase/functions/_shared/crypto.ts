export type CryptoConfig = {
  encryptionKeys: Record<string, string>;
  activeKeyVersion: string;
  blindIndexKey: string;
  legacyEncryptionKey?: string;
};

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

function decodeBase64(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(normalized)) {
    throw new Error("Invalid encoded value.");
  }
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function encodeBase64Url(value: Uint8Array): string {
  let binary = "";
  for (const byte of value) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function toHex(value: Uint8Array): string {
  return Array.from(value, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function toArrayBuffer(value: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(value.byteLength);
  copy.set(value);
  return copy.buffer;
}

function fromHex(value: string): Uint8Array {
  if (value.length % 2 !== 0 || !/^[a-f0-9]*$/i.test(value)) {
    throw new Error("Invalid bytea value.");
  }

  const bytes = new Uint8Array(value.length / 2);
  for (let index = 0; index < value.length; index += 2) {
    bytes[index / 2] = Number.parseInt(value.slice(index, index + 2), 16);
  }
  return bytes;
}

function validateKeyId(value: string): void {
  if (!/^[A-Za-z0-9_-]{1,32}$/.test(value)) {
    throw new Error("Invalid encryption key version.");
  }
}

async function importAesKey(rawKey: Uint8Array): Promise<CryptoKey> {
  if (rawKey.byteLength !== 32) throw new Error("AES-256 keys must be 32 bytes.");
  return crypto.subtle.importKey("raw", toArrayBuffer(rawKey), { name: "AES-GCM" }, false, [
    "encrypt",
    "decrypt",
  ]);
}

function getEncryptionKey(config: CryptoConfig, version: string): Promise<CryptoKey> {
  if (!Object.hasOwn(config.encryptionKeys, version)) {
    throw new Error("Ciphertext key version is unavailable.");
  }
  const encoded = config.encryptionKeys[version];
  if (!encoded) throw new Error("Ciphertext key version is unavailable.");
  return importAesKey(decodeBase64(encoded));
}

function getContextData(version: string, keyId: string, context: string): Uint8Array {
  if (!context) throw new Error("Ciphertext context is required.");
  return encoder.encode(`officehealth:${version}:${keyId}:${context}`);
}

export async function encryptField(
  plaintext: string,
  context: string,
  config: CryptoConfig,
): Promise<string> {
  const keyId = config.activeKeyVersion;
  validateKeyId(keyId);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv: toArrayBuffer(iv),
      additionalData: toArrayBuffer(getContextData("v2", keyId, context)),
      tagLength: 128,
    },
    await getEncryptionKey(config, keyId),
    toArrayBuffer(encoder.encode(plaintext)),
  );
  return `v2.${keyId}.${encodeBase64Url(iv)}.${encodeBase64Url(new Uint8Array(ciphertext))}`;
}

async function decryptLegacyV1(value: string, config: CryptoConfig): Promise<string> {
  const parts = value.split(":");
  if (parts.length !== 3 || parts[0] !== "v1" || !parts[1] || !parts[2]) {
    throw new Error("Ciphertext format is invalid.");
  }
  if (!config.legacyEncryptionKey) throw new Error("Legacy encryption key is unavailable.");

  const iv = decodeBase64(parts[1]);
  const ciphertext = decodeBase64(parts[2]);
  if (iv.byteLength !== 12 || ciphertext.byteLength < 16) {
    throw new Error("Ciphertext format is invalid.");
  }
  const derivedKey = new Uint8Array(
    await crypto.subtle.digest("SHA-256", encoder.encode(config.legacyEncryptionKey)),
  );
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: toArrayBuffer(iv), tagLength: 128 },
    await importAesKey(derivedKey),
    toArrayBuffer(ciphertext),
  );
  return decoder.decode(plaintext);
}

export async function decryptField(
  value: string,
  context: string,
  config: CryptoConfig,
): Promise<string> {
  if (value.startsWith("v1:")) return decryptLegacyV1(value, config);

  const parts = value.split(".");
  if (parts.length !== 4 || parts[0] !== "v2" || !parts[1] || !parts[2] || !parts[3]) {
    throw new Error("Ciphertext format is unsupported.");
  }

  const [, keyId, ivText, ciphertextText] = parts;
  validateKeyId(keyId);
  const iv = decodeBase64(ivText);
  const ciphertext = decodeBase64(ciphertextText);
  if (iv.byteLength !== 12 || ciphertext.byteLength < 16) {
    throw new Error("Ciphertext format is invalid.");
  }

  const plaintext = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: toArrayBuffer(iv),
      additionalData: toArrayBuffer(getContextData("v2", keyId, context)),
      tagLength: 128,
    },
    await getEncryptionKey(config, keyId),
    toArrayBuffer(ciphertext),
  );
  return decoder.decode(plaintext);
}

function normalizeBlindIndexValue(field: string, value: string): string {
  const fieldName = field.split(".").at(-1)?.toLowerCase() ?? "";
  const normalized = value.normalize("NFKC").trim();

  if (fieldName.includes("email")) return normalized.toLowerCase();
  if (fieldName.includes("phone")) {
    const digits = normalized.replace(/\D/g, "");
    return normalized.startsWith("+") ? `+${digits}` : digits;
  }
  if (fieldName.includes("government_id")) return normalized.replace(/[\s-]/g, "").toUpperCase();
  return normalized;
}

export async function createBlindIndex(
  field: string,
  value: string,
  encodedKey: string,
): Promise<Uint8Array> {
  if (!field || !value.trim()) throw new Error("Blind-index input is empty.");
  const keyBytes = decodeBase64(encodedKey);
  if (keyBytes.byteLength < 32) throw new Error("Blind-index keys must be at least 32 bytes.");
  const key = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(keyBytes),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const message = encoder.encode(
    `${field.toLowerCase()}\u0000${normalizeBlindIndexValue(field, value)}`,
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, toArrayBuffer(message)));
}

export function toPostgresBytea(value: Uint8Array): string {
  return `\\x${toHex(value)}`;
}

export function fromPostgresBytea(value: string): Uint8Array {
  if (!value.startsWith("\\x")) throw new Error("Expected PostgreSQL bytea hex format.");
  return fromHex(value.slice(2));
}

export function decodeByteaCiphertext(value: string): string {
  return decoder.decode(fromPostgresBytea(value));
}

export function encodeByteaCiphertext(value: string): string {
  return toPostgresBytea(encoder.encode(value));
}

export function parseJsonRecord(value: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(value);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("Encrypted record must contain a JSON object.");
  }
  return parsed as Record<string, unknown>;
}
