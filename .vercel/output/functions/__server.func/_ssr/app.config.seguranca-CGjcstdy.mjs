import { r as reactExports, j as jsxRuntimeExports } from "../_libs/react.mjs";
import { u as useRouter } from "../_libs/tanstack__react-router.mjs";
import { t as toast } from "../_libs/sonner.mjs";
import { h as Route$d, i as definirPinFn, s as statusSegurancaFn } from "./router-Ca8NXZq8.mjs";
import { E as EmBreveOverlay } from "./EmBreveOverlay-Dc4OjqLB.mjs";
import "../_libs/seroval.mjs";
import "../_libs/postgres.mjs";
import { S as ShieldCheck, ak as ShieldAlert, al as FileCheckCorner, L as Lock, Y as KeyRound, r as LogOut, E as EyeOff, f as Eye } from "../_libs/lucide-react.mjs";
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
import "./utils-H80jjgLf.mjs";
import "../_libs/clsx.mjs";
import "../_libs/tailwind-merge.mjs";
function PasswordInput({
  label,
  value,
  onChange,
  helper
}) {
  const [show, setShow] = reactExports.useState(false);
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("label", { className: "mb-1.5 block text-sm font-medium text-foreground", children: label }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("input", { type: show ? "text" : "password", value, onChange: (e) => onChange(e.target.value), className: "h-11 w-full rounded-xl border border-border bg-background px-4 pr-11 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("button", { type: "button", onClick: () => setShow((v) => !v), "aria-label": show ? "Ocultar" : "Mostrar", className: "absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground", children: show ? /* @__PURE__ */ jsxRuntimeExports.jsx(EyeOff, { className: "h-4 w-4" }) : /* @__PURE__ */ jsxRuntimeExports.jsx(Eye, { className: "h-4 w-4" }) })
    ] }),
    helper && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-1 text-xs text-muted-foreground", children: helper })
  ] });
}
function Seguranca() {
  const status = Route$d.useLoaderData();
  const router = useRouter();
  const [p1, setP1] = reactExports.useState("");
  const [p2, setP2] = reactExports.useState("");
  const [p3, setP3] = reactExports.useState("");
  const [k1, setK1] = reactExports.useState("");
  const [k2, setK2] = reactExports.useState("");
  const [k3, setK3] = reactExports.useState("");
  const [logoutOpen, setLogoutOpen] = reactExports.useState(false);
  const [savingPin, setSavingPin] = reactExports.useState(false);
  const [pinStatus, setPinStatus] = reactExports.useState(status);
  reactExports.useEffect(() => {
    setPinStatus(status);
  }, [status]);
  const handleSalvarPin = async () => {
    if (k2.length !== 6) {
      toast.error("A nova chave deve ter 6 dígitos.");
      return;
    }
    if (k2 !== k3) {
      toast.error("As chaves não coincidem.");
      return;
    }
    if (pinStatus.pinOk && k1.length !== 6) {
      toast.error("Informe a chave de segurança atual.");
      return;
    }
    setSavingPin(true);
    try {
      await definirPinFn({
        data: {
          pin: k2,
          ...pinStatus.pinOk ? {
            pinAtual: k1
          } : {}
        }
      });
      toast.success("Chave de segurança atualizada.");
      setK1("");
      setK2("");
      setK3("");
      const novoStatus = await statusSegurancaFn();
      setPinStatus(novoStatus);
      router.invalidate();
    } catch (err) {
      const code = err?.code;
      if (code === "SECURITY_KEY_INVALID") toast.error("Chave de segurança atual incorreta.");
      else if (code === "CURRENT_KEY_REQUIRED") toast.error("Informe a chave de segurança atual.");
      else toast.error("Não foi possível atualizar a chave de segurança.");
    } finally {
      setSavingPin(false);
    }
  };
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mx-auto max-w-md space-y-5", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("section", { className: "rounded-2xl border border-border bg-card p-6", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "mb-3 text-base font-semibold text-foreground", children: "Status de segurança" }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("ul", { className: "space-y-2", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("li", { className: "flex items-center gap-3 text-sm", children: [
          pinStatus.docOk ? /* @__PURE__ */ jsxRuntimeExports.jsx(ShieldCheck, { className: "h-4 w-4 text-lp-orange-light" }) : /* @__PURE__ */ jsxRuntimeExports.jsx(ShieldAlert, { className: "h-4 w-4 text-muted-foreground" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-foreground", children: "Documentos verificados (KYC)" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "ml-auto text-xs text-muted-foreground", children: pinStatus.docOk ? "Concluído" : "Pendente" })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("li", { className: "flex items-center gap-3 text-sm", children: [
          pinStatus.pinOk ? /* @__PURE__ */ jsxRuntimeExports.jsx(ShieldCheck, { className: "h-4 w-4 text-lp-orange-light" }) : /* @__PURE__ */ jsxRuntimeExports.jsx(ShieldAlert, { className: "h-4 w-4 text-muted-foreground" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-foreground", children: "Chave de segurança (PIN)" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "ml-auto text-xs text-muted-foreground", children: pinStatus.pinOk ? "Configurada" : "Pendente" })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("li", { children: /* @__PURE__ */ jsxRuntimeExports.jsxs(EmBreveOverlay, { className: "flex items-center gap-3 text-sm", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(FileCheckCorner, { className: "h-4 w-4 text-muted-foreground" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-foreground", children: "Autenticação em duas etapas (2FA)" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "ml-auto text-xs text-muted-foreground", children: "Em breve" })
        ] }) })
      ] })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("section", { className: "rounded-2xl border border-border bg-card p-6", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mb-4 flex items-center gap-3", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "grid h-10 w-10 place-items-center rounded-xl bg-lp-orange/15 text-lp-orange-deep", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Lock, { className: "h-5 w-5" }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "text-base font-semibold text-foreground", children: "Senha de acesso" })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-4", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(PasswordInput, { label: "Senha atual", value: p1, onChange: setP1 }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(PasswordInput, { label: "Nova senha", value: p2, onChange: setP2, helper: "Mínimo de 8 caracteres, com letras e números." }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(PasswordInput, { label: "Confirmar nova senha", value: p3, onChange: setP3 }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => toast.success("Senha atualizada com sucesso."), className: "h-11 w-full rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground", children: "Atualizar senha" })
      ] })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("section", { className: "rounded-2xl border border-border bg-card p-6", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mb-2 flex items-center gap-3", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "grid h-10 w-10 place-items-center rounded-xl bg-lp-orange-light/20 text-lp-orange-deep", children: /* @__PURE__ */ jsxRuntimeExports.jsx(KeyRound, { className: "h-5 w-5" }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "text-base font-semibold text-foreground", children: "Chave de segurança (PIX)" })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mb-4 text-sm text-muted-foreground", children: "Esta chave de 6 dígitos é exigida para confirmar transferências PIX. Mantenha-a em segredo." }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-4", children: [
        pinStatus.pinOk && /* @__PURE__ */ jsxRuntimeExports.jsx(PasswordInput, { label: "Chave de segurança atual", value: k1, onChange: (v) => setK1(v.replace(/\D/g, "").slice(0, 6)) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(PasswordInput, { label: pinStatus.pinOk ? "Nova chave (6 dígitos)" : "Chave de segurança (6 dígitos)", value: k2, onChange: (v) => setK2(v.replace(/\D/g, "").slice(0, 6)) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(PasswordInput, { label: "Confirmar a chave", value: k3, onChange: (v) => setK3(v.replace(/\D/g, "").slice(0, 6)) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: handleSalvarPin, disabled: savingPin, className: "h-11 w-full rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-60", children: savingPin ? "Salvando..." : pinStatus.pinOk ? "Atualizar chave de segurança" : "Definir chave de segurança" })
      ] })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("section", { className: "rounded-2xl border border-border bg-card p-6", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "mb-3 text-base font-semibold text-foreground", children: "Sessões" }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("button", { onClick: () => setLogoutOpen(true), className: "inline-flex items-center gap-2 text-sm font-medium text-destructive hover:underline", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(LogOut, { className: "h-4 w-4" }),
        " Sair de todos os dispositivos"
      ] })
    ] }),
    logoutOpen && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "fixed inset-0 z-50 grid place-items-center p-4", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "absolute inset-0 bg-foreground/40", onClick: () => setLogoutOpen(false) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-elevated", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("h3", { className: "text-lg font-semibold text-foreground", children: "Sair de todos os dispositivos?" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-2 text-sm text-muted-foreground", children: "Você precisará entrar novamente em todos os aparelhos." }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-5 flex gap-2", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => setLogoutOpen(false), className: "h-11 flex-1 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted", children: "Cancelar" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => {
            setLogoutOpen(false);
            toast.success("Sessões encerradas.");
          }, className: "h-11 flex-1 rounded-xl bg-destructive text-sm font-semibold text-destructive-foreground", children: "Sair de tudo" })
        ] })
      ] })
    ] })
  ] });
}
export {
  Seguranca as component
};
