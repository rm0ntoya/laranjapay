import { r as reactExports, j as jsxRuntimeExports } from "../_libs/react.mjs";
import { L as Link } from "../_libs/tanstack__react-router.mjs";
import { f as formatBRL, c as contatos, i as initials, d as avatarTint, u as user } from "./mock-data-uL5CR85j.mjs";
import { c as cn } from "./utils-H80jjgLf.mjs";
import { c as criarEnvioFn } from "./envio.functions-D_wH4tDm.mjs";
import "../_libs/seroval.mjs";
import { w as CircleCheck, A as ArrowLeft, i as ArrowUpRight, E as EyeOff, f as Eye, v as LoaderCircle } from "../_libs/lucide-react.mjs";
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
function detectPixKeyType(chave) {
  const trimmed = chave.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (trimmed.includes("@")) return "email";
  if (/^\+?\d{10,11}$/.test(digits) && trimmed.match(/[\d().\-\s+]+/)?.[0] === trimmed) return "phone";
  if (digits.length === 11 && digits === trimmed.replace(/[.\-]/g, "")) return "cpf";
  if (digits.length === 14 && digits === trimmed.replace(/[.\-/]/g, "")) return "cnpj";
  return "random";
}
function Enviar() {
  const [step, setStep] = reactExports.useState(1);
  const [chave, setChave] = reactExports.useState("");
  const [valor, setValor] = reactExports.useState("");
  const [mensagem, setMensagem] = reactExports.useState("");
  const [pin, setPin] = reactExports.useState("");
  const [showPin, setShowPin] = reactExports.useState(false);
  const [loading, setLoading] = reactExports.useState(false);
  const [error, setError] = reactExports.useState("");
  const [confirmOpen, setConfirmOpen] = reactExports.useState(false);
  const [done, setDone] = reactExports.useState(false);
  const idempotencyKeyRef = reactExports.useRef(null);
  const numericValor = Number(valor.replace(/\D/g, "")) / 100;
  const recipientName = chave ? "Carlos Mendes" : "";
  const handleValor = (raw) => {
    const digits = raw.replace(/\D/g, "").slice(0, 9);
    setValor(digits ? formatBRL(Number(digits) / 100).replace("R$", "").trim() : "");
  };
  const confirmar = () => {
    if (pin.length !== 6) {
      setError("Esta é a senha de 6 dígitos definida nas configurações de segurança.");
      return;
    }
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = crypto.randomUUID();
    }
    setConfirmOpen(true);
  };
  const finalizar = async () => {
    setConfirmOpen(false);
    setLoading(true);
    setError("");
    try {
      await criarEnvioFn({
        data: {
          valorReais: numericValor,
          pixKey: chave,
          pixKeyType: detectPixKeyType(chave),
          recipientName,
          securityKey: pin,
          idempotencyKey: idempotencyKeyRef.current
        }
      });
      setLoading(false);
      setDone(true);
    } catch (err) {
      setLoading(false);
      setStep(3);
      const code = err?.code;
      const message = err?.message;
      if (code === "SECURITY_KEY_INVALID") {
        setError("Chave de segurança incorreta.");
      } else if (code === "NOT_VERIFIED") {
        setError("Verificação de identidade pendente.");
      } else if (code === "PAYMENT_REJECTED" || code === "PAYMENT_PROVIDER_ERROR" || code === "PAYMENT_UNKNOWN_STATUS") {
        setError(message ?? "Não foi possível concluir o envio.");
        idempotencyKeyRef.current = null;
      } else if (code === "INSUFFICIENT_FUNDS") {
        setError("Saldo insuficiente para esta transferência.");
      } else if (code === "INVALID_AMOUNT" || code === "INVALID_RECIPIENT") {
        setError(message ?? "Dados do envio inválidos.");
        idempotencyKeyRef.current = null;
      } else {
        setError(message ?? "Não foi possível concluir o envio. Tente novamente.");
      }
    }
  };
  if (done) {
    return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mx-auto max-w-md", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-3xl border border-border bg-card p-6 text-center", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(CircleCheck, { className: "mx-auto h-14 w-14 text-success" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "mt-3 text-xl font-bold text-foreground", children: "PIX enviado com sucesso!" }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "mt-1 text-sm text-muted-foreground", children: [
        formatBRL(numericValor),
        " para ",
        recipientName
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-6 flex flex-col gap-2", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(Link, { to: "/app/extrato", className: "flex h-11 items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground", children: "Ver no extrato" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(Link, { to: "/app", className: "flex h-11 items-center justify-center rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted", children: "Voltar ao início" })
      ] })
    ] }) });
  }
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mx-auto max-w-md", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-3xl border border-border bg-card p-6", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mb-5 flex items-center gap-3", children: [
        step > 1 ? /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => {
          setStep(step - 1);
          setError("");
        }, "aria-label": "Voltar", className: "grid h-9 w-9 place-items-center rounded-lg hover:bg-muted", children: /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowLeft, { className: "h-5 w-5" }) }) : /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "grid h-11 w-11 place-items-center rounded-xl bg-gradient-brand text-primary-foreground", children: /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowUpRight, { className: "h-5 w-5" }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "text-lg font-semibold text-foreground", children: "Enviar via PIX" }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-xs text-muted-foreground", children: [
            "Passo ",
            step,
            " de 3"
          ] })
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mb-6 flex gap-1.5", children: [1, 2, 3].map((s) => /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: cn("h-1.5 flex-1 rounded-full", s <= step ? "bg-gradient-brand" : "bg-muted") }, s)) }),
      step === 1 && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-4", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("label", { className: "mb-1.5 block text-sm font-medium text-foreground", children: "Chave PIX" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("input", { value: chave, onChange: (e) => setChave(e.target.value), placeholder: "CPF, e-mail, telefone...", className: "h-11 w-full rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-1 text-xs text-muted-foreground", children: "CPF, CNPJ, e-mail, telefone ou chave aleatória" })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mb-2 text-xs font-medium text-muted-foreground", children: "Favoritos" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex gap-2 overflow-x-auto pb-1", children: contatos.map((c) => /* @__PURE__ */ jsxRuntimeExports.jsxs("button", { onClick: () => setChave(c.chave), className: "flex shrink-0 flex-col items-center gap-1.5", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: cn("grid h-12 w-12 place-items-center rounded-full text-sm font-bold", avatarTint(c.nome)), children: initials(c.nome) }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "max-w-16 truncate text-[11px] text-foreground", children: c.nome.split(" ")[0] })
          ] }, c.id)) })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => chave && setStep(2), disabled: !chave, className: "flex h-12 w-full items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-50", children: "Continuar" })
      ] }),
      step === 2 && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-4", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-xl border border-border bg-muted/40 p-3 text-sm", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-muted-foreground", children: "Você está enviando para:" }),
          " ",
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "font-semibold text-foreground", children: recipientName }),
          " — Nubank"
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("label", { className: "mb-1.5 block text-sm font-medium text-foreground", children: "Valor" }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "absolute left-4 top-1/2 -translate-y-1/2 text-lg font-semibold text-muted-foreground", children: "R$" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("input", { inputMode: "numeric", value: valor, onChange: (e) => handleValor(e.target.value), placeholder: "0,00", className: "h-14 w-full rounded-xl border border-border bg-background pl-12 pr-4 text-2xl font-bold tabular-nums text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40" })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "mt-1 text-xs text-muted-foreground", children: [
            "Saldo disponível: ",
            formatBRL(user.saldo)
          ] }),
          numericValor > user.saldo && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { role: "alert", className: "mt-1 text-sm text-destructive", children: "Saldo insuficiente para esta transferência." })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("label", { className: "mb-1.5 block text-sm font-medium text-foreground", children: "Mensagem" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("input", { value: mensagem, onChange: (e) => setMensagem(e.target.value), placeholder: "Opcional", className: "h-11 w-full rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40" })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => numericValor >= 0.01 && numericValor <= user.saldo && setStep(3), disabled: numericValor < 0.01 || numericValor > user.saldo, className: "flex h-12 w-full items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-50", children: "Continuar" })
      ] }),
      step === 3 && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-4", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-2xl border border-border bg-muted/40 p-4", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-between text-sm", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-muted-foreground", children: "Para" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "font-semibold text-foreground", children: recipientName })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-2 flex items-center justify-between", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-sm text-muted-foreground", children: "Valor" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-xl font-bold tabular-nums text-foreground", children: formatBRL(numericValor) })
          ] }),
          mensagem && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-2 flex items-center justify-between text-sm", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-muted-foreground", children: "Mensagem" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-foreground", children: mensagem })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => setStep(2), className: "mt-3 text-xs font-medium text-lp-orange hover:underline", children: "Revisar" })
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
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-1 text-xs text-muted-foreground", children: "Senha de 6 dígitos definida nas configurações de segurança." }),
          error && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { role: "alert", className: "mt-1 text-sm text-destructive", children: error })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: confirmar, disabled: loading, className: "flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-70", children: loading ? /* @__PURE__ */ jsxRuntimeExports.jsx(LoaderCircle, { className: "h-4 w-4 animate-spin" }) : "Confirmar envio" })
      ] })
    ] }),
    confirmOpen && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "fixed inset-0 z-50 grid place-items-center p-4", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "absolute inset-0 bg-foreground/40", onClick: () => setConfirmOpen(false) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-elevated", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("h3", { className: "text-lg font-semibold text-foreground", children: "Confirmar envio?" }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "mt-2 text-sm text-muted-foreground", children: [
          "Enviar ",
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "font-semibold text-foreground", children: formatBRL(numericValor) }),
          " para ",
          recipientName,
          "? Esta ação não pode ser desfeita."
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-5 flex gap-2", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => setConfirmOpen(false), className: "h-11 flex-1 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted", children: "Cancelar" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: finalizar, className: "h-11 flex-1 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground", children: "Confirmar" })
        ] })
      ] })
    ] })
  ] });
}
export {
  Enviar as component
};
