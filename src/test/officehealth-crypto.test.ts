import { describe, expect, it } from "vitest";

import {
  createBlindIndex,
  decryptField,
  decodeByteaCiphertext,
  encodeByteaCiphertext,
  encryptField,
  type CryptoConfig,
} from "../../supabase/functions/_shared/crypto.ts";

function encodeBase64(value: Uint8Array): string {
  let binary = "";
  for (const byte of value) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function createConfig(): CryptoConfig {
  return {
    encryptionKeys: {
      key2026: encodeBase64(crypto.getRandomValues(new Uint8Array(32))),
    },
    activeKeyVersion: "key2026",
    blindIndexKey: encodeBase64(crypto.getRandomValues(new Uint8Array(32))),
    legacyEncryptionKey: encodeBase64(crypto.getRandomValues(new Uint8Array(32))),
  };
}

describe("Edge encryption primitives", () => {
  it("round-trips ciphertext and uses a different random IV for each write", async () => {
    const config = createConfig();
    const first = await encryptField("sensitive value", "personal_profiles.government_id", config);
    const second = await encryptField("sensitive value", "personal_profiles.government_id", config);

    expect(first).not.toBe(second);
    expect(first.split(".")[2]).not.toBe(second.split(".")[2]);
    await expect(decryptField(first, "personal_profiles.government_id", config)).resolves.toBe(
      "sensitive value",
    );
  });

  it("rejects tampered ciphertext, changed field context, and unknown versions", async () => {
    const config = createConfig();
    const ciphertext = await encryptField("sensitive value", "employees.email", config);
    const parts = ciphertext.split(".");
    const encryptedPart = parts.at(3);
    if (!encryptedPart) throw new Error("Expected an encrypted payload.");
    const ciphertextChars = encryptedPart.split("");
    ciphertextChars[0] = ciphertextChars[0] === "A" ? "B" : "A";
    parts[3] = ciphertextChars.join("");

    await expect(decryptField(parts.join("."), "employees.email", config)).rejects.toThrow();
    await expect(decryptField(ciphertext, "employees.phone", config)).rejects.toThrow();
    await expect(decryptField("v3.key2026.iv.cipher", "employees.email", config)).rejects.toThrow();
  });

  it("reads legacy v1 ciphertext using the legacy secret only", async () => {
    const config = createConfig();
    const legacySecret = config.legacyEncryptionKey ?? "";
    const legacyKey = new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(legacySecret)),
    );
    const key = await crypto.subtle.importKey("raw", legacyKey, { name: "AES-GCM" }, false, [
      "encrypt",
    ]);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encrypted = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      key,
      new TextEncoder().encode("legacy value"),
    );
    const legacyCiphertext = `v1:${encodeBase64(iv)}:${encodeBase64(new Uint8Array(encrypted))}`;

    await expect(
      decryptField(legacyCiphertext, "personal_profiles.government_id", config),
    ).resolves.toBe("legacy value");
  });

  it("creates deterministic normalized exact-match indexes without storing plaintext", async () => {
    const config = createConfig();
    const first = await createBlindIndex(
      "employees.email",
      " Person@Example.com ",
      config.blindIndexKey,
    );
    const normalized = await createBlindIndex(
      "employees.email",
      "person@example.com",
      config.blindIndexKey,
    );
    const otherField = await createBlindIndex(
      "personal_profiles.personal_email",
      "person@example.com",
      config.blindIndexKey,
    );
    const phone = await createBlindIndex(
      "employees.phone",
      "+1 (212) 555-0100",
      config.blindIndexKey,
    );
    const normalizedPhone = await createBlindIndex(
      "employees.phone",
      "+12125550100",
      config.blindIndexKey,
    );

    expect(first).toEqual(normalized);
    expect(first).not.toEqual(otherField);
    expect(phone).toEqual(normalizedPhone);
    expect(new TextDecoder().decode(first)).not.toContain("person@example.com");
  });

  it("encodes ciphertext into and decodes it from PostgreSQL bytea hex", () => {
    const ciphertext = "v2:key2026:iv:payload";

    expect(decodeByteaCiphertext(encodeByteaCiphertext(ciphertext))).toBe(ciphertext);
  });
});
