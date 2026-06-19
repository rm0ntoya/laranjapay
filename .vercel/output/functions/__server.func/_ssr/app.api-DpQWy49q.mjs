import { j as jsxRuntimeExports, r as reactExports } from "../_libs/react.mjs";
import { f as useLocation, O as Outlet, L as Link } from "../_libs/tanstack__react-router.mjs";
import { B as Button, C as CredentialsRevealDialog, I as Input } from "./CredentialsRevealDialog-YqnbiFkz.mjs";
import { c as cva } from "../_libs/class-variance-authority.mjs";
import { c as cn } from "./utils-H80jjgLf.mjs";
import { D as Dialog, a as DialogContent, b as DialogHeader, c as DialogTitle } from "./dialog-CPxdlKfP.mjs";
import { m as Route$m, k as createAppFn } from "./router-Ca8NXZq8.mjs";
import "../_libs/seroval.mjs";
import "../_libs/postgres.mjs";
import { ab as Plus, Y as KeyRound, a3 as Check } from "../_libs/lucide-react.mjs";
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
import "../_libs/radix-ui__react-slot.mjs";
import "../_libs/radix-ui__react-compose-refs.mjs";
import "../_libs/clsx.mjs";
import "../_libs/tailwind-merge.mjs";
import "../_libs/radix-ui__react-dialog.mjs";
import "../_libs/radix-ui__primitive.mjs";
import "../_libs/radix-ui__react-context.mjs";
import "../_libs/radix-ui__react-id.mjs";
import "../_libs/@radix-ui/react-use-layout-effect+[...].mjs";
import "../_libs/@radix-ui/react-use-controllable-state+[...].mjs";
import "../_libs/@radix-ui/react-dismissable-layer+[...].mjs";
import "../_libs/radix-ui__react-primitive.mjs";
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
const badgeVariants = cva(
  "inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground shadow hover:bg-primary/80",
        secondary: "border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80",
        destructive: "border-transparent bg-destructive text-destructive-foreground shadow hover:bg-destructive/80",
        outline: "text-foreground"
      }
    },
    defaultVariants: {
      variant: "default"
    }
  }
);
function Badge({ className, variant, ...props }) {
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: cn(badgeVariants({ variant }), className), ...props });
}
const SCOPE_LABELS = {
  cashin: "Receber",
  cashout: "Enviar",
  balance: "Saldo",
  transactions: "Extrato",
  profile: "Perfil"
};
function AppCard({ app }) {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs(
    Link,
    {
      to: "/app/api/$appId",
      params: { appId: app.id },
      className: "block rounded-2xl border border-border bg-card p-5 transition-shadow hover:shadow-md",
      children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-start justify-between gap-3", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "font-semibold text-foreground", children: app.name }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-0.5 font-mono text-xs text-foreground/50", children: app.clientId })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(Badge, { variant: app.active ? "default" : "secondary", children: app.active ? "Ativo" : "Inativo" })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mt-3 flex flex-wrap gap-1.5", children: app.scopes.map((s) => /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "rounded-full bg-orange-500/10 px-2 py-0.5 text-xs font-medium text-orange-500", children: SCOPE_LABELS[s] ?? s }, s)) })
      ]
    }
  );
}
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
function CreateAppDialog({ open, onClose, onCreated }) {
  const [name, setName] = reactExports.useState("");
  const [description, setDescription] = reactExports.useState("");
  const [useCase, setUseCase] = reactExports.useState("");
  const [webhookUrl, setWebhookUrl] = reactExports.useState("");
  const [scopes, setScopes] = reactExports.useState(["pix.receive", "balance.read"]);
  const [loading, setLoading] = reactExports.useState(false);
  const [error, setError] = reactExports.useState(null);
  const total = SCOPE_CATEGORIES.reduce((acc, c) => acc + c.scopes.length, 0);
  const toggleScope = (s) => setScopes((prev) => prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]);
  const reset = () => {
    setName("");
    setDescription("");
    setUseCase("");
    setWebhookUrl("");
    setScopes(["pix.receive", "balance.read"]);
    setError(null);
  };
  const handleClose = () => {
    reset();
    onClose();
  };
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Nome é obrigatório.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await createAppFn({
        data: {
          name,
          description: description || void 0,
          useCase: useCase || void 0,
          scopes,
          webhookUrl: webhookUrl || void 0
        }
      });
      onCreated(result);
      reset();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao criar aplicativo.");
    } finally {
      setLoading(false);
    }
  };
  return /* @__PURE__ */ jsxRuntimeExports.jsx(Dialog, { open, onOpenChange: (v) => {
    if (!v) handleClose();
  }, children: /* @__PURE__ */ jsxRuntimeExports.jsxs(DialogContent, { className: "max-w-lg max-h-[90vh] overflow-y-auto", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx(DialogHeader, { children: /* @__PURE__ */ jsxRuntimeExports.jsx(DialogTitle, { children: "Novo aplicativo" }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("form", { onSubmit: handleSubmit, className: "space-y-5", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("label", { className: "mb-1.5 block text-sm font-medium", children: "Nome do aplicativo" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(Input, { value: name, onChange: (e) => setName(e.target.value), placeholder: "Minha Loja" })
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
        /* @__PURE__ */ jsxRuntimeExports.jsx(
          Input,
          {
            value: webhookUrl,
            onChange: (e) => setWebhookUrl(e.target.value),
            placeholder: "https://meusite.com/webhook",
            type: "url"
          }
        ),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-1 text-xs text-foreground/40", children: "Receba notificações de eventos via webhook." })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-between mb-3", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("label", { className: "text-sm font-medium", children: "Permissões iniciais" }),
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
                className: cn(
                  "flex cursor-pointer items-start gap-3 px-4 py-3 transition-colors",
                  checked ? "bg-lp-orange/5" : "hover:bg-muted/40"
                ),
                children: [
                  /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: cn(
                    "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors",
                    checked ? "border-lp-orange bg-lp-orange" : "border-border bg-transparent"
                  ), children: checked && /* @__PURE__ */ jsxRuntimeExports.jsx(Check, { className: "h-3 w-3 text-white", strokeWidth: 3 }) }),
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
      error && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm text-destructive", children: error }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex gap-2 justify-end pt-1", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { type: "button", variant: "ghost", onClick: handleClose, children: "Cancelar" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { type: "submit", disabled: loading || scopes.length === 0, children: loading ? "Criando..." : "Criar aplicativo" })
      ] })
    ] })
  ] }) });
}
function ApiAppsPage() {
  const {
    pathname
  } = useLocation();
  if (pathname !== "/app/api") return /* @__PURE__ */ jsxRuntimeExports.jsx(Outlet, {});
  const initialApps = Route$m.useLoaderData();
  const [apps, setApps] = reactExports.useState(initialApps);
  const [createOpen, setCreateOpen] = reactExports.useState(false);
  const [credentials, setCredentials] = reactExports.useState(null);
  const handleCreated = (result) => {
    const app = result.app;
    setApps((prev) => [...prev, app]);
    setCredentials({
      app,
      clientSecret: result.clientSecret,
      signingKey: result.signingKey
    });
  };
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-6 p-6", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-between", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("h1", { className: "text-2xl font-bold", children: "API" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm text-foreground/60 mt-0.5", children: "Gerencie aplicativos que acessam sua conta via API" })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs(Button, { onClick: () => setCreateOpen(true), className: "gap-2", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(Plus, { className: "h-4 w-4" }),
        " Novo aplicativo"
      ] })
    ] }),
    apps.length === 0 ? /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-2xl border border-dashed border-border p-12 text-center", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(KeyRound, { className: "mx-auto h-10 w-10 text-foreground/20 mb-3" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm text-foreground/60", children: "Nenhum aplicativo ainda. Crie um para começar." })
    ] }) : /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "grid gap-3", children: apps.map((app) => /* @__PURE__ */ jsxRuntimeExports.jsx(AppCard, { app }, app.id)) }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(CreateAppDialog, { open: createOpen, onClose: () => setCreateOpen(false), onCreated: handleCreated }),
    credentials && /* @__PURE__ */ jsxRuntimeExports.jsx(CredentialsRevealDialog, { open: true, clientId: credentials.app.clientId, clientSecret: credentials.clientSecret, signingKey: credentials.signingKey, onClose: () => setCredentials(null) })
  ] });
}
export {
  ApiAppsPage as component
};
