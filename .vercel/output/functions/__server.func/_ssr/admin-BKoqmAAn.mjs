import { j as jsxRuntimeExports } from "../_libs/react.mjs";
import { O as Outlet, L as Link } from "../_libs/tanstack__react-router.mjs";
import { z as LayoutDashboard, n as Users, G as Percent, B as Bell, S as ShieldCheck } from "../_libs/lucide-react.mjs";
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
const NAV = [
  { to: "/admin", label: "Visão geral", icon: LayoutDashboard, enabled: true },
  { to: "/admin/usuarios", label: "Usuários", icon: Users, enabled: true },
  { to: "/admin/taxas", label: "Taxas", icon: Percent, enabled: true },
  { to: "#", label: "Notificações", icon: Bell, enabled: false },
  { to: "#", label: "Auditoria", icon: ShieldCheck, enabled: false }
];
function AdminShell({ children }) {
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "min-h-dvh bg-muted/20", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mx-auto flex max-w-[1500px] gap-6 p-4 lg:p-8", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("aside", { className: "hidden w-56 shrink-0 lg:block", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "mb-4 px-2 text-lg font-bold text-foreground", children: [
        "LaranjaPay ",
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-muted-foreground", children: "Admin" })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("nav", { className: "space-y-1", children: NAV.map((n) => n.enabled ? /* @__PURE__ */ jsxRuntimeExports.jsxs(Link, { to: n.to, className: "flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-foreground hover:bg-muted", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(n.icon, { className: "h-4 w-4" }),
        " ",
        n.label
      ] }, n.label) : /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "flex cursor-not-allowed items-center gap-2 rounded-xl px-3 py-2 text-sm text-muted-foreground/60", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(n.icon, { className: "h-4 w-4" }),
        " ",
        n.label,
        " ",
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "ml-auto text-[10px]", children: "em breve" })
      ] }, n.label)) })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("main", { className: "min-w-0 flex-1", children })
  ] }) });
}
const SplitComponent = () => /* @__PURE__ */ jsxRuntimeExports.jsx(AdminShell, { children: /* @__PURE__ */ jsxRuntimeExports.jsx(Outlet, {}) });
export {
  SplitComponent as component
};
