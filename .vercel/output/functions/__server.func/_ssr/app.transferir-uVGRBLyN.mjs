import { r as reactExports, j as jsxRuntimeExports } from "../_libs/react.mjs";
import { L as Link } from "../_libs/tanstack__react-router.mjs";
import { c as cn } from "./utils-H80jjgLf.mjs";
import { c as createSsrRpc } from "./admin.functions-lx9n4r-1.mjs";
import { c as createServerFn } from "./server-BxFQHpYz.mjs";
import { a as authMiddleware } from "./auth-middleware-U326-Phe.mjs";
import "../_libs/seroval.mjs";
import { w as CircleCheck, A as ArrowLeft, n as Users, v as LoaderCircle, aa as Search, E as EyeOff, f as Eye } from "../_libs/lucide-react.mjs";
import { o as objectType, s as stringType, n as numberType } from "../_libs/zod.mjs";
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
import "node:async_hooks";
import "../_libs/h3-v2.mjs";
import "../_libs/rou3.mjs";
import "../_libs/srvx.mjs";
import "./session-C59decqQ.mjs";
import "../_libs/iron-session.mjs";
import "../_libs/cookie.mjs";
import "../_libs/iron-webcrypto.mjs";
import "../_libs/uncrypto.mjs";
import "node:crypto";
const resolveUsernameFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).inputValidator(objectType({
  username: stringType().min(1)
})).handler(createSsrRpc("0fd053402fc08dce754951ac895f213e99c1b12b2e0f2d6159b1e8a75250eb04"));
const criarTransferenciaInternaFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  toUserId: stringType().uuid(),
  toUsername: stringType().min(1),
  valorReais: numberType().positive(),
  securityKey: stringType().length(6),
  idempotencyKey: stringType().uuid()
})).handler(createSsrRpc("08bcc1697c9b57fc51a59c55770523b0f9a221229e6b8ba68d84410dc408f464"));
function formatBRL(v) {
  return v.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
  });
}
function Transferir() {
  const [step, setStep] = reactExports.useState(1);
  const [usernameInput, setUsernameInput] = reactExports.useState("");
  const [recipient, setRecipient] = reactExports.useState(null);
  const [searching, setSearching] = reactExports.useState(false);
  const [notFound, setNotFound] = reactExports.useState(false);
  const [valor, setValor] = reactExports.useState("");
  const [pin, setPin] = reactExports.useState("");
  const [showPin, setShowPin] = reactExports.useState(false);
  const [loading, setLoading] = reactExports.useState(false);
  const [error, setError] = reactExports.useState("");
  const [done, setDone] = reactExports.useState(false);
  const idempotencyKeyRef = reactExports.useRef(null);
  const numericValor = Number(valor.replace(/\D/g, "")) / 100;
  const handleValor = (raw) => {
    const digits = raw.replace(/\D/g, "").slice(0, 9);
    setValor(digits ? formatBRL(Number(digits) / 100).replace("R$", "").trim() : "");
  };
  const buscarUsuario = async () => {
    if (!usernameInput.trim()) return;
    setSearching(true);
    setNotFound(false);
    setRecipient(null);
    try {
      const result = await resolveUsernameFn({
        data: {
          username: usernameInput.trim()
        }
      });
      if (result) {
        setRecipient(result);
        setStep(2);
      } else {
        setNotFound(true);
      }
    } catch {
      setNotFound(true);
    } finally {
      setSearching(false);
    }
  };
  const confirmar = async () => {
    if (pin.length !== 6) {
      setError("Insira a chave de segurança de 6 dígitos.");
      return;
    }
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = crypto.randomUUID();
    }
    setLoading(true);
    setError("");
    try {
      await criarTransferenciaInternaFn({
        data: {
          toUserId: recipient.id,
          toUsername: recipient.username,
          valorReais: numericValor,
          securityKey: pin,
          idempotencyKey: idempotencyKeyRef.current
        }
      });
      setDone(true);
    } catch (err) {
      const code = err?.code;
      const message = err?.message;
      if (code === "SECURITY_KEY_INVALID") {
        setError("Chave de segurança incorreta.");
      } else if (code === "SECURITY_KEY_LOCKED") {
        setError("Chave de segurança bloqueada por muitas tentativas. Tente em 15 minutos.");
      } else if (code === "INSUFFICIENT_FUNDS") {
        setError("Saldo insuficiente para esta transferência.");
        idempotencyKeyRef.current = null;
      } else if (code === "DAILY_LIMIT_EXCEEDED") {
        setError("Limite diário atingido.");
        idempotencyKeyRef.current = null;
      } else if (code === "RECIPIENT_NOT_FOUND") {
        setError("Destinatário não encontrado.");
        setStep(1);
        idempotencyKeyRef.current = null;
      } else {
        setError(message ?? "Não foi possível concluir a transferência. Tente novamente.");
        idempotencyKeyRef.current = null;
      }
    } finally {
      setLoading(false);
    }
  };
  if (done && recipient) {
    return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mx-auto max-w-md", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-3xl border border-border bg-card p-6 text-center", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(CircleCheck, { className: "mx-auto h-14 w-14 text-green-500" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "mt-3 text-xl font-bold text-foreground", children: "Transferência realizada!" }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "mt-1 text-sm text-muted-foreground", children: [
        formatBRL(numericValor),
        " enviados para",
        " ",
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "font-semibold text-foreground", children: recipient.nome ?? `@${recipient.username}` })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-0.5 text-xs text-muted-foreground", children: "Sem taxa — transferência interna LaranjaPay" }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-6 flex flex-col gap-2", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(Link, { to: "/app/extrato", className: "flex h-11 items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground", children: "Ver no extrato" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(Link, { to: "/app", className: "flex h-11 items-center justify-center rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted", children: "Voltar ao início" })
      ] })
    ] }) });
  }
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mx-auto max-w-md", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-3xl border border-border bg-card p-6", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mb-5 flex items-center gap-3", children: [
      step > 1 ? /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => {
        setStep(step - 1);
        setError("");
      }, "aria-label": "Voltar", className: "grid h-9 w-9 place-items-center rounded-lg hover:bg-muted", children: /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowLeft, { className: "h-5 w-5" }) }) : /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "grid h-11 w-11 place-items-center rounded-xl bg-gradient-brand text-primary-foreground", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Users, { className: "h-5 w-5" }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "text-lg font-semibold text-foreground", children: "Transferir LaranjaPay" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs text-muted-foreground", children: step === 1 ? "Sem taxa entre usuários" : `Passo ${step} de 3` })
      ] })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mb-6 flex gap-1.5", children: [1, 2, 3].map((s) => /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: cn("h-1.5 flex-1 rounded-full", s <= step ? "bg-gradient-brand" : "bg-muted") }, s)) }),
    step === 1 && /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "space-y-4", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("label", { className: "mb-1.5 block text-sm font-medium text-foreground", children: "Username do destinatário" }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex gap-2", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("input", { value: usernameInput, onChange: (e) => {
          setUsernameInput(e.target.value);
          setNotFound(false);
        }, onKeyDown: (e) => e.key === "Enter" && buscarUsuario(), placeholder: "@joao ou joao", className: "h-11 flex-1 rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: buscarUsuario, disabled: searching || !usernameInput.trim(), className: "h-11 px-4 rounded-xl bg-gradient-brand text-primary-foreground disabled:opacity-50", children: searching ? /* @__PURE__ */ jsxRuntimeExports.jsx(LoaderCircle, { className: "h-4 w-4 animate-spin" }) : /* @__PURE__ */ jsxRuntimeExports.jsx(Search, { className: "h-4 w-4" }) })
      ] }),
      notFound && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { role: "alert", className: "mt-1.5 text-sm text-destructive", children: "Usuário não encontrado ou inativo." })
    ] }) }),
    step === 2 && recipient && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-4", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-3 rounded-xl border border-border bg-muted/40 p-3", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "grid h-10 w-10 shrink-0 place-items-center rounded-full bg-lp-orange/10 text-sm font-bold text-lp-orange", children: recipient.iniciais }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm font-semibold text-foreground", children: recipient.nome ?? `@${recipient.username}` }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-xs text-muted-foreground", children: [
            "@",
            recipient.username,
            " · LaranjaPay"
          ] })
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("label", { className: "mb-1.5 block text-sm font-medium text-foreground", children: "Valor" }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "absolute left-4 top-1/2 -translate-y-1/2 text-lg font-semibold text-muted-foreground", children: "R$" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("input", { inputMode: "numeric", value: valor, onChange: (e) => handleValor(e.target.value), placeholder: "0,00", className: "h-14 w-full rounded-xl border border-border bg-background pl-12 pr-4 text-2xl font-bold tabular-nums text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40" })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-1 text-xs text-muted-foreground", children: "Sem taxa — transferência interna" })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => numericValor >= 0.01 && setStep(3), disabled: numericValor < 0.01, className: "flex h-12 w-full items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-50", children: "Continuar" })
    ] }),
    step === 3 && recipient && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-4", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-2xl border border-border bg-muted/40 p-4 space-y-2", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-between text-sm", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-muted-foreground", children: "Para" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "font-semibold text-foreground", children: recipient.nome ?? `@${recipient.username}` })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-between", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-sm text-muted-foreground", children: "Valor" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-xl font-bold tabular-nums text-foreground", children: formatBRL(numericValor) })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-between text-sm", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-muted-foreground", children: "Taxa" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "font-medium text-green-600", children: "Grátis" })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => setStep(2), className: "text-xs font-medium text-lp-orange hover:underline", children: "Revisar" })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("label", { className: "mb-1.5 block text-sm font-medium text-foreground", children: "Chave de segurança" }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("input", { type: showPin ? "text" : "password", inputMode: "numeric", value: pin, maxLength: 6, onChange: (e) => {
            setPin(e.target.value.replace(/\D/g, ""));
            setError("");
          }, placeholder: "••••••", className: "h-11 w-full rounded-xl border border-border bg-background px-4 pr-11 text-lg tracking-[0.4em] text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("button", { type: "button", onClick: () => setShowPin((v) => !v), "aria-label": showPin ? "Ocultar" : "Mostrar", className: "absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground", children: showPin ? /* @__PURE__ */ jsxRuntimeExports.jsx(EyeOff, { className: "h-4 w-4" }) : /* @__PURE__ */ jsxRuntimeExports.jsx(Eye, { className: "h-4 w-4" }) })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-1 text-xs text-muted-foreground", children: "Senha de 6 dígitos definida nas configurações." }),
        error && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { role: "alert", className: "mt-1 text-sm text-destructive", children: error })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: confirmar, disabled: loading || pin.length !== 6, className: "flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-70", children: loading ? /* @__PURE__ */ jsxRuntimeExports.jsx(LoaderCircle, { className: "h-4 w-4 animate-spin" }) : "Confirmar transferência" })
    ] })
  ] }) });
}
export {
  Transferir as component
};
