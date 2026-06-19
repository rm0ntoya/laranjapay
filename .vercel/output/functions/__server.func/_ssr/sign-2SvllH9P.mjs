import { randomUUID, createHmac, timingSafeEqual } from "crypto";
function newNonce() {
  return randomUUID();
}
function signCashoutRequest(timestamp, nonce, rawBody, signingKey) {
  return createHmac("sha256", signingKey).update(`${timestamp}.${nonce}.${rawBody}`).digest("hex");
}
function verifyWebhookSignature(rawBody, signatureHeader, secret) {
  if (!signatureHeader) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  let provided;
  let expectedBuf;
  try {
    provided = Buffer.from(signatureHeader, "hex");
    expectedBuf = Buffer.from(expected, "hex");
  } catch {
    return false;
  }
  if (provided.length !== expectedBuf.length) return false;
  return timingSafeEqual(provided, expectedBuf);
}
export {
  newNonce as n,
  signCashoutRequest as s,
  verifyWebhookSignature as v
};
