"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { animate, useMotionValue } from "framer-motion";
import { calcularTaxaPublicaFn } from "@/lib/api/cobranca.functions";
import { Accent, SectionHeader } from "./primitives";
import { Reveal } from "./Reveal";
import { fmtBRL, parseCentavos } from "./fee-utils";

type CalcResult = {
  payerPaysReais: number;
  feeReais: number;
  netCreditReais: number;
  feePercentBps: number;
  feeFixedCents: number;
} | null;

function CountUpBRL({ value }: { value: number }) {
  const mv = useMotionValue(value);
  const [display, setDisplay] = useState(fmtBRL(value));
  useEffect(() => {
    const controls = animate(mv, value, {
      duration: 0.6,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => setDisplay(fmtBRL(v)),
    });
    return () => controls.stop();
  }, [value, mv]);
  return <span className="tabular-nums">{display}</span>;
}

export function FeeSimulator() {
  const [raw, setRaw] = useState("10000");
  const [result, setResult] = useState<CalcResult>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestIdRef = useRef(0);

  const cents = parseCentavos(raw);
  const reais = cents / 100;

  const calc = useCallback(async (valorReais: number) => {
    if (valorReais < 0.01) { setResult(null); return; }
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError(false);
    try {
      const r = await calcularTaxaPublicaFn({ data: { valorReais, feeMode: "absorb" } });
      if (requestId !== requestIdRef.current) return;
      setResult(r);
    } catch {
      if (requestId !== requestIdRef.current) return;
      setResult(null);
      setError(true);
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => calc(reais), 400);
    return () => { if (debounce.current) clearTimeout(debounce.current); };
  }, [reais, calc]);

  const feeLabel = result
    ? `${(result.feePercentBps / 100).toFixed(result.feePercentBps % 100 === 0 ? 0 : 2)}%${result.feeFixedCents > 0 ? ` + R$ ${fmtBRL(result.feeFixedCents / 100)}` : ""}`
    : "—";

  return (
    <section id="taxas" aria-labelledby="taxas-title" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-24 md:px-8 md:py-32">
      <SectionHeader
        id="taxas-title"
        align="center"
        eyebrow="Taxas"
        title={<>Taxa única de <Accent>R$ 0,50</Accent>. Simule.</>}
      />
      <Reveal>
        <div className="lp2-glass mx-auto max-w-3xl rounded-3xl p-2" style={{ borderColor: "var(--lp2-border-accent)" }}>
          <div className="grid rounded-2xl bg-[var(--lp2-bg-elevated)] md:grid-cols-2">
            {/* input */}
            <div className="border-b border-[var(--lp2-border)] p-7 md:border-b-0 md:border-r">
              <label htmlFor="sim-valor" className="text-xs font-medium uppercase tracking-[0.08em] text-[var(--lp2-text-faint)]">
                Você cobra
              </label>
              <div className="mt-3 flex items-baseline gap-1.5">
                <span className="text-xl font-semibold text-[var(--lp2-text-muted)]">R$</span>
                <input
                  id="sim-valor"
                  inputMode="numeric"
                  value={cents ? fmtBRL(cents / 100) : "0,00"}
                  onChange={(e) => setRaw(e.target.value.replace(/\D/g, "").slice(0, 9) || "0")}
                  className="font-sora lp2-focus w-full bg-transparent text-4xl font-bold tabular-nums text-[var(--lp2-text)] outline-none"
                  aria-label="Valor a cobrar em reais"
                />
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                {[50, 100, 500, 1000].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setRaw(String(v * 100))}
                    className={`lp2-focus min-h-[36px] cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold tabular-nums transition-colors duration-150 active:scale-[0.96] ${
                      reais === v
                        ? "border-[var(--lp2-orange)] bg-[var(--lp2-orange)]/10 text-[var(--lp2-orange)]"
                        : "border-[var(--lp2-border)] text-[var(--lp2-text-muted)] hover:border-[var(--lp2-border-accent)] hover:text-[var(--lp2-text)]"
                    }`}
                  >
                    R$ {v.toLocaleString("pt-BR")}
                  </button>
                ))}
              </div>
            </div>
            {/* resultado */}
            <div className="p-7">
              <div className="flex items-center gap-2">
                <p className="text-xs font-medium uppercase tracking-[0.08em] text-[var(--lp2-text-faint)]">Você recebe</p>
                <span className="rounded-full bg-[var(--lp2-orange)]/10 px-2 py-0.5 text-[10px] font-bold tabular-nums text-[var(--lp2-orange)]">
                  {feeLabel}
                </span>
              </div>
              <p className={`font-sora mt-3 text-4xl font-bold ${loading ? "animate-pulse text-[var(--lp2-text-faint)]" : "text-[var(--lp2-success)]"}`}>
                <span className="mr-1 text-xl text-[var(--lp2-text-muted)]">R$</span>
                {result ? <CountUpBRL value={result.netCreditReais} /> : <span className="tabular-nums">—</span>}
              </p>
              <div className="mt-5 space-y-2 text-sm">
                <div className="flex justify-between text-[var(--lp2-text-muted)]">
                  <span>Valor cobrado</span>
                  <span className="tabular-nums font-medium text-[var(--lp2-text)]">{result ? `R$ ${fmtBRL(result.payerPaysReais)}` : "—"}</span>
                </div>
                <div className="flex justify-between text-[var(--lp2-text-muted)]">
                  <span>Taxa</span>
                  <span className="tabular-nums">− {result ? `R$ ${fmtBRL(result.feeReais)}` : "—"}</span>
                </div>
              </div>
              {error && (
                <p role="alert" className="mt-3 text-xs text-[var(--lp2-orange)]">
                  Não foi possível calcular agora. Tente novamente em instantes.
                </p>
              )}
            </div>
          </div>
        </div>
      </Reveal>
      <Reveal delay={0.15}>
        <p className="mt-6 text-center text-sm tabular-nums text-[var(--lp2-text-muted)]">
          Concorrentes cobram de 3,5% a 9,99% por transação. Aqui é taxa única.
        </p>
      </Reveal>
    </section>
  );
}
