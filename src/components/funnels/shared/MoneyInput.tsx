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
        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-base font-semibold text-white/50">
          R$
        </span>
        <input
          value={reais}
          inputMode="decimal"
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, "");
            onChange(digits ? parseInt(digits, 10) : 0);
          }}
          className="h-14 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] pl-12 pr-4 text-2xl font-bold tabular-nums text-white outline-none transition-colors focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/30"
        />
      </div>
      <p className="mt-1.5 text-xs text-white/50">
        {hint ?? "Valor mínimo de PIX: R$ 5,00"}
      </p>
    </div>
  );
}
