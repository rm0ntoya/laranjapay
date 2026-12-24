import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { CheckCircle2, Clock, CreditCard, Hash, Receipt, RefreshCcw, TrendingUp, Wallet, XCircle } from "lucide-react";
import { formatBRL } from "@/lib/mock-data";
import { getRelatoriosFn, type PeriodoRelatorio } from "@/lib/api/relatorios.functions";
import { GlassCard } from "@/components/ui-pro/glass/GlassCard";
import { GlassStat } from "@/components/ui-pro/glass/GlassStat";
import { SectionLabel } from "@/components/ui-pro/glass/SectionLabel";
import { Banner } from "@/components/ui-pro/glass/Banner";
import { SkeletonBlock, SkeletonTableRows } from "@/components/ui-pro/SkeletonBlock";

export const Route = createFileRoute("/app/relatorios")({
  head: () => ({ meta: [{ title: "Relatórios — LaranjaPay" }] }),
  loader: () => getRelatoriosFn({ data: { dias: "30" } }),
  component: Relatorios,
  pendingComponent: RelatoriosSkeleton,
  errorComponent: RelatoriosError,
});

type RelatoriosData = Awaited<ReturnType<typeof getRelatoriosFn>>;
type ContraparteRow = RelatoriosData["topContrapartes"][number];

const WALLET_LABELS: Record<string, string> = { onlyup: "PIX Principal", ggpix: "PIX Plus" };
const ORIGEM_LABELS: Record<string, string> = {
  link: "Link de pagamento",
  cobranca: "Cobrança",
  api: "API",
  outro: "Outro",
};
const DONUT_COLORS = ["#ff6a00", "#ffb566", "#34d399", "#7dd3fc", "#a78bfa"];

function Relatorios() {
  const initialData = Route.useLoaderData();
  const [periodo, setPeriodo] = useState<PeriodoRelatorio>("30");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["relatorios", periodo],
    queryFn: () => getRelatoriosFn({ data: { dias: periodo } }),
    initialData: periodo === "30" ? initialData : undefined,
    staleTime: 15_000,
    retry: 1,
  });

  const showSkeleton = isLoading && !data;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <SectionLabel>Analytics</SectionLabel>
          <h2 className="mt-1.5 text-2xl font-medium tracking-tight text-white sm:text-3xl">Relatórios</h2>
          <p className="mt-1.5 text-sm text-white/55">Visão analítica das suas movimentações.</p>
        </div>
        <div className="inline-flex rounded-xl border border-white/[0.08] bg-white/[0.02] p-1" aria-label="Período do relatório" role="group">
          {(["7", "30", "90"] as PeriodoRelatorio[]).map((p) => (
            <button
              key={p}
              onClick={() => setPeriodo(p)}
              aria-pressed={periodo === p}
              className={`rounded-lg px-3.5 py-2 text-[13px] font-medium transition-colors ${
                periodo === p ? "bg-[#ff6a00] text-white" : "text-white/55 hover:text-white"
              }`}
            >
              {p} dias
            </button>
          ))}
        </div>
      </div>

      {showSkeleton ? (
        <RelatoriosBodySkeleton />
      ) : isError && !data ? (
        <InlineError onRetry={() => refetch()} />
      ) : data ? (
        <RelatoriosBody data={data} />
      ) : null}
    </div>
  );
}

function RelatoriosBody({ data }: { data: RelatoriosData }) {
  const trendPoints = data.receitaTrend;
  const trendIsEmpty = trendPoints.every((p) => p.value === 0);

  const walletItems = data.walletBreakdown.map((w, i) => ({
    key: w.provider,
    label: WALLET_LABELS[w.provider] ?? w.provider,
    valor: w.valor,
    color: DONUT_COLORS[i % DONUT_COLORS.length],
  }));
  const origemItems = data.origemBreakdown.map((o, i) => ({
    key: o.origem,
    label: ORIGEM_LABELS[o.origem] ?? o.origem,
    valor: o.valor,
    color: DONUT_COLORS[i % DONUT_COLORS.length],
  }));
  const walletTotal = walletItems.reduce((s, w) => s + w.valor, 0);
  const origemTotal = origemItems.reduce((s, o) => s + o.valor, 0);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-6"
    >
      {/* Stats principais */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <GlassStat label="Volume movimentado" value={formatBRL(data.summary.volume)} icon={<TrendingUp className="h-4 w-4" />} />
        <GlassStat label="Taxas pagas" value={formatBRL(data.summary.taxas)} icon={<Receipt className="h-4 w-4" />} />
        <GlassStat label="Ticket médio" value={formatBRL(data.summary.ticketMedio)} icon={<Wallet className="h-4 w-4" />} />
        <GlassStat label="Transações" value={String(data.summary.totalTransacoes)} icon={<Hash className="h-4 w-4" />} />
      </div>

      {/* Receita no período */}
      <GlassCard>
        <p className="text-sm font-semibold text-white">Receita no período</p>
        <p className="mt-0.5 text-[13px] text-white/45">Evolução dos valores recebidos (cash-in)</p>
        <div className="mt-4">
          {trendIsEmpty ? (
            <div className="flex flex-col items-center gap-2 py-14 text-center">
              <p className="text-sm text-white/50">Sem receita no período</p>
              <p className="max-w-xs text-[12.5px] text-white/35">
                Assim que você receber um pagamento, o gráfico aparece aqui.
              </p>
            </div>
          ) : (
            <TrendMiniChart points={trendPoints} />
          )}
        </div>
      </GlassCard>

      {/* Breakdowns */}
      <div className="grid gap-6 sm:grid-cols-2">
        <GlassCard>
          <p className="mb-4 text-sm font-semibold text-white">Por carteira</p>
          {walletTotal === 0 ? (
            <BreakdownEmpty text="Nenhuma transação processada no período." />
          ) : (
            <Donut items={walletItems} total={walletTotal} />
          )}
        </GlassCard>
        <GlassCard>
          <p className="mb-4 text-sm font-semibold text-white">Origem dos recebimentos</p>
          {origemTotal === 0 ? (
            <BreakdownEmpty text="Nenhum recebimento (cash-in) no período." />
          ) : (
            <Donut items={origemItems} total={origemTotal} />
          )}
        </GlassCard>
      </div>

      {/* Cartão de crédito — vive em card_cobrancas, fora de `transacoes` */}
      <CartaoSection cartao={data.cartao} />

      {/* Top contrapartes */}
      <GlassCard>
        <p className="mb-4 text-sm font-semibold text-white">Top contrapartes</p>
        {data.topContrapartes.length === 0 ? (
          <BreakdownEmpty text="Assim que houver transações com contraparte identificada, elas aparecem aqui." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/[0.06] font-mono text-[10px] uppercase tracking-wide text-white/35">
                  <th className="pb-2.5 pr-4 font-medium">Contraparte</th>
                  <th className="pb-2.5 pr-4 font-medium">Transações</th>
                  <th className="pb-2.5 pr-4 font-medium">Recebido</th>
                  <th className="pb-2.5 pr-4 font-medium">Enviado</th>
                  <th className="pb-2.5 font-medium">Volume total</th>
                </tr>
              </thead>
              <tbody>
                {data.topContrapartes.map((c: ContraparteRow) => (
                  <tr key={c.contraparte} className="border-b border-white/[0.04] last:border-0">
                    <td className="py-3 pr-4 font-semibold text-white/85">{c.contraparte}</td>
                    <td className="py-3 pr-4 tabular-nums text-white/70">{c.qtd}</td>
                    <td className="py-3 pr-4 tabular-nums text-emerald-400">{c.cashIn > 0 ? formatBRL(c.cashIn) : "—"}</td>
                    <td className="py-3 pr-4 tabular-nums text-white/70">{c.cashOut > 0 ? formatBRL(c.cashOut) : "—"}</td>
                    <td className="py-3 font-semibold tabular-nums text-white">{formatBRL(c.valor)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </GlassCard>

      {/* Banner */}
      <Banner
        src="/images/relatorios-banner.png"
        alt="Pintura de um grupo de ilusionistas, em tons de laranja"
      >
        <SectionLabel className="text-[#ff8a3d]">Nada de mágica</SectionLabel>
        <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">Todo número, rastreável</h3>
        <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
          De cada recebimento até o pagamento aprovado — você vê exatamente onde o dinheiro nasce.
        </p>
      </Banner>
    </motion.div>
  );
}

function TrendMiniChart({ points }: { points: RelatoriosData["receitaTrend"] }) {
  const w = 640;
  const h = 200;
  const pad = 24;
  const max = Math.max(...points.map((p) => p.value), 1);
  const stepX = points.length > 1 ? (w - pad * 2) / (points.length - 1) : 0;
  const coords = points.map(
    (p, i) => [pad + i * stepX, h - pad - (p.value / max) * (h - pad * 2)] as const,
  );
  const line = coords.map(([x, y], i) => `${i === 0 ? "M" : "L"} ${x} ${y}`).join(" ");
  const area = `${line} L ${coords[coords.length - 1][0]} ${h - pad} L ${coords[0][0]} ${h - pad} Z`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full" preserveAspectRatio="none" role="img" aria-label="Gráfico de receita no período">
      <defs>
        <linearGradient id="relatorio-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ff6a00" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#ff6a00" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#relatorio-area)" />
      <path d={line} fill="none" stroke="#ff8a3d" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Donut({
  items,
  total,
}: {
  items: { key: string; label: string; valor: number; color: string }[];
  total: number;
}) {
  const r = 40;
  const circ = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row">
      <svg viewBox="0 0 100 100" className="h-36 w-36 shrink-0 -rotate-90" role="img" aria-label="Gráfico de distribuição">
        <circle cx="50" cy="50" r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="14" />
        {items.map((item) => {
          const pct = total > 0 ? item.valor / total : 0;
          const dash = pct * circ;
          const offset = acc;
          acc += dash;
          return (
            <circle
              key={item.key}
              cx="50"
              cy="50"
              r={r}
              fill="none"
              stroke={item.color}
              strokeWidth="14"
              strokeDasharray={`${dash} ${circ - dash}`}
              strokeDashoffset={-offset}
              strokeLinecap="butt"
            />
          );
        })}
      </svg>
      <ul className="w-full min-w-0 space-y-2">
        {items.map((item) => {
          const pct = total > 0 ? (item.valor / total) * 100 : 0;
          return (
            <li key={item.key} className="flex items-center justify-between gap-2 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                <span className="truncate text-white/75">{item.label}</span>
              </span>
              <span className="shrink-0 text-right">
                <span className="font-semibold tabular-nums text-white">{pct.toFixed(0)}%</span>
                <span className="ml-1.5 font-mono text-[11px] tabular-nums text-white/40">{formatBRL(item.valor)}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const CARD_STATUS_LABELS: Record<string, string> = {
  aprovadas: "Aprovadas (aguardando liquidação)",
  liquidadas: "Liquidadas (em prazo de liberação)",
  liberadas: "Liberadas no saldo",
  recusadas: "Recusadas",
  estornadas: "Estornadas / chargeback",
  processando: "Processando",
};

const CARD_STATUS_COLOR: Record<string, string> = {
  aprovadas: "text-amber-300",
  liquidadas: "text-sky-300",
  liberadas: "text-emerald-300",
  recusadas: "text-red-300",
  estornadas: "text-red-400",
  processando: "text-white/50",
};

/** Vendas no cartão. Seção própria porque o cartão não passa por `transacoes`: uma venda
 *  aprovada hoje só vira linha de extrato quando o cron libera o saldo (D+32 sem
 *  antecipação), e as recusadas nunca viram — mas são justamente elas que explicam
 *  faturamento perdido. */
function CartaoSection({ cartao }: { cartao: RelatoriosData["cartao"] }) {
  if (cartao.totalTentativas === 0) {
    return (
      <GlassCard>
        <p className="mb-1 text-sm font-semibold text-white">Cartão de crédito</p>
        <BreakdownEmpty text="Nenhuma tentativa de pagamento no cartão neste período." />
      </GlassCard>
    );
  }

  const aprovacaoCor =
    cartao.taxaAprovacaoPct >= 80 ? "text-emerald-300"
      : cartao.taxaAprovacaoPct >= 60 ? "text-amber-300"
        : "text-red-300";

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <GlassStat
          label="Aprovação no cartão"
          value={<span className={aprovacaoCor}>{cartao.taxaAprovacaoPct.toFixed(1)}%</span>}
          icon={<CreditCard className="h-4 w-4" />}
          hint={`${cartao.qtdAprovadas} de ${cartao.totalTentativas} tentativas`}
        />
        <GlassStat label="Vendas aprovadas" value={String(cartao.qtdAprovadas)} icon={<CheckCircle2 className="h-4 w-4" />} />
        <GlassStat label="Recusadas" value={`${cartao.qtdRecusadas} (${cartao.taxaRecusaPct.toFixed(1)}%)`} icon={<XCircle className="h-4 w-4" />} />
        <GlassStat label="A liberar (cartão)" value={formatBRL(cartao.aLiberar)} icon={<Clock className="h-4 w-4" />} />
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <GlassCard>
          <p className="text-sm font-semibold text-white">Cartão por status</p>
          <p className="mt-0.5 text-[13px] text-white/45">
            {cartao.totalTentativas} tentativa{cartao.totalTentativas === 1 ? "" : "s"} no período
          </p>
          <div className="mt-4 space-y-2">
            {cartao.porStatus.map((s) => (
              <div key={s.status} className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2.5">
                <span className={`flex-1 truncate text-[13px] ${CARD_STATUS_COLOR[s.status] ?? "text-white/70"}`}>
                  {CARD_STATUS_LABELS[s.status] ?? s.status}
                </span>
                <span className="shrink-0 text-[13px] tabular-nums text-white/50">{s.qtd}</span>
                <span className="w-12 shrink-0 text-right text-[13px] tabular-nums text-white/40">{s.pctQtd.toFixed(1)}%</span>
                <span className="w-24 shrink-0 text-right text-[13px] tabular-nums text-white">{formatBRL(s.valor)}</span>
              </div>
            ))}
          </div>

          <dl className="mt-4 space-y-1.5 border-t border-white/[0.06] pt-3 text-[13px]">
            <div className="flex justify-between"><dt className="text-white/45">Volume aprovado</dt><dd className="tabular-nums text-white">{formatBRL(cartao.volumeAprovado)}</dd></div>
            <div className="flex justify-between"><dt className="text-white/45">Líquido (após taxas)</dt><dd className="tabular-nums text-white">{formatBRL(cartao.liquidoAprovado)}</dd></div>
            <div className="flex justify-between"><dt className="text-white/45">Taxas</dt><dd className="tabular-nums text-white/70">{formatBRL(cartao.taxas)}</dd></div>
            <div className="flex justify-between"><dt className="text-white/45">Ticket médio</dt><dd className="tabular-nums text-white/70">{formatBRL(cartao.ticketMedio)}</dd></div>
          </dl>
        </GlassCard>

        <GlassCard>
          <p className="text-sm font-semibold text-white">Parcelamento</p>
          <p className="mt-0.5 text-[13px] text-white/45">Só vendas aprovadas</p>
          {cartao.porParcelamento.length === 0 ? (
            <BreakdownEmpty text="Nenhuma venda aprovada no cartão neste período." />
          ) : (
            <div className="mt-4 space-y-2">
              {cartao.porParcelamento.map((p) => (
                <div key={p.installmentCount} className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2.5">
                  <span className="flex-1 text-[13px] text-white/70">
                    {p.installmentCount}x {p.installmentCount === 1 ? "(à vista)" : ""}
                  </span>
                  <span className="shrink-0 text-[13px] tabular-nums text-white/50">{p.qtd}</span>
                  <span className="w-24 shrink-0 text-right text-[13px] tabular-nums text-white">{formatBRL(p.valor)}</span>
                </div>
              ))}
            </div>
          )}

          {cartao.topMotivosRecusa.length > 0 && (
            <>
              <p className="mt-5 text-sm font-semibold text-white">Motivos de recusa</p>
              <div className="mt-3 space-y-2">
                {cartao.topMotivosRecusa.map((m) => (
                  <div key={m.motivo} className="flex items-start gap-3 rounded-xl border border-red-400/15 bg-red-500/5 px-3 py-2.5">
                    <span className="flex-1 text-[12.5px] text-white/60">{m.motivo}</span>
                    <span className="shrink-0 text-[13px] tabular-nums text-red-300">{m.qtd}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </GlassCard>
      </div>
    </div>
  );
}

function BreakdownEmpty({ text }: { text: string }) {
  return (
    <div className="flex flex-col items-center gap-2 py-10 text-center">
      <p className="text-sm text-white/50">Sem movimentação</p>
      <p className="max-w-xs text-[12.5px] text-white/35">{text}</p>
    </div>
  );
}

function InlineError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <p className="text-sm text-white/50">Não foi possível carregar os relatórios deste período.</p>
      <button
        onClick={onRetry}
        className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#ff6a00] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#c24f00]"
      >
        <RefreshCcw className="h-4 w-4" /> Tentar novamente
      </button>
    </div>
  );
}

function RelatoriosBodySkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <SkeletonBlock key={i} height={92} className="rounded-3xl" />
        ))}
      </div>
      <SkeletonBlock height={260} className="rounded-3xl" />
      <div className="grid gap-6 sm:grid-cols-2">
        <SkeletonBlock height={220} className="rounded-3xl" />
        <SkeletonBlock height={220} className="rounded-3xl" />
      </div>
      <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-5 sm:p-6">
        <SkeletonBlock variant="line" width="30%" height="1.25rem" className="mb-4" />
        <SkeletonTableRows rows={5} columns={5} />
      </div>
    </div>
  );
}

function RelatoriosSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <SkeletonBlock variant="line" width={90} height="0.75rem" />
          <SkeletonBlock variant="line" width={160} height="1.75rem" />
          <SkeletonBlock variant="line" width={240} height="0.875rem" />
        </div>
        <SkeletonBlock width={190} height={40} className="rounded-xl" />
      </div>
      <RelatoriosBodySkeleton />
    </div>
  );
}

function RelatoriosError({ reset }: { reset: () => void }) {
  const router = useRouter();
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <p className="text-sm text-white/50">Não foi possível carregar os relatórios.</p>
      <button
        onClick={() => {
          router.invalidate();
          reset();
        }}
        className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#ff6a00] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#c24f00]"
      >
        <RefreshCcw className="h-4 w-4" /> Tentar novamente
      </button>
    </div>
  );
}
