import { r as reactExports, j as jsxRuntimeExports, R as React } from "../_libs/react.mjs";
import { d as useNavigate, L as Link } from "../_libs/tanstack__react-router.mjs";
import { c as cn } from "./utils-H80jjgLf.mjs";
import { l as laranjaPayLogo } from "./laranajapay-logo-DLGNw_6s.mjs";
import { D as Dialog, a as DialogContent, b as DialogHeader, c as DialogTitle, d as DialogDescription, e as DialogFooter } from "./dialog-CPxdlKfP.mjs";
import { a as TERMS_LAST_UPDATED, b as TERMS_INTRO, T as TERMS_SECTIONS, c as TERMS_FINAL_DECLARATION } from "./terms-data-C6SAx-Fs.mjs";
import { s as setRememberMe } from "./useIdleTimeout-DPnqwfzQ.mjs";
import { p as signupFn, q as loginFn } from "./router-Ca8NXZq8.mjs";
import "../_libs/seroval.mjs";
import "../_libs/postgres.mjs";
import { u as useMotionValue, a as useTransform, m as motion, A as AnimatePresence } from "../_libs/framer-motion.mjs";
import { U as UserRound, I as IdCard, d as Mail, e as User, E as EyeOff, f as Eye, L as Lock, b as ArrowRight, S as ShieldCheck } from "../_libs/lucide-react.mjs";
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
import "../_libs/radix-ui__react-dialog.mjs";
import "../_libs/radix-ui__primitive.mjs";
import "../_libs/radix-ui__react-compose-refs.mjs";
import "../_libs/radix-ui__react-context.mjs";
import "../_libs/radix-ui__react-id.mjs";
import "../_libs/@radix-ui/react-use-layout-effect+[...].mjs";
import "../_libs/@radix-ui/react-use-controllable-state+[...].mjs";
import "../_libs/@radix-ui/react-dismissable-layer+[...].mjs";
import "../_libs/radix-ui__react-primitive.mjs";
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
import "../_libs/motion-dom.mjs";
import "../_libs/motion-utils.mjs";
function TermsPlain({ className }) {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className, children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "mb-4 text-xs font-medium uppercase tracking-wider text-lp-orange-light", children: [
      "Última atualização: ",
      TERMS_LAST_UPDATED
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-3", children: [
      TERMS_INTRO.map((p, i) => /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm leading-relaxed text-foreground/75", children: p }, `intro-${i}`)),
      TERMS_SECTIONS.map((section) => /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-3 pt-3", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-sm font-bold text-foreground", children: [
          section.number,
          ". ",
          section.title
        ] }),
        section.intro && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm italic leading-relaxed text-foreground/65", children: section.intro }),
        section.clauses.map((clause) => /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-1.5", children: [
          clause.text && /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-sm leading-relaxed text-foreground/75", children: [
            clause.heading ? /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "font-semibold text-foreground", children: [
              clause.heading,
              " "
            ] }) : null,
            clause.text
          ] }),
          clause.list && /* @__PURE__ */ jsxRuntimeExports.jsx("ul", { className: "space-y-1.5 pl-1", children: clause.list.map((item, i) => /* @__PURE__ */ jsxRuntimeExports.jsxs("li", { className: "flex gap-2 text-sm leading-relaxed text-foreground/75", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-lp-orange-light" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: item })
          ] }, i)) })
        ] }, clause.id))
      ] }, section.id)),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "pt-3 text-sm font-medium leading-relaxed text-foreground/80", children: TERMS_FINAL_DECLARATION })
    ] })
  ] });
}
function TermsAcceptDialog({ open, onOpenChange, onAccept }) {
  return /* @__PURE__ */ jsxRuntimeExports.jsx(Dialog, { open, onOpenChange, children: /* @__PURE__ */ jsxRuntimeExports.jsxs(DialogContent, { className: "flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs(DialogHeader, { className: "border-b border-border px-6 py-5", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs(DialogTitle, { className: "flex items-center gap-2 text-lg", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(ShieldCheck, { className: "h-5 w-5 text-lp-orange-light" }),
        "Termos e Condições Gerais de Uso"
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs(DialogDescription, { children: [
        "Leia atentamente antes de continuar. Você também pode consultá-los a qualquer momento na",
        " ",
        /* @__PURE__ */ jsxRuntimeExports.jsx(Link, { to: "/termos", className: "font-medium text-lp-orange hover:underline", children: "página de termos" }),
        "."
      ] })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-5", children: /* @__PURE__ */ jsxRuntimeExports.jsx(TermsPlain, {}) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs(DialogFooter, { className: "gap-2 border-t border-border px-6 py-4 sm:gap-2", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(
        "button",
        {
          type: "button",
          onClick: () => onOpenChange(false),
          className: "h-11 rounded-xl border border-border bg-background px-5 text-sm font-semibold text-foreground/70 transition-colors hover:text-foreground",
          children: "Cancelar"
        }
      ),
      /* @__PURE__ */ jsxRuntimeExports.jsxs(
        "button",
        {
          type: "button",
          onClick: onAccept,
          className: "flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-brand px-6 text-sm font-semibold text-primary-foreground shadow-soft transition-transform hover:scale-[1.02]",
          children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx(ShieldCheck, { className: "h-4 w-4" }),
            "Li e aceito os Termos"
          ]
        }
      )
    ] })
  ] }) });
}
let _cachedLen = 0;
let _stylesInjected = false;
const KEYFRAMES = `
@keyframes lpDrawStroke {
  0%   { stroke-dashoffset: var(--pl); animation-timing-function: ease-in-out; }
  50%  { stroke-dashoffset: 0;         animation-timing-function: ease-in-out; }
  100% { stroke-dashoffset: calc(var(--pl) * -1); }
}
@keyframes lpShimmer {
  0%   { background-position: -200% center; }
  100% { background-position:  200% center; }
}
`;
const AnimatedLoader = React.forwardRef(
  ({ className, size = 18, strokeWidth = 2.5, ...props }, ref) => {
    const pathRef = reactExports.useRef(null);
    const [len, setLen] = reactExports.useState(_cachedLen);
    reactExports.useEffect(() => {
      if (!_stylesInjected) {
        _stylesInjected = true;
        const s = document.createElement("style");
        s.innerHTML = KEYFRAMES;
        document.head.appendChild(s);
      }
      if (!_cachedLen && pathRef.current) {
        _cachedLen = pathRef.current.getTotalLength();
        setLen(_cachedLen);
      }
    }, []);
    const ready = len > 0;
    return /* @__PURE__ */ jsxRuntimeExports.jsx(
      "svg",
      {
        ref,
        role: "status",
        "aria-label": "Carregando...",
        viewBox: "0 0 19 19",
        fill: "none",
        xmlns: "http://www.w3.org/2000/svg",
        width: size,
        height: size,
        className: cn("shrink-0 text-current", className),
        ...props,
        children: /* @__PURE__ */ jsxRuntimeExports.jsx(
          "path",
          {
            ref: pathRef,
            d: "M4.43431 2.42415C-0.789139 6.90104 1.21472 15.2022 8.434 15.9242C15.5762 16.6384 18.8649 9.23035 15.9332 4.5183C14.1316 1.62255 8.43695 0.0528911 7.51841 3.33733C6.48107 7.04659 15.2699 15.0195 17.4343 16.9241",
            stroke: "currentColor",
            strokeWidth,
            strokeLinecap: "round",
            style: ready ? { strokeDasharray: len, "--pl": len } : void 0,
            className: cn(
              "transition-opacity duration-300",
              ready ? "animate-[lpDrawStroke_2.5s_infinite] opacity-100" : "opacity-0"
            )
          }
        )
      }
    );
  }
);
AnimatedLoader.displayName = "AnimatedLoader";
function ButtonLoadingContent({
  text = "Carregando",
  className
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: cn("inline-flex items-center gap-2", className), children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx(AnimatedLoader, { size: 16, strokeWidth: 2.5 }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(
      "span",
      {
        className: "bg-clip-text text-transparent",
        style: {
          backgroundImage: "linear-gradient(90deg,rgba(255,255,255,.55) 0%,rgba(255,255,255,.55) 35%,rgba(255,255,255,1) 50%,rgba(255,255,255,.55) 65%,rgba(255,255,255,.55) 100%)",
          backgroundSize: "200% auto",
          animation: "lpShimmer 1.8s ease-in-out infinite"
        },
        children: text
      }
    )
  ] });
}
function formatCPF(value) {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  return digits.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}
function Field({
  icon,
  type = "text",
  placeholder,
  value,
  onChange,
  name,
  focused,
  setFocused,
  trailing,
  autoComplete
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "absolute left-3 top-1/2 -translate-y-1/2 text-foreground/40", children: icon }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(
      "input",
      {
        type,
        name,
        autoComplete,
        value,
        placeholder,
        onChange: (e) => onChange(e.target.value),
        onFocus: () => setFocused(name),
        onBlur: () => setFocused(null),
        className: cn(
          "h-11 w-full rounded-xl border bg-background/60 pl-10 pr-10 text-sm text-foreground outline-none transition-all duration-300 placeholder:text-foreground/40",
          focused === name ? "border-lp-orange-light shadow-glow-mint" : "border-border hover:border-lp-orange-light/50"
        )
      }
    ),
    trailing && /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "absolute right-3 top-1/2 -translate-y-1/2", children: trailing })
  ] });
}
function AuthCard() {
  const [mode, setMode] = reactExports.useState("login");
  const [showPassword, setShowPassword] = reactExports.useState(false);
  const [isLoading, setIsLoading] = reactExports.useState(false);
  const [focused, setFocused] = reactExports.useState(null);
  const navigate = useNavigate();
  const [nome, setNome] = reactExports.useState("");
  const [email, setEmail] = reactExports.useState("");
  const [cpf, setCpf] = reactExports.useState("");
  const [usuario, setUsuario] = reactExports.useState("");
  const [senha, setSenha] = reactExports.useState("");
  const [acceptedTerms, setAcceptedTerms] = reactExports.useState(false);
  const [termsOpen, setTermsOpen] = reactExports.useState(false);
  const [error, setError] = reactExports.useState(null);
  const [rememberMe, setRememberMeState] = reactExports.useState(false);
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const rotateX = useTransform(mouseY, [-300, 300], [8, -8]);
  const rotateY = useTransform(mouseX, [-300, 300], [-8, 8]);
  const handleMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    mouseX.set(e.clientX - rect.left - rect.width / 2);
    mouseY.set(e.clientY - rect.top - rect.height / 2);
  };
  const handleMouseLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
  };
  const handleCheckboxClick = () => {
    if (acceptedTerms) {
      setAcceptedTerms(false);
    } else {
      setTermsOpen(true);
    }
  };
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (mode === "register" && !acceptedTerms) {
      setTermsOpen(true);
      return;
    }
    setError(null);
    setIsLoading(true);
    try {
      if (mode === "register") {
        const res = await signupFn({
          data: { email, cpf, password: senha, username: usuario, aceiteTermos: true }
        });
        if (res.ok) {
          setRememberMe(false);
          navigate({ to: "/onboarding" });
          return;
        }
      } else {
        const res = await loginFn({ data: { identifier: usuario, password: senha } });
        if (res.ok) {
          setRememberMe(rememberMe);
          navigate({ to: "/app" });
          return;
        }
        setError("E-mail/usuário ou senha incorretos.");
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Não foi possível concluir. Tente novamente.";
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };
  const isRegister = mode === "register";
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("main", { className: "relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4 py-12", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "pointer-events-none absolute inset-0", style: { background: "var(--gradient-hero)" } }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "pointer-events-none absolute -left-32 top-1/4 h-96 w-96 rounded-full bg-lp-orange-light/20 blur-3xl" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "pointer-events-none absolute -right-32 bottom-1/4 h-96 w-96 rounded-full bg-lp-orange/20 blur-3xl" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(
      motion.div,
      {
        initial: { opacity: 0, y: 20 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.5 },
        onMouseMove: handleMouseMove,
        onMouseLeave: handleMouseLeave,
        style: { rotateX, rotateY, transformPerspective: 1200 },
        className: "relative z-10 w-full max-w-md",
        children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-3xl border border-border bg-card/80 p-8 shadow-elevated backdrop-blur-xl", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(Link, { to: "/", className: "mb-6 flex items-center justify-center gap-2.5", children: /* @__PURE__ */ jsxRuntimeExports.jsx("img", { src: laranjaPayLogo, alt: "LaranjaPay", className: "h-14 w-auto" }) }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mb-6 grid grid-cols-2 gap-1 rounded-full border border-border bg-muted/50 p-1", children: ["login", "register"].map((m) => /* @__PURE__ */ jsxRuntimeExports.jsxs(
            "button",
            {
              type: "button",
              onClick: () => setMode(m),
              className: cn(
                "relative rounded-full py-2 text-sm font-semibold transition-colors",
                mode === m ? "text-primary-foreground" : "text-foreground/60 hover:text-foreground"
              ),
              children: [
                mode === m && /* @__PURE__ */ jsxRuntimeExports.jsx(
                  motion.span,
                  {
                    layoutId: "auth-pill",
                    className: "absolute inset-0 rounded-full bg-gradient-brand shadow-soft",
                    transition: { type: "spring", stiffness: 400, damping: 32 }
                  }
                ),
                /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "relative z-10", children: m === "login" ? "Entrar" : "Criar conta" })
              ]
            },
            m
          )) }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mb-6 text-center", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("h1", { className: "text-2xl font-bold text-foreground", children: isRegister ? "Crie sua conta" : "Bem-vindo de volta" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-1 text-sm text-foreground/60", children: isRegister ? "Preencha seus dados para começar a usar a LaranjaPay" : "Entre para acessar sua conta LaranjaPay" })
          ] }),
          error && /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mb-3.5 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive", children: error }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("form", { onSubmit: handleSubmit, className: "space-y-3.5", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx(AnimatePresence, { initial: false, children: isRegister && /* @__PURE__ */ jsxRuntimeExports.jsxs(
              motion.div,
              {
                initial: { opacity: 0, height: 0 },
                animate: { opacity: 1, height: "auto" },
                exit: { opacity: 0, height: 0 },
                className: "space-y-3.5 overflow-hidden",
                children: [
                  /* @__PURE__ */ jsxRuntimeExports.jsx(
                    Field,
                    {
                      icon: /* @__PURE__ */ jsxRuntimeExports.jsx(UserRound, { className: "h-4 w-4" }),
                      name: "nome",
                      placeholder: "Nome completo",
                      value: nome,
                      onChange: setNome,
                      focused,
                      setFocused,
                      autoComplete: "name"
                    }
                  ),
                  /* @__PURE__ */ jsxRuntimeExports.jsx(
                    Field,
                    {
                      icon: /* @__PURE__ */ jsxRuntimeExports.jsx(IdCard, { className: "h-4 w-4" }),
                      name: "cpf",
                      placeholder: "CPF (000.000.000-00)",
                      value: cpf,
                      onChange: (v) => setCpf(formatCPF(v)),
                      focused,
                      setFocused
                    }
                  ),
                  /* @__PURE__ */ jsxRuntimeExports.jsx(
                    Field,
                    {
                      icon: /* @__PURE__ */ jsxRuntimeExports.jsx(Mail, { className: "h-4 w-4" }),
                      name: "email",
                      type: "email",
                      placeholder: "E-mail",
                      value: email,
                      onChange: setEmail,
                      focused,
                      setFocused,
                      autoComplete: "email"
                    }
                  )
                ]
              }
            ) }),
            /* @__PURE__ */ jsxRuntimeExports.jsx(
              Field,
              {
                icon: /* @__PURE__ */ jsxRuntimeExports.jsx(User, { className: "h-4 w-4" }),
                name: "usuario",
                placeholder: isRegister ? "Usuário" : "E-mail ou usuário",
                value: usuario,
                onChange: setUsuario,
                focused,
                setFocused,
                autoComplete: "username"
              }
            ),
            /* @__PURE__ */ jsxRuntimeExports.jsx(
              Field,
              {
                icon: /* @__PURE__ */ jsxRuntimeExports.jsx(Lock, { className: "h-4 w-4" }),
                name: "senha",
                type: showPassword ? "text" : "password",
                placeholder: "Senha",
                value: senha,
                onChange: setSenha,
                focused,
                setFocused,
                autoComplete: isRegister ? "new-password" : "current-password",
                trailing: /* @__PURE__ */ jsxRuntimeExports.jsx(
                  "button",
                  {
                    type: "button",
                    onClick: () => setShowPassword((v) => !v),
                    className: "text-foreground/40 transition-colors hover:text-foreground",
                    "aria-label": showPassword ? "Ocultar senha" : "Mostrar senha",
                    children: showPassword ? /* @__PURE__ */ jsxRuntimeExports.jsx(EyeOff, { className: "h-4 w-4" }) : /* @__PURE__ */ jsxRuntimeExports.jsx(Eye, { className: "h-4 w-4" })
                  }
                )
              }
            ),
            !isRegister && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-between text-sm", children: [
              /* @__PURE__ */ jsxRuntimeExports.jsxs("label", { className: "flex cursor-pointer items-center gap-2 text-foreground/60", children: [
                /* @__PURE__ */ jsxRuntimeExports.jsx(
                  "input",
                  {
                    type: "checkbox",
                    checked: rememberMe,
                    onChange: (e) => setRememberMeState(e.target.checked),
                    className: "h-4 w-4 rounded border-border accent-lp-orange-light"
                  }
                ),
                "Lembrar de mim"
              ] }),
              /* @__PURE__ */ jsxRuntimeExports.jsx("a", { href: "#", className: "font-medium text-lp-orange hover:underline", children: "Esqueceu a senha?" })
            ] }),
            isRegister && /* @__PURE__ */ jsxRuntimeExports.jsxs("label", { className: "flex cursor-pointer items-start gap-2.5 pt-1 text-sm text-foreground/70", children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx(
                "input",
                {
                  type: "checkbox",
                  checked: acceptedTerms,
                  onChange: handleCheckboxClick,
                  className: "mt-0.5 h-4 w-4 shrink-0 rounded border-border accent-lp-orange-light"
                }
              ),
              /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { children: [
                "Li e aceito os",
                " ",
                /* @__PURE__ */ jsxRuntimeExports.jsx(Link, { to: "/termos", className: "font-medium text-lp-orange hover:underline", children: "Termos e Condições Gerais de Uso" }),
                " ",
                "e a",
                " ",
                /* @__PURE__ */ jsxRuntimeExports.jsx(Link, { to: "/privacidade", className: "font-medium text-lp-orange hover:underline", children: "Política de Privacidade" }),
                " ",
                "da LaranjaPay."
              ] })
            ] }),
            /* @__PURE__ */ jsxRuntimeExports.jsx(
              "button",
              {
                type: "submit",
                disabled: isLoading || isRegister && !acceptedTerms,
                className: "mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground shadow-soft transition-transform hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:scale-100",
                children: isLoading ? /* @__PURE__ */ jsxRuntimeExports.jsx(ButtonLoadingContent, { text: isRegister ? "Criando conta" : "Entrando" }) : /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
                  isRegister ? "Criar conta" : "Entrar",
                  /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowRight, { className: "h-4 w-4" })
                ] })
              }
            )
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "mt-6 text-center text-sm text-foreground/60", children: [
            isRegister ? "Já tem uma conta?" : "Ainda não tem conta?",
            " ",
            /* @__PURE__ */ jsxRuntimeExports.jsx(
              "button",
              {
                type: "button",
                onClick: () => setMode(isRegister ? "login" : "register"),
                className: "font-semibold text-lp-orange hover:underline",
                children: isRegister ? "Entrar" : "Criar conta"
              }
            )
          ] })
        ] })
      }
    ),
    /* @__PURE__ */ jsxRuntimeExports.jsx(
      TermsAcceptDialog,
      {
        open: termsOpen,
        onOpenChange: setTermsOpen,
        onAccept: () => {
          setAcceptedTerms(true);
          setTermsOpen(false);
        }
      }
    )
  ] });
}
const SplitComponent = AuthCard;
export {
  SplitComponent as component
};
