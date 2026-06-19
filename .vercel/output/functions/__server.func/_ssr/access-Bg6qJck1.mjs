import { u as users } from "./api-request-logs-D-xNcQIL.mjs";
import { a as auditLog } from "./security-_znQzrXR.mjs";
import { ForbiddenError } from "./errors-DCp6SoFk.mjs";
import { e as eq } from "../_libs/drizzle-orm.mjs";
import "../_libs/postgres.mjs";
import "os";
import "fs";
import "net";
import "tls";
import "crypto";
import "stream";
import "perf_hooks";
async function getAdminRole(db, userId) {
  const [u] = await db.select({ role: users.role }).from(users).where(eq(users.id, userId));
  return u?.role ?? null;
}
async function assertAdmin(db, userId) {
  if (await getAdminRole(db, userId) !== "admin") throw new ForbiddenError();
}
async function adminAudit(db, input) {
  await db.insert(auditLog).values({
    actorUserId: input.actorUserId,
    action: input.action,
    resource: input.resource ?? null,
    ip: input.ip ?? null,
    userAgent: input.userAgent ?? null,
    result: input.result
  });
}
export {
  adminAudit,
  assertAdmin,
  getAdminRole
};
