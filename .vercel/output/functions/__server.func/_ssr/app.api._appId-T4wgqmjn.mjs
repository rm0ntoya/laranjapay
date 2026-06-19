import { j as jsxRuntimeExports, r as reactExports } from "../_libs/react.mjs";
import { B as Button, I as Input, C as CredentialsRevealDialog } from "./CredentialsRevealDialog-YqnbiFkz.mjs";
import { R as Root2, L as List, T as Trigger, C as Content } from "../_libs/radix-ui__react-tabs.mjs";
import { c as cn } from "./utils-H80jjgLf.mjs";
import { o as Route$c, t as toggleAppFn, n as rollCredentialsFn, u as updateAppFn } from "./router-Ca8NXZq8.mjs";
import { c as createSsrRpc } from "./admin.functions-lx9n4r-1.mjs";
import { c as createServerFn } from "./server-BxFQHpYz.mjs";
import { a as authMiddleware } from "./auth-middleware-U326-Phe.mjs";
import { t as toast } from "../_libs/sonner.mjs";
import "../_libs/postgres.mjs";
import "../_libs/seroval.mjs";
import { am as Power, an as RotateCcw, ao as Activity, ap as Settings, a3 as Check, ab as Plus, X, aq as Save } from "../_libs/lucide-react.mjs";
import { R as ResponsiveContainer, B as BarChart, b as CartesianGrid, X as XAxis, Y as YAxis, T as Tooltip, a as Bar } from "../_libs/recharts.mjs";
import { o as objectType, s as stringType } from "../_libs/zod.mjs";
import "./dialog-CPxdlKfP.mjs";
import "../_libs/radix-ui__react-dialog.mjs";
import "../_libs/radix-ui__primitive.mjs";
import "../_libs/radix-ui__react-compose-refs.mjs";
import "../_libs/radix-ui__react-context.mjs";
import "../_libs/radix-ui__react-id.mjs";
import "../_libs/@radix-ui/react-use-layout-effect+[...].mjs";
import "../_libs/@radix-ui/react-use-controllable-state+[...].mjs";
import "../_libs/@radix-ui/react-dismissable-layer+[...].mjs";
import "../_libs/radix-ui__react-primitive.mjs";
import "../_libs/react-dom.mjs";
import "util";
import "async_hooks";
import "crypto";
import "stream";
import "../_libs/radix-ui__react-slot.mjs";
import "../_libs/@radix-ui/react-use-callback-ref+[...].mjs";
import "../_libs/@radix-ui/react-use-escape-keydown+[...].mjs";
import "../_libs/radix-ui__react-focus-scope.mjs";
import "../_libs/radix-ui__react-portal.mjs";
import "../_libs/radix-ui__react-presence.mjs";
import "../_libs/radix-ui__react-focus-guards.mjs";
import "../_libs/react-remove-scroll.mjs";
import "tslib";
import "../_libs/react-remove-scroll-bar.mjs";
import "../_libs/react-style-singleton.mjs";
import "../_libs/get-nonce.mjs";
import "../_libs/use-sidecar.mjs";
import "../_libs/use-callback-ref.mjs";
import "../_libs/aria-hidden.mjs";
import "../_libs/class-variance-authority.mjs";
import "../_libs/clsx.mjs";
import "../_libs/radix-ui__react-roving-focus.mjs";
import "../_libs/radix-ui__react-collection.mjs";
import "../_libs/radix-ui__react-direction.mjs";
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
import "../_libs/isbot.mjs";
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
import "node:crypto";
import "./kyc-CxI3RJVe.mjs";
import "./errors-DCp6SoFk.mjs";
import "./notificacoes-B47GDz5h.mjs";
import "./sign-2SvllH9P.mjs";
import "./cobranca-ZkmU1nbz.mjs";
import "./fee-engine-nDIOvC5J.mjs";
import "./ledger-CIKOnz2e.mjs";
import "./api-signature-CCRLFUaO.mjs";
import "node:async_hooks";
import "../_libs/h3-v2.mjs";
import "../_libs/rou3.mjs";
import "../_libs/srvx.mjs";
import "./session-C59decqQ.mjs";
import "../_libs/iron-session.mjs";
import "../_libs/cookie.mjs";
import "../_libs/iron-webcrypto.mjs";
import "../_libs/uncrypto.mjs";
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
const Tabs = Root2;
const TabsList = reactExports.forwardRef(({ className, ...props }, ref) => /* @__PURE__ */ jsxRuntimeExports.jsx(
  List,
  {
    ref,
    className: cn(
      "inline-flex h-9 items-center justify-center rounded-lg bg-muted p-1 text-muted-foreground",
      className
    ),
    ...props
  }
));
TabsList.displayName = List.displayName;
const TabsTrigger = reactExports.forwardRef(({ className, ...props }, ref) => /* @__PURE__ */ jsxRuntimeExports.jsx(
  Trigger,
  {
    ref,
    className: cn(
      "inline-flex items-center justify-center whitespace-nowrap rounded-md px-3 py-1 text-sm font-medium ring-offset-background cursor-pointer transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow",
      className
    ),
    ...props
  }
));
TabsTrigger.displayName = Trigger.displayName;
const TabsContent = reactExports.forwardRef(({ className, ...props }, ref) => /* @__PURE__ */ jsxRuntimeExports.jsx(
  Content,
  {
    ref,
    className: cn(
      "mt-2 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
      className
    ),
    ...props
  }
));
TabsContent.displayName = Content.displayName;
const getAppStatsFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).inputValidator(objectType({
  appId: stringType().uuid()
})).handler(createSsrRpc("897c24db4574c0f81fe9f7ba1f0fb01e90c0f29793a28f2ded074b49cd4284cd"));
const USE_CASES = [
  { id: "checkout", label: "Checkout" },
  { id: "ecommerce", label: "E-commerce" },
  { id: "fintech", label: "Fintech" },
  { id: "igaming", label: "iGaming" },
  { id: "infoproduto", label: "Infoproduto" },
  { id: "marketplace", label: "Marketplace" },
  { id: "saas", label: "SaaS" },
  { id: "outro", label: "Outro" }
];
const SCOPE_CATEGORIES = [
  {
    label: "RECEBIMENTOS E PAGAMENTOS",
    scopes: [
      { id: "pix.receive", label: "Receber pagamentos (entradas)", description: "Recebe entradas PIX na conta.", code: "pix.receive" },
      { id: "pix.send", label: "Enviar pagamentos (saídas)", description: "Envia saídas PIX (cashout).", code: "pix.send" }
    ]
  },
  {
    label: "CONSULTAS",
    scopes: [
      { id: "balance.read", label: "Consultar saldo", description: "Lê saldo disponível da conta.", code: "balance.read" },
      { id: "transactions.read", label: "Listar transações", description: "Lista histórico de transações.", code: "transactions.read" },
      { id: "profile.read", label: "Ver perfil", description: "Acessa dados públicos do usuário.", code: "profile.read" }
    ]
  }
];
function StatCard({ label, value, sub }) {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-2xl border border-border bg-card p-5", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm text-foreground/50", children: label }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-1 text-3xl font-bold tabular-nums text-foreground", children: value }),
    sub && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-0.5 text-xs text-foreground/40", children: sub })
  ] });
}
function DetailRow({ label, value }) {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-start justify-between py-3 border-b border-border last:border-0 gap-4", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-sm text-foreground/50 shrink-0", children: label }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-sm text-foreground text-right break-all", children: value })
  ] });
}
function AppDetailPage({ app: initialApp }) {
  const [app, setApp] = reactExports.useState(initialApp);
  const [name, setName] = reactExports.useState(app.name);
  const [description, setDescription] = reactExports.useState(app.description ?? "");
  const [useCase, setUseCase] = reactExports.useState(app.useCase ?? "");
  const [webhookUrl, setWebhookUrl] = reactExports.useState(app.webhookUrl ?? "");
  const [scopes, setScopes] = reactExports.useState(app.scopes);
  const [ipInput, setIpInput] = reactExports.useState("");
  const [ipWhitelist, setIpWhitelist] = reactExports.useState(app.ipWhitelist);
  const [saving, setSaving] = reactExports.useState(false);
  const [credentials, setCredentials] = reactExports.useState(null);
  const [stats, setStats] = reactExports.useState(null);
  const [statsLoading, setStatsLoading] = reactExports.useState(true);
  reactExports.useEffect(() => {
    getAppStatsFn({ data: { appId: app.id } }).then((s) => setStats(s)).catch(() => {
    }).finally(() => setStatsLoading(false));
  }, [app.id]);
  const toggleScope = (s) => setScopes((prev) => prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]);
  const addIp = () => {
    const ip = ipInput.trim();
    if (ip && !ipWhitelist.includes(ip)) {
      setIpWhitelist((prev) => [...prev, ip]);
      setIpInput("");
    }
  };
  const save = async () => {
    setSaving(true);
    try {
      const updated = await updateAppFn({ data: { appId: app.id, name, description: description || null, useCase: useCase || null, webhookUrl: webhookUrl || null, scopes, ipWhitelist } });
      setApp(updated);
      toast.success("Alterações salvas.");
    } catch (err) {
      toast.error(err?.message ?? "Erro ao salvar.");
    } finally {
      setSaving(false);
    }
  };
  const toggle = async () => {
    try {
      const updated = await toggleAppFn({ data: { appId: app.id } });
      setApp(updated);
      toast.success(app.active ? "Aplicativo desativado." : "Aplicativo reativado.");
    } catch (err) {
      toast.error(err?.message ?? "Erro ao alternar status.");
    }
  };
  const roll = async () => {
    if (!confirm("Rolar as credenciais vai invalidar o client_secret e signing_key atuais. Continuar?")) return;
    try {
      const result = await rollCredentialsFn({ data: { appId: app.id } });
      setApp(result.app);
      setCredentials({ clientSecret: result.clientSecret, signingKey: result.signingKey });
      toast.success("Credenciais roladas com sucesso.");
    } catch (err) {
      toast.error(err?.message ?? "Erro ao rolar credenciais.");
    }
  };
  const useCaseLabel = USE_CASES.find((u) => u.id === app.useCase)?.label ?? app.useCase ?? "—";
  const total = SCOPE_CATEGORIES.reduce((acc, c) => acc + c.scopes.length, 0);
  const successRate = stats && stats.last30Days > 0 ? Math.round(stats.statusBreakdown.filter((s) => s.status_code < 400).reduce((a, s) => a + s.total, 0) / stats.last30Days * 100) : null;
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-6 p-6", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-between", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("h1", { className: "text-2xl font-bold", children: app.name }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-1 flex items-center gap-2", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: cn(
            "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
            app.active ? "bg-green-500/10 text-green-600" : "bg-muted text-foreground/50"
          ), children: app.active ? "Ativo" : "Inativo" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("code", { className: "font-mono text-xs text-foreground/40", children: app.clientId })
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex gap-2", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs(Button, { variant: "outline", size: "sm", onClick: toggle, className: "gap-1.5", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(Power, { className: "h-3.5 w-3.5" }),
          app.active ? "Desativar" : "Reativar"
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs(Button, { variant: "outline", size: "sm", onClick: roll, className: "gap-1.5", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(RotateCcw, { className: "h-3.5 w-3.5" }),
          " Rolar credenciais"
        ] })
      ] })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs(Tabs, { defaultValue: "overview", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs(TabsList, { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs(TabsTrigger, { value: "overview", className: "gap-1.5", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(Activity, { className: "h-4 w-4" }),
          " Visão geral"
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs(TabsTrigger, { value: "settings", className: "gap-1.5", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(Settings, { className: "h-4 w-4" }),
          " Configurações"
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs(TabsContent, { value: "overview", className: "mt-6 space-y-6", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid grid-cols-2 gap-4 lg:grid-cols-4", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(
            StatCard,
            {
              label: "Requisições hoje",
              value: statsLoading ? "—" : stats?.today ?? 0
            }
          ),
          /* @__PURE__ */ jsxRuntimeExports.jsx(
            StatCard,
            {
              label: "Últimos 30 dias",
              value: statsLoading ? "—" : stats?.last30Days ?? 0
            }
          ),
          /* @__PURE__ */ jsxRuntimeExports.jsx(
            StatCard,
            {
              label: "Taxa de sucesso",
              value: statsLoading ? "—" : successRate !== null ? `${successRate}%` : "—",
              sub: "Status < 400"
            }
          ),
          /* @__PURE__ */ jsxRuntimeExports.jsx(
            StatCard,
            {
              label: "Caso de uso",
              value: useCaseLabel
            }
          )
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-2xl border border-border bg-card p-5", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "text-sm font-semibold mb-4", children: "Requisições — últimos 30 dias" }),
          statsLoading ? /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "h-48 flex items-center justify-center text-sm text-foreground/40", children: "Carregando..." }) : !stats || stats.perDay.length === 0 ? /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "h-48 flex items-center justify-center text-sm text-foreground/40", children: "Sem dados ainda. Faça sua primeira requisição via API." }) : /* @__PURE__ */ jsxRuntimeExports.jsx(ResponsiveContainer, { width: "100%", height: 200, children: /* @__PURE__ */ jsxRuntimeExports.jsxs(BarChart, { data: stats.perDay, margin: { top: 0, right: 0, left: -20, bottom: 0 }, children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx(CartesianGrid, { strokeDasharray: "3 3", className: "stroke-border" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx(XAxis, { dataKey: "day", tick: { fontSize: 11 }, tickFormatter: (d) => d.slice(5) }),
            /* @__PURE__ */ jsxRuntimeExports.jsx(YAxis, { tick: { fontSize: 11 }, allowDecimals: false }),
            /* @__PURE__ */ jsxRuntimeExports.jsx(
              Tooltip,
              {
                contentStyle: { fontSize: 12, borderRadius: 8, border: "1px solid hsl(var(--border))" },
                labelFormatter: (d) => `Dia: ${d}`,
                formatter: (v) => [v, "Requisições"]
              }
            ),
            /* @__PURE__ */ jsxRuntimeExports.jsx(Bar, { dataKey: "total", fill: "#f97316", radius: [4, 4, 0, 0] })
          ] }) })
        ] }),
        stats && stats.statusBreakdown.length > 0 && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-2xl border border-border bg-card p-5", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "text-sm font-semibold mb-3", children: "Distribuição por status" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex flex-wrap gap-3", children: stats.statusBreakdown.map((s) => /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: cn(
            "flex items-center gap-2 rounded-xl px-3 py-2 text-sm",
            s.status_code < 400 ? "bg-green-500/10 text-green-700 dark:text-green-400" : "bg-red-500/10 text-red-700 dark:text-red-400"
          ), children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "font-mono font-bold", children: s.status_code }),
            /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { children: [
              s.total,
              "x"
            ] })
          ] }, s.status_code)) })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-2xl border border-border bg-card p-5", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "text-sm font-semibold mb-1", children: "Detalhes do aplicativo" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(DetailRow, { label: "App ID (Client ID)", value: /* @__PURE__ */ jsxRuntimeExports.jsx("code", { className: "font-mono text-xs", children: app.clientId }) }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(DetailRow, { label: "Caso de uso", value: useCaseLabel }),
          app.description && /* @__PURE__ */ jsxRuntimeExports.jsx(DetailRow, { label: "Descrição", value: app.description }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(DetailRow, { label: "Criado em", value: new Date(app.createdAt).toLocaleString("pt-BR") }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(DetailRow, { label: "Permissões", value: /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex flex-wrap gap-1 justify-end", children: app.scopes.map((s) => /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "rounded-full bg-orange-500/10 px-2 py-0.5 text-xs font-medium text-orange-500", children: s }, s)) }) })
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(TabsContent, { value: "settings", className: "mt-6", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-2xl border border-border bg-card p-5 space-y-4 max-w-2xl", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "text-sm font-semibold", children: "Configurações" }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("label", { className: "mb-1.5 block text-sm font-medium", children: "Nome" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(Input, { value: name, onChange: (e) => setName(e.target.value) })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("label", { className: "mb-1.5 block text-sm font-medium", children: [
            "Descrição ",
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-foreground/40 font-normal", children: "(opcional)" })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(Input, { value: description, onChange: (e) => setDescription(e.target.value), placeholder: "Descreva o uso deste app" })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("label", { className: "mb-1.5 block text-sm font-medium", children: "Caso de uso" }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs(
            "select",
            {
              value: useCase,
              onChange: (e) => setUseCase(e.target.value),
              className: "h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40",
              children: [
                /* @__PURE__ */ jsxRuntimeExports.jsx("option", { value: "", children: "Selecionar..." }),
                USE_CASES.map((u) => /* @__PURE__ */ jsxRuntimeExports.jsx("option", { value: u.id, children: u.label }, u.id))
              ]
            }
          )
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("label", { className: "mb-1.5 block text-sm font-medium", children: [
            "URL do sistema ",
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-foreground/40 font-normal", children: "(opcional)" })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(Input, { value: webhookUrl, onChange: (e) => setWebhookUrl(e.target.value), placeholder: "https://meusite.com/webhook", type: "url" })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-between mb-3", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("label", { className: "text-sm font-medium", children: "Permissões" }),
            /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "text-xs text-foreground/40", children: [
              scopes.length,
              " de ",
              total,
              " selecionadas"
            ] })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "space-y-4", children: SCOPE_CATEGORIES.map((cat) => /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mb-2 text-[10px] font-semibold tracking-widest text-foreground/40 uppercase", children: cat.label }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "rounded-xl border border-border overflow-hidden divide-y divide-border", children: cat.scopes.map((scope) => {
              const checked = scopes.includes(scope.id);
              return /* @__PURE__ */ jsxRuntimeExports.jsxs(
                "label",
                {
                  className: cn("flex cursor-pointer items-start gap-3 px-4 py-3 transition-colors", checked ? "bg-lp-orange/5" : "hover:bg-muted/40"),
                  children: [
                    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: cn("mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors", checked ? "border-lp-orange bg-lp-orange" : "border-border bg-transparent"), children: checked && /* @__PURE__ */ jsxRuntimeExports.jsx(Check, { className: "h-3 w-3 text-white", strokeWidth: 3 }) }),
                    /* @__PURE__ */ jsxRuntimeExports.jsx("input", { type: "checkbox", className: "sr-only", checked, onChange: () => toggleScope(scope.id) }),
                    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex-1 min-w-0", children: [
                      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-2 flex-wrap", children: [
                        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-sm font-medium text-foreground", children: scope.label }),
                        /* @__PURE__ */ jsxRuntimeExports.jsx("code", { className: "rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-mono text-foreground/60", children: scope.code })
                      ] }),
                      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-0.5 text-xs text-foreground/50", children: scope.description })
                    ] })
                  ]
                },
                scope.id
              );
            }) })
          ] }, cat.label)) })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("label", { className: "mb-1.5 block text-sm font-medium", children: [
            "IP Whitelist ",
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-foreground/40 font-normal", children: "(cashout)" })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex gap-2 mb-2", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx(Input, { value: ipInput, onChange: (e) => setIpInput(e.target.value), placeholder: "192.168.1.1", onKeyDown: (e) => e.key === "Enter" && (e.preventDefault(), addIp()) }),
            /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { type: "button", variant: "outline", size: "sm", onClick: addIp, children: /* @__PURE__ */ jsxRuntimeExports.jsx(Plus, { className: "h-4 w-4" }) })
          ] }),
          ipWhitelist.length === 0 ? /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs text-foreground/40", children: "Vazio = qualquer IP permitido" }) : /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex flex-wrap gap-1.5", children: ipWhitelist.map((ip) => /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-mono", children: [
            ip,
            /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => setIpWhitelist((prev) => prev.filter((x) => x !== ip)), children: /* @__PURE__ */ jsxRuntimeExports.jsx(X, { className: "h-3 w-3 text-foreground/40 hover:text-destructive" }) })
          ] }, ip)) })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs(Button, { onClick: save, disabled: saving, className: "gap-1.5 w-full", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(Save, { className: "h-4 w-4" }),
          " ",
          saving ? "Salvando..." : "Salvar alterações"
        ] })
      ] }) })
    ] }),
    credentials && /* @__PURE__ */ jsxRuntimeExports.jsx(
      CredentialsRevealDialog,
      {
        open: true,
        clientId: app.clientId,
        clientSecret: credentials.clientSecret,
        signingKey: credentials.signingKey,
        onClose: () => setCredentials(null)
      }
    )
  ] });
}
const SplitComponent = () => {
  const app = Route$c.useLoaderData();
  return /* @__PURE__ */ jsxRuntimeExports.jsx(AppDetailPage, { app });
};
export {
  SplitComponent as component
};
