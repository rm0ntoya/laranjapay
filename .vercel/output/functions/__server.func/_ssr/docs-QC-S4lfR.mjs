import { r as reactExports, j as jsxRuntimeExports } from "../_libs/react.mjs";
import { L as Link } from "../_libs/tanstack__react-router.mjs";
import { u as useTheme } from "./use-theme-BK9kquaA.mjs";
import { l as laranjaPayLogo } from "./laranajapay-logo-DLGNw_6s.mjs";
import { a as Sun, M as Moon, b as ArrowRight, X, c as Menu, C as ChevronRight } from "../_libs/lucide-react.mjs";
import "../_libs/tanstack__router-core.mjs";
import "../_libs/cookie-es.mjs";
import "../_libs/seroval.mjs";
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
const SECTIONS = [{
  id: "intro",
  pt: "Introdução",
  en: "Introduction"
}, {
  id: "auth",
  pt: "Autenticação",
  en: "Authentication"
}, {
  id: "balance",
  pt: "Saldo",
  en: "Balance"
}, {
  id: "profile",
  pt: "Perfil",
  en: "Profile"
}, {
  id: "cashin",
  pt: "Cobrar PIX",
  en: "Receive PIX"
}, {
  id: "cashout",
  pt: "Enviar PIX",
  en: "Send PIX"
}, {
  id: "transactions",
  pt: "Transações",
  en: "Transactions"
}, {
  id: "webhooks",
  pt: "Webhooks",
  en: "Webhooks"
}, {
  id: "errors",
  pt: "Erros",
  en: "Errors"
}, {
  id: "scopes",
  pt: "Escopos",
  en: "Scopes"
}];
function TerminalBlock({
  filename,
  children
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-xl overflow-hidden shadow-2xl border border-white/5 font-mono text-sm", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-2 px-4 py-2.5 bg-[#1e1e1e] border-b border-white/8", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "h-3 w-3 rounded-full bg-[#FF5F57]" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "h-3 w-3 rounded-full bg-[#FEBC2E]" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "h-3 w-3 rounded-full bg-[#28C840]" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "mx-auto text-xs text-white/30 tracking-wide", children: filename })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("pre", { className: "bg-[#0d0d0d] text-[#e5e7eb] p-5 overflow-x-auto leading-relaxed whitespace-pre", children })
  ] });
}
const O = ({
  c
}) => /* @__PURE__ */ jsxRuntimeExports.jsx("span", { style: {
  color: "#E25A12"
}, children: c });
const G = ({
  c
}) => /* @__PURE__ */ jsxRuntimeExports.jsx("span", { style: {
  color: "#6b7280"
}, children: c });
const B = ({
  c
}) => /* @__PURE__ */ jsxRuntimeExports.jsx("span", { style: {
  color: "#60a5fa"
}, children: c });
function MethodBadge({
  method
}) {
  const colors = {
    GET: "bg-emerald-500/15 text-emerald-400 border-emerald-500/20",
    POST: "bg-blue-500/15 text-blue-400 border-blue-500/20",
    DELETE: "bg-red-500/15 text-red-400 border-red-500/20"
  };
  return /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: `inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-bold font-mono ${colors[method]}`, children: method });
}
function ParamRow({
  name,
  type,
  required,
  desc
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("tr", { className: "border-b border-border/40 last:border-0", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("td", { className: "py-3 pr-4 align-top", children: /* @__PURE__ */ jsxRuntimeExports.jsx("code", { className: "text-xs text-[#E25A12] font-mono", children: name }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("td", { className: "py-3 pr-4 align-top", children: /* @__PURE__ */ jsxRuntimeExports.jsx("code", { className: "text-xs text-foreground/50", children: type }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("td", { className: "py-3 pr-4 align-top", children: required ? /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-xs text-destructive font-medium", children: "required" }) : /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-xs text-foreground/40", children: "optional" }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("td", { className: "py-3 align-top text-sm text-foreground/70", children: desc })
  ] });
}
function SectionTitle({
  id,
  children
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { id, className: "scroll-mt-24 text-2xl font-bold text-foreground mb-2 pt-8 first:pt-0", children });
}
function EndpointTitle({
  method,
  path,
  title
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-8 mb-4", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-base font-semibold text-foreground mb-2", children: title }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-2", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(MethodBadge, { method }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("code", { className: "text-sm font-mono text-foreground/70", children: path })
    ] })
  ] });
}
function Divider() {
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "my-10 border-t border-border/50" });
}
function Navbar({
  lang,
  setLang
}) {
  const {
    dark,
    toggle
  } = useTheme();
  const [scrolled, setScrolled] = reactExports.useState(false);
  const [open, setOpen] = reactExports.useState(false);
  reactExports.useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("header", { className: `fixed inset-x-0 top-0 z-50 transition-all duration-300 ${scrolled ? "border-b border-border/70 bg-background/80 backdrop-blur-xl" : "bg-transparent"}`, children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("nav", { className: "mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3.5", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-6", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(Link, { to: "/", className: "flex items-center gap-2.5", children: /* @__PURE__ */ jsxRuntimeExports.jsx("img", { src: laranjaPayLogo, alt: "LaranjaPay", className: "h-10 w-auto" }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "hidden text-xs font-semibold uppercase tracking-widest text-foreground/30 md:block", children: "API Reference" })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "hidden items-center gap-3 md:flex", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => setLang(lang === "pt" ? "en" : "pt"), className: "rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-foreground/70 transition-colors hover:bg-muted", children: lang === "pt" ? "EN" : "PT" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: toggle, className: "grid h-9 w-9 place-items-center rounded-full border border-border text-foreground/70 transition-colors hover:bg-muted", children: dark ? /* @__PURE__ */ jsxRuntimeExports.jsx(Sun, { className: "h-4 w-4" }) : /* @__PURE__ */ jsxRuntimeExports.jsx(Moon, { className: "h-4 w-4" }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs(Link, { to: "/auth", className: "inline-flex items-center gap-1.5 rounded-full bg-gradient-brand px-4 py-2 text-sm font-semibold text-primary-foreground shadow-soft transition-transform hover:scale-[1.03]", children: [
          lang === "pt" ? "Criar conta" : "Get started",
          " ",
          /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowRight, { className: "h-3.5 w-3.5" })
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-2 md:hidden", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => setLang(lang === "pt" ? "en" : "pt"), className: "rounded border border-border px-2 py-1 text-xs font-bold text-foreground/60", children: lang === "pt" ? "EN" : "PT" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("button", { className: "grid h-9 w-9 place-items-center rounded-lg border border-border", onClick: () => setOpen((v) => !v), children: open ? /* @__PURE__ */ jsxRuntimeExports.jsx(X, { className: "h-4 w-4" }) : /* @__PURE__ */ jsxRuntimeExports.jsx(Menu, { className: "h-4 w-4" }) })
      ] })
    ] }),
    open && /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "border-t border-border bg-background/95 px-5 py-4 backdrop-blur-xl md:hidden", children: /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex flex-col gap-1", children: SECTIONS.map((s) => /* @__PURE__ */ jsxRuntimeExports.jsx("a", { href: `#${s.id}`, onClick: () => setOpen(false), className: "rounded-lg px-3 py-2.5 text-sm font-medium text-foreground hover:bg-muted", children: s[lang] }, s.id)) }) })
  ] });
}
function Sidebar({
  lang,
  active
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsx("aside", { className: "hidden lg:block w-56 shrink-0", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "sticky top-24 space-y-0.5", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mb-3 px-3 text-xs font-semibold uppercase tracking-widest text-foreground/30", children: lang === "pt" ? "Referência" : "Reference" }),
    SECTIONS.map((s) => /* @__PURE__ */ jsxRuntimeExports.jsxs("a", { href: `#${s.id}`, className: `flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm transition-colors ${active === s.id ? "bg-primary/10 text-primary font-medium" : "text-foreground/60 hover:text-foreground hover:bg-muted"}`, children: [
      active === s.id && /* @__PURE__ */ jsxRuntimeExports.jsx(ChevronRight, { className: "h-3 w-3 shrink-0" }),
      active !== s.id && /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "w-3" }),
      s[lang]
    ] }, s.id))
  ] }) });
}
function Footer({
  lang
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsx("footer", { className: "border-t border-border bg-card mt-24", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mx-auto max-w-7xl px-5 py-10 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-muted-foreground", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { children: [
      "© ",
      (/* @__PURE__ */ new Date()).getFullYear(),
      " LaranjaPay. ",
      lang === "pt" ? "Todos os direitos reservados." : "All rights reserved."
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex gap-5", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(Link, { to: "/termos", className: "hover:text-foreground transition-colors", children: lang === "pt" ? "Termos" : "Terms" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Link, { to: "/privacidade", className: "hover:text-foreground transition-colors", children: lang === "pt" ? "Privacidade" : "Privacy" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Link, { to: "/", className: "hover:text-foreground transition-colors", children: lang === "pt" ? "Início" : "Home" })
    ] })
  ] }) });
}
function Content({
  lang
}) {
  const pt = lang === "pt";
  const BASE = "https://api.laranja.site/v2";
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-w-0 flex-1 space-y-0", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx(SectionTitle, { id: "intro", children: pt ? "Introdução" : "Introduction" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-foreground/70 leading-relaxed", children: pt ? "A API LaranjaPay permite que você integre pagamentos PIX à sua plataforma de forma programática. Todas as requisições são feitas via HTTPS e retornam JSON." : "The LaranjaPay API lets you integrate PIX payments into your platform programmatically. All requests are made over HTTPS and return JSON." }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4", children: [{
      label: "Base URL",
      value: BASE
    }, {
      label: "Version",
      value: "v2"
    }, {
      label: pt ? "Autenticação" : "Auth",
      value: "OAuth2 Bearer"
    }].map((item) => /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-xl border border-border bg-card p-4", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs text-foreground/40 font-medium uppercase tracking-wide mb-1", children: item.label }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("code", { className: "text-sm text-foreground font-mono", children: item.value })
    ] }, item.label)) }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(Divider, {}),
    /* @__PURE__ */ jsxRuntimeExports.jsx(SectionTitle, { id: "auth", children: pt ? "Autenticação" : "Authentication" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-foreground/70 leading-relaxed mb-4", children: pt ? "A API usa OAuth2 com o fluxo client_credentials. Use seu Client ID e Client Secret para obter um access token. O token expira em 1 hora." : "The API uses OAuth2 with the client_credentials flow. Use your Client ID and Client Secret to obtain an access token. Tokens expire after 1 hour." }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(EndpointTitle, { method: "POST", path: `${BASE.replace("https://api.laranja.site", "")}/oauth/token`, title: pt ? "Obter token de acesso" : "Get access token" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mb-4 overflow-x-auto rounded-xl border border-border", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("table", { className: "w-full text-left", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("thead", { children: /* @__PURE__ */ jsxRuntimeExports.jsxs("tr", { className: "border-b border-border bg-muted/40", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("th", { className: "px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide", children: "Header" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("th", { className: "px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide", children: pt ? "Valor" : "Value" })
      ] }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("tbody", { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("tr", { className: "border-b border-border/40", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("td", { className: "px-4 py-3", children: /* @__PURE__ */ jsxRuntimeExports.jsx("code", { className: "text-xs text-[#E25A12]", children: "Authorization" }) }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("td", { className: "px-4 py-3 text-sm text-foreground/70", children: [
            "Basic ",
            "{base64(client_id:client_secret)}"
          ] })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("tr", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("td", { className: "px-4 py-3", children: /* @__PURE__ */ jsxRuntimeExports.jsx("code", { className: "text-xs text-[#E25A12]", children: "Content-Type" }) }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("td", { className: "px-4 py-3 text-sm text-foreground/70", children: "application/x-www-form-urlencoded" })
        ] })
      ] })
    ] }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs(TerminalBlock, { filename: "auth.sh", children: [
      `curl -X POST ${BASE}/oauth/token \\
  -H `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"Authorization: Basic ' }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: "czBtZUNsaWVudElk..." }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"' }),
      ` \\
  -H `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"Content-Type: application/x-www-form-urlencoded"' }),
      ` \\
  -d `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: "'grant_type=client_credentials'" }),
      `

`,
      /* @__PURE__ */ jsxRuntimeExports.jsx(G, { c: `# 200 OK` }),
      `
{
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"access_token"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."' }),
      `,
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"expires_in"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(B, { c: "3600" }),
      `
}`
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-4 text-sm text-foreground/60", children: pt ? "Use o token retornado no header Authorization: Bearer {token} em todas as requisições subsequentes." : "Use the returned token in the Authorization: Bearer {token} header for all subsequent requests." }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(Divider, {}),
    /* @__PURE__ */ jsxRuntimeExports.jsx(SectionTitle, { id: "balance", children: pt ? "Saldo" : "Balance" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-foreground/70 leading-relaxed mb-4", children: pt ? "Consulte o saldo disponível e o saldo a liberar da sua conta." : "Query the available balance and the pending release balance of your account." }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(EndpointTitle, { method: "GET", path: "/v2/balance", title: pt ? "Consultar saldo" : "Get balance" }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mb-2 flex items-center gap-2 text-sm", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-foreground/50", children: pt ? "Escopo necessário:" : "Required scope:" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("code", { className: "rounded bg-muted px-2 py-0.5 text-xs text-[#E25A12]", children: "balance.read" })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs(TerminalBlock, { filename: "balance.sh", children: [
      `curl -X GET ${BASE}/balance \\
  -H `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"Authorization: Bearer sk_live_•••"' }),
      `

`,
      /* @__PURE__ */ jsxRuntimeExports.jsx(G, { c: `# 200 OK` }),
      `
{
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"success"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(B, { c: "true" }),
      `,
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"data"' }),
      `: {
    `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"available"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(B, { c: "1250.00" }),
      `,
    `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"pending"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(B, { c: "320.00" }),
      `,
    `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"currency"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"BRL"' }),
      `
  },
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"request_id"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"req_8xK2mNpQ"' }),
      `,
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"timestamp"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"2026-06-17T14:30:00.000Z"' }),
      `
}`
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mt-4 overflow-x-auto rounded-xl border border-border", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("table", { className: "w-full text-left", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("thead", { children: /* @__PURE__ */ jsxRuntimeExports.jsxs("tr", { className: "border-b border-border bg-muted/40", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("th", { className: "px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide", children: pt ? "Campo" : "Field" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("th", { className: "px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide", children: "Tipo" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("th", { className: "px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide", children: pt ? "Descrição" : "Description" })
      ] }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("tbody", { children: [["data.available", "number", pt ? "Saldo disponível para saque (R$)" : "Balance available for withdrawal (BRL)"], ["data.pending", "number", pt ? "Saldo aguardando liberação (R$)" : "Balance pending release (BRL)"], ["data.currency", "string", pt ? 'Sempre "BRL"' : 'Always "BRL"']].map(([f, t, d]) => /* @__PURE__ */ jsxRuntimeExports.jsxs("tr", { className: "border-b border-border/40 last:border-0", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("td", { className: "px-4 py-3", children: /* @__PURE__ */ jsxRuntimeExports.jsx("code", { className: "text-xs text-[#E25A12]", children: f }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("td", { className: "px-4 py-3", children: /* @__PURE__ */ jsxRuntimeExports.jsx("code", { className: "text-xs text-foreground/50", children: t }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("td", { className: "px-4 py-3 text-sm text-foreground/70", children: d })
      ] }, f)) })
    ] }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(Divider, {}),
    /* @__PURE__ */ jsxRuntimeExports.jsx(SectionTitle, { id: "profile", children: pt ? "Perfil" : "Profile" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-foreground/70 leading-relaxed mb-4", children: pt ? "Retorna os dados cadastrais do titular da conta. O CPF é retornado mascarado por segurança." : "Returns the account holder registration data. The CPF is returned masked for security." }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(EndpointTitle, { method: "GET", path: "/v2/profile", title: pt ? "Consultar perfil" : "Get profile" }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mb-2 flex items-center gap-2 text-sm", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-foreground/50", children: pt ? "Escopo necessário:" : "Required scope:" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("code", { className: "rounded bg-muted px-2 py-0.5 text-xs text-[#E25A12]", children: "profile.read" })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs(TerminalBlock, { filename: "profile.sh", children: [
      `curl -X GET ${BASE}/profile \\
  -H `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"Authorization: Bearer sk_live_•••"' }),
      `

`,
      /* @__PURE__ */ jsxRuntimeExports.jsx(G, { c: `# 200 OK` }),
      `
{
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"success"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(B, { c: "true" }),
      `,
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"data"' }),
      `: {
    `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"name"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"João Silva"' }),
      `,
    `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"document"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"***.456.789-**"' }),
      `,
    `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"email"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"joao@exemplo.com.br"' }),
      `,
    `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"status"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"active"' }),
      `,
    `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"kyc_status"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"approved"' }),
      `
  },
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"request_id"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"req_3pLxNrQv"' }),
      `,
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"timestamp"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"2026-06-17T14:30:00.000Z"' }),
      `
}`
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(Divider, {}),
    /* @__PURE__ */ jsxRuntimeExports.jsx(SectionTitle, { id: "cashin", children: pt ? "Cobrar PIX" : "Receive PIX" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-foreground/70 leading-relaxed mb-4", children: pt ? "Cria uma cobrança PIX (QR Code dinâmico). O pagador escaneia o QR Code para realizar o pagamento. Após a confirmação, um webhook é disparado." : "Creates a PIX charge (dynamic QR Code). The payer scans the QR Code to complete the payment. After confirmation, a webhook is triggered." }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(EndpointTitle, { method: "POST", path: "/v2/transactions/cashin", title: pt ? "Criar cobrança PIX" : "Create PIX charge" }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mb-2 flex items-center gap-2 text-sm", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-foreground/50", children: pt ? "Escopo necessário:" : "Required scope:" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("code", { className: "rounded bg-muted px-2 py-0.5 text-xs text-[#E25A12]", children: "pix.receive" })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mb-4 overflow-x-auto rounded-xl border border-border", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("table", { className: "w-full text-left", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("thead", { children: /* @__PURE__ */ jsxRuntimeExports.jsxs("tr", { className: "border-b border-border bg-muted/40", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("th", { className: "px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide", children: pt ? "Campo" : "Field" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("th", { className: "px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide", children: "Tipo" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("th", { className: "px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide", children: pt ? "Obrigatório" : "Required" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("th", { className: "px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide", children: pt ? "Descrição" : "Description" })
      ] }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("tbody", { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(ParamRow, { name: "amount", type: "number", required: true, desc: pt ? "Valor em reais (ex: 100.00)" : "Amount in BRL (e.g. 100.00)" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(ParamRow, { name: "external_id", type: "string", required: false, desc: pt ? "ID único da cobrança no seu sistema (idempotência)" : "Unique charge ID in your system (idempotency)" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(ParamRow, { name: "description", type: "string", required: false, desc: pt ? "Descrição exibida ao pagador" : "Description shown to payer" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(ParamRow, { name: "currency", type: "string", required: false, desc: pt ? 'Sempre "BRL" (padrão)' : 'Always "BRL" (default)' })
      ] })
    ] }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs(TerminalBlock, { filename: "criar-cobranca.sh", children: [
      `curl -X POST ${BASE}/transactions/cashin \\
  -H `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"Authorization: Bearer sk_live_•••"' }),
      ` \\
  -H `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"Content-Type: application/json"' }),
      ` \\
  -d '{
    `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"amount"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(B, { c: "250.00" }),
      `,
    `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"external_id"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"pedido_1042"' }),
      `,
    `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"description"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"Pedido #1042 — Loja ABC"' }),
      `
  }'

`,
      /* @__PURE__ */ jsxRuntimeExports.jsx(G, { c: `# 200 OK` }),
      `
{
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"success"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(B, { c: "true" }),
      `,
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"transaction_id"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"txn_9Km3xPqR"' }),
      `,
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"external_id"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"pedido_1042"' }),
      `,
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"amount"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(B, { c: "250.00" }),
      `,
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"fee"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(B, { c: "2.49" }),
      `,
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"currency"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"BRL"' }),
      `,
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"payment_method"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"pix"' }),
      `,
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"payment_info"' }),
      `: {
    `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"qrcode"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"00020126580014br.gov.bcb.pix..."' }),
      `,
    `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"expiration"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(B, { c: "3600" }),
      `,
    `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"expires_at"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"2026-06-17T15:30:00.000Z"' }),
      `
  },
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"status"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"pending_payment"' }),
      `,
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"created_at"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"2026-06-17T14:30:00.000Z"' }),
      `
}`
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(Divider, {}),
    /* @__PURE__ */ jsxRuntimeExports.jsx(SectionTitle, { id: "cashout", children: pt ? "Enviar PIX" : "Send PIX" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-foreground/70 leading-relaxed mb-4", children: pt ? "Envia um PIX para uma chave de destino. Esta operação requer assinatura HMAC para maior segurança. O cashout é processado de forma assíncrona e retorna 202 Accepted." : "Sends a PIX to a destination key. This operation requires HMAC signature for additional security. Cashout is processed asynchronously and returns 202 Accepted." }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mb-4 rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm font-semibold text-amber-400 mb-1", children: pt ? "Assinatura obrigatória" : "Signature required" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm text-foreground/70", children: pt ? "Cashouts exigem os headers X-Signature (HMAC-SHA256), X-Timestamp (Unix) e X-Nonce (UUID único por requisição). Veja a seção de Segurança abaixo." : "Cashouts require headers X-Signature (HMAC-SHA256), X-Timestamp (Unix) and X-Nonce (unique UUID per request). See the Security section below." })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(EndpointTitle, { method: "POST", path: "/v2/transactions/cashout", title: pt ? "Enviar PIX para chave" : "Send PIX to key" }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mb-2 flex items-center gap-2 text-sm", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-foreground/50", children: pt ? "Escopo necessário:" : "Required scope:" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("code", { className: "rounded bg-muted px-2 py-0.5 text-xs text-[#E25A12]", children: "pix.send" })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mb-4 overflow-x-auto rounded-xl border border-border", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("table", { className: "w-full text-left", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("thead", { children: /* @__PURE__ */ jsxRuntimeExports.jsxs("tr", { className: "border-b border-border bg-muted/40", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("th", { className: "px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide", children: pt ? "Campo" : "Field" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("th", { className: "px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide", children: "Tipo" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("th", { className: "px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide", children: pt ? "Obrigatório" : "Required" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("th", { className: "px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide", children: pt ? "Descrição" : "Description" })
      ] }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("tbody", { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(ParamRow, { name: "external_id", type: "string", required: true, desc: pt ? "ID único da transferência no seu sistema" : "Unique transfer ID in your system" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(ParamRow, { name: "amount", type: "number", required: true, desc: pt ? "Valor em reais (ex: 50.00)" : "Amount in BRL (e.g. 50.00)" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(ParamRow, { name: "key", type: "string", required: true, desc: pt ? "Chave PIX do destinatário (CPF, e-mail, telefone ou aleatória)" : "Recipient PIX key (CPF, email, phone or random)" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(ParamRow, { name: "key_type", type: "string", required: false, desc: pt ? "Tipo da chave: cpf, email, phone, random (padrão: random)" : "Key type: cpf, email, phone, random (default: random)" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(ParamRow, { name: "name", type: "string", required: true, desc: pt ? "Nome do destinatário" : "Recipient name" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(ParamRow, { name: "description", type: "string", required: false, desc: pt ? "Descrição do pagamento" : "Payment description" })
      ] })
    ] }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mb-4 overflow-x-auto rounded-xl border border-border", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("table", { className: "w-full text-left", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("thead", { children: /* @__PURE__ */ jsxRuntimeExports.jsxs("tr", { className: "border-b border-border bg-muted/40", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("th", { className: "px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide", children: "Header" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("th", { className: "px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide", children: pt ? "Descrição" : "Description" })
      ] }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("tbody", { children: [["X-Signature", pt ? "HMAC-SHA256 do payload assinado com sua signing key" : "HMAC-SHA256 of payload signed with your signing key"], ["X-Timestamp", pt ? "Unix timestamp (segundos) da requisição" : "Unix timestamp (seconds) of the request"], ["X-Nonce", pt ? "UUID único por requisição (evita replay attacks)" : "UUID unique per request (prevents replay attacks)"]].map(([h, d]) => /* @__PURE__ */ jsxRuntimeExports.jsxs("tr", { className: "border-b border-border/40 last:border-0", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("td", { className: "px-4 py-3", children: /* @__PURE__ */ jsxRuntimeExports.jsx("code", { className: "text-xs text-[#E25A12]", children: h }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("td", { className: "px-4 py-3 text-sm text-foreground/70", children: d })
      ] }, h)) })
    ] }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs(TerminalBlock, { filename: "enviar-pix.sh", children: [
      `TIMESTAMP=$(date +%s)
NONCE=$(uuidgen)
PAYLOAD='{"external_id":"saque_001","amount":50.00,"key":"joao@email.com","key_type":"email","name":"João Silva"}'
SIG=$(echo -n "$`,
      `{TIMESTAMP}.$`,
      `{NONCE}.$`,
      `{PAYLOAD}" | \\
  openssl dgst -sha256 -hmac "$SIGNING_KEY" -hex | awk '{print $2}')

curl -X POST ${BASE}/transactions/cashout \\
  -H `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"Authorization: Bearer sk_live_•••"' }),
      ` \\
  -H `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"Content-Type: application/json"' }),
      ` \\
  -H `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"X-Signature: $SIG"' }),
      ` \\
  -H `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"X-Timestamp: $TIMESTAMP"' }),
      ` \\
  -H `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"X-Nonce: $NONCE"' }),
      ` \\
  -d `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: "'$PAYLOAD'" }),
      `

`,
      /* @__PURE__ */ jsxRuntimeExports.jsx(G, { c: `# 202 Accepted` }),
      `
{
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"transaction_id"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"txn_7NpXqRmL"' }),
      `,
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"external_id"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"saque_001"' }),
      `,
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"amount"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(B, { c: "50.00" }),
      `,
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"fee"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(B, { c: "1.99" }),
      `,
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"currency"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"BRL"' }),
      `,
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"status"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"processing"' }),
      `,
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"created_at"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"2026-06-17T14:30:00.000Z"' }),
      `
}`
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(Divider, {}),
    /* @__PURE__ */ jsxRuntimeExports.jsx(SectionTitle, { id: "transactions", children: pt ? "Transações" : "Transactions" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-foreground/70 leading-relaxed mb-4", children: pt ? "Lista o histórico de transações com suporte a filtros, paginação e busca por ID." : "Lists transaction history with support for filters, pagination and ID lookup." }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(EndpointTitle, { method: "POST", path: "/v2/account/transactions/list", title: pt ? "Listar transações" : "List transactions" }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mb-2 flex items-center gap-2 text-sm", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-foreground/50", children: pt ? "Escopo necessário:" : "Required scope:" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("code", { className: "rounded bg-muted px-2 py-0.5 text-xs text-[#E25A12]", children: "transactions.read" })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mb-4 overflow-x-auto rounded-xl border border-border", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("table", { className: "w-full text-left", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("thead", { children: /* @__PURE__ */ jsxRuntimeExports.jsxs("tr", { className: "border-b border-border bg-muted/40", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("th", { className: "px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide", children: pt ? "Campo" : "Field" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("th", { className: "px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide", children: "Tipo" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("th", { className: "px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide", children: pt ? "Obrigatório" : "Required" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("th", { className: "px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide", children: pt ? "Descrição" : "Description" })
      ] }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("tbody", { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(ParamRow, { name: "page", type: "number", required: false, desc: pt ? "Número da página (padrão: 1)" : "Page number (default: 1)" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(ParamRow, { name: "page_size", type: "number", required: false, desc: pt ? "Itens por página: máx 100 (padrão: 20)" : "Items per page: max 100 (default: 20)" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(ParamRow, { name: "type", type: "string", required: false, desc: pt ? '"cashin" ou "cashout"' : '"cashin" or "cashout"' }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(ParamRow, { name: "status", type: "string", required: false, desc: pt ? "Filtro por status (ex: confirmed, processing, failed)" : "Filter by status (e.g. confirmed, processing, failed)" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(ParamRow, { name: "from_date", type: "string", required: false, desc: pt ? "Data inicial ISO 8601 (ex: 2026-01-01)" : "Start date ISO 8601 (e.g. 2026-01-01)" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(ParamRow, { name: "to_date", type: "string", required: false, desc: pt ? "Data final ISO 8601" : "End date ISO 8601" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(ParamRow, { name: "transaction_id", type: "string", required: false, desc: pt ? "Busca por ID interno da transação" : "Lookup by internal transaction ID" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(ParamRow, { name: "external_id", type: "string", required: false, desc: pt ? "Busca pelo seu ID externo" : "Lookup by your external ID" })
      ] })
    ] }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs(TerminalBlock, { filename: "listar-transacoes.sh", children: [
      `curl -X POST ${BASE}/account/transactions/list \\
  -H `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"Authorization: Bearer sk_live_•••"' }),
      ` \\
  -H `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"Content-Type: application/json"' }),
      ` \\
  -d '{
    `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"page"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(B, { c: "1" }),
      `,
    `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"page_size"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(B, { c: "10" }),
      `,
    `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"type"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"cashin"' }),
      `,
    `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"status"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"confirmed"' }),
      `,
    `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"from_date"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"2026-06-01"' }),
      `
  }'

`,
      /* @__PURE__ */ jsxRuntimeExports.jsx(G, { c: `# 200 OK` }),
      `
{
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"success"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(B, { c: "true" }),
      `,
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"data"' }),
      `: [
    {
      `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"id"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"txn_9Km3xPqR"' }),
      `,
      `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"type"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"cashin"' }),
      `,
      `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"amount"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(B, { c: "250.00" }),
      `,
      `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"fee"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(B, { c: "2.49" }),
      `,
      `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"status"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"confirmed"' }),
      `,
      `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"external_id"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"pedido_1042"' }),
      `,
      `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"created_at"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"2026-06-17T14:30:00.000Z"' }),
      `
    }
  ],
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"pagination"' }),
      `: {
    `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"page"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(B, { c: "1" }),
      `,
    `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"page_size"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(B, { c: "10" }),
      `,
    `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"total"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(B, { c: "47" }),
      `,
    `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"total_pages"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(B, { c: "5" }),
      `
  }
}`
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(Divider, {}),
    /* @__PURE__ */ jsxRuntimeExports.jsx(SectionTitle, { id: "webhooks", children: "Webhooks" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-foreground/70 leading-relaxed mb-4", children: pt ? "A LaranjaPay envia notificações HTTP para o webhook_url configurado no seu aplicativo quando eventos importantes ocorrem." : "LaranjaPay sends HTTP notifications to the webhook_url configured in your app when important events occur." }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mb-6 grid gap-3", children: [{
      event: "cashin.confirmed",
      desc: pt ? "PIX recebido e confirmado" : "PIX received and confirmed"
    }, {
      event: "cashin.expired",
      desc: pt ? "Cobrança expirou sem pagamento" : "Charge expired without payment"
    }, {
      event: "cashout.confirmed",
      desc: pt ? "Transferência PIX processada com sucesso" : "PIX transfer processed successfully"
    }, {
      event: "cashout.failed",
      desc: pt ? "Transferência falhou ou foi rejeitada" : "Transfer failed or was rejected"
    }].map((e) => /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-start gap-3 rounded-xl border border-border bg-card p-4", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("code", { className: "text-sm text-[#E25A12] font-mono shrink-0", children: e.event }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-sm text-foreground/70", children: e.desc })
    ] }, e.event)) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs(TerminalBlock, { filename: "webhook-payload.json", children: [
      `{
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"event"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"cashin.confirmed"' }),
      `,
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"transaction_id"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"txn_9Km3xPqR"' }),
      `,
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"external_id"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"pedido_1042"' }),
      `,
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"amount"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(B, { c: "250.00" }),
      `,
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"fee"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(B, { c: "2.49" }),
      `,
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"net"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(B, { c: "247.51" }),
      `,
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"currency"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"BRL"' }),
      `,
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"status"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"confirmed"' }),
      `,
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"confirmed_at"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"2026-06-17T14:35:12.000Z"' }),
      `
}`
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-4 text-sm text-foreground/60", children: pt ? "Seu servidor deve retornar HTTP 200 para confirmar o recebimento. Sem confirmação, a LaranjaPay tentará novamente até 5 vezes com backoff exponencial." : "Your server must return HTTP 200 to confirm receipt. Without confirmation, LaranjaPay will retry up to 5 times with exponential backoff." }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(Divider, {}),
    /* @__PURE__ */ jsxRuntimeExports.jsx(SectionTitle, { id: "errors", children: pt ? "Erros" : "Errors" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-foreground/70 leading-relaxed mb-4", children: pt ? "Erros retornam um objeto JSON com code e message. Use o campo code para tratamento programático." : "Errors return a JSON object with code and message. Use the code field for programmatic handling." }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs(TerminalBlock, { filename: "erro.json", children: [
      `{
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"success"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(B, { c: "false" }),
      `,
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"error"' }),
      `: {
    `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"code"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"INSUFFICIENT_FUNDS"' }),
      `,
    `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"message"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"Saldo insuficiente para realizar o saque."' }),
      `
  },
  `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"request_id"' }),
      `: `,
      /* @__PURE__ */ jsxRuntimeExports.jsx(O, { c: '"req_4xVpQnRm"' }),
      `
}`
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mt-4 overflow-x-auto rounded-xl border border-border", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("table", { className: "w-full text-left", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("thead", { children: /* @__PURE__ */ jsxRuntimeExports.jsxs("tr", { className: "border-b border-border bg-muted/40", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("th", { className: "px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide", children: "HTTP" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("th", { className: "px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide", children: "Code" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("th", { className: "px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide", children: pt ? "Descrição" : "Description" })
      ] }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("tbody", { children: [["401", "UNAUTHORIZED", pt ? "Token inválido ou expirado" : "Invalid or expired token"], ["403", "FORBIDDEN", pt ? "Escopo insuficiente ou IP não permitido" : "Insufficient scope or IP not allowed"], ["401", "MISSING_SIGNATURE", pt ? "Headers de assinatura ausentes" : "Signature headers missing"], ["401", "INVALID_SIGNATURE", pt ? "Assinatura HMAC inválida" : "Invalid HMAC signature"], ["401", "REPLAY_DETECTED", pt ? "Nonce já utilizado (replay attack)" : "Nonce already used (replay attack)"], ["401", "INVALID_TIMESTAMP", pt ? "Timestamp fora do intervalo de ±5 min" : "Timestamp outside ±5 min window"], ["400", "MISSING_REQUIRED_FIELD", pt ? "Campo obrigatório ausente ou inválido" : "Required field missing or invalid"], ["422", "INVALID_AMOUNT", pt ? "Valor inválido ou negativo" : "Invalid or negative amount"], ["422", "INSUFFICIENT_FUNDS", pt ? "Saldo insuficiente" : "Insufficient balance"], ["409", "DUPLICATE_EXTERNAL_ID", pt ? "external_id já utilizado" : "external_id already used"], ["422", "INVALID_PIX_KEY", pt ? "Chave PIX inválida ou não encontrada" : "Invalid or not found PIX key"], ["403", "NOT_VERIFIED", pt ? "Conta sem KYC aprovado" : "Account without approved KYC"], ["422", "PAYMENT_REJECTED", pt ? "Pagamento rejeitado pelo PSP" : "Payment rejected by PSP"], ["502", "PAYMENT_PROVIDER_ERROR", pt ? "Erro na instituição financeira" : "Financial institution error"]].map(([status, code, desc]) => /* @__PURE__ */ jsxRuntimeExports.jsxs("tr", { className: "border-b border-border/40 last:border-0", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("td", { className: "px-4 py-3", children: /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: `text-xs font-mono font-bold ${status === "200" ? "text-emerald-400" : status?.startsWith("4") ? "text-amber-400" : "text-red-400"}`, children: status }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("td", { className: "px-4 py-3", children: /* @__PURE__ */ jsxRuntimeExports.jsx("code", { className: "text-xs text-[#E25A12]", children: code }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("td", { className: "px-4 py-3 text-sm text-foreground/70", children: desc })
      ] }, code)) })
    ] }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(Divider, {}),
    /* @__PURE__ */ jsxRuntimeExports.jsx(SectionTitle, { id: "scopes", children: pt ? "Escopos" : "Scopes" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-foreground/70 leading-relaxed mb-4", children: pt ? "Cada aplicativo tem um conjunto de escopos que determinam quais operações ele pode executar. Configure os escopos ao criar o aplicativo no painel." : "Each app has a set of scopes that determine which operations it can perform. Configure scopes when creating the app in the dashboard." }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "overflow-x-auto rounded-xl border border-border", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("table", { className: "w-full text-left", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("thead", { children: /* @__PURE__ */ jsxRuntimeExports.jsxs("tr", { className: "border-b border-border bg-muted/40", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("th", { className: "px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide", children: pt ? "Escopo" : "Scope" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("th", { className: "px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide", children: pt ? "Permissão" : "Permission" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("th", { className: "px-4 py-2.5 text-xs font-semibold text-foreground/50 uppercase tracking-wide", children: pt ? "Endpoints" : "Endpoints" })
      ] }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("tbody", { children: [["balance.read", pt ? "Consultar saldo" : "Read balance", "GET /v2/balance"], ["profile.read", pt ? "Consultar perfil" : "Read profile", "GET /v2/profile"], ["pix.receive", pt ? "Criar cobranças PIX" : "Create PIX charges", "POST /v2/transactions/cashin"], ["pix.send", pt ? "Enviar PIX" : "Send PIX", "POST /v2/transactions/cashout"], ["transactions.read", pt ? "Listar transações" : "List transactions", "POST /v2/account/transactions/list"]].map(([scope, perm, endpoint]) => /* @__PURE__ */ jsxRuntimeExports.jsxs("tr", { className: "border-b border-border/40 last:border-0", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("td", { className: "px-4 py-3", children: /* @__PURE__ */ jsxRuntimeExports.jsx("code", { className: "text-xs text-[#E25A12] font-mono", children: scope }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("td", { className: "px-4 py-3 text-sm text-foreground/70", children: perm }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("td", { className: "px-4 py-3", children: /* @__PURE__ */ jsxRuntimeExports.jsx("code", { className: "text-xs text-foreground/50 font-mono", children: endpoint }) })
      ] }, scope)) })
    ] }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-8 rounded-xl border border-primary/20 bg-primary/5 p-6", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-base font-semibold text-foreground mb-2", children: pt ? "Pronto para começar?" : "Ready to get started?" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm text-foreground/70 mb-4", children: pt ? "Crie sua conta, gere suas credenciais de API e comece a integrar em minutos." : "Create your account, generate your API credentials, and start integrating in minutes." }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs(Link, { to: "/auth", className: "inline-flex items-center gap-2 rounded-full bg-gradient-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-soft transition-transform hover:scale-[1.02]", children: [
        pt ? "Criar conta grátis" : "Create free account",
        " ",
        /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowRight, { className: "h-4 w-4" })
      ] })
    ] })
  ] });
}
function DocsPage() {
  const [lang, setLang] = reactExports.useState("pt");
  const [activeSection, setActiveSection] = reactExports.useState("intro");
  const observerRef = reactExports.useRef(null);
  reactExports.useEffect(() => {
    const ids = SECTIONS.map((s) => s.id);
    const obs = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          setActiveSection(entry.target.id);
        }
      }
    }, {
      rootMargin: "-20% 0px -70% 0px",
      threshold: 0
    });
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) obs.observe(el);
    });
    observerRef.current = obs;
    return () => obs.disconnect();
  }, []);
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-h-screen bg-background", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx(Navbar, { lang, setLang }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mx-auto max-w-7xl px-5 pt-28 pb-0", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex gap-12", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(Sidebar, { lang, active: activeSection }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Content, { lang })
    ] }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(Footer, { lang })
  ] });
}
export {
  DocsPage as component
};
