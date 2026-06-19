import { c as createServerRpc } from "./createServerRpc-x2cDMjf1.mjs";
import { c as createServerFn } from "./server-BxFQHpYz.mjs";
import { a as authMiddleware } from "./auth-middleware-U326-Phe.mjs";
import "../_libs/seroval.mjs";
import "../_libs/react.mjs";
import { o as objectType, s as stringType, e as enumType } from "../_libs/zod.mjs";
import "node:async_hooks";
import "../_libs/h3-v2.mjs";
import "../_libs/rou3.mjs";
import "../_libs/srvx.mjs";
import "node:stream";
import "../_libs/tanstack__router-core.mjs";
import "../_libs/cookie-es.mjs";
import "../_libs/seroval-plugins.mjs";
import "../_libs/tanstack__history.mjs";
import "node:stream/web";
import "../_libs/tanstack__react-router.mjs";
import "../_libs/react-dom.mjs";
import "util";
import "async_hooks";
import "crypto";
import "stream";
import "../_libs/isbot.mjs";
import "./session-C59decqQ.mjs";
import "../_libs/iron-session.mjs";
import "../_libs/cookie.mjs";
import "../_libs/iron-webcrypto.mjs";
import "../_libs/uncrypto.mjs";
import "node:crypto";
const uploadAssetFn_createServerFn_handler = createServerRpc({
  id: "e28d429f12452e6a73a029d048bc4caa1ea4b3f7a1d28002473bb255476ab5e2",
  name: "uploadAssetFn",
  filename: "src/lib/api/link-asset.functions.ts"
}, (opts) => uploadAssetFn.__executeServer(opts));
const uploadAssetFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  mime: enumType(["image/png", "image/jpeg", "image/webp"]),
  dataBase64: stringType().min(1).max(15e5)
  // ~1MB em base64
})).handler(uploadAssetFn_createServerFn_handler, async ({
  context,
  data
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    uploadAsset
  } = await import("./link-asset-DrlWoUzi.mjs");
  const bytes = Buffer.from(data.dataBase64, "base64");
  const {
    id
  } = await uploadAsset(getDb(), {
    userId: context.userId,
    mime: data.mime,
    bytes
  });
  return {
    id,
    url: `/api/link-asset/${id}`
  };
});
export {
  uploadAssetFn_createServerFn_handler
};
