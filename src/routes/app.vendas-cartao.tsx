import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CreditCard, Clock, CheckCircle2 } from "lucide-react";
import { PageHeader } from "@/components/ui-pro/PageHeader";
import { StatCard } from "@/components/ui-pro/StatCard";
import { SegmentedControl } from "@/components/ui-pro/SegmentedControl";
import { EmptyState } from "@/components/ui-pro/EmptyState";
// `@/lib/mock-data` exporta um formatBRL que recebe REAIS; aqui todo valor vem em centavos
// (valorCents/liquidoCents/pendenteCents), então o certo é o de @/domain/money, que divide por 100.
import { formatBRL } from "@/domain/money";
import { cn } from "@/lib/utils";
import { listarCardVendasFn } from "@/lib/api/card-vendas.functions";

export const Route = createFileRoute("/app/vendas-cartao")({
  head: () => ({ meta: [{ title: "Vendas no cartão — LaranjaPay" }] }),
  component: VendasCartao,
});

type Filtro = "todas" | "confirmed" | "received" | "refused";

const BADGE: Record<string, { label: string; cls: string; hint: string }> = {
  pending: {
    label: "Processando",
    cls: "bg-muted text-muted-foreground",
    hint: "Enviada à adquirente, aguardando resposta.",
  },
  confirmed: {
    label: "Aprovada",
    cls: "bg-amber-500/15 text-amber-600",
    hint: "O comprador pagou. O dinheiro ainda está liquidando na adquirente.",
  },
  received: {
    label: "Liquidada",
    cls: "bg-success/15 text-success",
    hint: "Dinheiro já liquidado; entra no saldo disponível na data de liberação.",
  },
  refused: {
    label: "Recusada",
    cls: "bg-destructive/15 text-destructive",
    hint: "A adquirente recusou o cartão. Nada foi cobrado.",
  },
  refunded: {
    label: "Estornada",
    cls: "bg-destructive/15 text-destructive",
    hint: "Venda estornada — o líquido foi debitado do saldo.",
  },
  chargeback: {
    label: "Chargeback",
    cls: "bg-destructive/15 text-destructive",
    hint: "O comprador contestou a compra — o líquido foi debitado do saldo.",
  },
};

function formatDateBR(d: string | Date | null): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function VendasCartao() {
  const [filtro, setFiltro] = useState<Filtro>("todas");

  const { data, isLoading } = useQuery({
    queryKey: ["card-vendas", filtro],
    queryFn: () =>
      listarCardVendasFn({
        data: { limit: 100, ...(filtro === "todas" ? {} : { status: filtro }) },
      }),
  });

  const items = data?.items ?? [];
  const aprovadas = items.filter((v) => v.status === "confirmed" || v.status === "received");
  const totalAprovadoCents = aprovadas.reduce((acc, v) => acc + v.valorCents, 0);

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Vendas no cartão"
        subtitle="Toda venda paga com cartão de crédito. O valor só aparece no Extrato quando o saldo é liberado."
      />

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <StatCard label="Vendas aprovadas" value={String(aprovadas.length)} icon={CheckCircle2} />
        <StatCard label="Total vendido" value={formatBRL(totalAprovadoCents)} icon={CreditCard} />
        <StatCard label="A liberar" value={formatBRL(data?.pendenteCents ?? 0)} icon={Clock} />
      </div>

      <div className="mt-6">
        <SegmentedControl
          aria-label="Filtro de vendas no cartão"
          value={filtro}
          onChange={setFiltro}
          options={[
            { value: "todas", label: "Todas" },
            { value: "confirmed", label: "Aprovadas" },
            { value: "received", label: "Liquidadas" },
            { value: "refused", label: "Recusadas" },
          ]}
        />
      </div>

      <div className="mt-6 space-y-3">
        {isLoading && <p className="text-sm text-muted-foreground">Carregando…</p>}

        {!isLoading && items.length === 0 && (
          <EmptyState
            variant="inbox"
            title="Nenhuma venda no cartão"
            description="Vendas feitas com cartão de crédito nos seus links de pagamento aparecem aqui."
          />
        )}

        {items.map((v) => {
          const badge = BADGE[v.status] ?? BADGE.pending;
          return (
            <div key={v.id} className="rounded-xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground">
                    {v.linkTitle ?? v.descricao ?? "Venda no cartão"}
                  </p>
                  <p className="mt-0.5 truncate text-sm text-muted-foreground">
                    {v.payerName}
                    {v.payerEmail ? ` · ${v.payerEmail}` : ""}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-semibold text-foreground">{formatBRL(v.valorCents)}</p>
                  <span className={cn("mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-medium", badge.cls)}>
                    {badge.label}
                  </span>
                </div>
              </div>

              <p className="mt-3 text-xs text-muted-foreground">{badge.hint}</p>

              <dl className="mt-3 grid gap-x-6 gap-y-1 text-xs text-muted-foreground sm:grid-cols-2">
                <div className="flex justify-between gap-2">
                  <dt>Parcelas</dt>
                  <dd className="text-foreground">
                    {v.installmentCount}x
                    {v.cardBrand ? ` · ${v.cardBrand}` : ""}
                    {v.cardLast4 ? ` ****${v.cardLast4}` : ""}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Você recebe</dt>
                  <dd className="text-foreground">{formatBRL(v.liquidoCents)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Data da venda</dt>
                  <dd className="text-foreground">{formatDateBR(v.createdAt)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>{v.releasedAt ? "Liberado em" : "Previsão de liberação"}</dt>
                  <dd className="text-foreground">
                    {v.releasedAt ? formatDateBR(v.releasedAt) : v.availableAt ? formatDateBR(v.availableAt) : "após a liquidação"}
                  </dd>
                </div>
                {v.linkSlug && (
                  <div className="flex justify-between gap-2">
                    <dt>Link</dt>
                    <dd className="truncate text-foreground">/pay/{v.linkSlug}</dd>
                  </div>
                )}
                {v.refusedReason && (
                  <div className="flex justify-between gap-2">
                    <dt>Motivo</dt>
                    <dd className="truncate text-foreground">{v.refusedReason}</dd>
                  </div>
                )}
              </dl>

              {v.transacaoId && (
                <p className="mt-3 text-xs text-success">Já creditado no seu saldo — aparece no Extrato.</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
