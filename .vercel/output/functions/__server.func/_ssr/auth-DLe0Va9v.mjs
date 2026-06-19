import { a as argon2Verify, b as argon2id } from "../_libs/hash-wasm.mjs";
import { randomBytes } from "node:crypto";
import { u as users } from "./api-request-logs-D-xNcQIL.mjs";
import { c as contas } from "./contas-DDIxwOxx.mjs";
import { n as normalizeUsername, v as validateUsername } from "./username-BO6kUgDQ.mjs";
import { DomainError, ConflictError } from "./errors-DCp6SoFk.mjs";
import { y as or, e as eq } from "../_libs/drizzle-orm.mjs";
import { o as objectType, s as stringType } from "../_libs/zod.mjs";
import "../_libs/postgres.mjs";
import "os";
import "fs";
import "net";
import "tls";
import "crypto";
import "stream";
import "perf_hooks";
function normalizeCPF(cpf) {
  return (cpf || "").replace(/\D/g, "");
}
function isValidCPF(input) {
  const cpf = normalizeCPF(input);
  if (cpf.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(cpf)) return false;
  const calcDigit = (len) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(cpf[i]) * (len + 1 - i);
    const rest = sum * 10 % 11;
    return rest === 10 ? 0 : rest;
  };
  return calcDigit(9) === Number(cpf[9]) && calcDigit(10) === Number(cpf[10]);
}
const ARGON_OPTS = { parallelism: 1, iterations: 2, memorySize: 19456, hashLength: 32 };
async function hashPassword(plain) {
  const salt = randomBytes(16);
  return argon2id({ password: plain, salt, ...ARGON_OPTS, outputType: "encoded" });
}
async function verifyPassword(hashStr, plain) {
  try {
    return await argon2Verify({ password: plain, hash: hashStr });
  } catch {
    return false;
  }
}
const signupSchema = objectType({
  email: stringType().email(),
  cpf: stringType(),
  password: stringType().min(8),
  username: stringType()
});
async function signup(db, input) {
  const parsed = signupSchema.parse(input);
  if (!isValidCPF(parsed.cpf)) throw new DomainError("CPF inválido", "INVALID_CPF");
  const cpf = normalizeCPF(parsed.cpf);
  const email = parsed.email.toLowerCase();
  const username = normalizeUsername(parsed.username);
  if (!validateUsername(username).ok) throw new DomainError("nome de usuário inválido", "INVALID_USERNAME");
  const existing = await db.select({ id: users.id }).from(users).where(or(eq(users.email, email), eq(users.cpf, cpf), eq(users.username, username)));
  if (existing.length > 0) throw new ConflictError("email, CPF ou nome de usuário já cadastrado");
  const passwordHash = await hashPassword(parsed.password);
  try {
    return await db.transaction(async (tx) => {
      const [u] = await tx.insert(users).values({ email, cpf, passwordHash, username }).returning();
      await tx.insert(contas).values({ userId: u.id });
      return u;
    });
  } catch (err) {
    if (err instanceof Error && "code" in err && err.code === "23505") {
      throw new ConflictError("email ou CPF já cadastrado");
    }
    throw err;
  }
}
async function login(db, identifier, password) {
  const emailCandidate = identifier.toLowerCase();
  const usernameCandidate = normalizeUsername(identifier);
  const [u] = await db.select().from(users).where(or(eq(users.email, emailCandidate), eq(users.username, usernameCandidate)));
  if (!u) {
    await hashPassword("dummy-to-equalize-timing");
    return null;
  }
  const ok = await verifyPassword(u.passwordHash, password);
  if (!ok) return null;
  if (u.status === "suspended") return null;
  return u;
}
export {
  hashPassword,
  login,
  signup,
  verifyPassword
};
