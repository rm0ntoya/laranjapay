import { useState, useCallback, useLayoutEffect, type ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Home,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  Receipt,
  BarChart3,
  Users,
  ShieldCheck,
  HelpCircle,
  Bell,
  MoreHorizontal,
  LogOut,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Link2,
  Headset,
  Package,
  Code2,
  Trophy,
  Gift,
  Zap,
  Workflow,
  Mail,
  MessageCircle,
  BellRing,
  Smartphone,
  BookOpen,
  FileText,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { SidebarNavGroups, type SidebarNavGroup } from "@/components/ui/sidebar-nav";
import { listarNotificacoesFn, marcarLidaFn } from "@/lib/api/notificacoes.functions";
import { logoutFn } from "@/lib/api/auth.functions";
import { getPartnerStatusFn } from "@/lib/api/partner.functions";
import { useIdleTimeout, clearRememberMe } from "@/hooks/useIdleTimeout";
import { isStandalonePWA } from "@/lib/pwa";
import { ImpersonationBanner } from "@/components/ImpersonationBanner";
import { touchSessionFn } from "@/lib/api/session.functions";
import { VerificationBanner } from "@/components/app/VerificationBanner";
import { WhatsappPromptBanner } from "@/components/app/WhatsappPromptBanner";
import { TransferProvider, useTransfer } from "@/components/app/TransferModals";
import { ManagerDialog } from "@/components/app/ManagerDialog";
import { MetaWidget } from "@/components/app/MetaWidget";
import { ProfileMenu } from "@/components/app/ProfileMenu";
import laranjaPayLogo from "@/assets/laranajapay-logo.png";
import laranjaPayLogoDark from "@/assets/laranajapay-logo-dark.png";
import laranjaPayIcon from "@/assets/laranajapay-icon.png";

type NavAction = "send" | "receive";

const NAV: {
  to: string;
  label: string;
  icon: typeof Home;
  exact?: boolean;
  action?: NavAction;
}[] = [
  { to: "/app", label: "Início", icon: Home, exact: true },
  { to: "/app/receber", label: "Receber", icon: ArrowDownLeft, action: "receive" },
  { to: "/app/enviar", label: "Enviar", icon: ArrowUpRight, action: "send" },
  { to: "/app/saque-automatico", label: "Saque Automático", icon: Zap },
  { to: "/app/transferir", label: "Transferir", icon: ArrowLeftRight },
  { to: "/app/links", label: "Link de pagamento", icon: Link2 },
  { to: "/app/cobrar-email", label: "Cobrar por Email", icon: Mail },
  { to: "/app/cobrar-whatsapp", label: "Cobrar por WhatsApp", icon: MessageCircle },
  { to: "/app/boletos", label: "Boletos", icon: FileText },
  { to: "/app/produtos", label: "Produtos", icon: Package },
  { to: "/app/meus-fluxos", label: "Meus Fluxos", icon: Workflow },
  { to: "/app/extrato", label: "Extrato", icon: Receipt },
  { to: "/app/relatorios", label: "Relatórios", icon: BarChart3 },
  { to: "/app/inscritos", label: "Inscritos", icon: Users },
  { to: "/app/contatos", label: "Contatos", icon: Users },
  { to: "/app/conquistas", label: "Conquistas", icon: Trophy },
  { to: "/app/afiliados", label: "Afiliados", icon: Gift },
  { to: "/app/api", label: "API", icon: Code2 },
  { to: "/app/config/lembretes", label: "Lembretes de Cobrança", icon: BellRing },
  { to: "/app/config/whatsapp", label: "Meu WhatsApp", icon: Smartphone },
  { to: "/app/config/seguranca", label: "Segurança", icon: ShieldCheck },
  { to: "/app/ajuda", label: "Ajuda", icon: HelpCircle },
];

const PAGE_TITLES: Record<string, string> = {
  "/app": "Início",
  "/app/receber": "Receber",
  "/app/enviar": "Enviar",
  "/app/sacar": "Sacar",
  "/app/saque-automatico": "Saque Automático",
  "/app/transferir": "Transferir",
  "/app/links": "Link de pagamento",
  "/app/cobrar-email": "Cobrar por Email",
  "/app/cobrar-whatsapp": "Cobrar por WhatsApp",
  "/app/boletos": "Boletos",
  "/app/produtos": "Produtos",
  "/app/meus-fluxos": "Meus Fluxos",
  "/app/extrato": "Extrato",
  "/app/relatorios": "Relatórios",
  "/app/inscritos": "Inscritos",
  "/app/contatos": "Contatos",
  "/app/conquistas": "Conquistas",
  "/app/api": "API",
  "/app/config/lembretes": "Lembretes de Cobrança",
  "/app/config/whatsapp": "Meu WhatsApp",
  "/app/config/seguranca": "Segurança",
  "/app/ajuda": "Ajuda",
  "/app/docs-parceiro": "Documentação Parceiro",
};

function NotificationBell() {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();

  const { data: items = [] } = useQuery({
    queryKey: ["notificacoes"],
    queryFn: () => listarNotificacoesFn(),
  });

  const marcarLida = useMutation({
    mutationFn: (id: string) => marcarLidaFn({ data: { id } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notificacoes"] });
    },
  });

  const unread = items.filter((n) => !n.lida).length;

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label="Notificações"
        className="relative grid h-11 w-11 place-items-center rounded-xl text-foreground/70 transition-colors hover:bg-muted hover:text-foreground"
      >
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute right-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-50 mt-2 w-[320px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-border bg-popover shadow-elevated">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <p className="text-sm font-semibold text-foreground">Notificações</p>
              <button
                onClick={() => {
                  for (const n of items) {
                    if (!n.lida) marcarLida.mutate(n.id);
                  }
                }}
                className="text-xs font-medium text-lp-orange hover:underline"
              >
                Marcar todas como lidas
              </button>
            </div>
            {items.length === 0 ? (
              <div className="grid place-items-center gap-2 px-4 py-10 text-center">
                <Bell className="h-8 w-8 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">Nenhuma notificação ainda.</p>
              </div>
            ) : (
              <ul className="max-h-80 overflow-y-auto">
                {items.map((n) => (
                  <li key={n.id}>
                    <button
                      onClick={() => marcarLida.mutate(n.id)}
                      className={cn(
                        "flex w-full flex-col gap-0.5 border-b border-border px-4 py-3 text-left transition-colors hover:bg-muted/60",
                        !n.lida && "bg-lp-orange-light/10",
                      )}
                    >
                      <span className={cn("text-sm", n.lida ? "font-medium text-foreground/80" : "font-semibold text-foreground")}>{n.titulo}</span>
                      <span className="text-xs text-muted-foreground">{n.mensagem}</span>
                      <span className="mt-0.5 text-[11px] text-muted-foreground">{n.tempo}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function Shell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const title = PAGE_TITLES[pathname] ?? "LaranjaPay";
  // O painel agora é sempre escuro (redesign cinematográfico) — força a classe
  // 'dark' independente de preferência salva, sem toggle claro/escuro.
  useLayoutEffect(() => {
    document.documentElement.classList.add("dark");
  }, []);
  const dark = true;
  const { openSend, openReceive } = useTransfer();
  const [moreOpen, setMoreOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [managerOpen, setManagerOpen] = useState(false);
  const navigate = useNavigate();

  const PARTNER_NAV_ITEM = { to: "/app/docs-parceiro", label: "Documentação Parceiro", icon: BookOpen };
  const { data: partnerStatus } = useQuery({
    queryKey: ["partner-status"],
    queryFn: () => getPartnerStatusFn(),
    staleTime: 5 * 60_000,
  });
  const partnerEnabled = partnerStatus?.enabled ?? false;

  // Informa ao servidor se estamos rodando como PWA instalado e recebe de volta o modo da
  // sessão + a preferência de logout automático. Roda uma vez por carregamento: é o que
  // migra quem já estava logado antes da feature e corrige quem instalou o app depois.
  const { data: sessionInfo } = useQuery({
    queryKey: ["session-info"],
    queryFn: () => touchSessionFn({ data: { standalone: isStandalonePWA() } }),
    staleTime: Infinity,
    retry: false,
  });

  const runAction = (action: NavAction) => (action === "send" ? openSend() : openReceive());

  const navGroups: SidebarNavGroup[] = [
    {
      items: NAV.filter((n) => ["/app", "/app/receber", "/app/enviar", "/app/transferir", "/app/saque-automatico"].includes(n.to)).map(
        ({ to, label, icon, exact, action }) =>
          action ? { to, label, icon, onClick: () => runAction(action) } : { to, label, icon, exact },
      ),
    },
    {
      heading: "Vendas",
      items: NAV.filter((n) => ["/app/links", "/app/cobrar-email", "/app/cobrar-whatsapp", "/app/boletos", "/app/produtos", "/app/meus-fluxos", "/app/extrato", "/app/relatorios", "/app/inscritos"].includes(n.to)),
    },
    {
      heading: "Comunidade",
      items: NAV.filter((n) => ["/app/contatos", "/app/conquistas", "/app/afiliados"].includes(n.to)),
    },
    {
      heading: "Conta",
      items: [
        ...NAV.filter((n) => ["/app/api", "/app/config/lembretes", "/app/config/whatsapp", "/app/config/seguranca", "/app/ajuda"].includes(n.to)),
        ...(partnerEnabled ? [PARTNER_NAV_ITEM] : []),
      ],
    },
  ];

  const handleLogout = useCallback(async () => {
    clearRememberMe();
    await logoutFn();
    navigate({ to: "/" });
  }, [navigate]);

  const handleIdleLogout = useCallback(async () => {
    clearRememberMe();
    await logoutFn();
    navigate({ to: "/auth" });
  }, [navigate]);

  useIdleTimeout(handleIdleLogout, {
    mode: sessionInfo?.mode,
    enabled: sessionInfo?.autoLogout.enabled,
    minutes: sessionInfo?.autoLogout.minutes,
  });

  const sidebarW = collapsed ? "lg:w-[4.75rem]" : "lg:w-60";
  const contentPad = collapsed ? "lg:pl-[4.75rem]" : "lg:pl-60";

  return (
    <div className="lp-cinematic min-h-dvh bg-background">
      <ImpersonationBanner />
      {/* Desktop sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-white/[0.08] bg-black/40 backdrop-blur-xl transition-[width] duration-300 lg:flex",
          sidebarW,
        )}
      >
        <div className={cn("flex items-center px-3 py-5", collapsed ? "justify-center" : "justify-between pl-5")}>
          <Link to="/app" className="flex items-center gap-2">
            <img
              src={collapsed ? laranjaPayIcon : dark ? laranjaPayLogoDark : laranjaPayLogo}
              alt="LaranjaPay"
              className={cn("w-auto", collapsed ? "h-9" : "h-10")}
            />
          </Link>
          {!collapsed && (
            <button
              onClick={() => setCollapsed(true)}
              aria-label="Recolher menu"
              className="grid h-8 w-8 place-items-center rounded-lg text-foreground/60 hover:bg-muted hover:text-foreground"
            >
              <PanelLeftClose className="h-5 w-5" />
            </button>
          )}
        </div>

        {collapsed && (
          <button
            onClick={() => setCollapsed(false)}
            aria-label="Expandir menu"
            className="mx-auto mb-2 grid h-9 w-9 place-items-center rounded-lg text-foreground/60 hover:bg-muted hover:text-foreground"
          >
            <PanelLeftOpen className="h-5 w-5" />
          </button>
        )}

        <div className="flex-1 overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          <SidebarNavGroups groups={navGroups} collapsed={collapsed} />
        </div>
        <div className="space-y-1 border-t border-border p-3">
          <button
            onClick={() => setManagerOpen(true)}
            title={collapsed ? "Falar com gerente" : undefined}
            className={cn(
              "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-sidebar-foreground/80 transition-colors hover:bg-muted",
              collapsed && "justify-center px-0",
            )}
          >
            <Headset className="h-5 w-5 shrink-0 text-lp-orange" /> {!collapsed && "Falar com gerente"}
          </button>
          <button
            onClick={handleLogout}
            title={collapsed ? "Sair" : undefined}
            className={cn(
              "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-sidebar-foreground/80 transition-colors hover:bg-muted",
              collapsed && "justify-center px-0",
            )}
          >
            <LogOut className="h-5 w-5 shrink-0" /> {!collapsed && "Sair"}
          </button>
        </div>
      </aside>


      {/* Top bar */}
      <header
        className={cn(
          "sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-white/[0.08] bg-black/40 px-4 backdrop-blur-xl transition-[padding] duration-300",
          contentPad,
        )}
      >
        <div className="flex items-center gap-2 lg:pl-4">
          <img src={laranjaPayLogo} alt="LaranjaPay" className="h-7 w-auto lg:hidden" />
          <h1 className="text-lg font-semibold text-foreground">{title}</h1>
        </div>
        <div className="flex items-center gap-2">
          <MetaWidget />
          <NotificationBell />
          <ProfileMenu />
        </div>
      </header>

      {/* Main content */}
      <div className={cn("transition-[padding] duration-300", contentPad)}>
        <VerificationBanner />
        <WhatsappPromptBanner />
      </div>
      <main className={cn("px-4 pb-28 pt-6 transition-[padding] duration-300 lg:pb-12", contentPad)}>
        <div className="mx-auto max-w-6xl lg:px-4">{children}</div>
      </main>

      {/* Mobile bottom nav */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-white/[0.08] bg-black/70 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
        style={{ transform: "translateZ(0)" }}
      >
        <div className="mx-auto grid max-w-md grid-cols-5">
          <Link
            to="/app"
            activeOptions={{ exact: true }}
            className="flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-muted-foreground"
            activeProps={{ className: "!text-primary" }}
          >
            <span className="grid h-9 w-9 place-items-center rounded-full">
              <Home className="h-5 w-5" />
            </span>
            Início
          </Link>
          <button
            onClick={openReceive}
            className="flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-muted-foreground"
          >
            <span className="grid h-9 w-9 place-items-center rounded-full">
              <ArrowDownLeft className="h-5 w-5" />
            </span>
            Receber
          </button>
          <button
            onClick={openSend}
            className="flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-muted-foreground"
          >
            <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-brand text-primary-foreground shadow-glow-mint">
              <ArrowUpRight className="h-5 w-5" />
            </span>
            Enviar
          </button>
          <Link
            to="/app/extrato"
            className="flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-muted-foreground"
            activeProps={{ className: "!text-primary" }}
          >
            <span className="grid h-9 w-9 place-items-center rounded-full">
              <Receipt className="h-5 w-5" />
            </span>
            Extrato
          </Link>
          <button
            onClick={() => setMoreOpen(true)}
            className="flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-muted-foreground"
          >
            <span className="grid h-9 w-9 place-items-center rounded-full">
              <MoreHorizontal className="h-5 w-5" />
            </span>
            Mais
          </button>
        </div>
      </nav>

      {/* Mobile "Mais" sheet */}
      {moreOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-foreground/40" onClick={() => setMoreOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-3xl border-t border-white/[0.08] bg-[#0a0705] p-4 pb-8 shadow-elevated animate-in slide-in-from-bottom">
            <div className="sticky -top-4 -mt-4 mb-3 flex items-center justify-between bg-[#0a0705] pb-3 pt-4">
              <p className="text-sm font-semibold text-white">Mais opções</p>
              <button onClick={() => setMoreOpen(false)} aria-label="Fechar" className="grid h-9 w-9 place-items-center rounded-lg text-white/50 hover:bg-white/[0.06]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid gap-1">
              {[
                ...NAV.filter((n) => ["/app/saque-automatico", "/app/links", "/app/cobrar-email", "/app/cobrar-whatsapp", "/app/boletos", "/app/produtos", "/app/meus-fluxos", "/app/relatorios", "/app/inscritos", "/app/contatos", "/app/conquistas", "/app/afiliados", "/app/api", "/app/config/lembretes", "/app/config/whatsapp", "/app/config/seguranca", "/app/ajuda"].includes(n.to)),
                ...(partnerEnabled ? [PARTNER_NAV_ITEM] : []),
              ].map(
                ({ to, label, icon: Icon }) => (
                  <Link
                    key={to}
                    to={to}
                    onClick={() => setMoreOpen(false)}
                    className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-foreground hover:bg-muted"
                  >
                    <Icon className="h-5 w-5 text-lp-orange" /> {label}
                  </Link>
                ),
              )}
              <button
                onClick={() => {
                  setMoreOpen(false);
                  setManagerOpen(true);
                }}
                className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-foreground hover:bg-muted"
              >
                <Headset className="h-5 w-5 text-lp-orange" /> Falar com gerente
              </button>
              <button
                onClick={() => {
                  setMoreOpen(false);
                  handleLogout();
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-destructive hover:bg-muted"
              >
                <LogOut className="h-5 w-5" /> Sair
              </button>
            </div>
          </div>
        </div>
      )}

      <ManagerDialog open={managerOpen} onClose={() => setManagerOpen(false)} />
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <TransferProvider>
      <Shell>{children}</Shell>
    </TransferProvider>
  );
}
