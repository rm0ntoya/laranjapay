import { r as reactExports, j as jsxRuntimeExports } from "../_libs/react.mjs";
import { a as formatDateLong } from "./mock-data-uL5CR85j.mjs";
import { T as TransactionRow } from "./TransactionRow-DkJjmF3Q.mjs";
import { c as cn } from "./utils-H80jjgLf.mjs";
import { c as Route$p } from "./router-Ca8NXZq8.mjs";
import "../_libs/seroval.mjs";
import "../_libs/postgres.mjs";
import { aa as Search, R as Receipt } from "../_libs/lucide-react.mjs";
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
const FILTERS = [{
  key: "todos",
  label: "Todos"
}, {
  key: "recebido",
  label: "Recebidos"
}, {
  key: "enviado",
  label: "Enviados"
}];
function groupLabel(iso) {
  const d = new Date(iso);
  const today = /* @__PURE__ */ new Date("2026-06-15T23:59:59");
  const diff = Math.floor((today.getTime() - d.getTime()) / 864e5);
  if (diff <= 0) return "Hoje";
  if (diff === 1) return "Ontem";
  return formatDateLong(iso);
}
function Extrato() {
  const transacoes = Route$p.useLoaderData();
  const [filter, setFilter] = reactExports.useState("todos");
  const [busca, setBusca] = reactExports.useState("");
  const filtered = reactExports.useMemo(() => transacoes.filter((t) => {
    if (filter !== "todos" && t.tipo !== filter) return false;
    if (busca && !t.contraparte.toLowerCase().includes(busca.toLowerCase())) return false;
    return true;
  }), [transacoes, filter, busca]);
  const groups = reactExports.useMemo(() => {
    const map = /* @__PURE__ */ new Map();
    for (const t of filtered) {
      const k = groupLabel(t.data);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(t);
    }
    return Array.from(map.entries());
  }, [filtered]);
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mx-auto max-w-2xl space-y-4", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-wrap items-center gap-2", children: [
      FILTERS.map((f) => /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => setFilter(f.key), className: cn("rounded-full border px-4 py-1.5 text-sm font-medium transition-colors", filter === f.key ? "border-transparent bg-gradient-brand text-primary-foreground" : "border-border bg-card text-foreground hover:bg-muted"), children: f.label }, f.key)),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative ml-auto hidden sm:block", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(Search, { className: "absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("input", { placeholder: "Buscar", value: busca, onChange: (e) => setBusca(e.target.value), className: "h-9 w-44 rounded-full border border-border bg-card pl-9 pr-3 text-sm text-foreground outline-none focus:border-lp-orange-light" })
      ] })
    ] }),
    filtered.length === 0 ? /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid place-items-center gap-2 rounded-2xl border border-border bg-card py-16 text-center", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(Receipt, { className: "h-10 w-10 text-muted-foreground" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm text-muted-foreground", children: "Nenhuma transação encontrada para o período selecionado." }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => {
        setFilter("todos");
        setBusca("");
      }, className: "text-sm font-medium text-lp-orange hover:underline", children: "Limpar filtros" })
    ] }) : /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "space-y-4", children: groups.map(([label, items]) => /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-2xl border border-border bg-card p-3", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "px-2 py-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground", children: label }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "divide-y divide-border/70", children: items.map((tx) => /* @__PURE__ */ jsxRuntimeExports.jsx(TransactionRow, { tx }, tx.id)) })
    ] }, label)) })
  ] });
}
export {
  Extrato as component
};
