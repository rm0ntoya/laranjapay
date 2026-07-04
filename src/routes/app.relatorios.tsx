import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip as RTooltip } from "recharts";
import { Hash, Receipt, RefreshCcw, TrendingUp, Wallet } from "lucide-react";
import { formatBRL } from "@/lib/mock-data";
import { getRelatoriosFn, type PeriodoRelatorio } from "@/lib/api/relatorios.functions";
import { PageHeader } from "@/components/ui-pro/PageHeader";
import { StatCard } from "@/components/ui-pro/StatCard";
import { TrendChart, type TrendChartPoint } from "@/components/ui-pro/TrendChart";
import { SegmentedControl } from "@/components/ui-pro/SegmentedControl";
import { EmptyState } from "@/components/ui-pro/EmptyState";
import { DataTable, type DataTableColumn } from "@/components/ui-pro/DataTable";
import { SkeletonBlock, SkeletonCard, SkeletonTableRows } from "@/components/ui-pro/SkeletonBlock";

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
const DONUT_COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];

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
    <div className="space-y-6">
      <PageHeader title="Relatórios" subtitle="Visão analítica das suas movimentações.">
        <SegmentedControl
          aria-label="Período do relatório"
          size="sm"
          value={periodo}
          onChange={setPeriodo}
          options={[
            { value: "7", label: "7 dias" },
            { value: "30", label: "30 dias" },
            { value: "90", label: "90 dias" },
          ]}
        />
      </PageHeader>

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
  const trendData: TrendChartPoint[] = data.receitaTrend;
  const trendIsEmpty = trendData.every((p) => p.value === 0);

  const walletTotal = data.walletBreakdown.reduce((s, w) => s + w.valor, 0);
  const origemTotal = data.origemBreakdown.reduce((s, o) => s + o.valor, 0);

  const contraparteColumns: DataTableColumn<ContraparteRow>[] = [
    {
      id: "contraparte",
      header: "Contraparte",
      cell: (r) => <span className="font-semibold text-foreground">{r.contraparte}</span>,
      sortValue: (r) => r.contraparte,
    },
    {
      id: "qtd",
      header: "Transações",
      align: "right",
      cell: (r) => <span className="tabular-nums text-foreground">{r.qtd}</span>,
      sortValue: (r) => r.qtd,
    },
    {
      id: "cashIn",
      header: "Recebido",
      monetary: true,
      cell: (r) => (
        <span className="font-medium text-success">{r.cashIn > 0 ? formatBRL(r.cashIn) : "—"}</span>
      ),
      sortValue: (r) => r.cashIn,
    },
    {
      id: "cashOut",
      header: "Enviado",
      monetary: true,
      cell: (r) => <span className="font-medium text-foreground">{r.cashOut > 0 ? formatBRL(r.cashOut) : "—"}</span>,
      sortValue: (r) => r.cashOut,
    },
    {
      id: "valor",
      header: "Volume total",
      monetary: true,
      cell: (r) => <span className="font-bold text-foreground">{formatBRL(r.valor)}</span>,
      sortValue: (r) => r.valor,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Resumo do período */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Volume movimentado" value={formatBRL(data.summary.volume)} icon={TrendingUp} />
        <StatCard label="Taxas pagas" value={formatBRL(data.summary.taxas)} icon={Receipt} />
        <StatCard label="Ticket médio" value={formatBRL(data.summary.ticketMedio)} icon={Wallet} />
        <StatCard label="Transações" value={String(data.summary.totalTransacoes)} icon={Hash} />
      </div>

      {/* Receita no período */}
      <div className="rounded-2xl border border-border bg-card p-4">
        <div className="mb-3 px-1">
          <h2 className="text-base font-semibold text-foreground">Receita no período</h2>
          <p className="text-xs text-muted-foreground">Evolução dos valores recebidos (cash-in)</p>
        </div>
        {trendIsEmpty ? (
          <EmptyState
            variant="inbox"
            title="Sem receita no período"
            description="Assim que você receber um pagamento, o gráfico aparece aqui."
          />
        ) : (
          <TrendChart data={trendData} valueFormatter={formatBRL} label="Receita" height={240} />
        )}
      </div>

      {/* Breakdowns: carteira + origem */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-4">
          <h2 className="mb-3 text-base font-semibold text-foreground">Por carteira</h2>
          {walletTotal === 0 ? (
            <EmptyState
              variant="default"
              title="Sem movimentação"
              description="Nenhuma transação processada no período."
            />
          ) : (
            <DonutBreakdown
              items={data.walletBreakdown.map((w) => ({
                key: w.provider,
                label: WALLET_LABELS[w.provider] ?? w.provider,
                valor: w.valor,
              }))}
              total={walletTotal}
            />
          )}
        </div>

        <div className="rounded-2xl border border-border bg-card p-4">
          <h2 className="mb-3 text-base font-semibold text-foreground">Origem dos recebimentos</h2>
          {origemTotal === 0 ? (
            <EmptyState
              variant="default"
              title="Sem recebimentos"
              description="Nenhum recebimento (cash-in) no período."
            />
          ) : (
            <DonutBreakdown
              items={data.origemBreakdown.map((o) => ({
                key: o.origem,
                label: ORIGEM_LABELS[o.origem] ?? o.origem,
                valor: o.valor,
              }))}
              total={origemTotal}
            />
          )}
        </div>
      </div>

      {/* Top contrapartes */}
      <div className="rounded-2xl border border-border bg-card p-4">
        <h2 className="mb-3 text-base font-semibold text-foreground">Top contrapartes</h2>
        <DataTable
          data={data.topContrapartes}
          columns={contraparteColumns}
          keyExtractor={(r) => r.contraparte}
          pageSize={0}
          initialSort={{ columnId: "valor", direction: "desc" }}
          emptyState={
            <EmptyState
              variant="search"
              title="Nenhuma contraparte no período"
              description="Assim que houver transações com contraparte identificada, elas aparecem aqui."
            />
          }
        />
      </div>
    </div>
  );
}

function DonutBreakdown({
  items,
  total,
}: {
  items: { key: string; label: string; valor: number }[];
  total: number;
}) {
  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row">
      <div className="h-40 w-40 shrink-0" role="img" aria-label="Gráfico de distribuição">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={items}
              dataKey="valor"
              nameKey="label"
              innerRadius="62%"
              outerRadius="100%"
              paddingAngle={items.length > 1 ? 2 : 0}
              stroke="var(--card)"
              strokeWidth={2}
              isAnimationActive={false}
            >
              {items.map((item, i) => (
                <Cell key={item.key} fill={DONUT_COLORS[i % DONUT_COLORS.length]} />
              ))}
            </Pie>
            <RTooltip
              formatter={(value: number, name: string) => [formatBRL(value), name]}
              contentStyle={{
                borderRadius: 12,
                border: "1px solid var(--border)",
                background: "var(--popover)",
                fontSize: 12,
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="w-full min-w-0 space-y-2">
        {items.map((item, i) => {
          const pct = total > 0 ? (item.valor / total) * 100 : 0;
          return (
            <li key={item.key} className="flex items-center justify-between gap-2 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: DONUT_COLORS[i % DONUT_COLORS.length] }}
                />
                <span className="truncate text-foreground">{item.label}</span>
              </span>
              <span className="shrink-0 text-right">
                <span className="font-semibold tabular-nums text-foreground">{pct.toFixed(0)}%</span>
                <span className="ml-1.5 text-xs tabular-nums text-muted-foreground">{formatBRL(item.valor)}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function InlineError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <p className="text-sm text-muted-foreground">Não foi possível carregar os relatórios deste período.</p>
      <button
        onClick={onRetry}
        className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-lp-orange px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-lp-orange-deep"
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
          <SkeletonCard key={i} />
        ))}
      </div>
      <div className="rounded-2xl border border-border bg-card p-4">
        <SkeletonBlock variant="line" width="30%" height="1.25rem" className="mb-4" />
        <SkeletonBlock height={200} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <SkeletonBlock height={220} className="rounded-2xl" />
        <SkeletonBlock height={220} className="rounded-2xl" />
      </div>
      <div className="rounded-2xl border border-border bg-card p-4">
        <SkeletonBlock variant="line" width="30%" height="1.25rem" className="mb-4" />
        <SkeletonTableRows rows={5} columns={5} />
      </div>
    </div>
  );
}

function RelatoriosSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div className="space-y-2">
          <SkeletonBlock variant="line" width={140} height="1.75rem" />
          <SkeletonBlock variant="line" width={240} height="0.875rem" />
        </div>
        <SkeletonBlock width={220} height={36} className="rounded-full" />
      </div>
      <RelatoriosBodySkeleton />
    </div>
  );
}

function RelatoriosError({ reset }: { reset: () => void }) {
  const router = useRouter();
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <p className="text-sm text-muted-foreground">Não foi possível carregar os relatórios.</p>
      <button
        onClick={() => {
          router.invalidate();
          reset();
        }}
        className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-lp-orange px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-lp-orange-deep"
      >
        <RefreshCcw className="h-4 w-4" /> Tentar novamente
      </button>
    </div>
  );
}
