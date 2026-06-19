import { j as jsxRuntimeExports } from "../_libs/react.mjs";
import { a as useQuery } from "../_libs/tanstack__react-query.mjs";
import { L as LinkEditor } from "./LinkEditor-CamDR81v.mjs";
import { f as getLinkFn } from "./payment-link.functions-CR3JXj98.mjs";
import { centsToReais } from "./money-BjVQQeBy.mjs";
import { f as Route$f } from "./router-Ca8NXZq8.mjs";
import "../_libs/sonner.mjs";
import "../_libs/seroval.mjs";
import "../_libs/postgres.mjs";
import "../_libs/tanstack__query-core.mjs";
import "../_libs/tanstack__react-router.mjs";
import "../_libs/tanstack__router-core.mjs";
import "../_libs/cookie-es.mjs";
import "../_libs/seroval-plugins.mjs";
import "../_libs/tanstack__history.mjs";
import "node:stream/web";
import "node:stream";
import "../_libs/react-dom.mjs";
import "util";
import "async_hooks";
import "crypto";
import "stream";
import "../_libs/isbot.mjs";
import "./product.functions-k4hpLfQW.mjs";
import "./admin.functions-lx9n4r-1.mjs";
import "./server-BxFQHpYz.mjs";
import "node:async_hooks";
import "../_libs/h3-v2.mjs";
import "../_libs/rou3.mjs";
import "../_libs/srvx.mjs";
import "../_libs/zod.mjs";
import "./auth-middleware-U326-Phe.mjs";
import "./session-C59decqQ.mjs";
import "../_libs/iron-session.mjs";
import "../_libs/cookie.mjs";
import "../_libs/iron-webcrypto.mjs";
import "../_libs/uncrypto.mjs";
import "node:crypto";
import "../_libs/lucide-react.mjs";
import "./client-C0GS3r44.mjs";
import "./index-B56J1pmb.mjs";
import "./api-request-logs-D-xNcQIL.mjs";
import "../_libs/drizzle-orm.mjs";
import "os";
import "fs";
import "net";
import "tls";
import "perf_hooks";
import "./contas-DDIxwOxx.mjs";
import "./transacoes-4n2rYAxz.mjs";
import "./security-_znQzrXR.mjs";
import "./kyc-B4OyuALy.mjs";
import "./payment-links-DNqLy5sm.mjs";
import "./products-Cicf4h9Z.mjs";
import "./link-assets-DPpS-pFc.mjs";
import "./contatos-BEzs5q0h.mjs";
import "./tickets-BI66Bh2a.mjs";
import "./notificacoes-DcfE2_HS.mjs";
import "./login-events-n3_FXNMM.mjs";
import "./fees-Di-fo66A.mjs";
import "./webhook-deliveries-Cjgdvpl4.mjs";
import "./client-Be6LcfOk.mjs";
import "./kyc-CxI3RJVe.mjs";
import "./errors-DCp6SoFk.mjs";
import "./notificacoes-B47GDz5h.mjs";
import "./sign-2SvllH9P.mjs";
import "./cobranca-ZkmU1nbz.mjs";
import "./fee-engine-nDIOvC5J.mjs";
import "./ledger-CIKOnz2e.mjs";
import "./api-signature-CCRLFUaO.mjs";
function EditarLink() {
  const {
    linkId
  } = Route$f.useParams();
  const {
    data: link,
    isLoading
  } = useQuery({
    queryKey: ["payment-link", linkId],
    queryFn: () => getLinkFn({
      data: {
        id: linkId
      }
    })
  });
  if (isLoading) return /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm text-muted-foreground", children: "Carregando..." });
  if (!link) return /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm text-muted-foreground", children: "Link não encontrado." });
  return /* @__PURE__ */ jsxRuntimeExports.jsx(LinkEditor, { mode: "editar", initial: {
    id: link.id,
    title: link.title,
    description: link.description ?? "",
    priceMode: link.priceMode,
    productId: link.productId,
    amountReais: link.amountCents ? String(centsToReais(link.amountCents)) : "",
    minReais: link.minAmountCents ? String(centsToReais(link.minAmountCents)) : "",
    maxReais: link.maxAmountCents ? String(centsToReais(link.maxAmountCents)) : "",
    feeMode: link.feeMode,
    bannerAssetId: link.bannerAssetId,
    primaryColor: link.primaryColor,
    accentColor: link.accentColor,
    collectPayerName: link.collectPayerName,
    expiresAt: link.expiresAt ? new Date(link.expiresAt).toISOString().slice(0, 10) : "",
    maxUses: link.maxUses != null ? String(link.maxUses) : ""
  } });
}
export {
  EditarLink as component
};
