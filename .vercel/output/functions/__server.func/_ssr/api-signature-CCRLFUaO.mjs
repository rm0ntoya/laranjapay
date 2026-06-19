import { createDecipheriv, createHmac, timingSafeEqual, createHash, randomBytes, createCipheriv } from "node:crypto";
function generateSecret() {
  return randomBytes(32).toString("hex");
}
function generateClientId() {
  return randomBytes(16).toString("hex");
}
function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}
function verifyHmacSignature(timestamp, nonce, rawBody, signingKey, provided) {
  if (!provided) return false;
  const expected = createHmac("sha256", signingKey).update(`${timestamp}.${nonce}.${rawBody}`).digest("hex");
  try {
    const expectedBuf = Buffer.from(expected, "hex");
    const providedBuf = Buffer.from(provided, "hex");
    if (providedBuf.length !== expectedBuf.length) return false;
    return timingSafeEqual(expectedBuf, providedBuf);
  } catch {
    return false;
  }
}
function signWebhookPayload(rawBody, signingKey) {
  return createHmac("sha256", signingKey).update(rawBody).digest("hex");
}
async function encryptSigningKey(plain, encryptionKeyHex) {
  const key = Buffer.from(encryptionKeyHex, "hex");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("hex");
}
async function decryptSigningKey(stored, encryptionKeyHex) {
  try {
    const key = Buffer.from(encryptionKeyHex, "hex");
    const buf = Buffer.from(stored, "hex");
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const ciphertext = buf.subarray(28);
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
export {
  generateClientId as a,
  decryptSigningKey as d,
  encryptSigningKey as e,
  generateSecret as g,
  hashToken as h,
  signWebhookPayload as s,
  verifyHmacSignature as v
};
