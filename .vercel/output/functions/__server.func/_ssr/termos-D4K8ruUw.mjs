import { j as jsxRuntimeExports } from "../_libs/react.mjs";
import { L as Link } from "../_libs/tanstack__react-router.mjs";
import { T as TERMS_SECTIONS, a as TERMS_LAST_UPDATED, b as TERMS_INTRO, c as TERMS_FINAL_DECLARATION } from "./terms-data-C6SAx-Fs.mjs";
import { l as laranjaPayLogo } from "./laranajapay-logo-DLGNw_6s.mjs";
import { A as ArrowLeft, F as FileText } from "../_libs/lucide-react.mjs";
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
function TermsContent({ showIntro = true, className }) {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className, children: [
    showIntro && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mb-8 space-y-3", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-xs font-medium uppercase tracking-wider text-lp-orange-light", children: [
        "Última atualização: ",
        TERMS_LAST_UPDATED
      ] }),
      TERMS_INTRO.map((p, i) => /* @__PURE__ */ jsxRuntimeExports.jsx(
        "p",
        {
          className: i === 2 ? "rounded-xl border border-lp-orange-light/30 bg-lp-orange-light/5 p-4 text-sm font-medium text-foreground" : "text-sm leading-relaxed text-foreground/70",
          children: p
        },
        i
      ))
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "space-y-8", children: TERMS_SECTIONS.map((section) => /* @__PURE__ */ jsxRuntimeExports.jsxs("section", { id: section.id, className: "scroll-mt-24", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("h2", { className: "mb-3 flex items-start gap-2 text-base font-bold text-foreground sm:text-lg", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-brand text-sm font-bold text-primary-foreground", children: section.number }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "pt-0.5", children: section.title })
      ] }),
      section.intro && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mb-4 ml-9 text-sm italic leading-relaxed text-foreground/60", children: section.intro }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "ml-9 space-y-4", children: section.clauses.map((clause) => /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
        clause.heading && /* @__PURE__ */ jsxRuntimeExports.jsx("h3", { className: "mb-1 text-sm font-semibold text-foreground", children: clause.heading }),
        clause.text && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm leading-relaxed text-foreground/70", children: clause.text }),
        clause.list && /* @__PURE__ */ jsxRuntimeExports.jsx("ul", { className: "mt-2 space-y-2", children: clause.list.map((item, i) => /* @__PURE__ */ jsxRuntimeExports.jsxs("li", { className: "flex gap-2 text-sm leading-relaxed text-foreground/70", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-lp-orange-light" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: item })
        ] }, i)) })
      ] }, clause.id)) })
    ] }, section.id)) }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mt-8 rounded-xl border border-border bg-muted/40 p-4", children: /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm font-medium leading-relaxed text-foreground/80", children: TERMS_FINAL_DECLARATION }) })
  ] });
}
function TermsPage() {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("main", { className: "relative min-h-screen overflow-hidden bg-background", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "pointer-events-none absolute inset-0", style: {
      background: "var(--gradient-hero)"
    } }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "pointer-events-none absolute -left-32 top-0 h-96 w-96 rounded-full bg-lp-orange-light/10 blur-3xl" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "pointer-events-none absolute -right-32 top-1/3 h-96 w-96 rounded-full bg-lp-orange/10 blur-3xl" }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative z-10 mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mb-8 flex items-center justify-between", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs(Link, { to: "/", className: "inline-flex items-center gap-2 text-sm font-medium text-foreground/60 transition-colors hover:text-foreground", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowLeft, { className: "h-4 w-4" }),
          "Voltar"
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(Link, { to: "/", children: /* @__PURE__ */ jsxRuntimeExports.jsx("img", { src: laranjaPayLogo, alt: "LaranjaPay", className: "h-8 w-auto" }) })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("header", { className: "mb-10", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mb-4 inline-flex items-center gap-2 rounded-full border border-lp-orange-light/30 bg-lp-orange-light/5 px-3 py-1 text-xs font-medium text-lp-orange-light", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(FileText, { className: "h-3.5 w-3.5" }),
          "Documento legal"
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("h1", { className: "text-3xl font-bold tracking-tight text-foreground sm:text-4xl", children: "Termos e Condições Gerais de Uso" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-2 text-sm text-foreground/60", children: "LaranjaPay — Instituição e Intermediadora de Pagamentos S.A." })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("nav", { className: "mb-10 rounded-2xl border border-border bg-card/60 p-5 backdrop-blur-xl", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mb-3 text-sm font-semibold text-foreground", children: "Índice de tópicos" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("ol", { className: "grid gap-2 sm:grid-cols-2", children: TERMS_SECTIONS.map((section) => /* @__PURE__ */ jsxRuntimeExports.jsx("li", { children: /* @__PURE__ */ jsxRuntimeExports.jsxs("a", { href: `#${section.id}`, className: "group flex items-start gap-2 rounded-lg px-2 py-1.5 text-sm text-foreground/70 transition-colors hover:bg-muted/50 hover:text-foreground", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "font-semibold text-lp-orange-light", children: [
            section.number,
            "."
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: section.title })
        ] }) }, section.id)) })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("article", { className: "rounded-2xl border border-border bg-card/60 p-5 backdrop-blur-xl sm:p-8", children: /* @__PURE__ */ jsxRuntimeExports.jsx(TermsContent, {}) })
    ] })
  ] });
}
export {
  TermsPage as component
};
