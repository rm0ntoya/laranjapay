import { c as createSsrRpc } from "./admin.functions-lx9n4r-1.mjs";
import { c as createServerFn } from "./server-BxFQHpYz.mjs";
import { a as authMiddleware } from "./auth-middleware-U326-Phe.mjs";
const startKycFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).handler(createSsrRpc("72e9e1fcc402949852d00e2a351f5594c9c3f52cd19ac10110f589a9d0bfcd48"));
const kycStatusFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).handler(createSsrRpc("541511e452cf8c35a9f77a635286e51997da5a5a5a8e030f178c4f711fe7be57"));
export {
  kycStatusFn as k,
  startKycFn as s
};
