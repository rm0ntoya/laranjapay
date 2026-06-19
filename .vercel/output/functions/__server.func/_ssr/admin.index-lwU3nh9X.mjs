import { r as reactExports, j as jsxRuntimeExports } from "../_libs/react.mjs";
import { a as useQuery } from "../_libs/tanstack__react-query.mjs";
import { b as getAdminMetricsFn, d as getAdminBalanceFn } from "./admin.functions-lx9n4r-1.mjs";
import "../_libs/seroval.mjs";
import { V as Wallet, a6 as ArrowDownToLine, a7 as ArrowUpFromLine, G as Percent, a4 as TrendingUp, t as Clock, n as Users, a8 as TrendingDown } from "../_libs/lucide-react.mjs";
import { R as ResponsiveContainer, B as BarChart, X as XAxis, Y as YAxis, T as Tooltip, a as Bar, C as Cell } from "../_libs/recharts.mjs";
import "../_libs/tanstack__query-core.mjs";
import "./server-BxFQHpYz.mjs";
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
import "../_libs/zod.mjs";
import "../_libs/clsx.mjs";
import "../_libs/lodash.mjs";
import "../_libs/tiny-invariant.mjs";
import "../_libs/react-is.mjs";
import "../_libs/d3-shape.mjs";
import "../_libs/d3-path.mjs";
import "../_libs/react-smooth.mjs";
import "../_libs/prop-types.mjs";
import "../_libs/fast-equals.mjs";
import "../_libs/victory-vendor.mjs";
import "../_libs/d3-scale.mjs";
import "../_libs/internmap.mjs";
import "../_libs/d3-array.mjs";
import "../_libs/d3-time-format.mjs";
import "../_libs/d3-time.mjs";
import "../_libs/d3-interpolate.mjs";
import "../_libs/d3-color.mjs";
import "../_libs/d3-format.mjs";
import "../_libs/recharts-scale.mjs";
import "../_libs/decimal.js-light.mjs";
import "../_libs/eventemitter3.mjs";
function MetricCard({ label, value, variacaoPct, icon }) {
  const up = (variacaoPct ?? 0) >= 0;
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-2xl border border-border bg-card p-4", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-2 text-muted-foreground", children: [
      icon,
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-xs", children: label })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-1 text-2xl font-bold text-foreground", children: value }),
    variacaoPct != null && /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: `mt-1 flex items-center gap-1 text-xs ${up ? "text-emerald-600" : "text-destructive"}`, children: [
      up ? /* @__PURE__ */ jsxRuntimeExports.jsx(TrendingUp, { className: "h-3 w-3" }) : /* @__PURE__ */ jsxRuntimeExports.jsx(TrendingDown, { className: "h-3 w-3" }),
      Math.abs(variacaoPct),
      "% vs período anterior"
    ] })
  ] });
}
const brl = (cents) => new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL"
}).format(cents / 100);
function AdminOverview() {
  const [periodo, setPeriodo] = reactExports.useState("30d");
  const {
    data: m
  } = useQuery({
    queryKey: ["admin-metrics", periodo],
    queryFn: () => getAdminMetricsFn({
      data: {
        periodo
      }
    })
  });
  const {
    data: bal
  } = useQuery({
    queryKey: ["admin-balance"],
    queryFn: () => getAdminBalanceFn()
  });
  const chart = m ? [{
    nome: "Entradas",
    valor: m.entradasCents,
    cor: "#10b981"
  }, {
    nome: "Saques",
    valor: m.saquesCents,
    cor: "#ef4444"
  }, {
    nome: "Taxas",
    valor: m.receitaTaxasCents,
    cor: "#0ea5e9"
  }] : [];
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-6", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-wrap items-center justify-between gap-3", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("h1", { className: "text-xl font-bold text-foreground", children: "Visão geral" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex gap-1 rounded-xl border border-border p-1", children: ["hoje", "7d", "30d", "total"].map((p) => /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => setPeriodo(p), className: periodo === p ? "rounded-lg bg-gradient-brand px-3 py-1.5 text-xs font-semibold text-primary-foreground" : "rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted", children: p === "hoje" ? "Hoje" : p === "total" ? "Total" : p }, p)) })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid gap-3 sm:grid-cols-2 lg:grid-cols-4", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(MetricCard, { label: "Saldo BSPay", value: brl(bal?.availableCents ?? 0), icon: /* @__PURE__ */ jsxRuntimeExports.jsx(Wallet, { className: "h-4 w-4" }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(MetricCard, { label: "Entradas", value: brl(m?.entradasCents ?? 0), variacaoPct: m?.variacao.entradasPct, icon: /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowDownToLine, { className: "h-4 w-4" }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(MetricCard, { label: "Saques", value: brl(m?.saquesCents ?? 0), variacaoPct: m?.variacao.saquesPct, icon: /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowUpFromLine, { className: "h-4 w-4" }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(MetricCard, { label: "Receita de taxas", value: brl(m?.receitaTaxasCents ?? 0), variacaoPct: m?.variacao.receitaTaxasPct, icon: /* @__PURE__ */ jsxRuntimeExports.jsx(Percent, { className: "h-4 w-4" }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(MetricCard, { label: "Ticket médio", value: brl(m?.ticketMedioCents ?? 0), icon: /* @__PURE__ */ jsxRuntimeExports.jsx(TrendingUp, { className: "h-4 w-4" }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(MetricCard, { label: "Média de depósito", value: brl(m?.mediaDepositoCents ?? 0), icon: /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowDownToLine, { className: "h-4 w-4" }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(MetricCard, { label: "Saldo na plataforma", value: brl(m?.saldoTotalPlataformaCents ?? 0), icon: /* @__PURE__ */ jsxRuntimeExports.jsx(Wallet, { className: "h-4 w-4" }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(MetricCard, { label: "Retenção média", value: `${(m?.retencaoMediaDias ?? 0).toFixed(1)} dias`, icon: /* @__PURE__ */ jsxRuntimeExports.jsx(Clock, { className: "h-4 w-4" }) })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid gap-4 lg:grid-cols-[2fr_1fr]", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-2xl border border-border bg-card p-5", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mb-3 text-sm font-semibold text-foreground", children: "Entradas × Saques × Taxas" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "h-64", children: /* @__PURE__ */ jsxRuntimeExports.jsx(ResponsiveContainer, { width: "100%", height: "100%", children: /* @__PURE__ */ jsxRuntimeExports.jsxs(BarChart, { data: chart, children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(XAxis, { dataKey: "nome", tick: {
            fontSize: 12
          } }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(YAxis, { tickFormatter: (v) => brl(Number(v)), width: 80, tick: {
            fontSize: 11
          } }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(Tooltip, { formatter: (v) => brl(Number(v)) }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(Bar, { dataKey: "valor", radius: [6, 6, 0, 0], children: chart.map((c) => /* @__PURE__ */ jsxRuntimeExports.jsx(Cell, { fill: c.cor }, c.nome)) })
        ] }) }) })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-2xl border border-border bg-card p-5", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "mb-3 flex items-center gap-2 text-sm font-semibold text-foreground", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(Users, { className: "h-4 w-4" }),
          " Usuários"
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("ul", { className: "space-y-2 text-sm", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("li", { className: "flex justify-between", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-muted-foreground", children: "Total" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("b", { children: m?.usuarios.total ?? 0 })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("li", { className: "flex justify-between", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-muted-foreground", children: "Ativos" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("b", { children: m?.usuarios.ativos ?? 0 })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("li", { className: "flex justify-between", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-muted-foreground", children: "KYC pendente" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("b", { children: m?.usuarios.kycPendente ?? 0 })
          ] })
        ] })
      ] })
    ] })
  ] });
}
export {
  AdminOverview as component
};
