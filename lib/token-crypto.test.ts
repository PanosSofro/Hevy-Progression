import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { decryptToken, encryptToken } from "./token-crypto";

test("AES-256-GCM encrypts tokens and decrypts them with the same key", () => {
  const originalKey = process.env.TOKEN_ENCRYPTION_KEY;
  process.env.TOKEN_ENCRYPTION_KEY = randomBytes(32).toString("hex");

  try {
    const token = "hevy-access-token-value";
    const encrypted = encryptToken(token);

    assert.notEqual(encrypted.ciphertext, token);
    assert.equal(decryptToken(encrypted), token);
  } finally {
    if (originalKey === undefined) {
      delete process.env.TOKEN_ENCRYPTION_KEY;
    } else {
      process.env.TOKEN_ENCRYPTION_KEY = originalKey;
    }
  }
});

test("AES-256-GCM rejects a token encrypted with a different key", () => {
  const originalKey = process.env.TOKEN_ENCRYPTION_KEY;
  const firstKey = randomBytes(32).toString("hex");
  process.env.TOKEN_ENCRYPTION_KEY = firstKey;

  try {
    const encrypted = encryptToken("refresh-token-value");
    process.env.TOKEN_ENCRYPTION_KEY = randomBytes(32).toString("hex");

    assert.throws(() => decryptToken(encrypted));
  } finally {
    if (originalKey === undefined) {
      delete process.env.TOKEN_ENCRYPTION_KEY;
    } else {
      process.env.TOKEN_ENCRYPTION_KEY = originalKey;
    }
  }
});

test("AES-256-GCM rejects an invalid encryption key", () => {
  const originalKey = process.env.TOKEN_ENCRYPTION_KEY;
  process.env.TOKEN_ENCRYPTION_KEY = "not-a-32-byte-hex-key";

  try {
    assert.throws(() => encryptToken("token"), /32-byte hex string/);
  } finally {
    if (originalKey === undefined) {
      delete process.env.TOKEN_ENCRYPTION_KEY;
    } else {
      process.env.TOKEN_ENCRYPTION_KEY = originalKey;
    }
  }
});
