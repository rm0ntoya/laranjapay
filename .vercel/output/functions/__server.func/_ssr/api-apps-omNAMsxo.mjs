import { randomBytes } from "node:crypto";
import { a as argon2Verify, b as argon2id } from "../_libs/hash-wasm.mjs";
import { b as apiNonces, a as apiApps, d as apiTokens } from "./api-request-logs-D-xNcQIL.mjs";
import { g as generateSecret, h as hashToken, a as generateClientId, e as encryptSigningKey } from "./api-signature-CCRLFUaO.mjs";
import { DomainError } from "./errors-DCp6SoFk.mjs";
import { e as eq, a as and } from "../_libs/drizzle-orm.mjs";
import "../_libs/postgres.mjs";
import "os";
import "fs";
import "net";
import "tls";
import "crypto";
import "stream";
import "perf_hooks";
const ARGON_OPTS = { parallelism: 1, iterations: 2, memorySize: 19456, hashLength: 32 };
async function hashSecret(plain) {
  const salt = randomBytes(16);
  return argon2id({ password: plain, salt, ...ARGON_OPTS, outputType: "encoded" });
}
async function verifySecret(hash, plain) {
  try {
    return await argon2Verify({ password: plain, hash });
  } catch {
    return false;
  }
}
const VALID_SCOPES = /* @__PURE__ */ new Set(["pix.receive", "pix.send", "balance.read", "transactions.read", "profile.read"]);
async function createApp(db, input) {
  if (!input.name.trim()) throw new DomainError("nome do aplicativo é obrigatório", "INVALID_NAME");
  const invalidScopes = input.scopes.filter((s) => !VALID_SCOPES.has(s));
  if (invalidScopes.length > 0) throw new DomainError(`scopes inválidos: ${invalidScopes.join(", ")}`, "INVALID_SCOPE");
  const encKey = process.env.APP_ENCRYPTION_KEY ?? "";
  if (!encKey) throw new DomainError("APP_ENCRYPTION_KEY não configurado", "CONFIGURATION_ERROR");
  const clientId = generateClientId();
  const clientSecret = generateSecret();
  const signingKey = generateSecret();
  const [app] = await db.insert(apiApps).values({
    userId: input.userId,
    name: input.name.trim(),
    clientId,
    secretHash: await hashSecret(clientSecret),
    signingKeyHash: await encryptSigningKey(signingKey, encKey),
    scopes: input.scopes,
    description: input.description?.trim() || null,
    useCase: input.useCase || null,
    webhookUrl: input.webhookUrl ?? null,
    ipWhitelist: input.ipWhitelist ?? []
  }).returning();
  return { app, clientSecret, signingKey };
}
async function listApps(db, userId) {
  return db.select().from(apiApps).where(eq(apiApps.userId, userId));
}
async function getApp(db, appId, userId) {
  const [app] = await db.select().from(apiApps).where(and(eq(apiApps.id, appId), eq(apiApps.userId, userId)));
  return app ?? null;
}
async function updateApp(db, appId, userId, patch) {
  if (patch.scopes) {
    const invalid = patch.scopes.filter((s) => !VALID_SCOPES.has(s));
    if (invalid.length > 0) throw new DomainError(`scopes inválidos: ${invalid.join(", ")}`, "INVALID_SCOPE");
  }
  const updates = { updatedAt: /* @__PURE__ */ new Date() };
  if (patch.name !== void 0) updates.name = patch.name;
  if (patch.webhookUrl !== void 0) updates.webhookUrl = patch.webhookUrl;
  if (patch.ipWhitelist !== void 0) updates.ipWhitelist = patch.ipWhitelist;
  if (patch.scopes !== void 0) updates.scopes = patch.scopes;
  if (patch.useCase !== void 0) updates.useCase = patch.useCase;
  if (patch.description !== void 0) updates.description = patch.description;
  const [updated] = await db.update(apiApps).set(updates).where(and(eq(apiApps.id, appId), eq(apiApps.userId, userId))).returning();
  if (!updated) throw new DomainError("aplicativo não encontrado", "NOT_FOUND");
  return updated;
}
async function toggleApp(db, appId, userId) {
  const app = await getApp(db, appId, userId);
  if (!app) throw new DomainError("aplicativo não encontrado", "NOT_FOUND");
  const [updated] = await db.update(apiApps).set({ active: !app.active, updatedAt: /* @__PURE__ */ new Date() }).where(eq(apiApps.id, appId)).returning();
  return updated;
}
async function rollCredentials(db, appId, userId) {
  const encKey = process.env.APP_ENCRYPTION_KEY ?? "";
  if (!encKey) throw new DomainError("APP_ENCRYPTION_KEY não configurado", "CONFIGURATION_ERROR");
  const clientSecret = generateSecret();
  const signingKey = generateSecret();
  const [app] = await db.update(apiApps).set({
    secretHash: await hashSecret(clientSecret),
    signingKeyHash: await encryptSigningKey(signingKey, encKey),
    updatedAt: /* @__PURE__ */ new Date()
  }).where(and(eq(apiApps.id, appId), eq(apiApps.userId, userId))).returning();
  if (!app) throw new DomainError("aplicativo não encontrado", "NOT_FOUND");
  return { app, clientSecret, signingKey };
}
const TOKEN_TTL_MS = 60 * 60 * 1e3;
async function issueToken(db, clientId, clientSecret) {
  const [app] = await db.select().from(apiApps).where(eq(apiApps.clientId, clientId)).limit(1);
  if (!app) throw new DomainError("credenciais inválidas", "UNAUTHORIZED");
  if (!app.active) throw new DomainError("aplicativo desativado", "FORBIDDEN");
  const blocked = app.authBlockedUntil && app.authBlockedUntil > /* @__PURE__ */ new Date();
  if (blocked) throw new DomainError("muitas tentativas falhas, aguarde", "RATE_LIMITED");
  const valid = await verifySecret(app.secretHash, clientSecret);
  if (!valid) {
    const attempts = parseInt(app.failedAuthAttempts, 10) + 1;
    const patch = { failedAuthAttempts: String(attempts) };
    if (attempts >= 5) patch.authBlockedUntil = new Date(Date.now() + 5 * 60 * 1e3);
    await db.update(apiApps).set(patch).where(eq(apiApps.id, app.id));
    throw new DomainError("credenciais inválidas", "UNAUTHORIZED");
  }
  await db.update(apiApps).set({ failedAuthAttempts: "0", authBlockedUntil: null }).where(eq(apiApps.id, app.id));
  const rawToken = generateSecret();
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);
  await db.insert(apiTokens).values({ appId: app.id, tokenHash: hashToken(rawToken), expiresAt });
  return { accessToken: rawToken, expiresIn: 3600 };
}
async function consumeNonce(db, nonce, appId) {
  const inserted = await db.insert(apiNonces).values({ nonce, appId }).onConflictDoNothing({ target: apiNonces.nonce }).returning();
  return inserted.length > 0;
}
export {
  consumeNonce,
  createApp,
  getApp,
  issueToken,
  listApps,
  rollCredentials,
  toggleApp,
  updateApp
};
