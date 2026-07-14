import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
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
import { formatBRL, formatDateLong, formatTime, type Transacao } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { useTransfer, SacarAgoraModal } from "@/components/app/TransferModals";
import { PrimeirosPassos } from "@/components/app/PrimeirosPassos";
import { AutoWithdrawWidget } from "@/components/app/AutoWithdrawWidget";
import { TopVendedoresCard } from "@/components/app/TopVendedoresCard";
import { WebPushOptIn } from "@/components/app/WebPushOptIn";
import { getDashboardFn } from "@/lib/api/dashboard.functions";
import { GlassCard, GlassStat, SectionLabel, Banner } from "@/components/ui-pro/glass";
import { SkeletonBlock, SkeletonCard, SkeletonText } from "@/components/ui-pro/SkeletonBlock";

export const Route = createFileRoute("/app/")({
  head: () => ({ meta: [{ title: "Início — LaranjaPay" }] }),
  loader: () => getDashboardFn(),
  component: Dashboard,
  pendingComponent: DashboardSkeleton,
  errorComponent: DashboardError,
});

/** Rótulos de carteira voltados ao usuário — o nome do provedor (onlyup/ggpix) nunca vaza. */
const WALLET_LABELS = { onlyup: "PIX Principal", ggpix: "PIX Plus" } as const;

const container = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.04 } },
};
const item = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: "easeOut" as const } },
};

function Dashboard() {
  const { user, saldoPorCarteira, variacaoDia, statsHoje, trend, transacoes, autoWithdraw } = Route.useLoaderData();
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
    { onClick: openReceive, label: "Receber", icon: ArrowDownLeft, tint: "bg-emerald-500/15 text-emerald-400" },
    { onClick: openSend, label: "Enviar", icon: ArrowUpRight, tint: "bg-gradient-brand text-primary-foreground" },
    { to: "/app/cobrar-email", label: "Cobrar", icon: Receipt, tint: "bg-[#ff6a00]/15 text-[#ff8a3d]" },
    { to: "/app/links", label: "Link", icon: Link2, tint: "bg-[#ffb566]/15 text-[#ffb566]" },
    {
      onClick: () => autoWithdraw && setSacarOpen(true),
      label: "Sacar agora",
      icon: ArrowDownRight,
      tint: "bg-emerald-500/15 text-emerald-400",
      disabled: !autoWithdraw,
    } as const,
  ] as const;

  const statCards = [
    { label: "Recebido hoje", value: formatBRL(statsHoje.recebidoHoje), icon: ArrowDownLeft, sub: "Cash-in de hoje" },
    { label: "Enviado hoje", value: formatBRL(statsHoje.enviadoHoje), icon: ArrowUpRight, sub: "Cash-out de hoje" },
    { label: "Cobranças pendentes", value: String(statsHoje.cobrancasPendentes), icon: Receipt, sub: "Aguardando pagamento" },
    { label: "Taxa média", value: formatPct(statsHoje.taxaMediaPct), icon: Percent, sub: "Últimos 30 dias" },
  ];

  const trendData = (range === "7" ? trend.d7 : trend.d30).map((p) => ({ date: p.date, value: p.value }));

  return (
    <motion.div variants={container} initial="hidden" animate="show" className="mx-auto max-w-6xl space-y-6 text-white">
      <motion.div variants={item}>
        <SectionLabel>Painel</SectionLabel>
        <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance text-white">
          Olá, {user.primeiroNome} 👋
        </h2>
        {hoje && <p className="mt-1 text-sm text-white/45">{hoje}</p>}
      </motion.div>

      <motion.div variants={item}>
        <PrimeirosPassos />
      </motion.div>

      {/* Hero de saldo */}
      <motion.div
        variants={item}
        className="relative isolate overflow-hidden rounded-3xl border border-white/[0.08] bg-[#0b0704]/60 p-6 backdrop-blur-xl sm:p-7"
      >
        <div className="pointer-events-none absolute -right-16 -top-16 -z-10 h-56 w-56 rounded-full bg-[#ff6a00]/25 blur-3xl" />
        <div className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-br from-[#0b0704]/40 via-transparent to-[#0b0704]/70" />

        <div className="flex items-center justify-between">
          <SectionLabel className="text-white/50">Saldo disponível</SectionLabel>
          <button
            onClick={() => setHidden((v) => !v)}
            aria-label={hidden ? "Mostrar saldo" : "Ocultar saldo"}
            className="grid h-10 w-10 place-items-center rounded-full bg-white/[0.06] text-white/70 transition-[background-color,color,transform] duration-150 hover:bg-white/[0.12] hover:text-white active:scale-[0.96]"
          >
            {hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>

        <p className="mt-2.5 text-4xl font-semibold tabular-nums tracking-tight sm:text-5xl">
          {hidden ? "R$ ••••••" : formatBRL(user.saldo)}
        </p>

        <VariacaoDia hidden={hidden} variacaoDia={variacaoDia} />

        <div className="mt-5 grid grid-cols-2 gap-3">
          {(Object.keys(WALLET_LABELS) as Array<keyof typeof WALLET_LABELS>).map((key) => (
            <div key={key} className="min-w-0 rounded-2xl border border-white/[0.06] bg-white/[0.03] px-4 py-3">
              <p className="truncate font-mono text-[10px] uppercase tracking-[0.14em] text-white/45">
                {WALLET_LABELS[key]}
              </p>
              <p className="mt-1 truncate text-lg font-semibold tabular-nums">
                {hidden ? "R$ •••" : formatBRL(saldoPorCarteira[key])}
              </p>
            </div>
          ))}
        </div>
      </motion.div>

      {/* Ações rápidas */}
      <motion.div variants={item} className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {quickActions.map((action) => {
          const Icon = action.icon;
          const isDisabled = "disabled" in action && action.disabled;
          const cardCls = cn(
            "group flex min-h-[104px] flex-col items-start justify-between gap-5 rounded-2xl border border-white/[0.08] bg-black/40 p-4 text-left backdrop-blur-xl transition-transform",
            isDisabled ? "cursor-not-allowed opacity-40" : "hover:-translate-y-0.5 active:scale-[0.96]",
          );
          const inner = (
            <>
              <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${action.tint}`}>
                <Icon className="h-5 w-5" />
              </span>
              <span className="text-sm font-semibold text-white">{action.label}</span>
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
        })}
      </motion.div>

      {/* Stat cards */}
      <motion.div variants={item} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {statCards.map((s) => {
          const Icon = s.icon;
          return (
            <GlassStat
              key={s.label}
              label={s.label}
              value={s.value}
              hint={s.sub}
              icon={<Icon className="h-4 w-4" />}
            />
          );
        })}
      </motion.div>

      {/* Saque automático (wiring real preservado) */}
      <motion.div variants={item}>
        <AutoWithdrawWidget autoWithdraw={autoWithdraw} />
      </motion.div>

      {/* Tendência de recebimentos */}
      <motion.div variants={item}>
        <GraficoRecebimentos data={trendData} range={range} onRangeChange={setRange} />
      </motion.div>

      {/* Atividade recente */}
      <motion.div variants={item}>
        <GlassCard>
          <div className="mb-2 flex items-center justify-between">
            <SectionLabel>Atividade recente</SectionLabel>
            <Link
              to="/app/extrato"
              className="font-mono text-[12px] uppercase tracking-[0.06em] text-[#ff8a3d] hover:underline"
            >
              Ver tudo
            </Link>
          </div>
          {recent.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-12 text-center">
              <p className="text-sm text-white/50">Nenhuma transação ainda</p>
              <button
                onClick={openReceive}
                className="rounded-full bg-gradient-brand px-4 py-2 text-sm font-semibold text-primary-foreground transition-transform active:scale-[0.96]"
              >
                Receber agora
              </button>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.05]">
              {recent.map((tx) => (
                <AtividadeRow key={tx.id} tx={tx} />
              ))}
            </div>
          )}
        </GlassCard>
      </motion.div>

      {/* Top vendedores (wiring real preservado) */}
      <motion.div variants={item}>
        <TopVendedoresCard />
      </motion.div>

      {/* Banner cinematográfico "alto padrão" */}
      <motion.div variants={item}>
        <Banner
          src="/images/painel-elite.png"
          alt="Retratos de figuras icônicas em referência aos grandes negócios que já operam com a LaranjaPay"
        >
          <SectionLabel className="text-[#ff8a3d]">Alto padrão</SectionLabel>
          <h3 className="text-2xl font-medium tracking-tight text-white sm:text-3xl">
            Quem manda em volume,
            <br />
            já roda na LaranjaPay
          </h3>
          <p className="max-w-sm text-[14px] leading-relaxed text-white/60">
            Do primeiro PIX aos milhões — a mesma infraestrutura que segura os grandes nomes.
          </p>
        </Banner>
      </motion.div>

      {autoWithdraw && (
        <SacarAgoraModal open={sacarOpen} onClose={() => setSacarOpen(false)} autoWithdraw={autoWithdraw} />
      )}
      <WebPushOptIn />
    </motion.div>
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
    <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium tabular-nums text-white/80">
      <DeltaIcon className="h-4 w-4 text-[#ff8a3d]" aria-hidden="true" />
      {hidden
        ? "••• hoje"
        : `${sign} ${formatBRL(Math.abs(variacaoDia.valor))} hoje (${sign}${Math.abs(variacaoDia.pct).toFixed(1)}%)`}
    </p>
  );
}

const statusLabel: Record<Transacao["status"], { txt: string; cls: string }> = {
  concluido: { txt: "Concluído", cls: "text-emerald-400" },
  pendente: { txt: "Pendente", cls: "text-[#ffb566]" },
  falhou: { txt: "Falhou", cls: "text-red-400" },
};

function AtividadeRow({ tx }: { tx: Transacao }) {
  const entrada = tx.tipo === "recebido";
  const Icon = entrada ? ArrowDownLeft : ArrowUpRight;
  const st = statusLabel[tx.status];
  return (
    <Link
      to="/app/extrato/$id"
      params={{ id: tx.id }}
      className="flex items-center gap-3 rounded-xl px-1 py-3 transition-colors hover:bg-white/[0.03]"
    >
      <span
        className={cn(
          "grid h-10 w-10 shrink-0 place-items-center rounded-xl",
          entrada ? "bg-emerald-500/15 text-emerald-400" : "bg-white/[0.06] text-white/60",
        )}
      >
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-white">{tx.contraparte}</p>
        <p className="truncate text-[12px] text-white/40">
          {tx.descricao ? `${tx.descricao} · ` : ""}
          {formatTime(tx.data)}
        </p>
      </div>
      <div className="text-right">
        <p className={cn("text-sm font-semibold tabular-nums", entrada ? "text-emerald-400" : "text-white")}>
          {entrada ? "+" : "−"} {formatBRL(tx.valor)}
        </p>
        <p className={cn("font-mono text-[10px] uppercase tracking-[0.08em]", st.cls)}>{st.txt}</p>
      </div>
    </Link>
  );
}

const CHART_W = 720;
const CHART_H = 240;
const CHART_PAD = { top: 16, right: 8, bottom: 24, left: 8 };

function buildChartPaths(points: { value: number }[]) {
  const innerW = CHART_W - CHART_PAD.left - CHART_PAD.right;
  const innerH = CHART_H - CHART_PAD.top - CHART_PAD.bottom;
  const max = Math.max(...points.map((p) => p.value), 1);
  const stepX = innerW / Math.max(points.length - 1, 1);
  const coords = points.map((p, i) => {
    const x = CHART_PAD.left + i * stepX;
    const y = CHART_PAD.top + innerH - (p.value / max) * innerH;
    return [x, y] as const;
  });
  const line = coords.map(([x, y], i) => `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const last = coords[coords.length - 1];
  const first = coords[0];
  const area = `${line} L ${last[0].toFixed(1)} ${CHART_PAD.top + innerH} L ${first[0].toFixed(1)} ${CHART_PAD.top + innerH} Z`;
  return { line, area, max };
}

function GraficoRecebimentos({
  data,
  range,
  onRangeChange,
}: {
  data: { date: string; value: number }[];
  range: "7" | "30";
  onRangeChange: (r: "7" | "30") => void;
}) {
  const { line, area, max } = useMemo(() => buildChartPaths(data), [data]);
  const total = data.reduce((s, p) => s + p.value, 0);
  const isEmpty = data.every((p) => p.value === 0);

  return (
    <GlassCard>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <SectionLabel>Recebimentos</SectionLabel>
          <p className="mt-1 text-xl font-semibold tabular-nums">{formatBRL(total)}</p>
          <p className="text-[12px] tabular-nums text-white/40">no período · pico {formatBRL(max)}</p>
        </div>
        <div className="flex rounded-xl border border-white/[0.08] bg-white/[0.02] p-1">
          {(["7", "30"] as const).map((r) => (
            <button
              key={r}
              onClick={() => onRangeChange(r)}
              className={cn(
                "rounded-lg px-3 py-1.5 font-mono text-[12px] uppercase tracking-[0.06em] transition-colors",
                range === r ? "bg-white text-black" : "text-white/50 hover:text-white",
              )}
            >
              {r} dias
            </button>
          ))}
        </div>
      </div>

      {isEmpty ? (
        <div className="flex h-56 flex-col items-center justify-center gap-1 text-center">
          <p className="text-sm text-white/50">Sem recebimentos no período</p>
          <p className="text-[12px] text-white/35">Assim que você receber um pagamento, o gráfico aparece aqui.</p>
        </div>
      ) : (
        <svg viewBox={`0 0 ${CHART_W} ${CHART_H}`} className="h-56 w-full" preserveAspectRatio="none">
          <defs>
            <linearGradient id="grad-receb" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ff6a00" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#ff6a00" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75].map((f) => (
            <line
              key={f}
              x1={CHART_PAD.left}
              x2={CHART_W - CHART_PAD.right}
              y1={CHART_PAD.top + (CHART_H - CHART_PAD.top - CHART_PAD.bottom) * f}
              y2={CHART_PAD.top + (CHART_H - CHART_PAD.top - CHART_PAD.bottom) * f}
              stroke="rgba(255,255,255,0.05)"
              strokeWidth="1"
            />
          ))}
          <path d={area} fill="url(#grad-receb)" />
          <path
            d={line}
            fill="none"
            stroke="#ff8a3d"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}
    </GlassCard>
  );
}

function DashboardSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="space-y-2">
        <SkeletonBlock variant="line" width={220} height="1.75rem" />
        <SkeletonBlock variant="line" width={160} height="0.875rem" />
      </div>

      <SkeletonBlock variant="rect" height={200} className="rounded-3xl" />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <SkeletonBlock key={i} height={104} className="rounded-2xl" />
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <SkeletonCard key={i} />
        ))}
      </div>

      <SkeletonBlock variant="rect" height={280} className="rounded-3xl" />

      <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-5">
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
      <p className="text-sm text-white/55">Não foi possível carregar o painel.</p>
      <button
        onClick={() => {
          router.invalidate();
          reset();
        }}
        className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-gradient-brand px-4 py-2 text-sm font-semibold text-primary-foreground transition-transform active:scale-[0.96]"
      >
        <RefreshCcw className="h-4 w-4" /> Tentar novamente
      </button>
    </div>
  );
}

function formatPct(value: number): string {
  return `${value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
}
