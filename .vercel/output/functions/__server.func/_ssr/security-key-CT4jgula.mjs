import { s as securityKeys } from "./security-_znQzrXR.mjs";
import { verifyPassword, hashPassword } from "./auth-DLe0Va9v.mjs";
import { DomainError, SecurityKeyLockedError, SecurityKeyError } from "./errors-DCp6SoFk.mjs";
import { e as eq } from "../_libs/drizzle-orm.mjs";
import "./api-request-logs-D-xNcQIL.mjs";
import "../_libs/postgres.mjs";
import "os";
import "fs";
import "net";
import "tls";
import "crypto";
import "stream";
import "perf_hooks";
import "../_libs/hash-wasm.mjs";
import "node:crypto";
import "./contas-DDIxwOxx.mjs";
import "./username-BO6kUgDQ.mjs";
import "../_libs/zod.mjs";
const MAX_KEY_ATTEMPTS = 5;
const LOCK_MINUTES = 15;
const TRIVIAL = /* @__PURE__ */ new Set(["000000", "111111", "222222", "333333", "444444", "555555", "666666", "777777", "888888", "999999", "123456", "654321", "012345"]);
function assertValidKey(key) {
  if (!/^\d{6}$/.test(key)) throw new DomainError("chave deve ter 6 dígitos", "INVALID_KEY_FORMAT");
  if (TRIVIAL.has(key)) throw new DomainError("chave muito fraca", "WEAK_KEY");
}
async function setSecurityKey(db, userId, key) {
  assertValidKey(key);
  const keyHash = await hashPassword(key);
  await db.insert(securityKeys).values({ userId, keyHash, failedAttempts: 0, lockedUntil: null, updatedAt: /* @__PURE__ */ new Date() }).onConflictDoUpdate({ target: securityKeys.userId, set: { keyHash, failedAttempts: 0, lockedUntil: null, updatedAt: /* @__PURE__ */ new Date() } });
}
async function changeSecurityKey(db, userId, args) {
  const [existing] = await db.select({ userId: securityKeys.userId }).from(securityKeys).where(eq(securityKeys.userId, userId));
  if (existing) {
    if (!args.pinAtual) throw new DomainError("informe a chave de segurança atual", "CURRENT_KEY_REQUIRED");
    const ok = await verifySecurityKey(db, userId, args.pinAtual);
    if (!ok) throw new SecurityKeyError();
  }
  await setSecurityKey(db, userId, args.pin);
}
async function verifySecurityKey(db, userId, key) {
  const [row] = await db.select().from(securityKeys).where(eq(securityKeys.userId, userId));
  if (!row) throw new DomainError("chave de segurança não configurada", "KEY_NOT_SET");
  if (row.lockedUntil && row.lockedUntil > /* @__PURE__ */ new Date()) throw new SecurityKeyLockedError();
  const ok = await verifyPassword(row.keyHash, key);
  if (ok) {
    await db.update(securityKeys).set({ failedAttempts: 0, lockedUntil: null }).where(eq(securityKeys.userId, userId));
    return true;
  }
  const attempts = row.failedAttempts + 1;
  const lockedUntil = attempts >= MAX_KEY_ATTEMPTS ? new Date(Date.now() + LOCK_MINUTES * 6e4) : null;
  await db.update(securityKeys).set({ failedAttempts: attempts, lockedUntil }).where(eq(securityKeys.userId, userId));
  return false;
}
export {
  MAX_KEY_ATTEMPTS,
  changeSecurityKey,
  setSecurityKey,
  verifySecurityKey
};
