import { r as reactExports, j as jsxRuntimeExports } from "../_libs/react.mjs";
import { d as useNavigate, L as Link } from "../_libs/tanstack__react-router.mjs";
import { l as laranjaPayLogo } from "./laranajapay-logo-DLGNw_6s.mjs";
import { c as cn } from "./utils-H80jjgLf.mjs";
import { k as kycStatusFn } from "./kyc.functions-C8-RtSue.mjs";
import "../_libs/seroval.mjs";
import { a9 as TriangleAlert, w as CircleCheck, v as LoaderCircle } from "../_libs/lucide-react.mjs";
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
function BrandLoader({ size = 48, className }) {
  return /* @__PURE__ */ jsxRuntimeExports.jsx(
    LoaderCircle,
    {
      role: "status",
      "aria-label": "Carregando",
      className: cn("animate-spin text-primary motion-reduce:animate-none", className),
      style: { width: size, height: size }
    }
  );
}
function Retorno() {
  const [state, setState] = reactExports.useState("pending");
  const navigate = useNavigate();
  reactExports.useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      try {
        const result = await kycStatusFn();
        if (cancelled) return;
        if (result.status === "approved") {
          setState("approved");
          navigate({
            to: "/app"
          });
        }
      } catch {
      }
    };
    poll();
    const interval = setInterval(poll, 4e3);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [navigate]);
  const config = {
    pending: {
      icon: /* @__PURE__ */ jsxRuntimeExports.jsx(BrandLoader, { size: 48 }),
      tint: "bg-warning/20 text-warning-foreground",
      title: "Estamos analisando seus documentos",
      body: "Isso pode levar alguns minutos. Você pode continuar usando o app — avisaremos quando a verificação for concluída."
    },
    approved: {
      icon: /* @__PURE__ */ jsxRuntimeExports.jsx(CircleCheck, { className: "h-8 w-8" }),
      tint: "bg-success/15 text-success",
      title: "Verificação concluída!",
      body: "Sua identidade foi confirmada. Agora você pode receber e enviar PIX livremente."
    },
    rejected: {
      icon: /* @__PURE__ */ jsxRuntimeExports.jsx(TriangleAlert, { className: "h-8 w-8" }),
      tint: "bg-destructive/15 text-destructive",
      title: "Não foi possível verificar seus dados",
      body: "A imagem do documento estava ilegível. Tente novamente ou entre em contato com o suporte."
    }
  }[state];
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("main", { className: "grid min-h-dvh place-items-center bg-background px-4 py-12", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "pointer-events-none fixed inset-0", style: {
      background: "var(--gradient-hero)"
    } }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative w-full max-w-md", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(Link, { to: "/", className: "mb-6 flex justify-center", children: /* @__PURE__ */ jsxRuntimeExports.jsx("img", { src: laranjaPayLogo, alt: "LaranjaPay", className: "h-10 w-auto" }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-3xl border border-border bg-card p-8 text-center shadow-elevated", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: cn("mx-auto grid h-16 w-16 place-items-center rounded-2xl", config.tint), children: config.icon }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("h1", { className: "mt-5 text-2xl font-bold text-foreground", children: config.title }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-2 text-sm text-muted-foreground", children: config.body }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mt-6 flex flex-col gap-2", children: state === "rejected" ? /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => setState("pending"), className: "flex h-12 items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground", children: "Tentar novamente" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(Link, { to: "/app/ajuda", className: "flex h-12 items-center justify-center rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted", children: "Falar com o suporte" })
        ] }) : /* @__PURE__ */ jsxRuntimeExports.jsx(Link, { to: "/app", className: "flex h-12 items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground", children: "Ir para o início" }) })
      ] })
    ] })
  ] });
}
export {
  Retorno as component
};
