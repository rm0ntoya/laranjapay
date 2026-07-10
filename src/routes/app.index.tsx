import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowDownRight,
  Receipt,
  Link2,
  Eye,
  EyeOff,
  Percent,
  RefreshCcw,
} from "lucide-react";
import { formatBRL, formatDateLong } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { TransactionRow } from "@/components/app/TransactionRow";
import { useTransfer, SacarAgoraModal } from "@/components/app/TransferModals";
import { PrimeirosPassos } from "@/components/app/PrimeirosPassos";
import { AutoWithdrawWidget } from "@/components/app/AutoWithdrawWidget";
import { TopVendedoresCard } from "@/components/app/TopVendedoresCard";
import { WebPushOptIn } from "@/components/app/WebPushOptIn";
import { getDashboardFn } from "@/lib/api/dashboard.functions";
import { PageHeader } from "@/components/ui-pro/PageHeader";
import { StatCard } from "@/components/ui-pro/StatCard";
import { TrendChart, type TrendChartPoint } from "@/components/ui-pro/TrendChart";
import { SegmentedControl } from "@/components/ui-pro/SegmentedControl";
import { EmptyState } from "@/components/ui-pro/EmptyState";
import { SkeletonBlock, SkeletonCard, SkeletonText } from "@/components/ui-pro/SkeletonBlock";

export const Route = createFileRoute("/app/")({
  head: () => ({ meta: [{ title: "Início — LaranjaPay" }] }),
  loader: () => getDashboardFn(),
  component: Dashboard,
  pendingComponent: DashboardSkeleton,
  errorComponent: DashboardError,
});

const WALLET_LABELS = { asaas: "PIX Turbo", onlyup: "PIX Principal", ggpix: "PIX Plus" } as const;
const WALLET_GRID_COLS: Record<number, string> = { 1: "grid-cols-1", 2: "grid-cols-2", 3: "grid-cols-3" };

function Dashboard() {
  const { user, saldoPorCarteira, walletsEnabled, variacaoDia, statsHoje, trend, transacoes, autoWithdraw } = Route.useLoaderData();
  // Carteira "relevante" pro breakdown: ativa OU com saldo (desativada mas com
  // dinheiro parado nela ainda merece aparecer, só pra saque). Com 1 ou 0
  // relevantes, o breakdown é redundante com o saldo total — não mostra.
  const relevantWallets = (Object.keys(WALLET_LABELS) as Array<keyof typeof WALLET_LABELS>)
    .filter((key) => walletsEnabled[key] || saldoPorCarteira[key] > 0);
  const showWalletBreakdown = relevantWallets.length > 1;
  const [hidden, setHidden] = useState(false);
  const [hoje, setHoje] = useState("");
  const [range, setRange] = useState<"7" | "30">("7");
  const [sacarOpen, setSacarOpen] = useState(false);
  const { openSend, openReceive } = useTransfer();
  const recent = transacoes.slice(0, 5);

  useEffect(() => {
    setHoje(formatDateLong(new Date().toISOString()));
  }, []);

  const quickActions = [
    { onClick: openReceive, label: "Receber", icon: ArrowDownLeft, tint: "bg-success/15 text-success" },
    { onClick: openSend, label: "Enviar", icon: ArrowUpRight, tint: "bg-gradient-brand text-primary-foreground" },
    { to: "/app/cobrar-email", label: "Cobrar", icon: Receipt, tint: "bg-lp-orange/15 text-lp-orange-deep" },
    { to: "/app/links", label: "Link", icon: Link2, tint: "bg-lp-orange-light/20 text-lp-orange-deep" },
    {
      onClick: () => autoWithdraw && setSacarOpen(true),
      label: "Sacar agora",
      icon: ArrowDownRight,
      tint: "bg-success/15 text-success",
      disabled: !autoWithdraw,
    } as const,
  ] as const;

  // compact=true (banner de carteira única): sem o span especial pro item ímpar —
  // o grid-cols-5 do sm: pra cima já acomoda os 5 numa linha só.
  const renderQuickActions = (compact: boolean) =>
    quickActions.map((action, i) => {
      const Icon = action.icon;
      const isDisabled = "disabled" in action && action.disabled;
      const isLoneLast = !compact && i === quickActions.length - 1 && quickActions.length % 2 === 1;
      const cardCls = cn(
        "flex rounded-2xl border border-border bg-card p-4 text-left transition-[transform,box-shadow]",
        isLoneLast ? "col-span-2 flex-row items-center gap-4" : "flex-col items-start justify-between gap-6",
        isDisabled ? "cursor-not-allowed opacity-50" : "hover:-translate-y-0.5 hover:shadow-soft active:scale-[0.96]",
      );
      const inner = (
        <>
          <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${action.tint}`}>
            <Icon className="h-5 w-5" />
          </span>
          <span className="text-sm font-semibold text-foreground">{action.label}</span>
        </>
      );
      return "to" in action ? (
        <Link key={action.label} to={action.to} className={cardCls}>
          {inner}
        </Link>
      ) : (
        <button
          key={action.label}
          onClick={action.onClick}
          disabled={isDisabled}
          title={isDisabled ? "Configure sua chave PIX primeiro" : undefined}
          className={cardCls}
        >
          {inner}
        </button>
      );
    });

  const statCards = [
    { label: "Recebido hoje", value: formatBRL(statsHoje.recebidoHoje), icon: ArrowDownLeft, sub: "Cash-in de hoje" },
    { label: "Enviado hoje", value: formatBRL(statsHoje.enviadoHoje), icon: ArrowUpRight, sub: "Cash-out de hoje" },
    { label: "Cobranças pendentes", value: String(statsHoje.cobrancasPendentes), icon: Receipt, sub: "Aguardando pagamento" },
    { label: "Taxa média", value: formatPct(statsHoje.taxaMediaPct), icon: Percent, sub: "Últimos 30 dias" },
  ];

  const trendData: TrendChartPoint[] = (range === "7" ? trend.d7 : trend.d30).map((p) => ({
    date: p.date,
    value: p.value,
  }));
  const trendIsEmpty = trendData.every((p) => p.value === 0);

  return (
    <div className="space-y-6">
      <PageHeader title={`Olá, ${user.primeiroNome}`} subtitle={hoje} />

      <PrimeirosPassos />

      {showWalletBreakdown ? (
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          {/* Hero de saldo — com breakdown por carteira */}
          <div className="relative overflow-hidden rounded-3xl bg-gradient-brand p-6 text-primary-foreground shadow-glow-mint sm:p-7">
            <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-primary-foreground/10 blur-2xl" />
            <div className="relative">
              <div className="flex items-center justify-between">
                <p className="text-sm text-primary-foreground/80">Saldo disponível</p>
                <button
                  onClick={() => setHidden((v) => !v)}
                  aria-label={hidden ? "Mostrar saldo" : "Ocultar saldo"}
                  className="relative grid h-9 w-9 place-items-center rounded-full bg-primary-foreground/15 text-primary-foreground transition-colors after:absolute after:-inset-1 hover:bg-primary-foreground/25"
                >
                  {hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              <p className="mt-2 text-4xl font-bold tabular-nums sm:text-5xl">
                {hidden ? "R$ ••••••" : formatBRL(user.saldo)}
              </p>

              <VariacaoDia hidden={hidden} variacaoDia={variacaoDia} />

              <div className={cn("mt-5 grid gap-3", WALLET_GRID_COLS[relevantWallets.length] ?? "grid-cols-3")}>
                {relevantWallets.map((key) => (
                  <div key={key} className="min-w-0 rounded-2xl bg-primary-foreground/10 px-4 py-3">
                    <p className="truncate text-xs text-primary-foreground/70">{WALLET_LABELS[key]}</p>
                    <p className="mt-1 truncate text-lg font-semibold tabular-nums">
                      {hidden ? "R$ •••" : formatBRL(saldoPorCarteira[key])}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">{renderQuickActions(false)}</div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Hero de saldo — banner compacto, uma carteira só (ou nenhuma) relevante */}
          <div className="relative overflow-hidden rounded-3xl bg-gradient-brand px-6 py-5 text-primary-foreground shadow-glow-mint sm:px-7">
            <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-primary-foreground/10 blur-2xl" />
            <div className="relative flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm text-primary-foreground/80">Saldo disponível</p>
                  <button
                    onClick={() => setHidden((v) => !v)}
                    aria-label={hidden ? "Mostrar saldo" : "Ocultar saldo"}
                    className="relative grid h-7 w-7 place-items-center rounded-full bg-primary-foreground/15 text-primary-foreground transition-colors after:absolute after:-inset-1 hover:bg-primary-foreground/25"
                  >
                    {hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
                <p className="mt-1 text-3xl font-bold tabular-nums sm:text-4xl">
                  {hidden ? "R$ ••••••" : formatBRL(user.saldo)}
                </p>
              </div>
              <VariacaoDia hidden={hidden} variacaoDia={variacaoDia} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">{renderQuickActions(true)}</div>
        </div>
      )}

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {statCards.map((s) => (
          <StatCard key={s.label} label={s.label} value={s.value} sub={s.sub} icon={s.icon} />
        ))}
      </div>

      {/* Saque automático */}
      <AutoWithdrawWidget autoWithdraw={autoWithdraw} />

      {/* Tendência de recebimentos */}
      <div className="rounded-2xl border border-border bg-card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 px-1">
          <div>
            <h2 className="text-base font-semibold text-foreground">Recebimentos</h2>
            <p className="text-xs text-muted-foreground">Evolução dos valores recebidos no período</p>
          </div>
          <SegmentedControl
            aria-label="Período do gráfico de recebimentos"
            size="sm"
            value={range}
            onChange={setRange}
            options={[
              { value: "7", label: "7 dias" },
              { value: "30", label: "30 dias" },
            ]}
          />
        </div>
        {trendIsEmpty ? (
          <EmptyState
            variant="inbox"
            title="Sem recebimentos no período"
            description="Assim que você receber um pagamento, o gráfico aparece aqui."
          />
        ) : (
          <TrendChart data={trendData} valueFormatter={formatBRL} label="Recebido" height={240} />
        )}
      </div>

      {/* Atividade recente */}
      <div className="rounded-2xl border border-border bg-card p-4">
        <div className="mb-2 flex items-center justify-between px-2">
          <h2 className="text-base font-semibold text-foreground">Atividade recente</h2>
          <Link to="/app/extrato" className="text-sm font-medium text-lp-orange hover:underline">
            Ver tudo
          </Link>
        </div>
        {recent.length === 0 ? (
          <EmptyState
            variant="inbox"
            title="Nenhuma transação ainda"
            description="Suas transações aparecerão aqui assim que você receber ou enviar um pagamento."
            action={
              <button
                onClick={openReceive}
                className="rounded-full bg-lp-orange px-4 py-2 text-sm font-semibold text-primary-foreground transition-[background-color,transform] hover:bg-lp-orange-deep active:scale-[0.96]"
              >
                Receber agora
              </button>
            }
          />
        ) : (
          <div className="divide-y divide-border/70">
            {recent.map((tx) => (
              <TransactionRow key={tx.id} tx={tx} />
            ))}
          </div>
        )}
      </div>

      <TopVendedoresCard />

      {autoWithdraw && (
        <SacarAgoraModal open={sacarOpen} onClose={() => setSacarOpen(false)} autoWithdraw={autoWithdraw} />
      )}
      <WebPushOptIn />
    </div>
  );
}

function VariacaoDia({
  hidden,
  variacaoDia,
}: {
  hidden: boolean;
  variacaoDia: { valor: number; pct: number; direction: "up" | "down" };
}) {
  const DeltaIcon = variacaoDia.direction === "down" ? ArrowDownRight : ArrowUpRight;
  const sign = variacaoDia.valor >= 0 ? "+" : "−";
  return (
    <p className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-primary-foreground/90">
      <DeltaIcon className="h-4 w-4" aria-hidden="true" />
      {hidden
        ? "••• hoje"
        : `${sign} ${formatBRL(Math.abs(variacaoDia.valor))} hoje (${sign}${Math.abs(variacaoDia.pct).toFixed(1)}%)`}
    </p>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <SkeletonBlock variant="line" width={220} height="1.75rem" />
        <SkeletonBlock variant="line" width={160} height="0.875rem" />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="rounded-3xl border border-border bg-card p-6">
          <SkeletonBlock variant="line" width="40%" height="0.875rem" className="mb-3" />
          <SkeletonBlock variant="line" width="60%" height="2.5rem" className="mb-4" />
          <div className="grid grid-cols-2 gap-3">
            <SkeletonBlock height={64} />
            <SkeletonBlock height={64} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <SkeletonBlock key={i} height={96} className="rounded-2xl" />
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <SkeletonCard key={i} />
        ))}
      </div>

      <div className="rounded-2xl border border-border bg-card p-4">
        <SkeletonBlock variant="line" width="30%" height="1.25rem" className="mb-4" />
        <SkeletonBlock height={200} />
      </div>

      <div className="rounded-2xl border border-border bg-card p-4">
        <SkeletonBlock variant="line" width="30%" height="1.25rem" className="mb-4" />
        <SkeletonText lines={5} />
      </div>
    </div>
  );
}

function DashboardError({ reset }: { reset: () => void }) {
  const router = useRouter();
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <p className="text-sm text-muted-foreground">Não foi possível carregar o painel.</p>
      <button
        onClick={() => {
          router.invalidate();
          reset();
        }}
        className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-lp-orange px-4 py-2 text-sm font-semibold text-primary-foreground transition-[background-color,transform] hover:bg-lp-orange-deep active:scale-[0.96]"
      >
        <RefreshCcw className="h-4 w-4" /> Tentar novamente
      </button>
    </div>
  );
}

function formatPct(value: number): string {
  return `${value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
}
