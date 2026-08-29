import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { Toaster } from "@/components/ui/sonner";
import { MaintenanceScreen } from "@/components/MaintenanceScreen";
import { ConsentBanner } from "@/components/ConsentBanner";
import { getMaintenanceStatusFn } from "@/lib/api/admin-platform.functions";

/** Rotas que continuam acessíveis durante a manutenção — para o admin conseguir
 *  logar (/auth) e entrar no painel (/admin) para desligar o modo. */
const MAINTENANCE_ALLOWLIST = ["/auth", "/admin"];

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  beforeLoad: async () => {
    try {
      const { maintenance, role } = await getMaintenanceStatusFn();
      return { maintenance, role };
    } catch {
      // Nunca derrubar o app por falha ao ler o status — assume fora de manutenção.
      return { maintenance: false, role: null as "user" | "admin" | null };
    }
  },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { name: "apple-mobile-web-app-title", content: "LaranjaPay" },
      { name: "theme-color", content: "#E25A12" },
      { title: "LaranjaPay - Pagamentos simples para operações modernas" },
      { name: "description", content: "Gateway de pagamentos com Pix, automação e controle para sua operação. Receba, gerencie funis e escale suas vendas com o LaranjaPay." },
      { name: "author", content: "LaranjaPay" },
      { property: "og:title", content: "LaranjaPay - Pagamentos simples para operações modernas" },
      { property: "og:description", content: "Gateway de pagamentos com Pix, automação e controle para sua operação. Receba, gerencie funis e escale suas vendas com o LaranjaPay." },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "LaranjaPay" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "LaranjaPay - Pagamentos simples para operações modernas" },
      { name: "twitter:description", content: "Gateway de pagamentos com Pix, automação e controle para sua operação. Receba, gerencie funis e escale suas vendas com o LaranjaPay." },
      { property: "og:image", content: "https://laranja.site/og-image.png" },
      { property: "og:image:width", content: "1731" },
      { property: "og:image:height", content: "909" },
      { name: "twitter:image", content: "https://laranja.site/og-image.png" },
    ],
    links: [
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Sora:wght@500;600;700;800&family=Syne:wght@800&family=DM+Sans:wght@400;500&family=Bebas+Neue&family=Jost:wght@300;400;500;600&family=Cormorant+Garamond:wght@400;600&family=Figtree:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;700&display=swap",
      },
      {
        // Geist / Geist Mono — usada só no painel cinematográfico (/app, /admin, /auth,
        // termos/privacidade/docs), via o escopo .lp-cinematic em styles.css.
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Geist:wght@300..700&family=Geist+Mono:wght@300..600&display=swap",
      },
      {
        rel: "stylesheet",
        href: appCss,
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient, maintenance, role } = Route.useRouteContext();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const inAllowlist = MAINTENANCE_ALLOWLIST.some(
    (p) => pathname === p || pathname.startsWith(p + "/"),
  );
  const blocked = maintenance && role !== "admin" && !inAllowlist;

  return (
    <QueryClientProvider client={queryClient}>
      {blocked ? (
        <MaintenanceScreen />
      ) : (
        // Required: nested routes render here. Removing <Outlet /> breaks all child routes.
        <Outlet />
      )}
      <Toaster richColors position="top-right" />
      {/* Fora do gate de manutenção: o banner precisa existir nos dois estados,
          senão quem cai na tela de manutenção nunca escolhe e o gtag fica preso
          em "negado" para sempre. */}
      <ConsentBanner />
    </QueryClientProvider>
  );
}
