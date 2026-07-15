import type { FunnelConfig, RankingConfig } from "@/domain/funnel/config-types";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RichTextEditor } from "@/components/funnels/shared/RichTextEditor";
import { ToggleCard } from "@/components/funnels/shared/ToggleCard";

const CRITERIA: { value: RankingConfig["criteria"]; label: string }[] = [
  { value: "amount_spent", label: "Valor gasto" },
  { value: "purchase_count", label: "Número de compras" },
  { value: "subscription_time", label: "Tempo de assinatura" },
];
const PERIODS: { value: RankingConfig["period"]; label: string }[] = [
  { value: "daily", label: "Diário" },
  { value: "weekly", label: "Semanal" },
  { value: "monthly", label: "Mensal" },
  { value: "all_time", label: "Todo o período" },
];
const LIMITS: RankingConfig["limit"][] = [3, 5, 10];
const selectCls = "h-10 w-full rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 text-sm";

export function RankingTab({
  config,
  onChange,
}: {
  config: FunnelConfig;
  onChange: (c: FunnelConfig) => void;
}) {
  const ranking = config.ranking;
  const set = (patch: Partial<RankingConfig>) =>
    onChange({ ...config, ranking: { ...ranking, ...patch } });

  return (
    <div className="space-y-4">
      <ToggleCard
        title="Top Assinantes"
        description="Ranking público dos melhores clientes do funil."
        enabled={ranking.enabled}
        onToggle={(enabled) => set({ enabled })}
      >
        <Field label="Título" htmlFor="">
          <Input value={ranking.title} onChange={(e) => set({ title: e.target.value })} />
        </Field>
        <Field label="Critério" htmlFor="">
          <select
            className={selectCls}
            value={ranking.criteria}
            onChange={(e) => set({ criteria: e.target.value as RankingConfig["criteria"] })}
          >
            {CRITERIA.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Período" htmlFor="">
          <select
            className={selectCls}
            value={ranking.period}
            onChange={(e) => set({ period: e.target.value as RankingConfig["period"] })}
          >
            {PERIODS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Limite" htmlFor="">
          <select
            className={selectCls}
            value={String(ranking.limit)}
            onChange={(e) => set({ limit: Number(e.target.value) as RankingConfig["limit"] })}
          >
            {LIMITS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Mensagem" htmlFor="">
          <RichTextEditor
            value={ranking.messageTemplate}
            onChange={(messageTemplate) => set({ messageTemplate })}
          />
          <p className="mt-1.5 text-xs text-white/50">
            Use <code className="rounded bg-white/[0.06] px-1">{"{ranking}"}</code> para inserir a lista
            numerada gerada automaticamente.
          </p>
        </Field>
      </ToggleCard>
    </div>
  );
}
