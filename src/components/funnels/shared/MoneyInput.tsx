export function MoneyInput({
  valueCents,
  onChange,
  hint,
}: {
  valueCents: number;
  onChange: (cents: number) => void;
  hint?: string;
}) {
  const reais = (valueCents / 100).toFixed(2).replace(".", ",");
  return (
    <div>
      <div className="relative">
        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-base font-semibold text-muted-foreground">
          R$
        </span>
        <input
          value={reais}
          inputMode="decimal"
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, "");
            onChange(digits ? parseInt(digits, 10) : 0);
          }}
          className="h-14 w-full rounded-xl border border-border bg-background pl-12 pr-4 text-2xl font-bold tabular-nums text-foreground outline-none transition-colors focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/30"
        />
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground">
        {hint ?? "Valor mínimo de PIX: R$ 5,00"}
      </p>
    </div>
  );
}
