"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Accent, SectionHeader } from "./primitives";
import { EASE } from "./Reveal";

/* ---- telas fake ---- */

function ScreenShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="lp2-glass overflow-hidden rounded-3xl p-2" aria-hidden="true">
      <div className="flex items-center gap-2 px-3 py-2">
        {[0, 1, 2].map((i) => <span key={i} className="h-2 w-2 rounded-full bg-[var(--lp2-border)]" />)}
        <span className="ml-2 rounded-full border border-[var(--lp2-border)] px-3 py-0.5 text-[10px] text-[var(--lp2-text-faint)]">
          app.laranja.site
        </span>
      </div>
      <div className="rounded-2xl bg-[var(--lp2-bg-elevated)] p-5">{children}</div>
    </div>
  );
}

const Row = ({ left, right, tone }: { left: string; right: string; tone?: "ok" | "warn" }) => (
  <div className="flex items-center justify-between border-b border-[var(--lp2-border)] py-2.5 text-xs last:border-0">
    <span className="text-[var(--lp2-text-muted)]">{left}</span>
    <span className={`font-medium tabular-nums ${tone === "ok" ? "text-[var(--lp2-success)]" : tone === "warn" ? "text-[var(--lp2-orange)]" : "text-[var(--lp2-text)]"}`}>
      {right}
    </span>
  </div>
);

function DashboardScreen() {
  return (
    <ScreenShell>
      <p className="text-[11px] uppercase tracking-[0.08em] text-[var(--lp2-text-faint)]">Saldo</p>
      <p className="font-sora text-2xl font-bold tabular-nums text-[var(--lp2-text)]">R$ 12.847,50</p>
      <div className="mt-4 flex h-16 items-end gap-1.5">
        {[35, 60, 45, 75, 55, 90, 70, 62, 84].map((h, i) => (
          <div key={i} className="flex-1 rounded-t bg-gradient-to-t from-[#FF6A00]/60 to-[#FF8A1F]" style={{ height: `${h}%` }} />
        ))}
      </div>
      <p className="mt-4 mb-1 text-[11px] uppercase tracking-[0.08em] text-[var(--lp2-text-faint)]">Top vendedores</p>
      <Row left="1. Ana P." right="R$ 8.4k" />
      <Row left="2. Diego M." right="R$ 6.1k" />
      <Row left="3. Carla S." right="R$ 5.7k" />
    </ScreenShell>
  );
}

function ExtratoScreen() {
  return (
    <ScreenShell>
      <p className="mb-2 text-[11px] uppercase tracking-[0.08em] text-[var(--lp2-text-faint)]">Extrato</p>
      <Row left="PIX recebido · agora" right="+ R$ 249,90" tone="ok" />
      <Row left="PIX recebido · 14:32" right="+ R$ 89,90" tone="ok" />
      <Row left="Saque · 14:03" right="− R$ 1.200,00" />
      <Row left="PIX pendente · 13:58" right="R$ 49,90" tone="warn" />
      <Row left="PIX recebido · 13:41" right="+ R$ 149,90" tone="ok" />
    </ScreenShell>
  );
}

function LinkScreen() {
  return (
    <ScreenShell>
      <p className="mb-3 text-[11px] uppercase tracking-[0.08em] text-[var(--lp2-text-faint)]">Novo link de pagamento</p>
      <div className="space-y-2.5">
        <div className="rounded-lg border border-[var(--lp2-border)] px-3 py-2 text-xs text-[var(--lp2-text-muted)]">Acesso VIP — Julho</div>
        <div className="rounded-lg border border-[var(--lp2-border)] px-3 py-2 text-xs tabular-nums text-[var(--lp2-text)]">R$ 49,90</div>
        <div className="rounded-lg bg-gradient-to-br from-[#FF6A00] to-[#FF8A1F] px-3 py-2 text-center text-xs font-semibold text-white">Gerar link</div>
      </div>
      <div className="mt-4 flex items-center justify-between rounded-full border border-[var(--lp2-border)] px-3.5 py-2">
        <span className="truncate text-[11px] text-[var(--lp2-text-muted)]">laranja.site/r/vip-julho</span>
        <span className="text-[10px] font-medium text-[var(--lp2-success)]">ativo</span>
      </div>
    </ScreenShell>
  );
}

function RelatoriosScreen() {
  return (
    <ScreenShell>
      <div className="mb-3 flex gap-4">
        <div>
          <p className="text-[11px] text-[var(--lp2-text-faint)]">Conversão</p>
          <p className="font-sora text-lg font-bold tabular-nums text-[var(--lp2-text)]">64%</p>
        </div>
        <div>
          <p className="text-[11px] text-[var(--lp2-text-faint)]">Ticket médio</p>
          <p className="font-sora text-lg font-bold tabular-nums text-[var(--lp2-text)]">R$ 87,30</p>
        </div>
      </div>
      <svg viewBox="0 0 280 80" className="w-full" aria-hidden>
        <defs>
          <linearGradient id="lp2-rep" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FF6A00" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#FF6A00" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M0 64 L40 52 L80 58 L120 36 L160 42 L200 20 L240 28 L280 10 L280 80 L0 80 Z" fill="url(#lp2-rep)" />
        <path d="M0 64 L40 52 L80 58 L120 36 L160 42 L200 20 L240 28 L280 10" fill="none" stroke="#FF6A00" strokeWidth="1.5" />
      </svg>
    </ScreenShell>
  );
}

/* ---- seção ---- */

const STEPS = [
  { title: "Dashboard em tempo real", desc: "Saldo, volume do dia e últimas transações assim que você entra. Sem caçar informação.", Screen: DashboardScreen },
  { title: "Extrato que se explica", desc: "Cada transação com status, taxa e destino. Filtros por período e exportação.", Screen: ExtratoScreen },
  { title: "Links em segundos", desc: "Crie um link de cobrança com valor fixo ou aberto e mande em qualquer canal.", Screen: LinkScreen },
  { title: "Relatórios de verdade", desc: "Conversão, ticket médio e volume por dia. Números para decidir, não para enfeitar.", Screen: RelatoriosScreen },
];

export function ProductShowcase() {
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            const idx = refs.current.indexOf(e.target as HTMLDivElement);
            if (idx >= 0) setActive(idx);
          }
        }
      },
      { threshold: 0.5 },
    );
    refs.current.forEach((el) => el && obs.observe(el));
    return () => obs.disconnect();
  }, []);

  const ActiveScreen = STEPS[active].Screen;

  return (
    <section id="produto" aria-labelledby="produto-title" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-24 md:px-8 md:py-32">
      <SectionHeader
        id="produto-title"
        eyebrow="O painel"
        title={<>Um painel que trabalha <Accent>por você</Accent>.</>}
      />

      {/* Desktop: sticky tour */}
      <div className="hidden gap-14 lg:grid lg:grid-cols-[0.9fr_1.1fr]">
        <div>
          {STEPS.map((s, i) => (
            <div
              key={s.title}
              ref={(el) => { refs.current[i] = el; }}
              className="flex min-h-[55vh] flex-col justify-center"
            >
              <p className="font-sora text-[13px] font-semibold tabular-nums text-[var(--lp2-orange)]">
                {String(i + 1).padStart(2, "0")}
              </p>
              <h3 className="mt-2 text-2xl font-semibold tracking-[-0.01em] text-[var(--lp2-text)]">{s.title}</h3>
              <p className="mt-3 max-w-sm text-[1.0625rem] leading-relaxed text-[var(--lp2-text-muted)]" style={{ textWrap: "pretty" }}>
                {s.desc}
              </p>
              <Link to="/auth" className="lp2-focus mt-4 inline-flex w-fit items-center gap-1.5 text-sm font-medium text-[var(--lp2-orange)] transition-colors hover:text-[var(--lp2-orange-light)]">
                Ver mais <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
              </Link>
            </div>
          ))}
        </div>

        <div className="lg:sticky lg:top-24 lg:self-start">
          <div className="flex items-center gap-4">
            <div className="flex flex-col gap-2" aria-hidden>
              {STEPS.map((_, i) => (
                <span
                  key={i}
                  className={`w-[3px] rounded-full transition-[height,background-color] duration-300 ${
                    i === active ? "h-8 bg-[var(--lp2-orange)]" : "h-3 bg-[var(--lp2-border)]"
                  }`}
                />
              ))}
            </div>
            <div className="flex-1">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={active}
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.99 }}
                  transition={{ duration: 0.35, ease: EASE }}
                >
                  <ActiveScreen />
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile: carrossel snap */}
      <div className="-mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-4 lg:hidden" style={{ touchAction: "pan-x pan-y" }}>
        {STEPS.map((s, i) => (
          <div key={s.title} className="min-w-[85%] snap-center">
            <s.Screen />
            <p className="font-sora mt-3 text-[13px] font-semibold tabular-nums text-[var(--lp2-orange)]">
              {String(i + 1).padStart(2, "0")}
            </p>
            <h3 className="mt-1 text-lg font-semibold text-[var(--lp2-text)]">{s.title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--lp2-text-muted)]" style={{ textWrap: "pretty" }}>{s.desc}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
