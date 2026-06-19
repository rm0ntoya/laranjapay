import { r as reactExports, j as jsxRuntimeExports } from "../_libs/react.mjs";
import { f as formatBRL } from "./mock-data-uL5CR85j.mjs";
import { c as cn } from "./utils-H80jjgLf.mjs";
import { b as Route$t } from "./router-Ca8NXZq8.mjs";
import "../_libs/seroval.mjs";
import "../_libs/postgres.mjs";
import "../_libs/clsx.mjs";
import "../_libs/tailwind-merge.mjs";
import "../_libs/tanstack__query-core.mjs";
import "../_libs/tanstack__react-query.mjs";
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
const GROUPS = ["Dia", "Semana", "Mês"];
const yFmt = (v) => v >= 1e3 ? `R$ ${(v / 1e3).toFixed(0)}k` : `R$ ${Math.round(v)}`;
const W = 640;
const H = 256;
const PAD = {
  top: 16,
  right: 16,
  bottom: 28,
  left: 52
};
const innerW = W - PAD.left - PAD.right;
const innerH = H - PAD.top - PAD.bottom;
const TICKS = 4;
function GroupedBars({
  reportData
}) {
  const max = Math.max(...reportData.flatMap((d) => [d.entradas, d.saidas]), 1);
  const groupW = innerW / reportData.length;
  const barW = Math.min(20, groupW / 3);
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("svg", { viewBox: `0 0 ${W} ${H}`, width: "100%", height: H, preserveAspectRatio: "none", role: "img", "aria-label": "Gráfico de entradas e saídas por dia", children: [
    Array.from({
      length: TICKS + 1
    }).map((_, i) => {
      const val = max / TICKS * i;
      const y = PAD.top + innerH - val / max * innerH;
      return /* @__PURE__ */ jsxRuntimeExports.jsxs("g", { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("line", { x1: PAD.left, y1: y, x2: W - PAD.right, y2: y, stroke: "var(--border)", strokeDasharray: "3 3" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("text", { x: PAD.left - 8, y: y + 4, textAnchor: "end", fontSize: 11, fill: "var(--muted-foreground)", children: yFmt(val) })
      ] }, i);
    }),
    reportData.map((d, i) => {
      const cx = PAD.left + groupW * i + groupW / 2;
      const hE = d.entradas / max * innerH;
      const hS = d.saidas / max * innerH;
      return /* @__PURE__ */ jsxRuntimeExports.jsxs("g", { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("rect", { x: cx - barW - 2, y: PAD.top + innerH - hE, width: barW, height: hE, rx: 3, fill: "var(--success)" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("rect", { x: cx + 2, y: PAD.top + innerH - hS, width: barW, height: hS, rx: 3, fill: "var(--lp-orange)" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("text", { x: cx, y: H - 9, textAnchor: "middle", fontSize: 11, fill: "var(--muted-foreground)", children: d.dia })
      ] }, d.dia);
    })
  ] });
}
function AreaLine({
  saldoData
}) {
  const max = Math.max(...saldoData.map((d) => d.saldo), 1);
  const stepX = innerW / (saldoData.length - 1);
  const pts = saldoData.map((d, i) => ({
    x: PAD.left + stepX * i,
    y: PAD.top + innerH - d.saldo / max * innerH,
    dia: d.dia
  }));
  const line = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
  const area = `${line} L ${pts[pts.length - 1].x} ${PAD.top + innerH} L ${pts[0].x} ${PAD.top + innerH} Z`;
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("svg", { viewBox: `0 0 ${W} ${H}`, width: "100%", height: H, preserveAspectRatio: "none", role: "img", "aria-label": "Gráfico de saldo ao longo do tempo", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("defs", { children: /* @__PURE__ */ jsxRuntimeExports.jsxs("linearGradient", { id: "saldoFill", x1: "0", y1: "0", x2: "0", y2: "1", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("stop", { offset: "0%", stopColor: "var(--lp-orange-light)", stopOpacity: 0.5 }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("stop", { offset: "100%", stopColor: "var(--lp-orange-light)", stopOpacity: 0 })
    ] }) }),
    Array.from({
      length: TICKS + 1
    }).map((_, i) => {
      const val = max / TICKS * i;
      const y = PAD.top + innerH - val / max * innerH;
      return /* @__PURE__ */ jsxRuntimeExports.jsxs("g", { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("line", { x1: PAD.left, y1: y, x2: W - PAD.right, y2: y, stroke: "var(--border)", strokeDasharray: "3 3" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("text", { x: PAD.left - 8, y: y + 4, textAnchor: "end", fontSize: 11, fill: "var(--muted-foreground)", children: yFmt(val) })
      ] }, i);
    }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("path", { d: area, fill: "url(#saldoFill)" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("path", { d: line, fill: "none", stroke: "var(--primary)", strokeWidth: 2.5, strokeLinejoin: "round", strokeLinecap: "round" }),
    pts.map((p) => /* @__PURE__ */ jsxRuntimeExports.jsxs("g", { children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("circle", { cx: p.x, cy: p.y, r: 3.5, fill: "var(--primary)", stroke: "var(--card)", strokeWidth: 2 }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("text", { x: p.x, y: H - 9, textAnchor: "middle", fontSize: 11, fill: "var(--muted-foreground)", children: p.dia })
    ] }, p.dia))
  ] });
}
function Relatorios() {
  const {
    reportData,
    saldoData,
    summary: resumo
  } = Route$t.useLoaderData();
  const [group, setGroup] = reactExports.useState("Dia");
  const summary = [{
    label: "Volume movimentado",
    value: formatBRL(resumo.volume)
  }, {
    label: "Taxas pagas",
    value: formatBRL(resumo.taxas)
  }, {
    label: "Ticket médio",
    value: formatBRL(resumo.ticketMedio)
  }];
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-5", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex flex-wrap items-center gap-2", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-2 text-sm", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-muted-foreground", children: "Agrupar por:" }),
      GROUPS.map((g) => /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => setGroup(g), className: cn("rounded-full border px-3 py-1 text-sm font-medium transition-colors", group === g ? "border-transparent bg-gradient-brand text-primary-foreground" : "border-border bg-card text-foreground hover:bg-muted"), children: g }, g))
    ] }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "grid gap-3 sm:grid-cols-3", children: summary.map((s) => /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-2xl border border-border bg-card p-4", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs font-medium text-muted-foreground", children: s.label }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-1 text-2xl font-bold tabular-nums text-foreground", children: s.value })
    ] }, s.label)) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-2xl border border-border bg-card p-4", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mb-3 flex items-center justify-between", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "text-base font-semibold text-foreground", children: "Entradas × Saídas" }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-4 text-xs text-muted-foreground", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "flex items-center gap-1.5", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "h-2.5 w-2.5 rounded-sm bg-success" }),
            " Entradas"
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "flex items-center gap-1.5", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "h-2.5 w-2.5 rounded-sm bg-lp-orange" }),
            " Saídas"
          ] })
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(GroupedBars, { reportData })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-2xl border border-border bg-card p-4", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "mb-3 text-base font-semibold text-foreground", children: "Saldo ao longo do tempo" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(AreaLine, { saldoData })
    ] })
  ] });
}
export {
  Relatorios as component
};
