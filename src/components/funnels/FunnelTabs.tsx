export type FunnelTabKey =
  | "bots"
  | "welcome"
  | "plans"
  | "upsell"
  | "downsell"
  | "orderBump"
  | "packs"
  | "payment"
  | "subscription"
  | "ranking"
  | "conversions"
  | "buttons";
const TABS: { key: FunnelTabKey; label: string }[] = [
  { key: "bots", label: "Bots" },
  { key: "welcome", label: "Boas-vindas" },
  { key: "plans", label: "Planos" },
  { key: "upsell", label: "Upsell" },
  { key: "downsell", label: "Downsell" },
  { key: "orderBump", label: "Order Bump" },
  { key: "packs", label: "Packs" },
  { key: "payment", label: "Pagamentos" },
  { key: "subscription", label: "Assinatura" },
  { key: "ranking", label: "Top Assinantes" },
  { key: "conversions", label: "Conversões" },
  { key: "buttons", label: "Botões" },
];
export function FunnelTabs({
  active,
  onChange,
}: {
  active: FunnelTabKey;
  onChange: (k: FunnelTabKey) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1 rounded-xl border border-border p-1 overflow-x-auto">
      {TABS.map((t) => (
        <button
          key={t.key}
          onClick={() => onChange(t.key)}
          className={
            active === t.key
              ? "rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
              : "rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-muted"
          }
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
