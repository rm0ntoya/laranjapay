import { u as users } from "./api-request-logs-D-xNcQIL.mjs";
import { n as normalizeUsername, v as validateUsername } from "./username-BO6kUgDQ.mjs";
import { e as eq } from "../_libs/drizzle-orm.mjs";
import "../_libs/postgres.mjs";
import "os";
import "fs";
import "net";
import "tls";
import "crypto";
import "stream";
import "perf_hooks";
function iniciais(nome, username) {
  const base = nome && nome.trim() || username;
  return base.split(/[\s_]+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("") || "U";
}
async function buscarPorUsername(db, raw) {
  const u = normalizeUsername(raw);
  if (!validateUsername(u).ok) return null;
  const [row] = await db.select({
    id: users.id,
    username: users.username,
    nome: users.fullName,
    kyc: users.kycStatus,
    status: users.status
  }).from(users).where(eq(users.username, u));
  if (!row || row.kyc !== "approved" || row.status !== "active" || !row.username) return null;
  return { id: row.id, username: row.username, nome: row.nome, iniciais: iniciais(row.nome, row.username) };
}
export {
  buscarPorUsername
};
