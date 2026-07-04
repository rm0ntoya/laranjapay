import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Search, Download, X, RefreshCcw } from "lucide-react";
import { z } from "zod";
import { formatBRL, formatDate, formatDateLong, formatTime, type Transacao } from "@/lib/mock-data";
import { TxIcon, StatusBadge } from "@/components/app/TransactionRow";
import { cn } from "@/lib/utils";
import { listarTransacoesFn } from "@/lib/api/extrato.functions";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui-pro/PageHeader";
import { DataTable, type DataTableColumn } from "@/components/ui-pro/DataTable";
import { EmptyState } from "@/components/ui-pro/EmptyState";
import { SkeletonBlock, SkeletonTableRows } from "@/components/ui-pro/SkeletonBlock";

const FILTERS = [
  { key: "todos", label: "Todos" },
  { key: "recebido", label: "Recebidos" },
  { key: "enviado", label: "Enviados" },
] as const;

type FilterKey = (typeof FILTERS)[number]["key"];

const searchSchema = z.object({
  tipo: z.enum(["todos", "recebido", "enviado"]).optional().default("todos"),
  q: z.string().optional().default(""),
});

export const Route = createFileRoute("/app/extrato/")({
  validateSearch: searchSchema,
  head: () => ({ meta: [{ title: "Extrato — LaranjaPay" }] }),
  loader: () => listarTransacoesFn(),
  component: Extrato,
  pendingComponent: ExtratoSkeleton,
  errorComponent: ExtratoError,
});

function groupLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const diff = Math.floor((today.getTime() - d.getTime()) / 86400000);
  if (diff <= 0) return "Hoje";
  if (diff === 1) return "Ontem";
  return formatDateLong(iso);
}

const tipoLabel = (tipo: Transacao["tipo"]) =>
  tipo === "recebido" ? "Recebido" : tipo === "enviado" ? "Enviado" : "Taxa";

const statusLabel: Record<Transacao["status"], string> = {
  concluido: "Concluído",
  pendente: "Pendente",
  falhou: "Falhou",
};

/** Escapa um campo para CSV (separador `;`, padrão aceito pelo Excel pt-BR). */
function csvField(value: string): string {
  if (/[;"\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

/** Serializa as transações já carregadas em CSV e dispara o download — 100% client-side, sem novo endpoint. */
function exportCsv(rows: Transacao[]) {
  const header = ["Data", "Hora", "Tipo", "Contraparte", "Status", "Valor (R$)"];
  const lines = rows.map((t) =>
    [
      formatDate(t.data),
      formatTime(t.data),
      tipoLabel(t.tipo),
      csvField(t.contraparte),
      statusLabel[t.status],
      t.valor.toFixed(2).replace(".", ","),
    ]
      .map(csvField)
      .join(";"),
  );
  const csv = [header.join(";"), ...lines].join("\r\n");
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `extrato-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function Extrato() {
  const transacoes = Route.useLoaderData() as Transacao[];
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  // Buffer local pro input responder a cada tecla; a URL só é atualizada após debounce.
  const [buscaInput, setBuscaInput] = useState(search.q);

  useEffect(() => {
    setBuscaInput(search.q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.q]);

  useEffect(() => {
    const handle = setTimeout(() => {
      if (buscaInput !== search.q) {
        navigate({ search: (prev) => ({ ...prev, q: buscaInput || undefined }), replace: true });
      }
    }, 300);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buscaInput]);

  const setTipo = (tipo: FilterKey) =>
    navigate({ search: (prev) => ({ ...prev, tipo: tipo === "todos" ? undefined : tipo }), replace: true });

  const clearFilters = () => {
    setBuscaInput("");
    navigate({ search: {}, replace: true });
  };

  const filtered = useMemo(
    () =>
      transacoes.filter((t) => {
        if (search.tipo !== "todos" && t.tipo !== search.tipo) return false;
        if (search.q && !t.contraparte.toLowerCase().includes(search.q.toLowerCase())) return false;
        return true;
      }),
    [transacoes, search.tipo, search.q],
  );

  const groups = useMemo(() => {
    const map = new Map<string, Transacao[]>();
    for (const t of filtered) {
      const k = groupLabel(t.data);
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(t);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const hasActiveFilters = search.tipo !== "todos" || search.q !== "";

  const columns: DataTableColumn<Transacao>[] = [
    {
      id: "icon",
      header: "",
      hideOnMobile: true,
      cell: (tx) => <TxIcon tipo={tx.tipo} />,
      className: "w-12",
    },
    {
      id: "contraparte",
      header: "Transação",
      mobileLabel: "Transação",
      cell: (tx) => (
        <div className="min-w-0">
          <p className="truncate font-semibold text-foreground">{tx.contraparte}</p>
          <p className="truncate text-xs text-muted-foreground">
            {tipoLabel(tx.tipo)}
            {tx.descricao ? ` · ${tx.descricao}` : ""}
          </p>
        </div>
      ),
    },
    {
      id: "hora",
      header: "Horário",
      cell: (tx) => <span className="text-muted-foreground">{formatTime(tx.data)}</span>,
    },
    {
      id: "status",
      header: "Status",
      cell: (tx) => <StatusBadge status={tx.status} />,
    },
    {
      id: "valor",
      header: "Valor",
      monetary: true,
      cell: (tx) => (
        <span className={cn("font-bold", tx.tipo === "recebido" ? "text-success" : "text-foreground")}>
          {tx.tipo === "recebido" ? "+" : "−"} {formatBRL(tx.valor)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Extrato"
        subtitle="Todas as suas movimentações, uma por uma."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => exportCsv(filtered)}
            disabled={filtered.length === 0}
          >
            <Download className="h-4 w-4" />
            Exportar CSV
          </Button>
        }
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setTipo(f.key)}
                className={cn(
                  "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
                  search.tipo === f.key
                    ? "border-transparent bg-gradient-brand text-primary-foreground"
                    : "border-border bg-card text-foreground hover:bg-muted",
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="relative sm:w-64">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              placeholder="Buscar por contraparte"
              value={buscaInput}
              onChange={(e) => setBuscaInput(e.target.value)}
              className="h-9 w-full rounded-full border border-border bg-card pl-9 pr-3 text-sm text-foreground outline-none focus:border-lp-orange-light"
            />
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {search.tipo !== "todos" && (
              <FilterChip label={FILTERS.find((f) => f.key === search.tipo)?.label ?? ""} onClear={() => setTipo("todos")} />
            )}
            {search.q !== "" && (
              <FilterChip label={`Busca: "${search.q}"`} onClear={() => setBuscaInput("")} />
            )}
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-medium text-lp-orange hover:underline"
            >
              Limpar todos
            </button>
          </div>
        )}
      </PageHeader>

      {groups.length === 0 ? (
        transacoes.length === 0 ? (
          <EmptyState
            variant="inbox"
            title="Nenhuma transação ainda"
            description="Suas transações aparecerão aqui assim que você receber ou enviar um pagamento."
          />
        ) : (
          <EmptyState
            variant="search"
            title="Nenhuma transação encontrada"
            description="Tente ajustar os filtros ou o termo de busca."
            action={
              <button type="button" onClick={clearFilters} className="text-sm font-medium text-lp-orange hover:underline">
                Limpar filtros
              </button>
            }
          />
        )
      ) : (
        <div className="space-y-5">
          {groups.map(([label, items], index) => (
            <section key={label}>
              <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {label}
              </h2>
              <DataTable
                data={items}
                columns={columns}
                keyExtractor={(t) => t.id}
                pageSize={0}
                stickyHeader={false}
                className={index > 0 ? "[&_thead]:hidden" : undefined}
                onRowClick={(tx) => navigate({ to: "/app/extrato/$id", params: { id: tx.id } })}
              />
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function FilterChip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-xs font-medium text-foreground">
      {label}
      <button type="button" onClick={onClear} aria-label={`Remover filtro ${label}`} className="text-muted-foreground hover:text-foreground">
        <X className="h-3 w-3" />
      </button>
    </span>
  );
}

function ExtratoSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <SkeletonBlock variant="line" width={140} height="1.75rem" />
            <SkeletonBlock variant="line" width={220} height="0.875rem" />
          </div>
          <SkeletonBlock width={130} height={36} className="rounded-full" />
        </div>
        <div className="flex flex-wrap gap-2">
          <SkeletonBlock width={70} height={32} className="rounded-full" />
          <SkeletonBlock width={90} height={32} className="rounded-full" />
          <SkeletonBlock width={90} height={32} className="rounded-full" />
        </div>
      </div>
      <div className="space-y-2">
        <SkeletonBlock variant="line" width={80} height="0.75rem" />
        <SkeletonTableRows rows={5} columns={4} />
      </div>
    </div>
  );
}

function ExtratoError() {
  const router = useRouter();
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <p className="text-sm text-muted-foreground">Não foi possível carregar o extrato.</p>
      <button
        onClick={() => router.invalidate()}
        className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-lp-orange px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-lp-orange-deep"
      >
        <RefreshCcw className="h-4 w-4" /> Tentar novamente
      </button>
    </div>
  );
}
