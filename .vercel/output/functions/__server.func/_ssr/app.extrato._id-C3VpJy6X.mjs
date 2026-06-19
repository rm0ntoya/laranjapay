import { j as jsxRuntimeExports } from "../_libs/react.mjs";
import { L as Link } from "../_libs/tanstack__react-router.mjs";
import { t as toast } from "../_libs/sonner.mjs";
import { h as formatDate, b as formatTime, f as formatBRL } from "./mock-data-uL5CR85j.mjs";
import { S as StatusBadge } from "./TransactionRow-DkJjmF3Q.mjs";
import { g as Route$e } from "./router-Ca8NXZq8.mjs";
import "../_libs/seroval.mjs";
import "../_libs/postgres.mjs";
import { h as ArrowDownLeft, i as ArrowUpRight, a5 as Minus, A as ArrowLeft, x as Copy, aj as Share2, q as Headset } from "../_libs/lucide-react.mjs";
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
import "./utils-H80jjgLf.mjs";
import "../_libs/clsx.mjs";
import "../_libs/tailwind-merge.mjs";
import "../_libs/tanstack__query-core.mjs";
import "../_libs/tanstack__react-query.mjs";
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
function ExtratoDetail() {
  const {
    tx
  } = Route$e.useLoaderData();
  const tipoLabel = tx.tipo === "recebido" ? "Recebido" : tx.tipo === "enviado" ? "Enviado" : "Taxa";
  const sign = tx.tipo === "recebido" ? "+" : "−";
  const Icon = tx.tipo === "recebido" ? ArrowDownLeft : tx.tipo === "enviado" ? ArrowUpRight : Minus;
  const tint = tx.tipo === "recebido" ? "bg-success/15 text-success" : tx.tipo === "enviado" ? "bg-lp-orange/15 text-lp-orange-deep" : "bg-muted text-muted-foreground";
  const rows = [["Data e hora", `${formatDate(tx.data)} às ${formatTime(tx.data)}`], ["Tipo", tx.tipo === "taxa" ? "Taxa" : `PIX ${tipoLabel.toLowerCase()}`], ["Contraparte", tx.banco ? `${tx.contraparte} · ${tx.banco}` : tx.contraparte], ["Documento", tx.documento], ["ID da transação", tx.id], ["Descrição", tx.descricao]];
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mx-auto max-w-md space-y-4", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs(Link, { to: "/app/extrato", className: "inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowLeft, { className: "h-4 w-4" }),
      " Voltar"
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-3xl border border-border bg-card p-6", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-col items-center gap-2 pb-5 text-center", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: `grid h-14 w-14 place-items-center rounded-full ${tint}`, children: /* @__PURE__ */ jsxRuntimeExports.jsx(Icon, { className: "h-6 w-6" }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm font-medium text-muted-foreground", children: tipoLabel }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-3xl font-bold tabular-nums text-foreground", children: [
          sign,
          " ",
          formatBRL(tx.valor)
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(StatusBadge, { status: tx.status })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "divide-y divide-border/70 border-t border-border", children: rows.filter(([, v]) => v).map(([label, value]) => /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-between gap-4 py-3", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-sm text-muted-foreground", children: label }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "flex items-center gap-1.5 text-right text-sm font-medium text-foreground", children: [
          value,
          label === "ID da transação" && /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => {
            navigator.clipboard?.writeText(tx.id);
            toast.success("ID copiado!");
          }, "aria-label": "Copiar ID", className: "text-muted-foreground hover:text-foreground", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Copy, { className: "h-3.5 w-3.5" }) })
        ] })
      ] }, label)) }),
      tx.status === "falhou" && /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mt-4 rounded-xl bg-destructive/10 p-3 text-sm text-destructive", children: "Motivo: saldo insuficiente no momento da transferência." }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-5 flex flex-col gap-2", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("button", { onClick: () => toast.success("Comprovante gerado!"), className: "flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(Share2, { className: "h-4 w-4" }),
          " Compartilhar comprovante"
        ] }),
        tx.status === "falhou" && /* @__PURE__ */ jsxRuntimeExports.jsxs(Link, { to: "/app/ajuda", className: "flex h-11 items-center justify-center gap-2 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(Headset, { className: "h-4 w-4" }),
          " Falar com o suporte"
        ] })
      ] })
    ] })
  ] });
}
export {
  ExtratoDetail as component
};
