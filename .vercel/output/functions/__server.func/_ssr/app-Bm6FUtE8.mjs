import { j as jsxRuntimeExports, r as reactExports } from "../_libs/react.mjs";
import { O as Outlet, e as useRouterState, d as useNavigate, L as Link } from "../_libs/tanstack__react-router.mjs";
import { u as useQueryClient, a as useQuery, b as useMutation } from "../_libs/tanstack__react-query.mjs";
import { c as cn } from "./utils-H80jjgLf.mjs";
import { c as createSsrRpc } from "./admin.functions-lx9n4r-1.mjs";
import { c as createServerFn } from "./server-BxFQHpYz.mjs";
import { a as authMiddleware } from "./auth-middleware-U326-Phe.mjs";
import { v as logoutFn } from "./router-Ca8NXZq8.mjs";
import { u as useTheme } from "./use-theme-BK9kquaA.mjs";
import { c as clearRememberMe, u as useIdleTimeout } from "./useIdleTimeout-DPnqwfzQ.mjs";
import { T as TransferProvider, u as useTransfer } from "./TransferModals-CnYKI8bP.mjs";
import { g as gerente } from "./mock-data-uL5CR85j.mjs";
import { l as laranjaPayLogo } from "./laranajapay-logo-DLGNw_6s.mjs";
import "../_libs/seroval.mjs";
import "../_libs/postgres.mjs";
import "../_libs/react-dom.mjs";
import "../_libs/sonner.mjs";
import "../_libs/qrcode.mjs";
import "../_libs/jspdf.mjs";
import { P as PanelLeftClose, g as PanelLeftOpen, H as House, h as ArrowDownLeft, i as ArrowUpRight, j as ArrowLeftRight, k as Link2, l as Package, R as Receipt, m as ChartColumn, n as Users, o as CodeXml, S as ShieldCheck, p as CircleQuestionMark, q as Headset, r as LogOut, a as Sun, M as Moon, s as Ellipsis, X, B as Bell, t as Clock, u as MessageCircle } from "../_libs/lucide-react.mjs";
import { o as objectType, s as stringType } from "../_libs/zod.mjs";
import "../_libs/tanstack__router-core.mjs";
import "../_libs/cookie-es.mjs";
import "../_libs/seroval-plugins.mjs";
import "../_libs/tanstack__history.mjs";
import "node:stream/web";
import "node:stream";
import "../_libs/isbot.mjs";
import "../_libs/tanstack__query-core.mjs";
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
import "./client-C0GS3r44.mjs";
import "./index-B56J1pmb.mjs";
import "./api-request-logs-D-xNcQIL.mjs";
import "../_libs/drizzle-orm.mjs";
import "os";
import "fs";
import "net";
import "tls";
import "crypto";
import "stream";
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
import "util";
import "async_hooks";
import "./cobranca.functions-BhXbMB_Z.mjs";
import "./envio.functions-D_wH4tDm.mjs";
import "../_libs/dijkstrajs.mjs";
import "../_libs/pngjs.mjs";
import "zlib";
import "buffer";
import "assert";
import "path";
import "../_libs/fflate.mjs";
import "../_libs/fast-png.mjs";
import "../_libs/iobuffer.mjs";
import "../_libs/pako.mjs";
import "../_libs/html2canvas.mjs";
import "../_libs/dompurify.mjs";
import "../_libs/canvg.mjs";
import "../_libs/core-js.mjs";
import "../_libs/babel__runtime.mjs";
import "../_libs/raf.mjs";
import "../_libs/performance-now.mjs";
import "../_libs/rgbcolor.mjs";
import "../_libs/svg-pathdata.mjs";
import "../_libs/stackblur-canvas.mjs";
const listarNotificacoesFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).handler(createSsrRpc("7fce675cb532fa8fda2a0eabc9437da8a5f23cbabcccdf4c2edb2710f3c30aa9"));
createServerFn({
  method: "GET"
}).middleware([authMiddleware]).handler(createSsrRpc("6dec6cc875d357fab5a96230d47968c5423aa07b44209002ba036b5d68092085"));
const marcarLidaFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  id: stringType()
})).handler(createSsrRpc("7c31f3609045f89653a4dd2312c30db7e15c09e94f0e8369ca5d6ceacf7a08b9"));
function ManagerDialog({ open, onClose }) {
  if (!open) return null;
  const waLink = `https://wa.me/${gerente.whatsapp}?text=${encodeURIComponent(
    "Olá! Preciso de ajuda com minha conta LaranjaPay."
  )}`;
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "fixed inset-0 z-[60] grid place-items-center p-4", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "absolute inset-0 bg-foreground/40 backdrop-blur-sm", onClick: onClose }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative w-full max-w-md overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-elevated animate-in fade-in zoom-in-95", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(
        "button",
        {
          onClick: onClose,
          "aria-label": "Fechar",
          className: "absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full bg-muted text-foreground/70 transition-colors hover:bg-muted/70 hover:text-foreground",
          children: /* @__PURE__ */ jsxRuntimeExports.jsx(X, { className: "h-5 w-5" })
        }
      ),
      /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "text-xl font-bold text-foreground", children: "Fale com seu gerente" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-1 text-sm text-muted-foreground", children: "Entre em contato com seu gerente de contas." }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-5 flex items-center gap-4 rounded-2xl border border-border bg-muted/40 p-4", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "relative grid h-14 w-14 shrink-0 place-items-center rounded-full bg-gradient-brand text-primary-foreground shadow-glow-mint", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(Headset, { className: "h-7 w-7" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-card bg-success" })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-w-0", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "truncate text-base font-bold text-foreground", children: gerente.nome }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm text-muted-foreground", children: gerente.cargo }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "mt-0.5 inline-flex items-center gap-1.5 text-xs text-muted-foreground", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx(Clock, { className: "h-3.5 w-3.5" }),
            " ",
            gerente.horario
          ] })
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-5 text-xs font-semibold uppercase tracking-wider text-muted-foreground", children: "Contato" }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs(
        "a",
        {
          href: waLink,
          target: "_blank",
          rel: "noreferrer",
          className: "mt-2 flex items-center justify-center gap-2.5 rounded-2xl bg-gradient-brand px-4 py-3.5 text-sm font-semibold text-primary-foreground shadow-soft transition-transform hover:-translate-y-0.5",
          children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx(MessageCircle, { className: "h-5 w-5" }),
            " Conversar no WhatsApp"
          ]
        }
      ),
      /* @__PURE__ */ jsxRuntimeExports.jsxs(
        "button",
        {
          onClick: onClose,
          className: "mx-auto mt-4 flex items-center gap-1.5 text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline",
          children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowLeftRight, { className: "h-4 w-4" }),
            " Trocar de gerente"
          ]
        }
      )
    ] })
  ] });
}
const laranjaPayLogoDark = "/assets/laranajapay-logo-dark-BP-mjCvh.png";
const laranjaPayIcon = "/assets/laranajapay-icon-REfLQys0.png";
const NAV = [
  { to: "/app", label: "Início", icon: House, exact: true },
  { to: "/app/receber", label: "Receber", icon: ArrowDownLeft, action: "receive" },
  { to: "/app/enviar", label: "Enviar", icon: ArrowUpRight, action: "send" },
  { to: "/app/transferir", label: "Transferir", icon: ArrowLeftRight },
  { to: "/app/links", label: "Link de pagamento", icon: Link2 },
  { to: "/app/produtos", label: "Produtos", icon: Package },
  { to: "/app/extrato", label: "Extrato", icon: Receipt },
  { to: "/app/relatorios", label: "Relatórios", icon: ChartColumn },
  { to: "/app/contatos", label: "Contatos", icon: Users },
  { to: "/app/api", label: "API", icon: CodeXml },
  { to: "/app/config/seguranca", label: "Segurança", icon: ShieldCheck },
  { to: "/app/ajuda", label: "Ajuda", icon: CircleQuestionMark }
];
const PAGE_TITLES = {
  "/app": "Início",
  "/app/receber": "Receber",
  "/app/enviar": "Enviar",
  "/app/transferir": "Transferir",
  "/app/links": "Link de pagamento",
  "/app/produtos": "Produtos",
  "/app/extrato": "Extrato",
  "/app/relatorios": "Relatórios",
  "/app/contatos": "Contatos",
  "/app/api": "API",
  "/app/config/seguranca": "Segurança",
  "/app/ajuda": "Ajuda"
};
function NotificationBell() {
  const [open, setOpen] = reactExports.useState(false);
  const queryClient = useQueryClient();
  const { data: items = [] } = useQuery({
    queryKey: ["notificacoes"],
    queryFn: () => listarNotificacoesFn()
  });
  const marcarLida = useMutation({
    mutationFn: (id) => marcarLidaFn({ data: { id } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notificacoes"] });
    }
  });
  const unread = items.filter((n) => !n.lida).length;
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs(
      "button",
      {
        onClick: () => setOpen((v) => !v),
        "aria-label": "Notificações",
        className: "relative grid h-11 w-11 place-items-center rounded-xl text-foreground/70 transition-colors hover:bg-muted hover:text-foreground",
        children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(Bell, { className: "h-5 w-5" }),
          unread > 0 && /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "absolute right-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground", children: unread > 9 ? "9+" : unread })
        ]
      }
    ),
    open && /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "fixed inset-0 z-40", onClick: () => setOpen(false) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "absolute right-0 z-50 mt-2 w-[320px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-border bg-popover shadow-elevated", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-between border-b border-border px-4 py-3", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm font-semibold text-foreground", children: "Notificações" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(
            "button",
            {
              onClick: () => {
                for (const n of items) {
                  if (!n.lida) marcarLida.mutate(n.id);
                }
              },
              className: "text-xs font-medium text-lp-orange hover:underline",
              children: "Marcar todas como lidas"
            }
          )
        ] }),
        items.length === 0 ? /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid place-items-center gap-2 px-4 py-10 text-center", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(Bell, { className: "h-8 w-8 text-muted-foreground" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm text-muted-foreground", children: "Nenhuma notificação ainda." })
        ] }) : /* @__PURE__ */ jsxRuntimeExports.jsx("ul", { className: "max-h-80 overflow-y-auto", children: items.map((n) => /* @__PURE__ */ jsxRuntimeExports.jsx("li", { children: /* @__PURE__ */ jsxRuntimeExports.jsxs(
          "button",
          {
            onClick: () => marcarLida.mutate(n.id),
            className: cn(
              "flex w-full flex-col gap-0.5 border-b border-border px-4 py-3 text-left transition-colors hover:bg-muted/60",
              !n.lida && "bg-lp-orange-light/10"
            ),
            children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: cn("text-sm", n.lida ? "font-medium text-foreground/80" : "font-semibold text-foreground"), children: n.titulo }),
              /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-xs text-muted-foreground", children: n.mensagem }),
              /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "mt-0.5 text-[11px] text-muted-foreground", children: n.tempo })
            ]
          }
        ) }, n.id)) })
      ] })
    ] })
  ] });
}
const NAV_ITEM_BASE = "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-sidebar-foreground/80 transition-colors hover:bg-muted";
const NAV_ITEM_ACTIVE = "!bg-gradient-brand !text-primary-foreground shadow-soft before:absolute before:left-0 before:top-1/2 before:h-6 before:w-1 before:-translate-y-1/2 before:rounded-r before:bg-primary-foreground/80";
function Shell({ children }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const title = PAGE_TITLES[pathname] ?? "LaranjaPay";
  const { dark, toggle } = useTheme();
  const { openSend, openReceive } = useTransfer();
  const [moreOpen, setMoreOpen] = reactExports.useState(false);
  const [collapsed, setCollapsed] = reactExports.useState(false);
  const [managerOpen, setManagerOpen] = reactExports.useState(false);
  const navigate = useNavigate();
  const runAction = (action) => action === "send" ? openSend() : openReceive();
  const handleLogout = reactExports.useCallback(async () => {
    clearRememberMe();
    await logoutFn();
    navigate({ to: "/" });
  }, [navigate]);
  const handleIdleLogout = reactExports.useCallback(async () => {
    clearRememberMe();
    await logoutFn();
    navigate({ to: "/auth" });
  }, [navigate]);
  useIdleTimeout(handleIdleLogout);
  const sidebarW = collapsed ? "lg:w-[4.75rem]" : "lg:w-60";
  const contentPad = collapsed ? "lg:pl-[4.75rem]" : "lg:pl-60";
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-h-dvh bg-background", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs(
      "aside",
      {
        className: cn(
          "fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-border bg-sidebar transition-[width] duration-300 lg:flex",
          sidebarW
        ),
        children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: cn("flex items-center px-3 py-5", collapsed ? "justify-center" : "justify-between pl-5"), children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx(Link, { to: "/app", className: "flex items-center gap-2", children: /* @__PURE__ */ jsxRuntimeExports.jsx(
              "img",
              {
                src: collapsed ? laranjaPayIcon : dark ? laranjaPayLogoDark : laranjaPayLogo,
                alt: "LaranjaPay",
                className: cn("w-auto", collapsed ? "h-9" : "h-10")
              }
            ) }),
            !collapsed && /* @__PURE__ */ jsxRuntimeExports.jsx(
              "button",
              {
                onClick: () => setCollapsed(true),
                "aria-label": "Recolher menu",
                className: "grid h-8 w-8 place-items-center rounded-lg text-foreground/60 hover:bg-muted hover:text-foreground",
                children: /* @__PURE__ */ jsxRuntimeExports.jsx(PanelLeftClose, { className: "h-5 w-5" })
              }
            )
          ] }),
          collapsed && /* @__PURE__ */ jsxRuntimeExports.jsx(
            "button",
            {
              onClick: () => setCollapsed(false),
              "aria-label": "Expandir menu",
              className: "mx-auto mb-2 grid h-9 w-9 place-items-center rounded-lg text-foreground/60 hover:bg-muted hover:text-foreground",
              children: /* @__PURE__ */ jsxRuntimeExports.jsx(PanelLeftOpen, { className: "h-5 w-5" })
            }
          ),
          /* @__PURE__ */ jsxRuntimeExports.jsx("nav", { className: "flex-1 space-y-1 px-3 py-2", children: NAV.map(
            ({ to, label, icon: Icon, exact, action }) => action ? /* @__PURE__ */ jsxRuntimeExports.jsxs(
              "button",
              {
                onClick: () => runAction(action),
                title: collapsed ? label : void 0,
                className: cn(NAV_ITEM_BASE, "w-full", collapsed && "justify-center px-0"),
                children: [
                  /* @__PURE__ */ jsxRuntimeExports.jsx(Icon, { className: "h-5 w-5 shrink-0" }),
                  !collapsed && label
                ]
              },
              to
            ) : /* @__PURE__ */ jsxRuntimeExports.jsxs(
              Link,
              {
                to,
                title: collapsed ? label : void 0,
                activeOptions: { exact: exact ?? false },
                className: cn(NAV_ITEM_BASE, collapsed && "justify-center px-0"),
                activeProps: { className: NAV_ITEM_ACTIVE },
                children: [
                  /* @__PURE__ */ jsxRuntimeExports.jsx(Icon, { className: "h-5 w-5 shrink-0" }),
                  !collapsed && label
                ]
              },
              to
            )
          ) }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-1 border-t border-border p-3", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsxs(
              "button",
              {
                onClick: () => setManagerOpen(true),
                title: collapsed ? "Falar com gerente" : void 0,
                className: cn(
                  "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-sidebar-foreground/80 transition-colors hover:bg-muted",
                  collapsed && "justify-center px-0"
                ),
                children: [
                  /* @__PURE__ */ jsxRuntimeExports.jsx(Headset, { className: "h-5 w-5 shrink-0 text-lp-orange" }),
                  " ",
                  !collapsed && "Falar com gerente"
                ]
              }
            ),
            /* @__PURE__ */ jsxRuntimeExports.jsxs(
              "button",
              {
                onClick: handleLogout,
                title: collapsed ? "Sair" : void 0,
                className: cn(
                  "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-sidebar-foreground/80 transition-colors hover:bg-muted",
                  collapsed && "justify-center px-0"
                ),
                children: [
                  /* @__PURE__ */ jsxRuntimeExports.jsx(LogOut, { className: "h-5 w-5 shrink-0" }),
                  " ",
                  !collapsed && "Sair"
                ]
              }
            )
          ] })
        ]
      }
    ),
    /* @__PURE__ */ jsxRuntimeExports.jsxs(
      "header",
      {
        className: cn(
          "sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-border bg-background/85 px-4 backdrop-blur-xl transition-[padding] duration-300",
          contentPad
        ),
        children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-2 lg:pl-4", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("img", { src: laranjaPayLogo, alt: "LaranjaPay", className: "h-7 w-auto lg:hidden" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("h1", { className: "text-lg font-semibold text-foreground", children: title })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-1", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx(
              "button",
              {
                onClick: toggle,
                "aria-label": "Alternar tema",
                className: "grid h-11 w-11 place-items-center rounded-xl text-foreground/70 transition-colors hover:bg-muted hover:text-foreground",
                children: dark ? /* @__PURE__ */ jsxRuntimeExports.jsx(Sun, { className: "h-5 w-5" }) : /* @__PURE__ */ jsxRuntimeExports.jsx(Moon, { className: "h-5 w-5" })
              }
            ),
            /* @__PURE__ */ jsxRuntimeExports.jsx(NotificationBell, {})
          ] })
        ]
      }
    ),
    /* @__PURE__ */ jsxRuntimeExports.jsx("main", { className: cn("px-4 pb-28 pt-6 transition-[padding] duration-300 lg:pb-12", contentPad), children: /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mx-auto max-w-6xl lg:px-4", children }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("nav", { className: "fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mx-auto grid max-w-md grid-cols-5", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs(
        Link,
        {
          to: "/app",
          activeOptions: { exact: true },
          className: "flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-muted-foreground",
          activeProps: { className: "!text-primary" },
          children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "grid h-9 w-9 place-items-center rounded-full", children: /* @__PURE__ */ jsxRuntimeExports.jsx(House, { className: "h-5 w-5" }) }),
            "Início"
          ]
        }
      ),
      /* @__PURE__ */ jsxRuntimeExports.jsxs(
        "button",
        {
          onClick: openReceive,
          className: "flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-muted-foreground",
          children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "grid h-9 w-9 place-items-center rounded-full", children: /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowDownLeft, { className: "h-5 w-5" }) }),
            "Receber"
          ]
        }
      ),
      /* @__PURE__ */ jsxRuntimeExports.jsxs(
        "button",
        {
          onClick: openSend,
          className: "flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-muted-foreground",
          children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "grid h-9 w-9 place-items-center rounded-full bg-gradient-brand text-primary-foreground shadow-glow-mint", children: /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowUpRight, { className: "h-5 w-5" }) }),
            "Enviar"
          ]
        }
      ),
      /* @__PURE__ */ jsxRuntimeExports.jsxs(
        Link,
        {
          to: "/app/extrato",
          className: "flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-muted-foreground",
          activeProps: { className: "!text-primary" },
          children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "grid h-9 w-9 place-items-center rounded-full", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Receipt, { className: "h-5 w-5" }) }),
            "Extrato"
          ]
        }
      ),
      /* @__PURE__ */ jsxRuntimeExports.jsxs(
        "button",
        {
          onClick: () => setMoreOpen(true),
          className: "flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-muted-foreground",
          children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "grid h-9 w-9 place-items-center rounded-full", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Ellipsis, { className: "h-5 w-5" }) }),
            "Mais"
          ]
        }
      )
    ] }) }),
    moreOpen && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "fixed inset-0 z-50 lg:hidden", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "absolute inset-0 bg-foreground/40", onClick: () => setMoreOpen(false) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "absolute inset-x-0 bottom-0 rounded-t-3xl border-t border-border bg-card p-4 pb-8 shadow-elevated animate-in slide-in-from-bottom", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mb-3 flex items-center justify-between", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm font-semibold text-foreground", children: "Mais opções" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => setMoreOpen(false), "aria-label": "Fechar", className: "grid h-9 w-9 place-items-center rounded-lg hover:bg-muted", children: /* @__PURE__ */ jsxRuntimeExports.jsx(X, { className: "h-5 w-5" }) })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid gap-1", children: [
          NAV.filter((n) => ["/app/links", "/app/produtos", "/app/relatorios", "/app/contatos", "/app/api", "/app/config/seguranca", "/app/ajuda"].includes(n.to)).map(
            ({ to, label, icon: Icon }) => /* @__PURE__ */ jsxRuntimeExports.jsxs(
              Link,
              {
                to,
                onClick: () => setMoreOpen(false),
                className: "flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-foreground hover:bg-muted",
                children: [
                  /* @__PURE__ */ jsxRuntimeExports.jsx(Icon, { className: "h-5 w-5 text-lp-orange" }),
                  " ",
                  label
                ]
              },
              to
            )
          ),
          /* @__PURE__ */ jsxRuntimeExports.jsxs(
            "button",
            {
              onClick: () => {
                setMoreOpen(false);
                setManagerOpen(true);
              },
              className: "flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-foreground hover:bg-muted",
              children: [
                /* @__PURE__ */ jsxRuntimeExports.jsx(Headset, { className: "h-5 w-5 text-lp-orange" }),
                " Falar com gerente"
              ]
            }
          ),
          /* @__PURE__ */ jsxRuntimeExports.jsxs(
            "button",
            {
              onClick: () => {
                setMoreOpen(false);
                handleLogout();
              },
              className: "flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-destructive hover:bg-muted",
              children: [
                /* @__PURE__ */ jsxRuntimeExports.jsx(LogOut, { className: "h-5 w-5" }),
                " Sair"
              ]
            }
          )
        ] })
      ] })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(ManagerDialog, { open: managerOpen, onClose: () => setManagerOpen(false) })
  ] });
}
function AppShell({ children }) {
  return /* @__PURE__ */ jsxRuntimeExports.jsx(TransferProvider, { children: /* @__PURE__ */ jsxRuntimeExports.jsx(Shell, { children }) });
}
const SplitComponent = () => /* @__PURE__ */ jsxRuntimeExports.jsx(AppShell, { children: /* @__PURE__ */ jsxRuntimeExports.jsx(Outlet, {}) });
export {
  SplitComponent as component
};
