import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { getFunnelAnalyticsFn } from "@/lib/api/funnel.functions";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Period = "today" | "yesterday" | "7d" | "30d" | "month" | "custom";

const PERIODS: { value: Period; label: string }[] = [
  { value: "today", label: "Hoje" },
  { value: "yesterday", label: "Ontem" },
  { value: "7d", label: "7 dias" },
  { value: "30d", label: "30 dias" },
  { value: "month", label: "Mês" },
  { value: "custom", label: "Personalizado" },
];

function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function formatPct(rate: number): string {
  return `${(rate * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

function MetricCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function ConversionsTab({ funnelId }: { funnelId: string }) {
  const [period, setPeriod] = useState<Period>("7d");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const customReady = period !== "custom" || (!!from && !!to);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["funnel-analytics", funnelId, period, from, to],
    queryFn: () =>
      getFunnelAnalyticsFn({
        data: {
          funnelId,
          period,
          ...(period === "custom"
            ? { from: new Date(from).toISOString(), to: new Date(to).toISOString() }
            : {}),
        },
      }),
    enabled: customReady,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {PERIODS.map((p) => (
          <Button
            key={p.value}
            type="button"
            size="sm"
            variant={period === p.value ? "default" : "outline"}
            className={cn("rounded-full")}
            onClick={() => setPeriod(p.value)}
          >
            {p.label}
          </Button>
        ))}
      </div>

      {period === "custom" && (
        <div className="flex flex-wrap items-center gap-3">
          <Input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="w-auto"
          />
          <span className="text-sm text-muted-foreground">até</span>
          <Input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="w-auto"
          />
        </div>
      )}

      {!customReady && (
        <p className="text-sm text-muted-foreground">
          Selecione as datas de início e fim para visualizar os dados.
        </p>
      )}

      {customReady && isLoading && (
        <div className="flex justify-center p-10">
          <Loader2 className="size-6 animate-spin" />
        </div>
      )}

      {customReady && isError && (
        <p className="text-sm text-destructive">
          Falha ao carregar métricas{error instanceof Error ? `: ${error.message}` : "."}
        </p>
      )}

      {customReady && data && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <MetricCard label="Leads" value={data.leads.toLocaleString("pt-BR")} />
          <MetricCard label="PIX Gerados" value={data.pixCreated.toLocaleString("pt-BR")} />
          <MetricCard label="PIX Pagos" value={data.pixPaid.toLocaleString("pt-BR")} />
          <MetricCard
            label="Taxa de Conversão"
            value={formatPct(data.conversionRate)}
            hint="PIX pagos / leads"
          />
          <MetricCard label="Receita Total" value={formatBRL(data.revenueCents)} />
          <MetricCard label="Ticket Médio" value={formatBRL(data.avgTicketCents)} />
          <MetricCard
            label="Assinaturas Ativas"
            value={data.activeSubscriptions.toLocaleString("pt-BR")}
          />
          <MetricCard
            label="Assinaturas Expiradas"
            value={data.expiredSubscriptions.toLocaleString("pt-BR")}
          />

          <div className="rounded-2xl border border-border bg-card p-5 sm:col-span-2 lg:col-span-3">
            <p className="text-sm text-muted-foreground">Receita por Origem</p>
            <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <p className="text-xs text-muted-foreground">Order Bump</p>
                <p className="text-lg font-semibold tabular-nums">
                  {formatBRL(data.orderBumpRevenueCents)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Upsell</p>
                <p className="text-lg font-semibold tabular-nums">
                  {formatBRL(data.upsellRevenueCents)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Downsell</p>
                <p className="text-lg font-semibold tabular-nums">
                  {formatBRL(data.downsellRevenueCents)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Pack</p>
                <p className="text-lg font-semibold tabular-nums">
                  {formatBRL(data.packRevenueCents)}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
