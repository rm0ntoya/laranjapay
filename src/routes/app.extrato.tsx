import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Receipt, Search } from "lucide-react";
import { formatDateLong, type Transacao } from "@/lib/mock-data";
import { TransactionRow } from "@/components/app/TransactionRow";
import { cn } from "@/lib/utils";
import { listarTransacoesFn } from "@/lib/api/extrato.functions";

export const Route = createFileRoute("/app/extrato")({
  head: () => ({ meta: [{ title: "Extrato — LaranjaPay" }] }),
  loader: () => listarTransacoesFn(),
  component: Extrato,
});

const FILTERS = [
  { key: "todos", label: "Todos" },
  { key: "recebido", label: "Recebidos" },
  { key: "enviado", label: "Enviados" },
] as const;

function groupLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date("2026-06-15T23:59:59");
  const diff = Math.floor((today.getTime() - d.getTime()) / 86400000);
  if (diff <= 0) return "Hoje";
  if (diff === 1) return "Ontem";
  return formatDateLong(iso);
}

function Extrato() {
  const transacoes = Route.useLoaderData() as Transacao[];
  const [filter, setFilter] = useState<string>("todos");
  const [busca, setBusca] = useState("");

  const filtered = useMemo(
    () =>
      transacoes.filter((t) => {
        if (filter !== "todos" && t.tipo !== filter) return false;
        if (busca && !t.contraparte.toLowerCase().includes(busca.toLowerCase())) return false;
        return true;
      }),
    [transacoes, filter, busca],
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

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={cn(
              "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
              filter === f.key
                ? "border-transparent bg-gradient-brand text-primary-foreground"
                : "border-border bg-card text-foreground hover:bg-muted",
            )}
          >
            {f.label}
          </button>
        ))}
        <div className="relative ml-auto hidden sm:block">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            placeholder="Buscar"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className="h-9 w-44 rounded-full border border-border bg-card pl-9 pr-3 text-sm text-foreground outline-none focus:border-lp-orange-light"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="grid place-items-center gap-2 rounded-2xl border border-border bg-card py-16 text-center">
          <Receipt className="h-10 w-10 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Nenhuma transação encontrada para o período selecionado.</p>
          <button onClick={() => { setFilter("todos"); setBusca(""); }} className="text-sm font-medium text-lp-orange hover:underline">
            Limpar filtros
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map(([label, items]) => (
            <div key={label} className="rounded-2xl border border-border bg-card p-3">
              <p className="px-2 py-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
              <div className="divide-y divide-border/70">
                {items.map((tx) => (
                  <TransactionRow key={tx.id} tx={tx} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
