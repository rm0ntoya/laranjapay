import { r as reactExports, j as jsxRuntimeExports } from "../_libs/react.mjs";
import { u as useQueryClient, a as useQuery, b as useMutation } from "../_libs/tanstack__react-query.mjs";
import { t as toast } from "../_libs/sonner.mjs";
import { l as listarProdutosFn, c as criarProdutoFn, a as arquivarProdutoFn } from "./product.functions-k4hpLfQW.mjs";
import { centsToReais } from "./money-BjVQQeBy.mjs";
import "../_libs/seroval.mjs";
import { ab as Plus, v as LoaderCircle, l as Package, ac as Trash2 } from "../_libs/lucide-react.mjs";
import "../_libs/tanstack__query-core.mjs";
import "../_libs/react-dom.mjs";
import "util";
import "async_hooks";
import "crypto";
import "stream";
import "./admin.functions-lx9n4r-1.mjs";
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
import "../_libs/isbot.mjs";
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
function ProdutosPage() {
  const qc = useQueryClient();
  const {
    data: produtos = [],
    isLoading
  } = useQuery({
    queryKey: ["produtos"],
    queryFn: () => listarProdutosFn()
  });
  const [name, setName] = reactExports.useState("");
  const [price, setPrice] = reactExports.useState("");
  const [description, setDescription] = reactExports.useState("");
  const criar = useMutation({
    mutationFn: () => criarProdutoFn({
      data: {
        name,
        description: description || void 0,
        priceCents: Math.round(parseFloat(price.replace(",", ".")) * 100)
      }
    }),
    onSuccess: () => {
      qc.invalidateQueries({
        queryKey: ["produtos"]
      });
      setName("");
      setPrice("");
      setDescription("");
      toast.success("Produto criado");
    },
    onError: (e) => toast.error(e?.message ?? "Falha ao criar")
  });
  const arquivar = useMutation({
    mutationFn: (id) => arquivarProdutoFn({
      data: {
        id
      }
    }),
    onSuccess: () => qc.invalidateQueries({
      queryKey: ["produtos"]
    })
  });
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-6", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-2xl border border-border bg-card p-5", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "mb-3 flex items-center gap-2 text-sm font-semibold", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(Plus, { className: "h-4 w-4" }),
        " Novo produto"
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid gap-3 sm:grid-cols-[1fr_140px_auto]", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("input", { value: name, onChange: (e) => setName(e.target.value), placeholder: "Nome do produto", className: "rounded-xl border border-border bg-background px-4 py-2.5 text-sm" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("input", { value: price, onChange: (e) => setPrice(e.target.value), inputMode: "decimal", placeholder: "Preço (R$)", className: "rounded-xl border border-border bg-background px-4 py-2.5 text-sm" }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("button", { onClick: () => criar.mutate(), disabled: !name || !price || criar.isPending, className: "inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60", children: [
          criar.isPending && /* @__PURE__ */ jsxRuntimeExports.jsx(LoaderCircle, { className: "h-4 w-4 animate-spin" }),
          " Adicionar"
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("textarea", { value: description, onChange: (e) => setDescription(e.target.value), placeholder: "Descrição (opcional)", rows: 2, className: "mt-3 w-full rounded-xl border border-border bg-background px-4 py-2.5 text-sm" })
    ] }),
    isLoading ? /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm text-muted-foreground", children: "Carregando..." }) : produtos.length === 0 ? /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid place-items-center gap-3 rounded-2xl border border-dashed border-border py-16 text-center", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(Package, { className: "h-10 w-10 text-muted-foreground" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm text-muted-foreground", children: "Nenhum produto ainda." })
    ] }) : /* @__PURE__ */ jsxRuntimeExports.jsx("ul", { className: "space-y-2", children: produtos.map((p) => /* @__PURE__ */ jsxRuntimeExports.jsxs("li", { className: "flex items-center justify-between rounded-2xl border border-border bg-card p-4", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "font-semibold text-foreground", children: p.name }),
        p.description && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs text-muted-foreground", children: p.description })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-3", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "font-semibold text-foreground", children: brl(p.priceCents) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => arquivar.mutate(p.id), className: "grid h-9 w-9 place-items-center rounded-lg text-destructive hover:bg-muted", title: "Excluir", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Trash2, { className: "h-4 w-4" }) })
      ] })
    ] }, p.id)) })
  ] });
}
export {
  ProdutosPage as component
};
