import { r as reactExports, j as jsxRuntimeExports } from "../_libs/react.mjs";
import { L as Link } from "../_libs/tanstack__react-router.mjs";
import { a as formatDateLong, f as formatBRL, s as saldosMoeda } from "./mock-data-uL5CR85j.mjs";
import { E as EmBreveOverlay } from "./EmBreveOverlay-Dc4OjqLB.mjs";
import { T as TransactionRow } from "./TransactionRow-DkJjmF3Q.mjs";
import { u as useTransfer } from "./TransferModals-CnYKI8bP.mjs";
import { R as Route$y } from "./router-Ca8NXZq8.mjs";
import "../_libs/react-dom.mjs";
import "../_libs/sonner.mjs";
import "../_libs/qrcode.mjs";
import "../_libs/seroval.mjs";
import "../_libs/jspdf.mjs";
import "../_libs/postgres.mjs";
import { S as ShieldCheck, Y as KeyRound, T as FingerprintPattern, a3 as Check, E as EyeOff, f as Eye, h as ArrowDownLeft, i as ArrowUpRight, k as Link2, R as Receipt, j as ArrowLeftRight, a4 as TrendingUp, G as Percent, V as Wallet } from "../_libs/lucide-react.mjs";
import "../_libs/tanstack__router-core.mjs";
import "../_libs/cookie-es.mjs";
import "../_libs/seroval-plugins.mjs";
import "../_libs/tanstack__history.mjs";
import "node:stream/web";
import "node:stream";
import "../_libs/isbot.mjs";
import "./utils-H80jjgLf.mjs";
import "../_libs/clsx.mjs";
import "../_libs/tailwind-merge.mjs";
import "./cobranca.functions-BhXbMB_Z.mjs";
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
import "./envio.functions-D_wH4tDm.mjs";
import "./laranajapay-logo-DLGNw_6s.mjs";
import "../_libs/tanstack__query-core.mjs";
import "../_libs/tanstack__react-query.mjs";
import "./client-C0GS3r44.mjs";
import "./index-B56J1pmb.mjs";
import "./api-request-logs-D-xNcQIL.mjs";
import "../_libs/drizzle-orm.mjs";
import "os";
import "fs";
import "net";
import "tls";
import "crypto";
import "stream";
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
import "util";
import "async_hooks";
import "../_libs/dijkstrajs.mjs";
import "../_libs/pngjs.mjs";
import "zlib";
import "buffer";
import "assert";
import "path";
import "../_libs/fflate.mjs";
import "../_libs/fast-png.mjs";
import "../_libs/iobuffer.mjs";
import "../_libs/pako.mjs";
import "../_libs/html2canvas.mjs";
import "../_libs/dompurify.mjs";
import "../_libs/canvg.mjs";
import "../_libs/core-js.mjs";
import "../_libs/babel__runtime.mjs";
import "../_libs/raf.mjs";
import "../_libs/performance-now.mjs";
import "../_libs/rgbcolor.mjs";
import "../_libs/svg-pathdata.mjs";
import "../_libs/stackblur-canvas.mjs";
function buildOnboardingSteps(kycStatus, hasPin) {
  return [{
    id: "doc",
    titulo: "Enviar documentos",
    descricao: "Validação de identidade (KYC).",
    icon: "doc",
    concluido: kycStatus === "approved"
  }, {
    id: "pin",
    titulo: "Configurar PIN de transações",
    descricao: "Senha de 6 dígitos para confirmar envios.",
    icon: "pin",
    concluido: hasPin
  }, {
    id: "2fa",
    titulo: "Ativar autenticação 2FA",
    descricao: "Camada extra de segurança no login.",
    icon: "2fa",
    concluido: false
  }];
}
const stepIcons = {
  doc: FingerprintPattern,
  pin: KeyRound,
  "2fa": ShieldCheck
};
const statIcons = {
  receivable: Wallet,
  ticket: Percent,
  daily: TrendingUp,
  count: ArrowLeftRight
};
function Dashboard() {
  const {
    user,
    dashboardStats,
    reportData,
    transacoes
  } = Route$y.useLoaderData();
  const [hidden, setHidden] = reactExports.useState(false);
  const [hoje, setHoje] = reactExports.useState("");
  const {
    openSend,
    openReceive
  } = useTransfer();
  const recent = transacoes.slice(0, 5);
  const onboardingSteps = buildOnboardingSteps(user.kycStatus, user.hasPin);
  const pendingSteps = onboardingSteps.filter((s) => !s.concluido).length;
  reactExports.useEffect(() => {
    setHoje(formatDateLong((/* @__PURE__ */ new Date()).toISOString()));
  }, []);
  const quickActions = [{
    onClick: openReceive,
    label: "Receber",
    icon: ArrowDownLeft,
    tint: "bg-success/15 text-success"
  }, {
    onClick: openSend,
    label: "Enviar",
    icon: ArrowUpRight,
    tint: "bg-gradient-brand text-primary-foreground"
  }, {
    to: "/app/links",
    label: "Criar link",
    icon: Link2,
    tint: "bg-lp-orange-light/20 text-lp-orange-deep"
  }, {
    to: "/app/extrato",
    label: "Extrato",
    icon: Receipt,
    tint: "bg-lp-orange/15 text-lp-orange-deep"
  }];
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-6", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-xl font-bold text-foreground", children: [
        "Olá, ",
        user.primeiroNome
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm text-muted-foreground", children: hoje })
    ] }),
    pendingSteps > 0 && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative overflow-hidden rounded-3xl border border-border bg-card p-5 shadow-soft", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-lp-orange-light/10 blur-3xl" }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "text-base font-bold text-foreground", children: "Primeiros passos" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-0.5 text-sm text-muted-foreground", children: "Conclua seu perfil para liberar todos os recursos. Seu progresso fica salvo." }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mt-4 space-y-2.5", children: onboardingSteps.map((s) => {
          const Icon = stepIcons[s.icon];
          const step = /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-3 rounded-2xl border border-border/70 bg-muted/30 p-3", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-lp-orange-light/15 text-lp-orange-deep", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Icon, { className: "h-5 w-5" }) }),
            /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-w-0 flex-1", children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "truncate text-sm font-semibold text-foreground", children: s.titulo }),
              /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "truncate text-xs text-muted-foreground", children: s.descricao })
            ] }),
            s.concluido ? /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "inline-flex items-center gap-1 rounded-full bg-success/15 px-2.5 py-1 text-xs font-semibold text-success", children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx(Check, { className: "h-3.5 w-3.5" }),
              " Concluído"
            ] }) : /* @__PURE__ */ jsxRuntimeExports.jsx(Link, { to: "/app/config/seguranca", className: "rounded-full bg-gradient-brand px-3.5 py-1.5 text-xs font-semibold text-primary-foreground shadow-soft transition-transform hover:-translate-y-0.5", children: "Configurar" })
          ] });
          return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { children: s.icon === "2fa" ? /* @__PURE__ */ jsxRuntimeExports.jsx(EmBreveOverlay, { children: step }) : step }, s.id);
        }) })
      ] })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid gap-4 lg:grid-cols-[1.4fr_1fr]", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative overflow-hidden rounded-3xl bg-gradient-brand p-6 text-primary-foreground shadow-glow-mint", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "absolute -right-10 -top-10 h-40 w-40 rounded-full bg-primary-foreground/10 blur-2xl" }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-between", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm text-primary-foreground/80", children: "Saldo disponível" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => setHidden((v) => !v), "aria-label": hidden ? "Mostrar saldo" : "Ocultar saldo", className: "grid h-9 w-9 place-items-center rounded-full bg-primary-foreground/15 text-primary-foreground transition-colors hover:bg-primary-foreground/25", children: hidden ? /* @__PURE__ */ jsxRuntimeExports.jsx(EyeOff, { className: "h-4 w-4" }) : /* @__PURE__ */ jsxRuntimeExports.jsx(Eye, { className: "h-4 w-4" }) })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-2 text-4xl font-bold tabular-nums", children: hidden ? "R$ ••••••" : formatBRL(user.saldo) }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "inline-flex items-center gap-1.5 text-primary-foreground/90", children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowDownLeft, { className: "h-4 w-4" }),
              " Entradas:",
              " ",
              /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "font-semibold tabular-nums", children: hidden ? "•••" : formatBRL(user.entradasMes) })
            ] }),
            /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "inline-flex items-center gap-1.5 text-primary-foreground/90", children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowUpRight, { className: "h-4 w-4" }),
              " Saídas:",
              " ",
              /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "font-semibold tabular-nums", children: hidden ? "•••" : formatBRL(user.saidasMes) })
            ] })
          ] })
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "grid grid-cols-2 gap-3", children: quickActions.map((action) => {
        const Icon = action.icon;
        const cardCls = "flex flex-col items-start justify-between gap-6 rounded-2xl border border-border bg-card p-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-soft";
        const inner = /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: `grid h-11 w-11 place-items-center rounded-xl ${action.tint}`, children: /* @__PURE__ */ jsxRuntimeExports.jsx(Icon, { className: "h-5 w-5" }) }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-sm font-semibold text-foreground", children: action.label })
        ] });
        return "to" in action ? /* @__PURE__ */ jsxRuntimeExports.jsx(Link, { to: action.to, className: cardCls, children: inner }, action.label) : /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: action.onClick, className: cardCls, children: inner }, action.label);
      }) })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "grid grid-cols-2 gap-3 lg:grid-cols-4", children: dashboardStats.map((s) => {
      const Icon = statIcons[s.icon];
      return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-2xl border border-border bg-card p-4 shadow-soft", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-between", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs font-medium text-muted-foreground", children: s.label }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "grid h-9 w-9 place-items-center rounded-xl bg-lp-orange-light/15 text-lp-orange-deep", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Icon, { className: "h-4 w-4" }) })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-2 text-xl font-bold tabular-nums text-foreground", children: s.valor }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-0.5 text-[11px] text-muted-foreground", children: s.sub })
      ] }, s.label);
    }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid gap-4 lg:grid-cols-2", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(DailyFlow, { reportData }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs(EmBreveOverlay, { className: "rounded-2xl border border-border bg-card p-4", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mb-3 flex items-center justify-between px-1", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "text-base font-semibold text-foreground", children: "Saldos por moeda" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-xs text-muted-foreground", children: "Maior saldo" })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("ul", { className: "space-y-3", children: saldosMoeda.map((m) => /* @__PURE__ */ jsxRuntimeExports.jsxs("li", { className: "flex items-center gap-3", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: `grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-bold ${m.cor}`, children: m.sigla.slice(0, 3) }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-w-0 flex-1", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-between gap-2", children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "truncate text-sm font-semibold text-foreground", children: m.nome }),
              /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "shrink-0 text-sm font-semibold tabular-nums text-foreground", children: m.valor })
            ] }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted", children: /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "h-full rounded-full bg-gradient-brand", style: {
              width: `${m.pct}%`
            } }) })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "w-9 shrink-0 text-right text-xs font-medium tabular-nums text-muted-foreground", children: [
            m.pct,
            "%"
          ] })
        ] }, m.sigla)) })
      ] })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-2xl border border-border bg-card p-4", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mb-2 flex items-center justify-between px-2", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "text-base font-semibold text-foreground", children: "Atividade recente" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(Link, { to: "/app/extrato", className: "text-sm font-medium text-lp-orange hover:underline", children: "Ver tudo" })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "divide-y divide-border/70", children: recent.map((tx) => /* @__PURE__ */ jsxRuntimeExports.jsx(TransactionRow, { tx }, tx.id)) })
    ] })
  ] });
}
function DailyFlow({
  reportData
}) {
  const max = Math.max(...reportData.flatMap((d) => [d.entradas, d.saidas]), 1);
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-2xl border border-border bg-card p-4", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mb-1 flex items-center justify-between px-1", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "text-base font-semibold text-foreground", children: "Fluxo financeiro diário" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-xs text-muted-foreground", children: "Últimos 7 dias" })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "px-1 text-xs text-muted-foreground", children: "Entradas e saídas no período." }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mt-4 flex h-40 items-end justify-between gap-2", children: reportData.map((d) => /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-1 flex-col items-center gap-1", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex h-32 w-full items-end justify-center gap-1", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "w-1/2 rounded-t bg-gradient-brand transition-all", style: {
          height: `${Math.max(d.entradas / max * 100, 3)}%`
        }, title: `Entradas: ${formatBRL(d.entradas)}` }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "w-1/2 rounded-t bg-lp-orange/40 transition-all", style: {
          height: `${Math.max(d.saidas / max * 100, 3)}%`
        }, title: `Saídas: ${formatBRL(d.saidas)}` })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-[10px] text-muted-foreground", children: d.dia.slice(0, 2) })
    ] }, d.dia)) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-3 flex items-center justify-center gap-5 text-xs", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "inline-flex items-center gap-1.5 text-muted-foreground", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "h-2.5 w-2.5 rounded-sm bg-gradient-brand" }),
        " Entradas"
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "inline-flex items-center gap-1.5 text-muted-foreground", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "h-2.5 w-2.5 rounded-sm bg-lp-orange/40" }),
        " Saídas"
      ] })
    ] })
  ] });
}
export {
  Dashboard as component
};
