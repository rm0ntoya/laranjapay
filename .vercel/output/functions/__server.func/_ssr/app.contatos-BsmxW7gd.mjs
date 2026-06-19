import { r as reactExports, j as jsxRuntimeExports } from "../_libs/react.mjs";
import { u as useRouter, L as Link } from "../_libs/tanstack__react-router.mjs";
import { t as toast } from "../_libs/sonner.mjs";
import { i as initials, d as avatarTint } from "./mock-data-uL5CR85j.mjs";
import { c as cn } from "./utils-H80jjgLf.mjs";
import { d as Route$n, r as removerContatoFn, e as criarContatoFn, l as listarContatosFn } from "./router-Ca8NXZq8.mjs";
import "../_libs/seroval.mjs";
import "../_libs/postgres.mjs";
import { ab as Plus, n as Users, K as Send, ad as EllipsisVertical, ae as Pencil, ac as Trash2, X } from "../_libs/lucide-react.mjs";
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
function Contatos() {
  const initialList = Route$n.useLoaderData();
  const router = useRouter();
  const [list, setList] = reactExports.useState(initialList);
  const [menuId, setMenuId] = reactExports.useState(null);
  const [editing, setEditing] = reactExports.useState(null);
  const [formOpen, setFormOpen] = reactExports.useState(false);
  const [nome, setNome] = reactExports.useState("");
  const [chave, setChave] = reactExports.useState("");
  reactExports.useEffect(() => {
    setList(initialList);
  }, [initialList]);
  const refresh = async () => {
    const data = await listarContatosFn();
    setList(data);
    router.invalidate();
  };
  const openNew = () => {
    setEditing(null);
    setNome("");
    setChave("");
    setFormOpen(true);
  };
  const openEdit = (c) => {
    setEditing(c);
    setNome(c.nome);
    setChave(c.chave);
    setFormOpen(true);
    setMenuId(null);
  };
  const save = async () => {
    if (!nome || !chave) return;
    try {
      if (editing) {
        await criarContatoFn({
          data: {
            nome,
            chave,
            tipoChave: editing.tipoChave
          }
        });
        toast.success("Contato atualizado.");
      } else {
        await criarContatoFn({
          data: {
            nome,
            chave,
            tipoChave: "Aleatória"
          }
        });
        toast.success("Contato adicionado.");
      }
      await refresh();
      setFormOpen(false);
    } catch {
      toast.error("Não foi possível salvar o contato.");
    }
  };
  const remove = async (id) => {
    try {
      await removerContatoFn({
        data: {
          id
        }
      });
      setMenuId(null);
      toast.success("Contato removido.");
      await refresh();
    } catch {
      toast.error("Não foi possível remover o contato.");
    }
  };
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mx-auto max-w-2xl space-y-4", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-between", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-sm text-muted-foreground", children: [
        list.length,
        " contatos salvos"
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("button", { onClick: openNew, className: "inline-flex items-center gap-1.5 rounded-xl bg-gradient-brand px-4 py-2 text-sm font-semibold text-primary-foreground", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(Plus, { className: "h-4 w-4" }),
        " Adicionar contato"
      ] })
    ] }),
    list.length === 0 ? /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid place-items-center gap-2 rounded-2xl border border-border bg-card py-16 text-center", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(Users, { className: "h-10 w-10 text-muted-foreground" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm text-muted-foreground", children: "Você ainda não tem contatos salvos." }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: openNew, className: "text-sm font-medium text-lp-orange hover:underline", children: "Adicionar contato" })
    ] }) : /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "rounded-2xl border border-border bg-card", children: list.map((c, i) => /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: cn("flex items-center gap-3 px-4 py-3.5", i > 0 && "border-t border-border/70"), children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: cn("grid h-11 w-11 shrink-0 place-items-center rounded-full text-sm font-bold", avatarTint(c.nome)), children: initials(c.nome) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-w-0 flex-1", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "truncate text-sm font-semibold text-foreground", children: c.nome }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "truncate text-xs text-muted-foreground", children: [
          c.tipoChave,
          " · ",
          c.chave
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Link, { to: "/app/enviar", "aria-label": `Enviar PIX para ${c.nome}`, className: "grid h-9 w-9 place-items-center rounded-lg text-lp-orange hover:bg-muted", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Send, { className: "h-4 w-4" }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => setMenuId(menuId === c.id ? null : c.id), "aria-label": "Opções", className: "grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted", children: /* @__PURE__ */ jsxRuntimeExports.jsx(EllipsisVertical, { className: "h-4 w-4" }) }),
        menuId === c.id && /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "fixed inset-0 z-40", onClick: () => setMenuId(null) }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "absolute right-0 z-50 mt-1 w-36 overflow-hidden rounded-xl border border-border bg-popover shadow-md", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsxs("button", { onClick: () => openEdit(c), className: "flex w-full items-center gap-2 px-3 py-2.5 text-sm text-foreground hover:bg-muted", children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx(Pencil, { className: "h-4 w-4" }),
              " Editar"
            ] }),
            /* @__PURE__ */ jsxRuntimeExports.jsxs("button", { onClick: () => remove(c.id), className: "flex w-full items-center gap-2 px-3 py-2.5 text-sm text-destructive hover:bg-muted", children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx(Trash2, { className: "h-4 w-4" }),
              " Remover"
            ] })
          ] })
        ] })
      ] })
    ] }, c.id)) }),
    formOpen && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "fixed inset-0 z-50 grid place-items-end sm:place-items-center", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "absolute inset-0 bg-foreground/40", onClick: () => setFormOpen(false) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative w-full max-w-md rounded-t-3xl border border-border bg-card p-6 shadow-elevated sm:rounded-2xl", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mb-4 flex items-center justify-between", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("h3", { className: "text-lg font-semibold text-foreground", children: editing ? "Editar contato" : "Adicionar contato" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => setFormOpen(false), "aria-label": "Fechar", className: "grid h-9 w-9 place-items-center rounded-lg hover:bg-muted", children: /* @__PURE__ */ jsxRuntimeExports.jsx(X, { className: "h-5 w-5" }) })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("label", { className: "mb-1.5 block text-sm font-medium text-foreground", children: "Nome" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("input", { value: nome, onChange: (e) => setNome(e.target.value), className: "mb-4 h-11 w-full rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("label", { className: "mb-1.5 block text-sm font-medium text-foreground", children: "Chave PIX" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("input", { value: chave, onChange: (e) => setChave(e.target.value), className: "h-11 w-full rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-1 text-xs text-muted-foreground", children: "CPF, CNPJ, e-mail, telefone ou chave aleatória." }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-5 flex gap-2", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => setFormOpen(false), className: "h-11 flex-1 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted", children: "Cancelar" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: save, className: "h-11 flex-1 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground", children: "Salvar" })
        ] })
      ] })
    ] })
  ] });
}
export {
  Contatos as component
};
