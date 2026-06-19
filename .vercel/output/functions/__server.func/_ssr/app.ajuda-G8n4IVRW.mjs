import { r as reactExports, j as jsxRuntimeExports } from "../_libs/react.mjs";
import { u as useQueryClient, a as useQuery, b as useMutation } from "../_libs/tanstack__react-query.mjs";
import { t as toast } from "../_libs/sonner.mjs";
import { e as faqs } from "./mock-data-uL5CR85j.mjs";
import { c as cn } from "./utils-H80jjgLf.mjs";
import { c as createSsrRpc } from "./admin.functions-lx9n4r-1.mjs";
import { c as createServerFn } from "./server-BxFQHpYz.mjs";
import { a as authMiddleware } from "./auth-middleware-U326-Phe.mjs";
import "../_libs/seroval.mjs";
import { aa as Search, w as CircleCheck, t as Clock, a2 as ChevronDown, q as Headset } from "../_libs/lucide-react.mjs";
import { o as objectType, s as stringType } from "../_libs/zod.mjs";
import "../_libs/tanstack__query-core.mjs";
import "../_libs/react-dom.mjs";
import "util";
import "async_hooks";
import "crypto";
import "stream";
import "../_libs/clsx.mjs";
import "../_libs/tailwind-merge.mjs";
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
import "../_libs/isbot.mjs";
import "./session-C59decqQ.mjs";
import "../_libs/iron-session.mjs";
import "../_libs/cookie.mjs";
import "../_libs/iron-webcrypto.mjs";
import "../_libs/uncrypto.mjs";
import "node:crypto";
const listarTicketsFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).handler(createSsrRpc("fb5ce1dcd5123b1e1282118806ea61a783e3949d9f15246cd81c0cb52db69ee4"));
const criarTicketFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  assunto: stringType().min(1),
  descricao: stringType().min(1)
})).handler(createSsrRpc("5c7560f2ce207209760247b7430f952a35dc7c45ed28750fce1720fef0800913"));
const statusLabel = {
  aberto: "Aberto",
  em_andamento: "Em andamento",
  resolvido: "Resolvido"
};
const statusStyle = {
  Aberto: "bg-warning/20 text-warning-foreground",
  "Em andamento": "bg-lp-orange/15 text-lp-orange-deep",
  Resolvido: "bg-success/15 text-success"
};
function Ajuda() {
  const [query, setQuery] = reactExports.useState("");
  const [open, setOpen] = reactExports.useState(0);
  const [formOpen, setFormOpen] = reactExports.useState(false);
  const [sent, setSent] = reactExports.useState(false);
  const [assunto, setAssunto] = reactExports.useState("");
  const [descricao, setDescricao] = reactExports.useState("");
  const queryClient = useQueryClient();
  const ticketsQuery = useQuery({
    queryKey: ["suporte", "tickets"],
    queryFn: () => listarTicketsFn()
  });
  const criarTicketMutation = useMutation({
    mutationFn: (input) => criarTicketFn({
      data: input
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["suporte", "tickets"]
      });
      setFormOpen(false);
      setSent(true);
      setAssunto("");
      setDescricao("");
      toast.success("Chamado enviado!");
    },
    onError: () => {
      toast.error("Não foi possível enviar o chamado. Tente novamente.");
    }
  });
  const tickets = ticketsQuery.data ?? [];
  const filtered = reactExports.useMemo(() => faqs.filter((f) => (f.pergunta + f.resposta).toLowerCase().includes(query.toLowerCase())), [query]);
  const categorias = Array.from(new Set(filtered.map((f) => f.categoria)));
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mx-auto max-w-2xl space-y-5", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(Search, { className: "absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("input", { value: query, onChange: (e) => setQuery(e.target.value), placeholder: "Buscar nas perguntas frequentes", className: "h-12 w-full rounded-xl border border-border bg-card pl-11 pr-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40" })
    ] }),
    tickets.length > 0 && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "mb-2 text-sm font-semibold text-foreground", children: "Seus chamados" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "rounded-2xl border border-border bg-card", children: tickets.map((t, i) => {
        const status = statusLabel[t.status] ?? t.status;
        return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: cn("flex items-center gap-3 px-4 py-3", i > 0 && "border-t border-border/70"), children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "grid h-9 w-9 place-items-center rounded-lg bg-muted text-muted-foreground", children: status === "Resolvido" ? /* @__PURE__ */ jsxRuntimeExports.jsx(CircleCheck, { className: "h-4 w-4 text-success" }) : /* @__PURE__ */ jsxRuntimeExports.jsx(Clock, { className: "h-4 w-4" }) }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-w-0 flex-1", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "truncate text-sm font-medium text-foreground", children: t.assunto }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs text-muted-foreground", children: t.descricao })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", statusStyle[status]), children: status })
        ] }, t.id);
      }) })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-4", children: [
      categorias.map((cat) => /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "mb-2 text-sm font-semibold text-foreground", children: cat }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "rounded-2xl border border-border bg-card", children: filtered.filter((f) => f.categoria === cat).map((f) => {
          const idx = faqs.indexOf(f);
          const isOpen = open === idx;
          return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "border-b border-border/70 last:border-0", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsxs("button", { onClick: () => setOpen(isOpen ? null : idx), "aria-expanded": isOpen, className: "flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left", children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-sm font-medium text-foreground", children: f.pergunta }),
              /* @__PURE__ */ jsxRuntimeExports.jsx(ChevronDown, { className: cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-180") })
            ] }),
            isOpen && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "px-4 pb-4 text-sm text-muted-foreground", children: f.resposta })
          ] }, f.pergunta);
        }) })
      ] }, cat)),
      filtered.length === 0 && /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "py-8 text-center text-sm text-muted-foreground", children: [
        'Nenhum resultado para "',
        query,
        '".'
      ] })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-2xl border border-border bg-card p-6", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-start gap-3", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-brand text-primary-foreground", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Headset, { className: "h-5 w-5" }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("h3", { className: "text-base font-semibold text-foreground", children: "Não encontrou o que precisava?" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-1 text-sm text-muted-foreground", children: "Abra um chamado e nossa equipe responde por e-mail." })
        ] })
      ] }),
      !formOpen && !sent && /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => setFormOpen(true), className: "mt-4 h-11 w-full rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground", children: "Abrir chamado" }),
      sent && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-4 flex items-center gap-2 rounded-xl bg-success/10 p-3 text-sm font-medium text-success", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(CircleCheck, { className: "h-4 w-4" }),
        " Chamado enviado! Responderemos em breve por e-mail."
      ] }),
      formOpen && !sent && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-4 space-y-3", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("input", { value: assunto, onChange: (e) => setAssunto(e.target.value), placeholder: "Assunto", className: "h-11 w-full rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("textarea", { value: descricao, onChange: (e) => setDescricao(e.target.value), placeholder: "Descrição", rows: 4, className: "w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40" }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex gap-2", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => setFormOpen(false), className: "h-11 flex-1 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted", children: "Cancelar" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => criarTicketMutation.mutate({
            assunto,
            descricao
          }), disabled: !assunto.trim() || !descricao.trim() || criarTicketMutation.isPending, className: "h-11 flex-1 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-50", children: criarTicketMutation.isPending ? "Enviando..." : "Enviar" })
        ] })
      ] })
    ] })
  ] });
}
export {
  Ajuda as component
};
