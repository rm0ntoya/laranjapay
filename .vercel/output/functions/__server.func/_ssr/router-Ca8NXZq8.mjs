import { b as QueryClient } from "../_libs/tanstack__query-core.mjs";
import { Q as QueryClientProvider } from "../_libs/tanstack__react-query.mjs";
import { c as createRouter, a as createRootRouteWithContext, u as useRouter, L as Link, O as Outlet, H as HeadContent, S as Scripts, b as createFileRoute, l as lazyRouteComponent } from "../_libs/tanstack__react-router.mjs";
import { y as redirect, z as notFound } from "../_libs/tanstack__router-core.mjs";
import { r as reactExports, j as jsxRuntimeExports } from "../_libs/react.mjs";
import { c as createSsrRpc, g as getAdminFn } from "./admin.functions-lx9n4r-1.mjs";
import { c as createServerFn } from "./server-BxFQHpYz.mjs";
import { a as authMiddleware } from "./auth-middleware-U326-Phe.mjs";
import { db } from "./client-C0GS3r44.mjs";
import { v as verifyWebhookSignature } from "./client-Be6LcfOk.mjs";
import { processKycWebhook } from "./kyc-CxI3RJVe.mjs";
import { v as verifyWebhookSignature$1 } from "./sign-2SvllH9P.mjs";
import { p as processCobrancaWebhook } from "./cobranca-ZkmU1nbz.mjs";
import { NotFoundError } from "./errors-DCp6SoFk.mjs";
import { d as decryptSigningKey, v as verifyHmacSignature, h as hashToken } from "./api-signature-CCRLFUaO.mjs";
import { u as users, a as apiApps, d as apiTokens } from "./api-request-logs-D-xNcQIL.mjs";
import { randomUUID } from "node:crypto";
import { c as contas } from "./contas-DDIxwOxx.mjs";
import { e as eq, a as and, b as gt } from "../_libs/drizzle-orm.mjs";
import { o as objectType, e as enumType, s as stringType, a as arrayType, l as literalType } from "../_libs/zod.mjs";
import "../_libs/react-dom.mjs";
import "util";
import "async_hooks";
import "crypto";
import "stream";
import "node:stream";
import "../_libs/isbot.mjs";
import "../_libs/cookie-es.mjs";
import "../_libs/seroval.mjs";
import "../_libs/seroval-plugins.mjs";
import "../_libs/tanstack__history.mjs";
import "node:stream/web";
import "node:async_hooks";
import "../_libs/h3-v2.mjs";
import "../_libs/rou3.mjs";
import "../_libs/srvx.mjs";
import "./session-C59decqQ.mjs";
import "../_libs/iron-session.mjs";
import "../_libs/cookie.mjs";
import "../_libs/iron-webcrypto.mjs";
import "../_libs/uncrypto.mjs";
import "../_libs/postgres.mjs";
import "os";
import "fs";
import "net";
import "tls";
import "perf_hooks";
import "./index-B56J1pmb.mjs";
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
import "./notificacoes-B47GDz5h.mjs";
import "./fee-engine-nDIOvC5J.mjs";
import "./ledger-CIKOnz2e.mjs";
const appCss = "/assets/styles-6N9HLjG5.css";
function reportLovableError(error, context = {}) {
  if (typeof window === "undefined") return;
  window.__lovableEvents?.captureException?.(
    error,
    {
      source: "react_error_boundary",
      route: window.location.pathname,
      ...context
    },
    {
      mechanism: "react_error_boundary",
      handled: false,
      severity: "error"
    }
  );
}
function NotFoundComponent() {
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex min-h-screen items-center justify-center bg-background px-4", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "max-w-md text-center", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("h1", { className: "text-7xl font-bold text-foreground", children: "404" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "mt-4 text-xl font-semibold text-foreground", children: "Page not found" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-2 text-sm text-muted-foreground", children: "The page you're looking for doesn't exist or has been moved." }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mt-6", children: /* @__PURE__ */ jsxRuntimeExports.jsx(
      Link,
      {
        to: "/",
        className: "inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90",
        children: "Go home"
      }
    ) })
  ] }) });
}
function ErrorComponent({ error, reset }) {
  console.error(error);
  const router2 = useRouter();
  reactExports.useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex min-h-screen items-center justify-center bg-background px-4", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "max-w-md text-center", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("h1", { className: "text-xl font-semibold tracking-tight text-foreground", children: "This page didn't load" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-2 text-sm text-muted-foreground", children: "Something went wrong on our end. You can try refreshing or head back home." }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-6 flex flex-wrap justify-center gap-2", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(
        "button",
        {
          onClick: () => {
            router2.invalidate();
            reset();
          },
          className: "inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90",
          children: "Try again"
        }
      ),
      /* @__PURE__ */ jsxRuntimeExports.jsx(
        "a",
        {
          href: "/",
          className: "inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent",
          children: "Go home"
        }
      )
    ] })
  ] }) });
}
const Route$I = createRootRouteWithContext()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "LaranjaPay - Seu Gateway Simplificado" },
      { name: "description", content: "Página Profissional Essencial is a professional landing page showcasing a financial application's features." },
      { name: "author", content: "Lovable" },
      { property: "og:title", content: "LaranjaPay - Seu Gateway Simplificado" },
      { property: "og:description", content: "Página Profissional Essencial is a professional landing page showcasing a financial application's features." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:site", content: "@Lovable" },
      { name: "twitter:title", content: "LaranjaPay - Seu Gateway Simplificado" },
      { name: "twitter:description", content: "Página Profissional Essencial is a professional landing page showcasing a financial application's features." },
      { property: "og:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/kb1211HIsVWcb9SyF8EKkvf9YDX2/social-images/social-1781488237647-ChatGPT_Image_14_06_2026,_13_35_24.webp" },
      { name: "twitter:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/kb1211HIsVWcb9SyF8EKkvf9YDX2/social-images/social-1781488237647-ChatGPT_Image_14_06_2026,_13_35_24.webp" }
    ],
    links: [
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Sora:wght@500;600;700;800&display=swap"
      },
      {
        rel: "stylesheet",
        href: appCss
      }
    ]
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent
});
function RootShell({ children }) {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("html", { lang: "pt-BR", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("head", { children: /* @__PURE__ */ jsxRuntimeExports.jsx(HeadContent, {}) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("body", { children: [
      children,
      /* @__PURE__ */ jsxRuntimeExports.jsx(Scripts, {})
    ] })
  ] });
}
function RootComponent() {
  const { queryClient } = Route$I.useRouteContext();
  return /* @__PURE__ */ jsxRuntimeExports.jsx(QueryClientProvider, { client: queryClient, children: /* @__PURE__ */ jsxRuntimeExports.jsx(Outlet, {}) });
}
const $$splitComponentImporter$v = () => import("./termos-D4K8ruUw.mjs");
const Route$H = createFileRoute("/termos")({
  head: () => ({
    meta: [{
      title: "Termos e Condições Gerais de Uso — LaranjaPay"
    }, {
      name: "description",
      content: "Leia na íntegra os Termos e Condições Gerais de Uso da LaranjaPay, organizados por tópicos: serviços, KYC, PLD/FT, antifraude, segurança, tarifas e mais."
    }, {
      property: "og:title",
      content: "Termos e Condições Gerais de Uso — LaranjaPay"
    }, {
      property: "og:description",
      content: "Termos e Condições Gerais de Uso da LaranjaPay, organizados por tópicos."
    }]
  }),
  component: lazyRouteComponent($$splitComponentImporter$v, "component")
});
const BASE_URL = "https://laranja.site";
const Route$G = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        const entries = [{ path: "/", changefreq: "weekly", priority: "1.0" }];
        const urls = entries.map(
          (e) => [
            `  <url>`,
            `    <loc>${BASE_URL}${e.path}</loc>`,
            e.lastmod ? `    <lastmod>${e.lastmod}</lastmod>` : null,
            e.changefreq ? `    <changefreq>${e.changefreq}</changefreq>` : null,
            e.priority ? `    <priority>${e.priority}</priority>` : null,
            `  </url>`
          ].filter(Boolean).join("\n")
        );
        const xml = [
          `<?xml version="1.0" encoding="UTF-8"?>`,
          `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
          ...urls,
          `</urlset>`
        ].join("\n");
        return new Response(xml, {
          headers: {
            "Content-Type": "application/xml",
            "Cache-Control": "public, max-age=3600"
          }
        });
      }
    }
  }
});
const $$splitComponentImporter$u = () => import("./privacidade-DNoKaGJp.mjs");
const Route$F = createFileRoute("/privacidade")({
  head: () => ({
    meta: [{
      title: "Política de Privacidade — LaranjaPay"
    }, {
      name: "description",
      content: "Política de Privacidade da LaranjaPay em conformidade com a LGPD: quais dados coletamos, finalidades, bases legais, compartilhamento, segurança e direitos do titular."
    }, {
      property: "og:title",
      content: "Política de Privacidade — LaranjaPay"
    }, {
      property: "og:description",
      content: "Como a LaranjaPay coleta, usa, compartilha e protege seus dados pessoais, em conformidade com a LGPD."
    }]
  }),
  component: lazyRouteComponent($$splitComponentImporter$u, "component")
});
const $$splitComponentImporter$t = () => import("./docs-QC-S4lfR.mjs");
const Route$E = createFileRoute("/docs")({
  head: () => ({
    meta: [{
      title: "LaranjaPay — API Reference"
    }, {
      name: "description",
      content: "Complete API reference for LaranjaPay — authentication, PIX cashin/cashout, balance, profile, and transactions."
    }]
  }),
  component: lazyRouteComponent($$splitComponentImporter$t, "component")
});
const signupFn = createServerFn({
  method: "POST"
}).inputValidator(objectType({
  email: stringType().email(),
  cpf: stringType(),
  password: stringType().min(8),
  username: stringType(),
  aceiteTermos: literalType(true)
})).handler(createSsrRpc("a88f677a792ca3f79cf45d7541c149ee716e83dfe8b081b6fa6598f06220adbb"));
const loginFn = createServerFn({
  method: "POST"
}).inputValidator(objectType({
  identifier: stringType().min(1),
  password: stringType()
})).handler(createSsrRpc("1410941f1858cb37e40d4e06d89f57bbd74c19e08216943094c08119d7d94236"));
const logoutFn = createServerFn({
  method: "POST"
}).handler(createSsrRpc("2e0d99256c909847a98d4f611d1fd1e487b6962fad37b282307519b357797cfc"));
const getUserIdFn = createServerFn({
  method: "GET"
}).handler(createSsrRpc("5d0a40c6dadaaaff62281e487ddae13212eec7c730cb8caa15d45237cbea5be2"));
const $$splitComponentImporter$s = () => import("./auth-Be8q5Ia6.mjs");
const Route$D = createFileRoute("/auth")({
  beforeLoad: async () => {
    const {
      userId,
      kycStatus
    } = await getUserIdFn();
    if (userId) {
      throw redirect({
        to: kycStatus === "approved" ? "/app" : "/onboarding"
      });
    }
  },
  head: () => ({
    meta: [{
      title: "Entrar ou criar conta — LaranjaPay"
    }, {
      name: "description",
      content: "Acesse sua conta LaranjaPay ou crie uma nova em segundos. Transferências rápidas e seguras pelo mundo."
    }, {
      property: "og:title",
      content: "Entrar ou criar conta — LaranjaPay"
    }, {
      property: "og:description",
      content: "Acesse sua conta LaranjaPay ou crie uma nova em segundos."
    }]
  }),
  component: lazyRouteComponent($$splitComponentImporter$s, "component")
});
const $$splitComponentImporter$r = () => import("./app-Bm6FUtE8.mjs");
const Route$C = createFileRoute("/app")({
  beforeLoad: async () => {
    const {
      userId,
      kycStatus
    } = await getUserIdFn();
    if (!userId) throw redirect({
      to: "/auth"
    });
    if (kycStatus !== "approved") throw redirect({
      to: "/onboarding"
    });
  },
  component: lazyRouteComponent($$splitComponentImporter$r, "component")
});
const $$splitComponentImporter$q = () => import("./admin-BKoqmAAn.mjs");
const Route$B = createFileRoute("/admin")({
  beforeLoad: async () => {
    const {
      userId,
      role
    } = await getAdminFn();
    if (!userId) throw redirect({
      to: "/auth"
    });
    if (role !== "admin") throw notFound();
  },
  component: lazyRouteComponent($$splitComponentImporter$q, "component")
});
const $$splitComponentImporter$p = () => import("./index-zlEJc2mi.mjs");
const Route$A = createFileRoute("/")({
  head: () => ({
    meta: [{
      title: "LaranjaPay — Gateway de pagamentos PIX com taxa única"
    }, {
      name: "description",
      content: "Receba e envie PIX com liquidação instantânea, QR Code, saques protegidos e API de revenda. Crie sua conta grátis na LaranjaPay."
    }, {
      property: "og:title",
      content: "LaranjaPay — Gateway de pagamentos PIX"
    }, {
      property: "og:description",
      content: "Carteira custodial, cobrança com QR Code, saques com chave de segurança e API de revenda. Tudo em um painel claro."
    }, {
      property: "og:type",
      content: "website"
    }]
  }),
  component: lazyRouteComponent($$splitComponentImporter$p, "component")
});
const $$splitComponentImporter$o = () => import("./onboarding.index-Dzo3OmLk.mjs");
const Route$z = createFileRoute("/onboarding/")({
  head: () => ({
    meta: [{
      title: "Verifique sua identidade — LaranjaPay"
    }]
  }),
  component: lazyRouteComponent($$splitComponentImporter$o, "component")
});
const getDashboardFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).handler(createSsrRpc("7a35744a0c6bd041c4f8a2c7034d933d6bfc7e2e6098220165bad7de064d592a"));
const $$splitComponentImporter$n = () => import("./app.index-DLKlEmvH.mjs");
const Route$y = createFileRoute("/app/")({
  head: () => ({
    meta: [{
      title: "Início — LaranjaPay"
    }]
  }),
  loader: () => getDashboardFn(),
  component: lazyRouteComponent($$splitComponentImporter$n, "component")
});
const $$splitComponentImporter$m = () => import("./admin.index-lwU3nh9X.mjs");
const Route$x = createFileRoute("/admin/")({
  head: () => ({
    meta: [{
      title: "Admin — Visão geral"
    }]
  }),
  component: lazyRouteComponent($$splitComponentImporter$m, "component")
});
const $$splitComponentImporter$l = () => import("./pay._slug-Dx5h3XYQ.mjs");
const Route$w = createFileRoute("/pay/$slug")({
  head: () => ({
    meta: [{
      title: "Pagamento — LaranjaPay"
    }]
  }),
  component: lazyRouteComponent($$splitComponentImporter$l, "component")
});
const $$splitComponentImporter$k = () => import("./onboarding.retorno-DmJjXrCi.mjs");
const Route$v = createFileRoute("/onboarding/retorno")({
  head: () => ({
    meta: [{
      title: "Status da verificação — LaranjaPay"
    }]
  }),
  component: lazyRouteComponent($$splitComponentImporter$k, "component")
});
const $$splitComponentImporter$j = () => import("./app.transferir-uVGRBLyN.mjs");
const Route$u = createFileRoute("/app/transferir")({
  head: () => ({
    meta: [{
      title: "Transferir — LaranjaPay"
    }]
  }),
  component: lazyRouteComponent($$splitComponentImporter$j, "component")
});
const relatoriosInputSchema = objectType({
  agrupamento: enumType(["dia", "semana", "mes"]).optional()
}).optional();
const getRelatoriosFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).inputValidator(relatoriosInputSchema).handler(createSsrRpc("edf211d8fda8882fe051901b8fd39b81c3649d572984bcce31ada7b754cd336c"));
const $$splitComponentImporter$i = () => import("./app.relatorios-DvXfPxdi.mjs");
const Route$t = createFileRoute("/app/relatorios")({
  head: () => ({
    meta: [{
      title: "Relatórios — LaranjaPay"
    }]
  }),
  loader: () => getRelatoriosFn(),
  component: lazyRouteComponent($$splitComponentImporter$i, "component")
});
const $$splitComponentImporter$h = () => import("./app.receber-BGs2RtBf.mjs");
const Route$s = createFileRoute("/app/receber")({
  head: () => ({
    meta: [{
      title: "Receber via PIX — LaranjaPay"
    }]
  }),
  component: lazyRouteComponent($$splitComponentImporter$h, "component")
});
const $$splitComponentImporter$g = () => import("./app.produtos-D5bsokEQ.mjs");
const Route$r = createFileRoute("/app/produtos")({
  head: () => ({
    meta: [{
      title: "Produtos — LaranjaPay"
    }]
  }),
  component: lazyRouteComponent($$splitComponentImporter$g, "component")
});
const $$splitComponentImporter$f = () => import("./app.links-BFsOu0JM.mjs");
const Route$q = createFileRoute("/app/links")({
  component: lazyRouteComponent($$splitComponentImporter$f, "component")
});
const listarTransacoesFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).inputValidator(objectType({
  busca: stringType().optional()
}).optional()).handler(createSsrRpc("ae1c136eb8bad21b4d85248009dad4dd22376eb7eb56f96ce368ad4bc1a2d0de"));
const obterTransacaoFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).inputValidator(objectType({
  id: stringType()
})).handler(createSsrRpc("e4029aca60514a5b50f1bdb7d9d1df3171ade4282a4ffc73038d28a8b485722d"));
const $$splitComponentImporter$e = () => import("./app.extrato-C8kLL9FA.mjs");
const Route$p = createFileRoute("/app/extrato")({
  head: () => ({
    meta: [{
      title: "Extrato — LaranjaPay"
    }]
  }),
  loader: () => listarTransacoesFn(),
  component: lazyRouteComponent($$splitComponentImporter$e, "component")
});
const $$splitComponentImporter$d = () => import("./app.enviar-gZLrsg8-.mjs");
const Route$o = createFileRoute("/app/enviar")({
  head: () => ({
    meta: [{
      title: "Enviar via PIX — LaranjaPay"
    }]
  }),
  component: lazyRouteComponent($$splitComponentImporter$d, "component")
});
const listarContatosFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).handler(createSsrRpc("73258043da6510bc3e8e6203ae144cbff13fa6343b0efa5fcd82f548442e2cd6"));
const criarContatoFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  nome: stringType().min(1),
  chave: stringType().min(1),
  tipoChave: stringType()
})).handler(createSsrRpc("b981a1ea4b6abc1faef3940dda20c276b21811ade29f4fdbb6ff8e3ad710a4b1"));
const removerContatoFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  id: stringType()
})).handler(createSsrRpc("37c115a3f02aeb46639593779241337e34b8ece920fc984a474bc84dcc8ab8c0"));
const $$splitComponentImporter$c = () => import("./app.contatos-BsmxW7gd.mjs");
const Route$n = createFileRoute("/app/contatos")({
  head: () => ({
    meta: [{
      title: "Contatos — LaranjaPay"
    }]
  }),
  component: lazyRouteComponent($$splitComponentImporter$c, "component"),
  loader: () => listarContatosFn()
});
const scopeEnum = enumType(["pix.receive", "pix.send", "balance.read", "transactions.read", "profile.read"]);
const useCaseEnum = enumType(["checkout", "ecommerce", "fintech", "igaming", "infoproduto", "marketplace", "saas", "outro"]).optional();
const createAppFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  name: stringType().min(1).max(80),
  description: stringType().max(200).optional(),
  useCase: useCaseEnum,
  scopes: arrayType(scopeEnum),
  webhookUrl: stringType().url().optional(),
  ipWhitelist: arrayType(stringType()).optional()
})).handler(createSsrRpc("f728a64c551c5193072219a2b2759a248596c49b2e41088832e2c2ecb348df77"));
const listAppsFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).handler(createSsrRpc("7e8b277db915454446f5094d8545428098f06a0a914af6a36cc101bc8226f616"));
const updateAppFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  appId: stringType().uuid(),
  name: stringType().min(1).max(80).optional(),
  description: stringType().max(200).nullable().optional(),
  useCase: enumType(["checkout", "ecommerce", "fintech", "igaming", "infoproduto", "marketplace", "saas", "outro"]).nullable().optional(),
  webhookUrl: stringType().url().nullable().optional(),
  ipWhitelist: arrayType(stringType()).optional(),
  scopes: arrayType(scopeEnum).optional()
})).handler(createSsrRpc("7c5e102019b76ed4f993cd4db6bce620b622318190c1fb2d5771fef726c54992"));
const toggleAppFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  appId: stringType().uuid()
})).handler(createSsrRpc("5cf20e92c104eb225f48ab3f4ff6e4857dee579dc89771123530d9f20480146a"));
const rollCredentialsFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  appId: stringType().uuid()
})).handler(createSsrRpc("d8613edef46f8b0233421379fc0aeb7e11f9b65b70327f7323c1571929ced3d0"));
const $$splitComponentImporter$b = () => import("./app.api-DpQWy49q.mjs");
const Route$m = createFileRoute("/app/api")({
  loader: () => listAppsFn(),
  component: lazyRouteComponent($$splitComponentImporter$b, "component")
});
const $$splitComponentImporter$a = () => import("./app.ajuda-G8n4IVRW.mjs");
const Route$l = createFileRoute("/app/ajuda")({
  head: () => ({
    meta: [{
      title: "Ajuda — LaranjaPay"
    }]
  }),
  component: lazyRouteComponent($$splitComponentImporter$a, "component")
});
const $$splitComponentImporter$9 = () => import("./admin.usuarios-BFsOu0JM.mjs");
const Route$k = createFileRoute("/admin/usuarios")({
  component: lazyRouteComponent($$splitComponentImporter$9, "component")
});
const $$splitComponentImporter$8 = () => import("./admin.taxas-BieGJzKv.mjs");
const Route$j = createFileRoute("/admin/taxas")({
  head: () => ({
    meta: [{
      title: "Admin — Taxas"
    }]
  }),
  component: lazyRouteComponent($$splitComponentImporter$8, "component")
});
const $$splitComponentImporter$7 = () => import("./app.links.index-CCzwgIfB.mjs");
const Route$i = createFileRoute("/app/links/")({
  head: () => ({
    meta: [{
      title: "Link de pagamento — LaranjaPay"
    }]
  }),
  component: lazyRouteComponent($$splitComponentImporter$7, "component")
});
const $$splitComponentImporter$6 = () => import("./admin.usuarios.index-WvtBnMnY.mjs");
const Route$h = createFileRoute("/admin/usuarios/")({
  head: () => ({
    meta: [{
      title: "Admin — Usuários"
    }]
  }),
  component: lazyRouteComponent($$splitComponentImporter$6, "component")
});
const $$splitComponentImporter$5 = () => import("./app.links.novo-8-bCjRCK.mjs");
const Route$g = createFileRoute("/app/links/novo")({
  head: () => ({
    meta: [{
      title: "Novo link — LaranjaPay"
    }]
  }),
  component: lazyRouteComponent($$splitComponentImporter$5, "component")
});
const $$splitComponentImporter$4 = () => import("./app.links._linkId-7l_tkDSY.mjs");
const Route$f = createFileRoute("/app/links/$linkId")({
  head: () => ({
    meta: [{
      title: "Editar link — LaranjaPay"
    }]
  }),
  component: lazyRouteComponent($$splitComponentImporter$4, "component")
});
const $$splitErrorComponentImporter = () => import("./app.extrato._id-BRRCLFE5.mjs");
const $$splitNotFoundComponentImporter = () => import("./app.extrato._id-CTi-qyOp.mjs");
const $$splitComponentImporter$3 = () => import("./app.extrato._id-C3VpJy6X.mjs");
const Route$e = createFileRoute("/app/extrato/$id")({
  head: () => ({
    meta: [{
      title: "Detalhe da transação — LaranjaPay"
    }]
  }),
  loader: async ({
    params
  }) => {
    const tx = await obterTransacaoFn({
      data: {
        id: params.id
      }
    });
    if (!tx) throw notFound();
    return {
      tx
    };
  },
  component: lazyRouteComponent($$splitComponentImporter$3, "component"),
  notFoundComponent: lazyRouteComponent($$splitNotFoundComponentImporter, "notFoundComponent"),
  errorComponent: lazyRouteComponent($$splitErrorComponentImporter, "errorComponent")
});
const definirPinFn = createServerFn({
  method: "POST"
}).middleware([authMiddleware]).inputValidator(objectType({
  pin: stringType().regex(/^\d{6}$/),
  // chave atual: obrigatória quando já existe um PIN (troca). Opcional no primeiro cadastro.
  pinAtual: stringType().regex(/^\d{6}$/).optional()
})).handler(createSsrRpc("e5a261cb25c950db05cf22a9edf4eba3aadc3fcc98ec02ab318144c2c96bcce8"));
const statusSegurancaFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).handler(createSsrRpc("5df567b33282045e93475ad3c26ca97931d017e3f56b645a84beee6805faecdf"));
const $$splitComponentImporter$2 = () => import("./app.config.seguranca-CGjcstdy.mjs");
const Route$d = createFileRoute("/app/config/seguranca")({
  head: () => ({
    meta: [{
      title: "Segurança — LaranjaPay"
    }]
  }),
  component: lazyRouteComponent($$splitComponentImporter$2, "component"),
  loader: () => statusSegurancaFn()
});
const $$splitComponentImporter$1 = () => import("./app.api._appId-T4wgqmjn.mjs");
const Route$c = createFileRoute("/app/api/$appId")({
  loader: async ({
    params
  }) => {
    const apps = await listAppsFn();
    const app = apps.find((a) => a.id === params.appId);
    if (!app) throw notFound();
    return app;
  },
  component: lazyRouteComponent($$splitComponentImporter$1, "component")
});
function summarizeDecision(decision) {
  if (!decision || typeof decision !== "object") return null;
  const d = decision;
  return {
    idVerified: Array.isArray(d.id_verifications) ? d.id_verifications.length > 0 : void 0,
    amlFlags: Array.isArray(d.aml_screenings) ? d.aml_screenings.length : void 0
  };
}
const Route$b = createFileRoute("/api/webhook/didit")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const rawBody = await request.text();
        const signature = request.headers.get("x-signature") ?? "";
        const timestamp = Number(request.headers.get("x-timestamp") ?? "0");
        const valid = verifyWebhookSignature({
          rawBody,
          signature,
          timestamp,
          secret: process.env.DIDIT_WEBHOOK_SECRET
        });
        if (!valid) {
          return new Response(JSON.stringify({ error: "assinatura inválida" }), {
            status: 401,
            headers: { "Content-Type": "application/json" }
          });
        }
        let payload;
        try {
          payload = JSON.parse(rawBody);
        } catch {
          return new Response(JSON.stringify({ error: "json inválido" }), {
            status: 400,
            headers: { "Content-Type": "application/json" }
          });
        }
        if (payload?.webhook_type === "status.updated" && payload?.session_kind !== "business") {
          await processKycWebhook(db, {
            eventId: String(payload.event_id),
            vendorData: String(payload.vendor_data),
            status: String(payload.status),
            sessionId: String(payload.session_id),
            decision: summarizeDecision(payload.decision)
          });
        }
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      }
    }
  }
});
function parseBspayEvent(rawBody) {
  let payload = null;
  try {
    payload = rawBody ? JSON.parse(rawBody) : null;
  } catch {
    return null;
  }
  if (!payload || typeof payload !== "object") return null;
  const inner = payload.requestBody ?? payload.data ?? payload;
  if (!inner || typeof inner !== "object") return null;
  const externalId = String(inner.external_id ?? inner.externalId ?? inner.reference ?? "");
  if (!externalId) return null;
  const transactionId = String(inner.transactionId ?? inner.transaction_id ?? inner.id ?? "");
  const statusRaw = String(inner.status ?? payload.event ?? payload.type ?? "");
  const party = inner.creditParty ?? inner.payer ?? {};
  return { externalId, status: statusRaw, transactionId, contraparte: party.name };
}
function isPaidStatus(status) {
  return /paid|confirmed|approved|completed|sucesso|success/i.test(status);
}
async function handleBspayWebhook(rawBody) {
  const ev = parseBspayEvent(rawBody);
  console.log("[bspay-webhook]", {
    parsed: !!ev,
    externalId: ev?.externalId,
    status: ev?.status,
    paid: ev ? isPaidStatus(ev.status) : false
  });
  if (ev && ev.externalId) {
    try {
      await processCobrancaWebhook(db, {
        providerEventId: ev.transactionId || ev.externalId,
        externalId: ev.externalId,
        status: isPaidStatus(ev.status) ? "PAID" : ev.status,
        contraparte: ev.contraparte
      });
    } catch (err) {
      if (!(err instanceof NotFoundError)) throw err;
    }
  }
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { "Content-Type": "application/json" }
  });
}
function isAuthentic(rawBody, request) {
  const secret = process.env.BSPAY_WEBHOOK_SECRET;
  if (secret) {
    const signature = request.headers.get("x-webhook-signature");
    if (verifyWebhookSignature$1(rawBody, signature, secret)) return true;
  }
  const expectedToken = process.env.BSPAY_WEBHOOK_TOKEN;
  if (expectedToken) {
    const queryToken = new URL(request.url).searchParams.get("token");
    const headerToken = request.headers.get("x-webhook-token");
    if (queryToken === expectedToken || headerToken === expectedToken) return true;
  }
  return false;
}
const Route$a = createFileRoute("/api/webhook/bspay")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const rawBody = await request.text();
        if (!isAuthentic(rawBody, request)) {
          return new Response(JSON.stringify({ error: "unauthorized" }), {
            status: 401,
            headers: { "Content-Type": "application/json" }
          });
        }
        return handleBspayWebhook(rawBody);
      }
    }
  }
});
async function verifyBearerToken(db2, authHeader) {
  if (!authHeader?.startsWith("Bearer ")) return null;
  const raw = authHeader.slice(7).trim();
  if (!raw) return null;
  const tokenHash = hashToken(raw);
  const now = /* @__PURE__ */ new Date();
  const [row] = await db2.select({ token: apiTokens, app: apiApps }).from(apiTokens).innerJoin(apiApps, eq(apiTokens.appId, apiApps.id)).where(
    and(
      eq(apiTokens.tokenHash, tokenHash),
      gt(apiTokens.expiresAt, now)
    )
  ).limit(1);
  if (!row || row.token.revokedAt) return null;
  if (!row.app.active) return null;
  return { app: row.app, tokenId: row.token.id };
}
function parseBasicAuth(authHeader) {
  if (!authHeader?.startsWith("Basic ")) return null;
  try {
    const decoded = Buffer.from(authHeader.slice(6), "base64").toString("utf-8");
    const colon = decoded.indexOf(":");
    if (colon < 1) return null;
    return {
      clientId: decoded.slice(0, colon),
      clientSecret: decoded.slice(colon + 1)
    };
  } catch {
    return null;
  }
}
function requireScope(app, scope) {
  return app.scopes.includes(scope);
}
function extractClientIp(request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? request.headers.get("x-real-ip") ?? "0.0.0.0";
}
function isIpAllowed(app, ip) {
  if (!app.ipWhitelist || app.ipWhitelist.length === 0) return true;
  return app.ipWhitelist.includes(ip);
}
function makeRequestId() {
  return randomUUID();
}
function apiError(code, message, status, details) {
  const body = {
    success: false,
    error: code,
    message,
    ...{},
    request_id: makeRequestId(),
    timestamp: (/* @__PURE__ */ new Date()).toISOString()
  };
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}
function accepted(data, message = "PENDING") {
  const body = {
    success: true,
    data,
    message,
    request_id: makeRequestId(),
    timestamp: (/* @__PURE__ */ new Date()).toISOString()
  };
  return new Response(JSON.stringify(body), {
    status: 202,
    headers: { "Content-Type": "application/json" }
  });
}
const Route$9 = createFileRoute("/api/v2/profile")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const startedAt = Date.now();
        const authed = await verifyBearerToken(db, request.headers.get("authorization"));
        if (!authed) return apiError("UNAUTHORIZED", "Token inválido.", 401);
        if (!requireScope(authed.app, "profile.read")) return apiError("FORBIDDEN", "Scope profile.read necessário.", 403);
        const [user] = await db.select().from(users).where(eq(users.id, authed.app.userId)).limit(1);
        if (!user) return apiError("NOT_FOUND", "Usuário não encontrado.", 404);
        const cpfMasked = user.cpf ? user.cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "***.$2.$3-**") : null;
        const response = new Response(JSON.stringify({
          success: true,
          data: {
            name: user.fullName,
            document: cpfMasked,
            email: user.email,
            status: user.status,
            kyc_status: user.kycStatus
          },
          request_id: makeRequestId(),
          timestamp: (/* @__PURE__ */ new Date()).toISOString()
        }), { status: 200, headers: { "Content-Type": "application/json" } });
        import("./api-request-logs-D-xNcQIL.mjs").then((n) => n.g).then(({ apiRequestLogs }) => {
          db.insert(apiRequestLogs).values({
            appId: authed.app.id,
            endpoint: "/v2/profile",
            method: "GET",
            statusCode: 200,
            durationMs: Date.now() - startedAt,
            ip: request.headers.get("x-forwarded-for") ?? request.headers.get("x-real-ip") ?? void 0
          }).catch(() => {
          });
        });
        return response;
      }
    }
  }
});
const Route$8 = createFileRoute("/api/v2/balance")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const startedAt = Date.now();
        const authed = await verifyBearerToken(db, request.headers.get("authorization"));
        if (!authed) return apiError("UNAUTHORIZED", "Token inválido.", 401);
        if (!requireScope(authed.app, "balance.read")) return apiError("FORBIDDEN", "Scope balance.read necessário.", 403);
        const [conta] = await db.select().from(contas).where(eq(contas.userId, authed.app.userId)).limit(1);
        const response = new Response(JSON.stringify({
          success: true,
          data: {
            available: (conta?.saldoDisponivelCents ?? 0) / 100,
            pending: (conta?.saldoALiberarCents ?? 0) / 100,
            currency: "BRL"
          },
          request_id: makeRequestId(),
          timestamp: (/* @__PURE__ */ new Date()).toISOString()
        }), { status: 200, headers: { "Content-Type": "application/json" } });
        import("./api-request-logs-D-xNcQIL.mjs").then((n) => n.g).then(({ apiRequestLogs }) => {
          db.insert(apiRequestLogs).values({
            appId: authed.app.id,
            endpoint: "/v2/balance",
            method: "GET",
            statusCode: 200,
            durationMs: Date.now() - startedAt,
            ip: request.headers.get("x-forwarded-for") ?? request.headers.get("x-real-ip") ?? void 0
          }).catch(() => {
          });
        });
        return response;
      }
    }
  }
});
const Route$7 = createFileRoute("/api/link-asset/$id")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { getDb } = await import("./db.server-LYcOhU3D.mjs");
        const { getAsset } = await import("./link-asset-DrlWoUzi.mjs");
        const asset = await getAsset(getDb(), params.id);
        if (!asset) return new Response("not found", { status: 404 });
        return new Response(new Uint8Array(asset.data), {
          status: 200,
          headers: {
            "Content-Type": asset.mime,
            "Cache-Control": "public, max-age=31536000, immutable",
            "X-Content-Type-Options": "nosniff"
          }
        });
      }
    }
  }
});
async function verifyQStashSignature(request) {
  const currentKey = process.env.QSTASH_CURRENT_SIGNING_KEY;
  const nextKey = process.env.QSTASH_NEXT_SIGNING_KEY;
  if (!currentKey && !nextKey) {
    const cronSecret = process.env.CRON_SECRET;
    if (!cronSecret) return true;
    return request.headers.get("authorization") === `Bearer ${cronSecret}`;
  }
  const signature = request.headers.get("upstash-signature");
  if (!signature) return false;
  await request.text();
  request.url;
  for (const key of [currentKey, nextKey].filter(Boolean)) {
    try {
      const [header, payload, sig] = signature.split(".");
      const data = `${header}.${payload}`;
      const encoder = new TextEncoder();
      const cryptoKey = await crypto.subtle.importKey(
        "raw",
        encoder.encode(key),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["verify"]
      );
      const sigBytes = Uint8Array.from(atob(sig.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
      const valid = await crypto.subtle.verify("HMAC", cryptoKey, sigBytes, encoder.encode(data));
      if (valid) return true;
    } catch {
    }
  }
  return false;
}
const Route$6 = createFileRoute("/api/cron/deliver-webhooks")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authorized = await verifyQStashSignature(request.clone());
        if (!authorized) return new Response("unauthorized", { status: 401 });
        const { getDb } = await import("./db.server-LYcOhU3D.mjs");
        const { deliverPendingWebhooks } = await import("./cobranca-ZkmU1nbz.mjs").then((n) => n.w);
        await deliverPendingWebhooks(getDb());
        return new Response("ok", { status: 200 });
      }
    }
  }
});
const $$splitComponentImporter = () => import("./admin.usuarios._userId-DhWflOnV.mjs");
const Route$5 = createFileRoute("/admin/usuarios/$userId")({
  head: () => ({
    meta: [{
      title: "Admin — Usuário"
    }]
  }),
  component: lazyRouteComponent($$splitComponentImporter, "component")
});
const Route$4 = createFileRoute("/api/webhook/bspay/$token")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const expected = process.env.BSPAY_WEBHOOK_TOKEN;
        if (!expected || params.token !== expected) {
          return new Response(JSON.stringify({ error: "unauthorized" }), {
            status: 401,
            headers: { "Content-Type": "application/json" }
          });
        }
        const rawBody = await request.text();
        return handleBspayWebhook(rawBody);
      }
    }
  }
});
const TIMESTAMP_TOLERANCE_S = 5 * 60;
const Route$3 = createFileRoute("/api/v2/transactions/cashout")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const startedAt = Date.now();
        const authed = await verifyBearerToken(db, request.headers.get("authorization"));
        if (!authed) return apiError("UNAUTHORIZED", "Token inválido ou expirado.", 401);
        if (!requireScope(authed.app, "pix.send")) return apiError("FORBIDDEN", "Scope pix.send necessário.", 403);
        const clientIp = extractClientIp(request);
        if (!isIpAllowed(authed.app, clientIp)) {
          return apiError("FORBIDDEN", `IP ${clientIp} não permitido.`, 403);
        }
        const sigHeader = request.headers.get("x-signature");
        const tsHeader = request.headers.get("x-timestamp");
        const nonceHeader = request.headers.get("x-nonce");
        if (!sigHeader || !tsHeader || !nonceHeader) {
          return apiError("MISSING_SIGNATURE", "Headers X-Signature, X-Timestamp e X-Nonce são obrigatórios.", 401);
        }
        const tsNum = parseInt(tsHeader, 10);
        const nowS = Math.floor(Date.now() / 1e3);
        if (isNaN(tsNum) || Math.abs(nowS - tsNum) > TIMESTAMP_TOLERANCE_S) {
          return apiError("INVALID_TIMESTAMP", "Timestamp fora do intervalo permitido (±5 min).", 401);
        }
        const rawBody = await request.text();
        const { consumeNonce } = await import("./api-apps-omNAMsxo.mjs");
        const nonceOk = await consumeNonce(db, nonceHeader, authed.app.id);
        if (!nonceOk) return apiError("REPLAY_DETECTED", "Nonce já utilizado.", 401);
        const encKey = process.env.APP_ENCRYPTION_KEY;
        if (!encKey) return apiError("CONFIGURATION_ERROR", "Chave de criptografia não configurada.", 500);
        const signingKeyPlain = await decryptSigningKey(authed.app.signingKeyHash, encKey);
        if (!signingKeyPlain) return apiError("CONFIGURATION_ERROR", "Erro ao decriptar chave de assinatura.", 500);
        const sigValid = verifyHmacSignature(tsHeader, nonceHeader, rawBody, signingKeyPlain, sigHeader);
        if (!sigValid) return apiError("INVALID_SIGNATURE", "Assinatura HMAC inválida.", 401);
        let body;
        try {
          body = JSON.parse(rawBody);
        } catch {
          return apiError("MISSING_REQUIRED_FIELD", "Body JSON inválido.", 400);
        }
        const { external_id, amount, key, key_type, name, description } = body;
        if (!external_id || typeof external_id !== "string") {
          return apiError("MISSING_REQUIRED_FIELD", "external_id é obrigatório.", 400);
        }
        if (typeof amount !== "number" || amount <= 0) {
          return apiError("INVALID_AMOUNT", "amount deve ser positivo.", 422);
        }
        if (!key || typeof key !== "string") {
          return apiError("MISSING_REQUIRED_FIELD", "key (chave PIX) é obrigatória.", 400);
        }
        if (!name || typeof name !== "string") {
          return apiError("MISSING_REQUIRED_FIELD", "name (nome do destinatário) é obrigatório.", 400);
        }
        const { DomainError } = await import("./errors-DCp6SoFk.mjs");
        const { handleApiCashout } = await import("./api-cashout-dM7r1yty.mjs");
        const { bspay } = await import("./instance-C4HzwDgI.mjs");
        try {
          const result = await handleApiCashout(db, bspay, {
            userId: authed.app.userId,
            apiAppId: authed.app.id,
            externalId: external_id,
            amountCents: Math.round(amount * 100),
            pixKey: key,
            keyType: typeof key_type === "string" ? key_type : "random",
            recipientName: name,
            description: typeof description === "string" ? description : void 0
          });
          import("./api-request-logs-D-xNcQIL.mjs").then((n) => n.g).then(({ apiRequestLogs }) => {
            db.insert(apiRequestLogs).values({
              appId: authed.app.id,
              endpoint: "/v2/transactions/cashout",
              method: "POST",
              statusCode: 202,
              durationMs: Date.now() - startedAt,
              ip: request.headers.get("x-forwarded-for") ?? request.headers.get("x-real-ip") ?? void 0
            }).catch(() => {
            });
          });
          return accepted({
            transaction_id: result.transactionId,
            external_id: result.externalId,
            currency: result.currency,
            amount: result.amount,
            fee: result.fee,
            status: result.status,
            created_at: result.createdAt
          });
        } catch (err) {
          if (err instanceof DomainError) {
            const statusMap = {
              INSUFFICIENT_FUNDS: 422,
              DAILY_LIMIT_EXCEEDED: 409,
              INVALID_AMOUNT: 422,
              INVALID_PIX_KEY: 422,
              NOT_VERIFIED: 403,
              DUPLICATE_EXTERNAL_ID: 409,
              PAYMENT_PROVIDER_ERROR: 502,
              PAYMENT_REJECTED: 422
            };
            const statusCode = statusMap[err.code] ?? 422;
            import("./api-request-logs-D-xNcQIL.mjs").then((n) => n.g).then(({ apiRequestLogs }) => {
              db.insert(apiRequestLogs).values({
                appId: authed.app.id,
                endpoint: "/v2/transactions/cashout",
                method: "POST",
                statusCode,
                durationMs: Date.now() - startedAt,
                ip: request.headers.get("x-forwarded-for") ?? request.headers.get("x-real-ip") ?? void 0
              }).catch(() => {
              });
            });
            return apiError(err.code, err.message, statusCode);
          }
          throw err;
        }
      }
    }
  }
});
const Route$2 = createFileRoute("/api/v2/transactions/cashin")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const startedAt = Date.now();
        const authed = await verifyBearerToken(db, request.headers.get("authorization"));
        if (!authed) return apiError("UNAUTHORIZED", "Token inválido ou expirado.", 401);
        if (!requireScope(authed.app, "pix.receive")) return apiError("FORBIDDEN", "Scope pix.receive necessário.", 403);
        let body;
        try {
          body = await request.json();
        } catch {
          return apiError("MISSING_REQUIRED_FIELD", "Body JSON inválido.", 400);
        }
        const amount = body.amount;
        if (typeof amount !== "number" || amount <= 0) {
          return apiError("INVALID_AMOUNT", "Campo amount obrigatório e positivo.", 422);
        }
        if (body.currency && body.currency !== "BRL") {
          return apiError("INVALID_CURRENCY", "Apenas BRL suportado.", 422);
        }
        const amountCents = Math.round(amount * 100);
        const { DomainError } = await import("./errors-DCp6SoFk.mjs");
        const { handleApiCashin } = await import("./api-cashin-D_LpWtja.mjs");
        const { bspay } = await import("./instance-C4HzwDgI.mjs");
        try {
          const result = await handleApiCashin(db, bspay, {
            userId: authed.app.userId,
            apiAppId: authed.app.id,
            amountCents,
            externalId: typeof body.external_id === "string" ? body.external_id : void 0,
            descricao: typeof body.description === "string" ? body.description : void 0
          });
          const response = new Response(JSON.stringify({
            success: true,
            transaction_id: result.transactionId,
            external_id: result.externalId,
            currency: result.currency,
            amount: result.amount,
            fee: result.fee,
            payment_method: result.paymentMethod,
            payment_info: {
              qrcode: result.paymentInfo.qrcode,
              expiration: result.paymentInfo.expiration,
              expires_at: result.paymentInfo.expiresAt
            },
            status: result.status,
            postback_url: null,
            created_at: result.createdAt,
            request_id: makeRequestId(),
            timestamp: (/* @__PURE__ */ new Date()).toISOString()
          }), { status: 200, headers: { "Content-Type": "application/json" } });
          import("./api-request-logs-D-xNcQIL.mjs").then((n) => n.g).then(({ apiRequestLogs }) => {
            db.insert(apiRequestLogs).values({
              appId: authed.app.id,
              endpoint: "/v2/transactions/cashin",
              method: "POST",
              statusCode: 200,
              durationMs: Date.now() - startedAt,
              ip: request.headers.get("x-forwarded-for") ?? request.headers.get("x-real-ip") ?? void 0
            }).catch(() => {
            });
          });
          return response;
        } catch (err) {
          if (err instanceof DomainError) {
            const statusMap = {
              INVALID_AMOUNT: 422,
              DUPLICATE_EXTERNAL_ID: 409,
              NOT_FOUND: 404
            };
            const statusCode = statusMap[err.code] ?? 422;
            import("./api-request-logs-D-xNcQIL.mjs").then((n) => n.g).then(({ apiRequestLogs }) => {
              db.insert(apiRequestLogs).values({
                appId: authed.app.id,
                endpoint: "/v2/transactions/cashin",
                method: "POST",
                statusCode,
                durationMs: Date.now() - startedAt,
                ip: request.headers.get("x-forwarded-for") ?? request.headers.get("x-real-ip") ?? void 0
              }).catch(() => {
              });
            });
            return apiError(err.code, err.message, statusCode);
          }
          throw err;
        }
      }
    }
  }
});
const Route$1 = createFileRoute("/api/v2/oauth/token")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = parseBasicAuth(request.headers.get("authorization"));
        if (!auth) {
          return apiError("UNAUTHORIZED", "Credenciais ausentes.", 401);
        }
        const body = await request.text();
        const params = new URLSearchParams(body);
        if (params.get("grant_type") !== "client_credentials") {
          return apiError("MISSING_REQUIRED_FIELD", "grant_type deve ser client_credentials.", 400);
        }
        const { db: db2 } = await import("./client-C0GS3r44.mjs");
        const { issueToken } = await import("./api-apps-omNAMsxo.mjs");
        const { DomainError } = await import("./errors-DCp6SoFk.mjs");
        try {
          const { accessToken, expiresIn } = await issueToken(db2, auth.clientId, auth.clientSecret);
          return new Response(
            JSON.stringify({
              access_token: accessToken,
              expires_in: expiresIn,
              meta: { request_id: makeRequestId(), timestamp: (/* @__PURE__ */ new Date()).toISOString() }
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        } catch (err) {
          if (err instanceof DomainError) {
            const status = err.code === "FORBIDDEN" ? 403 : err.code === "RATE_LIMITED" ? 429 : 401;
            return apiError(err.code, err.message, status);
          }
          throw err;
        }
      }
    }
  }
});
const Route = createFileRoute("/api/v2/account/transactions/list")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const startedAt = Date.now();
        const authed = await verifyBearerToken(db, request.headers.get("authorization"));
        if (!authed) return apiError("UNAUTHORIZED", "Token inválido.", 401);
        if (!requireScope(authed.app, "transactions.read")) return apiError("FORBIDDEN", "Scope transactions.read necessário.", 403);
        let body = {};
        try {
          body = await request.json();
        } catch {
        }
        const { listApiTransactions } = await import("./api-transactions-DsGi9lh_.mjs");
        const result = await listApiTransactions(db, {
          userId: authed.app.userId,
          page: typeof body.page === "number" ? body.page : void 0,
          pageSize: typeof body.page_size === "number" ? body.page_size : void 0,
          status: typeof body.status === "string" ? body.status : void 0,
          type: body.type === "cashin" || body.type === "cashout" ? body.type : void 0,
          fromDate: typeof body.from_date === "string" ? body.from_date : void 0,
          toDate: typeof body.to_date === "string" ? body.to_date : void 0,
          transactionId: typeof body.transaction_id === "string" ? body.transaction_id : void 0,
          externalId: typeof body.external_id === "string" ? body.external_id : void 0
        });
        const response = new Response(JSON.stringify({
          success: true,
          data: result.data,
          pagination: result.pagination,
          request_id: makeRequestId(),
          timestamp: (/* @__PURE__ */ new Date()).toISOString()
        }), { status: 200, headers: { "Content-Type": "application/json" } });
        import("./api-request-logs-D-xNcQIL.mjs").then((n) => n.g).then(({ apiRequestLogs }) => {
          db.insert(apiRequestLogs).values({
            appId: authed.app.id,
            endpoint: "/v2/account/transactions",
            method: "GET",
            statusCode: 200,
            durationMs: Date.now() - startedAt,
            ip: request.headers.get("x-forwarded-for") ?? request.headers.get("x-real-ip") ?? void 0
          }).catch(() => {
          });
        });
        return response;
      }
    }
  }
});
const TermosRoute = Route$H.update({
  id: "/termos",
  path: "/termos",
  getParentRoute: () => Route$I
});
const SitemapDotxmlRoute = Route$G.update({
  id: "/sitemap.xml",
  path: "/sitemap.xml",
  getParentRoute: () => Route$I
});
const PrivacidadeRoute = Route$F.update({
  id: "/privacidade",
  path: "/privacidade",
  getParentRoute: () => Route$I
});
const DocsRoute = Route$E.update({
  id: "/docs",
  path: "/docs",
  getParentRoute: () => Route$I
});
const AuthRoute = Route$D.update({
  id: "/auth",
  path: "/auth",
  getParentRoute: () => Route$I
});
const AppRoute = Route$C.update({
  id: "/app",
  path: "/app",
  getParentRoute: () => Route$I
});
const AdminRoute = Route$B.update({
  id: "/admin",
  path: "/admin",
  getParentRoute: () => Route$I
});
const IndexRoute = Route$A.update({
  id: "/",
  path: "/",
  getParentRoute: () => Route$I
});
const OnboardingIndexRoute = Route$z.update({
  id: "/onboarding/",
  path: "/onboarding/",
  getParentRoute: () => Route$I
});
const AppIndexRoute = Route$y.update({
  id: "/",
  path: "/",
  getParentRoute: () => AppRoute
});
const AdminIndexRoute = Route$x.update({
  id: "/",
  path: "/",
  getParentRoute: () => AdminRoute
});
const PaySlugRoute = Route$w.update({
  id: "/pay/$slug",
  path: "/pay/$slug",
  getParentRoute: () => Route$I
});
const OnboardingRetornoRoute = Route$v.update({
  id: "/onboarding/retorno",
  path: "/onboarding/retorno",
  getParentRoute: () => Route$I
});
const AppTransferirRoute = Route$u.update({
  id: "/transferir",
  path: "/transferir",
  getParentRoute: () => AppRoute
});
const AppRelatoriosRoute = Route$t.update({
  id: "/relatorios",
  path: "/relatorios",
  getParentRoute: () => AppRoute
});
const AppReceberRoute = Route$s.update({
  id: "/receber",
  path: "/receber",
  getParentRoute: () => AppRoute
});
const AppProdutosRoute = Route$r.update({
  id: "/produtos",
  path: "/produtos",
  getParentRoute: () => AppRoute
});
const AppLinksRoute = Route$q.update({
  id: "/links",
  path: "/links",
  getParentRoute: () => AppRoute
});
const AppExtratoRoute = Route$p.update({
  id: "/extrato",
  path: "/extrato",
  getParentRoute: () => AppRoute
});
const AppEnviarRoute = Route$o.update({
  id: "/enviar",
  path: "/enviar",
  getParentRoute: () => AppRoute
});
const AppContatosRoute = Route$n.update({
  id: "/contatos",
  path: "/contatos",
  getParentRoute: () => AppRoute
});
const AppApiRoute = Route$m.update({
  id: "/api",
  path: "/api",
  getParentRoute: () => AppRoute
});
const AppAjudaRoute = Route$l.update({
  id: "/ajuda",
  path: "/ajuda",
  getParentRoute: () => AppRoute
});
const AdminUsuariosRoute = Route$k.update({
  id: "/usuarios",
  path: "/usuarios",
  getParentRoute: () => AdminRoute
});
const AdminTaxasRoute = Route$j.update({
  id: "/taxas",
  path: "/taxas",
  getParentRoute: () => AdminRoute
});
const AppLinksIndexRoute = Route$i.update({
  id: "/",
  path: "/",
  getParentRoute: () => AppLinksRoute
});
const AdminUsuariosIndexRoute = Route$h.update({
  id: "/",
  path: "/",
  getParentRoute: () => AdminUsuariosRoute
});
const AppLinksNovoRoute = Route$g.update({
  id: "/novo",
  path: "/novo",
  getParentRoute: () => AppLinksRoute
});
const AppLinksLinkIdRoute = Route$f.update({
  id: "/$linkId",
  path: "/$linkId",
  getParentRoute: () => AppLinksRoute
});
const AppExtratoIdRoute = Route$e.update({
  id: "/$id",
  path: "/$id",
  getParentRoute: () => AppExtratoRoute
});
const AppConfigSegurancaRoute = Route$d.update({
  id: "/config/seguranca",
  path: "/config/seguranca",
  getParentRoute: () => AppRoute
});
const AppApiAppIdRoute = Route$c.update({
  id: "/$appId",
  path: "/$appId",
  getParentRoute: () => AppApiRoute
});
const ApiWebhookDiditRoute = Route$b.update({
  id: "/api/webhook/didit",
  path: "/api/webhook/didit",
  getParentRoute: () => Route$I
});
const ApiWebhookBspayRoute = Route$a.update({
  id: "/api/webhook/bspay",
  path: "/api/webhook/bspay",
  getParentRoute: () => Route$I
});
const ApiV2ProfileRoute = Route$9.update({
  id: "/api/v2/profile",
  path: "/api/v2/profile",
  getParentRoute: () => Route$I
});
const ApiV2BalanceRoute = Route$8.update({
  id: "/api/v2/balance",
  path: "/api/v2/balance",
  getParentRoute: () => Route$I
});
const ApiLinkAssetIdRoute = Route$7.update({
  id: "/api/link-asset/$id",
  path: "/api/link-asset/$id",
  getParentRoute: () => Route$I
});
const ApiCronDeliverWebhooksRoute = Route$6.update({
  id: "/api/cron/deliver-webhooks",
  path: "/api/cron/deliver-webhooks",
  getParentRoute: () => Route$I
});
const AdminUsuariosUserIdRoute = Route$5.update({
  id: "/$userId",
  path: "/$userId",
  getParentRoute: () => AdminUsuariosRoute
});
const ApiWebhookBspayTokenRoute = Route$4.update({
  id: "/$token",
  path: "/$token",
  getParentRoute: () => ApiWebhookBspayRoute
});
const ApiV2TransactionsCashoutRoute = Route$3.update({
  id: "/api/v2/transactions/cashout",
  path: "/api/v2/transactions/cashout",
  getParentRoute: () => Route$I
});
const ApiV2TransactionsCashinRoute = Route$2.update({
  id: "/api/v2/transactions/cashin",
  path: "/api/v2/transactions/cashin",
  getParentRoute: () => Route$I
});
const ApiV2OauthTokenRoute = Route$1.update({
  id: "/api/v2/oauth/token",
  path: "/api/v2/oauth/token",
  getParentRoute: () => Route$I
});
const ApiV2AccountTransactionsListRoute = Route.update({
  id: "/api/v2/account/transactions/list",
  path: "/api/v2/account/transactions/list",
  getParentRoute: () => Route$I
});
const AdminUsuariosRouteChildren = {
  AdminUsuariosUserIdRoute,
  AdminUsuariosIndexRoute
};
const AdminUsuariosRouteWithChildren = AdminUsuariosRoute._addFileChildren(
  AdminUsuariosRouteChildren
);
const AdminRouteChildren = {
  AdminTaxasRoute,
  AdminUsuariosRoute: AdminUsuariosRouteWithChildren,
  AdminIndexRoute
};
const AdminRouteWithChildren = AdminRoute._addFileChildren(AdminRouteChildren);
const AppApiRouteChildren = {
  AppApiAppIdRoute
};
const AppApiRouteWithChildren = AppApiRoute._addFileChildren(AppApiRouteChildren);
const AppExtratoRouteChildren = {
  AppExtratoIdRoute
};
const AppExtratoRouteWithChildren = AppExtratoRoute._addFileChildren(
  AppExtratoRouteChildren
);
const AppLinksRouteChildren = {
  AppLinksLinkIdRoute,
  AppLinksNovoRoute,
  AppLinksIndexRoute
};
const AppLinksRouteWithChildren = AppLinksRoute._addFileChildren(
  AppLinksRouteChildren
);
const AppRouteChildren = {
  AppAjudaRoute,
  AppApiRoute: AppApiRouteWithChildren,
  AppContatosRoute,
  AppEnviarRoute,
  AppExtratoRoute: AppExtratoRouteWithChildren,
  AppLinksRoute: AppLinksRouteWithChildren,
  AppProdutosRoute,
  AppReceberRoute,
  AppRelatoriosRoute,
  AppTransferirRoute,
  AppIndexRoute,
  AppConfigSegurancaRoute
};
const AppRouteWithChildren = AppRoute._addFileChildren(AppRouteChildren);
const ApiWebhookBspayRouteChildren = {
  ApiWebhookBspayTokenRoute
};
const ApiWebhookBspayRouteWithChildren = ApiWebhookBspayRoute._addFileChildren(
  ApiWebhookBspayRouteChildren
);
const rootRouteChildren = {
  IndexRoute,
  AdminRoute: AdminRouteWithChildren,
  AppRoute: AppRouteWithChildren,
  AuthRoute,
  DocsRoute,
  PrivacidadeRoute,
  SitemapDotxmlRoute,
  TermosRoute,
  OnboardingRetornoRoute,
  PaySlugRoute,
  OnboardingIndexRoute,
  ApiCronDeliverWebhooksRoute,
  ApiLinkAssetIdRoute,
  ApiV2BalanceRoute,
  ApiV2ProfileRoute,
  ApiWebhookBspayRoute: ApiWebhookBspayRouteWithChildren,
  ApiWebhookDiditRoute,
  ApiV2OauthTokenRoute,
  ApiV2TransactionsCashinRoute,
  ApiV2TransactionsCashoutRoute,
  ApiV2AccountTransactionsListRoute
};
const routeTree = Route$I._addFileChildren(rootRouteChildren)._addFileTypes();
const getRouter = () => {
  const queryClient = new QueryClient();
  const router2 = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0
  });
  return router2;
};
const router = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  getRouter
}, Symbol.toStringTag, { value: "Module" }));
export {
  Route$y as R,
  Route$w as a,
  Route$t as b,
  Route$p as c,
  Route$n as d,
  criarContatoFn as e,
  Route$f as f,
  Route$e as g,
  Route$d as h,
  definirPinFn as i,
  Route$5 as j,
  createAppFn as k,
  listarContatosFn as l,
  Route$m as m,
  rollCredentialsFn as n,
  Route$c as o,
  signupFn as p,
  loginFn as q,
  removerContatoFn as r,
  statusSegurancaFn as s,
  toggleAppFn as t,
  updateAppFn as u,
  logoutFn as v,
  router as w
};
