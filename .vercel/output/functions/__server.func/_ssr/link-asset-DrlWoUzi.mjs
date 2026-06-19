import { l as linkAssets } from "./link-assets-DPpS-pFc.mjs";
import { DomainError } from "./errors-DCp6SoFk.mjs";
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
const ALLOWED_MIME = /* @__PURE__ */ new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_BYTES = 1048576;
async function uploadAsset(db, args) {
  if (!ALLOWED_MIME.has(args.mime)) {
    throw new DomainError("tipo de imagem não suportado (use PNG, JPEG ou WebP)", "INVALID_MIME");
  }
  if (args.bytes.length === 0) throw new DomainError("imagem vazia", "EMPTY_FILE");
  if (args.bytes.length > MAX_BYTES) throw new DomainError("imagem acima de 1 MB", "FILE_TOO_LARGE");
  const [row] = await db.insert(linkAssets).values({
    userId: args.userId,
    mime: args.mime,
    sizeBytes: args.bytes.length,
    data: args.bytes
  }).returning({ id: linkAssets.id });
  return { id: row.id };
}
async function getAsset(db, id) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
  const [row] = await db.select({ mime: linkAssets.mime, data: linkAssets.data }).from(linkAssets).where(eq(linkAssets.id, id));
  return row ? { mime: row.mime, data: row.data } : null;
}
export {
  getAsset,
  uploadAsset
};
