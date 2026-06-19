import { u as users } from "./api-request-logs-D-xNcQIL.mjs";
import { NotVerifiedError } from "./errors-DCp6SoFk.mjs";
import { e as eq } from "../_libs/drizzle-orm.mjs";
import "../_libs/postgres.mjs";
import "os";
import "fs";
import "net";
import "tls";
import "crypto";
import "stream";
import "perf_hooks";
async function assertKycApproved(db, userId) {
  const [u] = await db.select({ k: users.kycStatus }).from(users).where(eq(users.id, userId));
  if (!u || u.k !== "approved") throw new NotVerifiedError();
}
export {
  assertKycApproved
};
