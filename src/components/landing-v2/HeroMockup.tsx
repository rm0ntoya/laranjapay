"use client";

import { motion, useReducedMotion } from "framer-motion";
import { QrCode, TrendingUp } from "lucide-react";
import { EASE } from "./Reveal";

const BARS = [42, 68, 55, 80, 62, 92, 74]; // alturas % do gráfico

function FloatWrap({
  children,
  duration,
  delay = 0,
  distance,
  className,
}: {
  children: React.ReactNode;
  duration: number;
  delay?: number;
  distance: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      style={{ willChange: reduce ? undefined : "transform" }}
      animate={reduce ? undefined : { y: [0, -distance, 0] }}
      transition={{ duration, delay, repeat: Infinity, ease: "easeInOut" }}
    >
      {children}
    </motion.div>
  );
}

export function HeroMockup() {
  const reduce = useReducedMotion();
  return (
    <div className="relative mx-auto w-full max-w-[460px]" aria-hidden="true">
      {/* Painel principal */}
      <FloatWrap duration={7} distance={6}>
        <div className="lp2-glass rounded-3xl p-2">
          <div className="rounded-2xl bg-[var(--lp2-bg-elevated)] p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--lp2-text-faint)]">
                  Saldo disponível
                </p>
                <p className="font-sora mt-1 text-3xl font-bold tabular-nums text-[var(--lp2-text)]">
                  R$ 12.847,50
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--lp2-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--lp2-success)]">
                <motion.span
                  className="h-1.5 w-1.5 rounded-full bg-[var(--lp2-success)]"
                  animate={reduce ? undefined : { scale: [1, 1.4, 1], opacity: [1, 0.6, 1] }}
                  transition={{ duration: 2, repeat: Infinity }}
                />
                ao vivo
              </span>
            </div>
            {/* Gráfico de barras */}
            <div className="mt-5 flex h-24 items-end gap-2">
              {BARS.map((h, i) => (
                <motion.div
                  key={i}
                  className="flex-1 rounded-t-md bg-gradient-to-t from-[#FF6A00]/70 to-[#FF8A1F]"
                  style={{ height: `${h}%`, transformOrigin: "bottom" }}
                  initial={reduce ? { scaleY: 1 } : { scaleY: 0 }}
                  whileInView={{ scaleY: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.7, delay: 0.3 + i * 0.06, ease: EASE }}
                />
              ))}
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-[var(--lp2-border)] pt-3 text-xs text-[var(--lp2-text-muted)]">
              <span>Última transação</span>
              <span className="tabular-nums font-medium text-[var(--lp2-text)]">+ R$ 89,90 · agora</span>
            </div>
          </div>
        </div>
      </FloatWrap>

      {/* Satélite 1 — PIX recebido */}
      <FloatWrap duration={9} delay={0.5} distance={8} className="absolute -right-3 -top-6 sm:-right-8">
        <div className="lp2-glass flex items-center gap-3 rounded-2xl px-4 py-3">
          <QrCode className="h-5 w-5 text-[var(--lp2-orange)]" strokeWidth={1.5} />
          <div>
            <p className="text-[11px] text-[var(--lp2-text-faint)]">PIX recebido</p>
            <p className="text-sm font-semibold tabular-nums text-[var(--lp2-success)]">+ R$ 249,90</p>
          </div>
        </div>
      </FloatWrap>

      {/* Satélite 2 — transações hoje (some no mobile) */}
      <FloatWrap duration={8} delay={1} distance={5} className="absolute -bottom-8 -left-3 hidden sm:block lg:-left-10">
        <div className="lp2-glass flex items-center gap-3 rounded-2xl px-4 py-3">
          <TrendingUp className="h-5 w-5 text-[var(--lp2-orange)]" strokeWidth={1.5} />
          <div>
            <p className="text-[11px] text-[var(--lp2-text-faint)]">Transações hoje</p>
            <p className="text-sm font-semibold tabular-nums text-[var(--lp2-text)]">
              1.284 <span className="text-[var(--lp2-success)]">↑ 12%</span>
            </p>
          </div>
          {/* sparkline */}
          <svg width="52" height="20" viewBox="0 0 52 20" className="text-[var(--lp2-orange)]">
            <path d="M1 16 L9 12 L17 14 L25 8 L33 10 L41 4 L51 6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </div>
      </FloatWrap>
    </div>
  );
}
