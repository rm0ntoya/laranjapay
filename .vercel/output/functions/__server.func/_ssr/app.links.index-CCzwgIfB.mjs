import { r as reactExports, j as jsxRuntimeExports } from "../_libs/react.mjs";
import { L as Link } from "../_libs/tanstack__react-router.mjs";
import { u as useQueryClient, a as useQuery, b as useMutation } from "../_libs/tanstack__react-query.mjs";
import { p as pausarLinkFn, b as ativarLinkFn, l as listarLinksFn } from "./payment-link.functions-CR3JXj98.mjs";
import { centsToReais } from "./money-BjVQQeBy.mjs";
import "../_libs/seroval.mjs";
import { k as Link2, w as CircleCheck, af as CreditCard, ab as Plus, aa as Search, a3 as Check, x as Copy, ag as CirclePause, ah as CirclePlay } from "../_libs/lucide-react.mjs";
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
import "../_libs/tanstack__query-core.mjs";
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
const brl = (cents) => new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL"
}).format(centsToReais(cents));
function LinksPage() {
  const qc = useQueryClient();
  const [query, setQuery] = reactExports.useState("");
  const [copied, setCopied] = reactExports.useState(null);
  const {
    data: links = [],
    isLoading
  } = useQuery({
    queryKey: ["payment-links"],
    queryFn: () => listarLinksFn()
  });
  const pausar = useMutation({
    mutationFn: (id) => pausarLinkFn({
      data: {
        id
      }
    }),
    onSuccess: () => qc.invalidateQueries({
      queryKey: ["payment-links"]
    })
  });
  const ativar = useMutation({
    mutationFn: (id) => ativarLinkFn({
      data: {
        id
      }
    }),
    onSuccess: () => qc.invalidateQueries({
      queryKey: ["payment-links"]
    })
  });
  const filtered = links.filter((l) => l.title.toLowerCase().includes(query.toLowerCase()));
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const copy = (slug) => {
    navigator.clipboard?.writeText(`${origin}/pay/${slug}`);
    setCopied(slug);
    setTimeout(() => setCopied(null), 1500);
  };
  const stats = [{
    label: "Total de links",
    value: String(links.length),
    icon: Link2
  }, {
    label: "Ativos",
    value: String(links.filter((l) => l.status === "active").length),
    icon: CircleCheck
  }, {
    label: "Pagamentos",
    value: String(links.reduce((s, l) => s + l.usedCount, 0)),
    icon: CreditCard
  }];
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-6", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-wrap items-center justify-between gap-3", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm text-muted-foreground", children: "Crie links PIX com checkout personalizado." }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs(Link, { to: "/app/links/novo", className: "inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-soft", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(Plus, { className: "h-4 w-4" }),
        " Novo link"
      ] })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "grid gap-3 sm:grid-cols-3", children: stats.map((s) => /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-2xl border border-border bg-card p-4", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-2 text-muted-foreground", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(s.icon, { className: "h-4 w-4" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-xs", children: s.label })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-1 text-2xl font-bold text-foreground", children: s.value })
    ] }, s.label)) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(Search, { className: "absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("input", { value: query, onChange: (e) => setQuery(e.target.value), placeholder: "Buscar link...", className: "w-full rounded-xl border border-border bg-background py-2.5 pl-10 pr-3 text-sm" })
    ] }),
    isLoading ? /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm text-muted-foreground", children: "Carregando..." }) : filtered.length === 0 ? /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid place-items-center gap-3 rounded-2xl border border-dashed border-border py-16 text-center", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(Link2, { className: "h-10 w-10 text-muted-foreground" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm text-muted-foreground", children: "Nenhum link ainda. Crie o primeiro." })
    ] }) : /* @__PURE__ */ jsxRuntimeExports.jsx("ul", { className: "space-y-2", children: filtered.map((l) => /* @__PURE__ */ jsxRuntimeExports.jsxs("li", { className: "flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-w-0", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-2", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "truncate font-semibold text-foreground", children: l.title }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: l.status === "active" ? "rounded-full bg-lp-orange-light/15 px-2 py-0.5 text-[11px] font-medium text-emerald-600" : "rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground", children: l.status === "active" ? "Ativo" : "Pausado" })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "truncate text-xs text-muted-foreground", children: [
          origin,
          "/pay/",
          l.slug
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "mt-1 text-xs text-muted-foreground", children: [
          l.usedCount,
          " pagamento(s)",
          l.amountCents ? ` · ${brl(l.amountCents)}` : ""
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-1", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => copy(l.slug), className: "grid h-9 w-9 place-items-center rounded-lg hover:bg-muted", title: "Copiar link", children: copied === l.slug ? /* @__PURE__ */ jsxRuntimeExports.jsx(Check, { className: "h-4 w-4 text-emerald-600" }) : /* @__PURE__ */ jsxRuntimeExports.jsx(Copy, { className: "h-4 w-4" }) }),
        l.status === "active" ? /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => pausar.mutate(l.id), className: "grid h-9 w-9 place-items-center rounded-lg hover:bg-muted", title: "Pausar", children: /* @__PURE__ */ jsxRuntimeExports.jsx(CirclePause, { className: "h-4 w-4" }) }) : /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => ativar.mutate(l.id), className: "grid h-9 w-9 place-items-center rounded-lg hover:bg-muted", title: "Ativar", children: /* @__PURE__ */ jsxRuntimeExports.jsx(CirclePlay, { className: "h-4 w-4" }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(Link, { to: "/app/links/$linkId", params: {
          linkId: l.id
        }, className: "rounded-lg px-3 py-2 text-sm font-medium text-lp-orange hover:bg-muted", children: "Editar" })
      ] })
    ] }, l.id)) })
  ] });
}
export {
  LinksPage as component
};
