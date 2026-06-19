import { c as createServerRpc } from "./createServerRpc-x2cDMjf1.mjs";
import { c as createServerFn } from "./server-BxFQHpYz.mjs";
import { a as authMiddleware } from "./auth-middleware-U326-Phe.mjs";
import "../_libs/seroval.mjs";
import "../_libs/react.mjs";
import { o as objectType, s as stringType, e as enumType, n as numberType } from "../_libs/zod.mjs";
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
const criarEnvioFn_createServerFn_handler = createServerRpc({
  id: "383ad6eba996ea56f9cdd419e54ee9ca28e956e22e142370a528d21f9cfed912",
  name: "criarEnvioFn",
  filename: "src/lib/api/envio.functions.ts"
}, (opts) => criarEnvioFn.__executeServer(opts));
const criarEnvioFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  valorReais: numberType().positive(),
  pixKey: stringType().min(1),
  pixKeyType: enumType(["cpf", "cnpj", "email", "phone", "random"]),
  recipientName: stringType().min(1),
  securityKey: stringType().length(6),
  idempotencyKey: stringType().uuid()
})).handler(criarEnvioFn_createServerFn_handler, async ({
  context,
  data
}) => {
  const {
    checkRateLimit
  } = await import("./rate-limit-DCXYZRUs.mjs");
  const {
    DomainError
  } = await import("./errors-DCp6SoFk.mjs");
  if (!checkRateLimit(`envio:${context.userId}`, {
    limit: 20,
    windowMs: 6e4
  })) {
    throw new DomainError("muitas tentativas, tente novamente em instantes", "RATE_LIMITED");
  }
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    bspay
  } = await import("./instance-C4HzwDgI.mjs");
  const {
    criarEnvio
  } = await import("./envio-n3AOjRGC.mjs");
  const {
    reaisToCents,
    centsToReais
  } = await import("./money-BjVQQeBy.mjs");
  const r = await criarEnvio(getDb(), bspay, {
    userId: context.userId,
    amountCents: reaisToCents(data.valorReais),
    pixKey: data.pixKey,
    pixKeyType: data.pixKeyType,
    recipientName: data.recipientName,
    securityKey: data.securityKey,
    idempotencyKey: data.idempotencyKey
  });
  return {
    transacaoId: r.transacaoId,
    status: r.status,
    valor: centsToReais(r.amountCents),
    taxa: centsToReais(r.feeCents)
  };
});
export {
  criarEnvioFn_createServerFn_handler
};
