import { useCallback, useEffect, useMemo, useState } from "react";
import { Delete } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Teclado numérico randômico para o PIN de segurança (6 dígitos).
 *
 * Segurança:
 *  - A ordem dos números é embaralhada e RE-embaralha a cada dígito digitado
 *    (dificulta shoulder-surfing e inferência por posição/heatmap).
 *  - Entrada SÓ pelo teclado na tela (sem <input>; teclado físico não digita).
 *  - Auto-confirma ao atingir 6 dígitos (chama onComplete).
 *  - O valor nunca aparece em claro: mostrado como bolinhas.
 */
function shuffle(): number[] {
  const a = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function SecurityKeypad({
  onComplete,
  length = 6,
  error,
  disabled = false,
}: {
  onComplete: (code: string) => void;
  length?: number;
  error?: string | null;
  disabled?: boolean;
}) {
  const [value, setValue] = useState("");
  const [keys, setKeys] = useState<number[]>(() => shuffle());

  // limpa o valor quando aparece um erro (ex.: PIN incorreto) para nova tentativa
  useEffect(() => {
    if (error) {
      setValue("");
      setKeys(shuffle());
    }
  }, [error]);

  const press = useCallback(
    (n: number) => {
      if (disabled) return;
      setValue((v) => {
        if (v.length >= length) return v;
        const next = v + String(n);
        setKeys(shuffle()); // re-embaralha a cada toque
        if (next.length === length) {
          // confirma sozinho após o último dígito
          setTimeout(() => onComplete(next), 120);
        }
        return next;
      });
    },
    [disabled, length, onComplete],
  );

  const backspace = useCallback(() => {
    if (disabled) return;
    setValue((v) => v.slice(0, -1));
    setKeys(shuffle());
  }, [disabled]);

  const dots = useMemo(
    () =>
      Array.from({ length }, (_, i) => (
        <span
          key={i}
          className={cn(
            "h-3.5 w-3.5 rounded-full border transition-colors",
            i < value.length ? "border-lp-orange bg-lp-orange" : "border-border bg-transparent",
          )}
        />
      )),
    [value.length, length],
  );

  return (
    <div className="select-none">
      <div className="mb-5 flex items-center justify-center gap-3">{dots}</div>
      {error && (
        <p role="alert" className="mb-4 text-center text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="mx-auto grid max-w-xs grid-cols-3 gap-3">
        {keys.slice(0, 9).map((n) => (
          <Key key={n} n={n} onPress={press} disabled={disabled} />
        ))}
        {/* última linha: vazio · 10º dígito · apagar (layout estável tipo teclado de telefone) */}
        <span className="h-14" aria-hidden />
        <Key n={keys[9]} onPress={press} disabled={disabled} />
        <button
          type="button"
          onClick={backspace}
          disabled={disabled || value.length === 0}
          className="grid h-14 place-items-center rounded-2xl border border-border bg-card text-foreground transition-colors hover:bg-muted/60 active:scale-95 disabled:opacity-40"
          aria-label="Apagar"
        >
          <Delete className="h-5 w-5" />
        </button>
      </div>
      <p className="mt-4 text-center text-xs text-muted-foreground">
        Teclado embaralhado por segurança — digite só aqui.
      </p>
    </div>
  );
}

function Key({ n, onPress, disabled }: { n: number; onPress: (n: number) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={() => onPress(n)}
      disabled={disabled}
      className="grid h-14 place-items-center rounded-2xl border border-border bg-card text-xl font-semibold text-foreground transition-colors hover:border-lp-orange-light/60 hover:bg-muted/60 active:scale-95 disabled:opacity-50"
    >
      {n}
    </button>
  );
}
