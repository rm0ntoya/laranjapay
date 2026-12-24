import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { CalendarClock, Loader2, ArrowRight } from "lucide-react";
import { PageHeader } from "@/components/ui-pro/PageHeader";
import { GlassCard } from "@/components/ui-pro/glass/GlassCard";
import { SectionLabel } from "@/components/ui-pro/glass/SectionLabel";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { calcularDiaUtilFn } from "@/lib/api/business-days.functions";

export const Route = createFileRoute("/app/dia-util")({
  head: () => ({ meta: [{ title: "Calculadora de Dia Útil — LaranjaPay" }] }),
  component: DiaUtil,
});

const PRESETS = [
  { label: "Boleto D+1", days: 1 },
  { label: "Boleto D+2", days: 2 },
  { label: "Cartão D+30", days: 30 },
];

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function formatPtBR(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function weekdayLabel(iso: string): string {
  const date = new Date(`${iso}T00:00:00.000Z`);
  return new Intl.DateTimeFormat("pt-BR", { weekday: "long", timeZone: "UTC" }).format(date);
}

function DiaUtil() {
  const [startDate, setStartDate] = useState(todayISO());
  const [businessDays, setBusinessDays] = useState(1);

  const mutation = useMutation({
    mutationFn: () => calcularDiaUtilFn({ data: { startDate, businessDays } }),
  });

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Calculadora de Dia Útil"
        subtitle="Quando cai a compensação de um boleto ou cartão — conta fins de semana e feriados nacionais de verdade."
      />

      <GlassCard className="mt-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <SectionLabel>Data de partida</SectionLabel>
            <Input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="mt-2"
            />
          </div>
          <div>
            <SectionLabel>Dias úteis a somar</SectionLabel>
            <Input
              type="number"
              min={0}
              max={365}
              value={businessDays}
              onChange={(e) => setBusinessDays(Math.max(0, Math.min(365, Number(e.target.value) || 0)))}
              className="mt-2"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => setBusinessDays(p.days)}
              className="rounded-full border border-white/[0.08] bg-white/[0.02] px-3 py-1.5 text-xs text-white/50 transition-colors hover:text-white/80"
            >
              {p.label}
            </button>
          ))}
        </div>

        <Button
          variant="brand"
          className="mt-5 w-full"
          disabled={mutation.isPending}
          onClick={() => mutation.mutate()}
        >
          {mutation.isPending ? <Loader2 className="animate-spin" /> : <CalendarClock />}
          Calcular
        </Button>

        {mutation.data && (
          <div className="mt-5 flex items-center justify-center gap-4 rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.06] p-5 text-center">
            <div>
              <p className="text-xs uppercase tracking-wide text-white/40">{weekdayLabel(startDate)}</p>
              <p className="font-mono text-lg text-white/60">{formatPtBR(startDate)}</p>
            </div>
            <ArrowRight className="h-5 w-5 text-white/30" />
            <div>
              <p className="text-xs uppercase tracking-wide text-emerald-300/70">
                {weekdayLabel(mutation.data.resultDate)}
              </p>
              <p className="font-mono text-2xl font-bold text-emerald-300">
                {formatPtBR(mutation.data.resultDate)}
              </p>
            </div>
          </div>
        )}
      </GlassCard>

      <p className="mt-4 text-center text-xs text-white/30">
        Feriados nacionais via BrasilAPI. Feriados estaduais/municipais não entram na conta.
      </p>
    </div>
  );
}
