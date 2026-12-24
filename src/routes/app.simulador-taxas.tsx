import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Trophy } from "lucide-react";
import { PageHeader } from "@/components/ui-pro/PageHeader";
import { GlassCard } from "@/components/ui-pro/glass/GlassCard";
import { SectionLabel } from "@/components/ui-pro/glass/SectionLabel";
import { Input } from "@/components/ui/input";
import { formatBRL } from "@/lib/mock-data";
import { simulateNetReceived, simulateGrossNeeded } from "@/domain/fee/simulate";
import { getAllFeesFn } from "@/lib/api/fee-simulator.functions";

export const Route = createFileRoute("/app/simulador-taxas")({
  head: () => ({ meta: [{ title: "Simulador de Taxas — LaranjaPay" }] }),
  component: SimuladorTaxas,
});

function toCents(v: string): number {
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : 0;
}

function SimuladorTaxas() {
  const [mode, setMode] = useState<"gross_to_net" | "net_to_gross">("gross_to_net");
  const [value, setValue] = useState("100,00");

  const { data: fees, isLoading } = useQuery({
    queryKey: ["all-fees"],
    queryFn: () => getAllFeesFn(),
  });

  const cents = toCents(value);

  const rows = useMemo(() => {
    if (!fees) return [];
    const computed = fees.map((fee) => {
      if (mode === "gross_to_net") {
        const r = simulateNetReceived(cents, fee);
        return { ...fee, grossCents: r.grossCents, feeCents: r.feeCents, netCents: r.netCents };
      }
      const gross = simulateGrossNeeded(cents, fee);
      const r = simulateNetReceived(gross, fee);
      return { ...fee, grossCents: gross, feeCents: r.feeCents, netCents: r.netCents };
    });
    // Ordena da carteira que entrega MAIS líquido (ou pede MENOS bruto) pra menos —
    // deixa claro de cara qual opção compensa mais pra esse valor.
    return [...computed].sort((a, b) =>
      mode === "gross_to_net" ? b.netCents - a.netCents : a.grossCents - b.grossCents,
    );
  }, [fees, cents, mode]);

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Simulador de Taxas"
        subtitle="Compare quanto cada carteira entrega líquido — ou quanto cobrar pra bater a meta."
      />

      <GlassCard className="mt-6">
        <div className="flex gap-2">
          <ModeButton active={mode === "gross_to_net"} onClick={() => setMode("gross_to_net")}>
            Vendi por X, recebo quanto?
          </ModeButton>
          <ModeButton active={mode === "net_to_gross"} onClick={() => setMode("net_to_gross")}>
            Quero receber X, cobro quanto?
          </ModeButton>
        </div>

        <SectionLabel className="mt-5">
          {mode === "gross_to_net" ? "Valor da venda (bruto)" : "Valor que quero receber (líquido)"}
        </SectionLabel>
        <div className="mt-2 flex items-center gap-2">
          <span className="text-lg font-semibold text-white/40">R$</span>
          <Input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            inputMode="decimal"
            className="text-lg font-semibold"
          />
        </div>

        {isLoading ? (
          <div className="mt-6 flex items-center gap-2 text-sm text-white/40">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando suas taxas…
          </div>
        ) : (
          <div className="mt-6 space-y-2">
            {rows.map((row, i) => (
              <div
                key={row.id}
                className={`flex items-center justify-between gap-3 rounded-2xl border p-4 ${
                  i === 0
                    ? "border-emerald-400/25 bg-emerald-400/[0.06]"
                    : "border-white/[0.08] bg-white/[0.02]"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    {i === 0 && <Trophy className="h-3.5 w-3.5 shrink-0 text-emerald-300" />}
                    <span className={`text-sm font-semibold ${i === 0 ? "text-emerald-300" : "text-white/80"}`}>
                      {row.label}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-white/35">
                    {(row.percentBps / 100).toLocaleString("pt-BR", { minimumFractionDigits: 1 })}%
                    {" + "}
                    {formatBRL(row.fixedCents / 100)}
                    {" · taxa "}
                    {formatBRL(row.feeCents / 100)}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-[10px] uppercase tracking-wide text-white/30">
                    {mode === "gross_to_net" ? "você recebe" : "você cobra"}
                  </p>
                  <p className={`font-mono text-base font-bold ${i === 0 ? "text-emerald-300" : "text-white/70"}`}>
                    {formatBRL((mode === "gross_to_net" ? row.netCents : row.grossCents) / 100)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </GlassCard>

      <p className="mt-4 text-center text-xs text-white/30">
        "Chave PIX Temporária" é a chave com expiração de 20min (não é uma carteira) —
        taxa própria, configurada à parte.
      </p>
    </div>
  );
}

function ModeButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex-1 rounded-xl border px-3 py-2.5 text-xs font-medium transition-colors ${
        active
          ? "border-transparent bg-gradient-brand text-white shadow-soft"
          : "border-white/[0.08] bg-white/[0.02] text-white/50 hover:text-white/80"
      }`}
    >
      {children}
    </button>
  );
}
