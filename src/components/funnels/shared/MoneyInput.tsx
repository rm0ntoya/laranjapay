import { Input } from "@/components/ui/input";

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
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
          R$
        </span>
        <Input
          value={reais}
          inputMode="decimal"
          className="pl-9 tabular-nums"
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, "");
            onChange(digits ? parseInt(digits, 10) : 0);
          }}
        />
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{hint ?? "Valor mínimo de PIX: R$ 5,00"}</p>
    </div>
  );
}
