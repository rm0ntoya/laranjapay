import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Clock, AlertTriangle, XCircle, CheckCircle2 } from "lucide-react";
import { StatCard } from "@/components/ui-pro/StatCard";
import { SegmentedControl } from "@/components/ui-pro/SegmentedControl";
import { EmptyState } from "@/components/ui-pro/EmptyState";
import { formatBRL } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { listBoletosFn } from "@/lib/api/boleto.functions";
import { BoletoDetalhe } from "@/components/app/boletos/BoletoDetalhe";

type BoletoFiltro = "todos" | "pendente" | "vencendo" | "vencido" | "pago" | "cancelado";
type BoletoStatusDerivado = "a_vencer" | "vencendo" | "vencido" | "pago" | "cancelado";

const BADGE: Record<BoletoStatusDerivado, { label: string; cls: string }> = {
  a_vencer: { label: "Pendente", cls: "bg-muted text-muted-foreground" },
  vencendo: { label: "Vencendo", cls: "bg-amber-500/15 text-amber-600" },
  vencido: { label: "Vencido", cls: "bg-destructive/15 text-destructive" },
  pago: { label: "Pago", cls: "bg-success/15 text-success" },
  cancelado: { label: "Cancelado", cls: "bg-muted text-muted-foreground line-through" },
};

const FILTER_OPTIONS: { value: BoletoFiltro; label: string }[] = [
  { value: "todos", label: "Todos" },
  { value: "pendente", label: "Pendentes" },
  { value: "vencendo", label: "Vencendo" },
  { value: "vencido", label: "Vencidos" },
  { value: "pago", label: "Pagos" },
  { value: "cancelado", label: "Cancelados" },
];

/** Formata uma data-only ISO (YYYY-MM-DD) direto pelas partes da string — evita o
 *  bug clássico de `new Date('YYYY-MM-DD')` virar o dia anterior em fusos negativos. */
function formatDateBR(iso: string) {
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

/** Máscara de CPF/CNPJ só pra exibição — mantém apenas os 2 últimos dígitos visíveis. */
function maskCpfCnpj(digits: string) {
  const d = digits.replace(/\D/g, "");
  const last2 = d.slice(-2);
  return d.length > 11 ? `**.***.***/****-${last2}` : `***.***.***-${last2}`;
}

export function ListaBoletos({ onGerar }: { onGerar?: () => void } = {}) {
  const [filtro, setFiltro] = useState<BoletoFiltro>("todos");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["boletos", filtro],
    queryFn: () => listBoletosFn({ data: { filtro } }),
  });

  const items = data?.items ?? [];
  const resumo = data?.resumo;

  return (
    <div className="space-y-6">
      {/* Resumo */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="A receber"
          value={formatBRL((resumo?.pendenteTotalCents ?? 0) / 100)}
          sub={`${resumo?.pendenteCount ?? 0} pendentes`}
          icon={Clock}
        />
        <StatCard
          label="Vencendo"
          value={String(resumo?.vencendoCount ?? 0)}
          sub="≤ 3 dias"
          icon={AlertTriangle}
        />
        <StatCard
          label="Vencidos"
          value={formatBRL((resumo?.vencidoTotalCents ?? 0) / 100)}
          sub={`${resumo?.vencidoCount ?? 0} boletos`}
          icon={XCircle}
          className="border-destructive/25 bg-destructive/[0.03]"
        />
        <StatCard
          label="Recebido no mês"
          value={formatBRL((resumo?.pagoMesCents ?? 0) / 100)}
          sub="Boletos pagos"
          icon={CheckCircle2}
        />
      </div>

      {/* Filtros */}
      <SegmentedControl
        aria-label="Filtrar boletos por status"
        value={filtro}
        onChange={setFiltro}
        options={FILTER_OPTIONS}
        className="flex-wrap"
      />

      {/* Lista */}
      {isLoading ? (
        <div className="grid place-items-center rounded-2xl border border-border bg-card py-16">
          <p className="text-sm text-muted-foreground">Carregando boletos…</p>
        </div>
      ) : items.length === 0 ? (
        filtro === "todos" ? (
          <EmptyState
            title="Gere seu primeiro boleto"
            description="Assim que você emitir uma cobrança por boleto, ela aparece aqui com valor, vencimento e ações de acompanhamento."
            {...(onGerar
              ? {
                  action: (
                    <button
                      type="button"
                      onClick={onGerar}
                      className="rounded-full bg-gradient-brand px-4 py-2 text-sm font-semibold text-primary-foreground transition-[transform,box-shadow] hover:shadow-soft active:scale-[0.96]"
                    >
                      Gerar seu primeiro boleto
                    </button>
                  ),
                }
              : {})}
          />
        ) : (
          <EmptyState
            variant="search"
            title="Nenhum boleto encontrado"
            description="Não há boletos com esse filtro. Tente outro status."
          />
        )
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <div className="hidden items-center gap-3 border-b border-border px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground md:grid md:grid-cols-[1fr_160px_120px_120px]">
            <span>Pagador</span>
            <span className="text-right">Valor</span>
            <span>Vencimento</span>
            <span>Status</span>
          </div>
          <div className="divide-y divide-border/70">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedId(item.id)}
                className="flex w-full flex-col gap-2 px-4 py-3.5 text-left transition-colors hover:bg-muted/50 md:grid md:grid-cols-[1fr_160px_120px_120px] md:items-center md:gap-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">{item.payerName}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {maskCpfCnpj(item.payerCpfCnpj)}
                  </p>
                </div>
                <p className="text-sm font-semibold tabular-nums text-foreground md:text-right">
                  {formatBRL(item.valorCents / 100)}
                </p>
                <p className="text-sm text-muted-foreground">{formatDateBR(item.dueDate)}</p>
                <span
                  className={cn(
                    "inline-flex w-fit items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
                    BADGE[item.statusDerivado].cls,
                  )}
                >
                  {BADGE[item.statusDerivado].label}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <BoletoDetalhe id={selectedId} onClose={() => setSelectedId(null)} />
    </div>
  );
}
