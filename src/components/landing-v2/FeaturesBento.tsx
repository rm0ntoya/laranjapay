"use client";

import { motion, useReducedMotion } from "framer-motion";
import {
  QrCode, Send, Link2, Bot, BarChart3, Banknote, Copy, Check,
} from "lucide-react";
import { Accent, SectionHeader } from "./primitives";
import { RevealGroup, RevealItem, EASE } from "./Reveal";

/* --- visuais internos dos cards --- */

function FakeQr() {
  // QR estilizado: grade 9x9 com módulos pseudo-aleatórios fixos
  const CELLS = [0,1,1,0,1,0,0,1,1, 1,0,0,1,0,1,1,0,0, 1,0,1,1,0,0,1,0,1, 0,1,0,0,1,1,0,1,0, 1,0,1,0,1,0,1,0,1, 0,1,1,0,0,1,0,1,1, 1,0,0,1,1,0,1,0,0, 0,1,0,1,0,1,0,1,1, 1,1,0,0,1,0,1,1,0];
  return (
    <div className="flex items-center gap-5 rounded-xl border border-[var(--lp2-border)] bg-[var(--lp2-bg-elevated)] p-4">
      <div className="grid shrink-0 grid-cols-9 gap-[3px]" aria-hidden>
        {CELLS.map((on, i) => (
          <span key={i} className={`h-[7px] w-[7px] rounded-[2px] ${on ? "bg-[var(--lp2-orange)]" : "bg-transparent"}`} />
        ))}
      </div>
      <div className="min-w-0">
        <p className="text-xs text-[var(--lp2-text-faint)]">Cobrança PIX</p>
        <p className="font-sora text-xl font-bold tabular-nums text-[var(--lp2-text)]">R$ 149,90</p>
        <span className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-[var(--lp2-border)] px-3 py-1 text-xs font-medium text-[var(--lp2-text-muted)]">
          <Copy className="h-3 w-3" strokeWidth={1.5} /> Copiar código
        </span>
      </div>
    </div>
  );
}

function TransferFlow() {
  const reduce = useReducedMotion();
  return (
    <div className="flex items-center gap-3 rounded-xl border border-[var(--lp2-border)] bg-[var(--lp2-bg-elevated)] p-4">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[var(--lp2-border)] text-xs font-semibold text-[var(--lp2-text-muted)]">
        VC
      </span>
      <div className="relative h-px flex-1 overflow-hidden">
        <div className="absolute inset-0 border-t border-dashed border-[var(--lp2-border)]" />
        <motion.div
          className="absolute inset-y-0 left-0 border-t border-[var(--lp2-orange)]"
          style={{ transformOrigin: "left" }}
          initial={{ scaleX: reduce ? 1 : 0 }}
          whileInView={{ scaleX: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 1, delay: 0.4, ease: EASE }}
        />
      </div>
      <motion.span
        className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--lp2-success)]/10 text-[var(--lp2-success)]"
        initial={reduce ? { opacity: 1 } : { opacity: 0, scale: 0.25, filter: "blur(4px)" }}
        whileInView={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
        viewport={{ once: true }}
        transition={{ type: "spring", duration: 0.3, bounce: 0, delay: 1.3 }}
      >
        <Check className="h-4 w-4" strokeWidth={1.5} />
      </motion.span>
    </div>
  );
}

function LinkPill() {
  return (
    <div className="rounded-xl border border-[var(--lp2-border)] bg-[var(--lp2-bg-elevated)] p-4">
      <div className="flex items-center justify-between gap-2 rounded-full border border-[var(--lp2-border)] px-3.5 py-2">
        <span className="truncate text-xs text-[var(--lp2-text-muted)]">laranja.site/r/abc123</span>
        <Copy className="h-3.5 w-3.5 shrink-0 text-[var(--lp2-orange)]" strokeWidth={1.5} />
      </div>
      <p className="mt-2.5 text-xs text-[var(--lp2-text-faint)]">
        <span className="font-semibold tabular-nums text-[var(--lp2-text)]">347</span> cliques esta semana
      </p>
    </div>
  );
}

function BotBubble() {
  return (
    <div className="rounded-xl border border-[var(--lp2-border)] bg-[var(--lp2-bg-elevated)] p-4">
      <div className="max-w-[85%] rounded-2xl rounded-tl-md bg-[var(--lp2-surface)] border border-[var(--lp2-border)] px-3 py-2">
        <p className="text-xs text-[var(--lp2-text)]">Seu acesso está pronto! Pague para liberar:</p>
      </div>
      <div className="mt-2 inline-flex rounded-lg bg-gradient-to-br from-[#FF6A00] to-[#FF8A1F] px-3 py-1.5 text-xs font-semibold text-white">
        Pagar R$ 49,90
      </div>
    </div>
  );
}

function AreaSpark() {
  return (
    <div className="rounded-xl border border-[var(--lp2-border)] bg-[var(--lp2-bg-elevated)] p-4">
      <p className="text-xs text-[var(--lp2-text-faint)]">Volume — 7 dias</p>
      <p className="font-sora text-lg font-bold tabular-nums text-[var(--lp2-text)]">R$ 48.2k</p>
      <svg viewBox="0 0 200 48" className="mt-2 w-full" aria-hidden>
        <defs>
          <linearGradient id="lp2-spark" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FF6A00" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#FF6A00" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M0 40 L28 32 L56 36 L84 22 L112 26 L140 12 L168 18 L200 6 L200 48 L0 48 Z" fill="url(#lp2-spark)" />
        <path d="M0 40 L28 32 L56 36 L84 22 L112 26 L140 12 L168 18 L200 6" fill="none" stroke="#FF6A00" strokeWidth="1.5" />
      </svg>
    </div>
  );
}

function PayoutTimeline() {
  const STEPS = [
    { label: "Venda", time: "14:02" },
    { label: "Compensação", time: "14:02" },
    { label: "Saque na conta", time: "14:03" },
  ];
  return (
    <ol className="flex flex-col gap-6 sm:flex-row sm:items-center sm:gap-0">
      {STEPS.map((s, i) => (
        <li key={s.label} className="flex flex-1 items-center">
          <div className="flex items-center gap-3">
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${i === STEPS.length - 1 ? "bg-[var(--lp2-success)]" : "bg-[var(--lp2-orange)]"}`} />
            <div>
              <p className="text-sm font-medium text-[var(--lp2-text)]">{s.label}</p>
              <p className="text-xs tabular-nums text-[var(--lp2-text-faint)]">{s.time}</p>
            </div>
          </div>
          {i < STEPS.length - 1 && (
            <span aria-hidden className="mx-4 hidden h-px flex-1 bg-[var(--lp2-border)] sm:block" />
          )}
        </li>
      ))}
    </ol>
  );
}

/* --- seção --- */

const CARD_BASE = "lp2-glass lp2-glass-hover rounded-2xl p-6";

function CardHead({ icon: Icon, title, desc }: { icon: typeof QrCode; title: string; desc: string }) {
  return (
    <>
      <Icon className="h-[22px] w-[22px] text-[var(--lp2-orange)]" strokeWidth={1.5} />
      <h3 className="mt-3 text-lg font-semibold tracking-[-0.01em] text-[var(--lp2-text)]">{title}</h3>
      <p className="mt-1.5 mb-4 text-sm leading-relaxed text-[var(--lp2-text-muted)]" style={{ textWrap: "pretty" }}>{desc}</p>
    </>
  );
}

export function FeaturesBento() {
  return (
    <section id="recursos" aria-labelledby="recursos-title" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-24 md:px-8 md:py-32">
      <SectionHeader
        id="recursos-title"
        eyebrow="Recursos"
        title={<>Tudo que sua operação precisa. <Accent>Nada</Accent> que atrapalha.</>}
        sub="Do QR Code ao saque automático, cada recurso existe para fazer o dinheiro andar mais rápido."
      />
      <RevealGroup className="grid grid-cols-1 gap-4 md:grid-cols-12">
        <RevealItem className="md:col-span-7">
          <div className={CARD_BASE}>
            <CardHead icon={QrCode} title="Receber PIX" desc="QR Code e copia-e-cola gerados na hora, com confirmação em tempo real." />
            <FakeQr />
          </div>
        </RevealItem>
        <RevealItem className="md:col-span-5">
          <div className={CARD_BASE}>
            <CardHead icon={Send} title="Enviar PIX" desc="Transfira para qualquer chave com assinatura de segurança." />
            <TransferFlow />
          </div>
        </RevealItem>
        <RevealItem className="md:col-span-4">
          <div className={CARD_BASE}>
            <CardHead icon={Link2} title="Links de pagamento" desc="Um link, qualquer canal. Acompanhe cada clique." />
            <LinkPill />
          </div>
        </RevealItem>
        <RevealItem className="md:col-span-4">
          <div className={CARD_BASE}>
            <CardHead icon={Bot} title="Bots no Telegram" desc="Venda e entregue no chat, com cobrança automática." />
            <BotBubble />
          </div>
        </RevealItem>
        <RevealItem className="md:col-span-4">
          <div className={CARD_BASE}>
            <CardHead icon={BarChart3} title="Relatórios" desc="Volume, conversão e extrato em um painel só." />
            <AreaSpark />
          </div>
        </RevealItem>
        <RevealItem className="md:col-span-12">
          <div className={`${CARD_BASE} md:flex md:items-center md:gap-10`}>
            <div className="md:max-w-xs">
              <CardHead icon={Banknote} title="Saque automático" desc="Defina a regra uma vez. O dinheiro cai na sua conta sozinho." />
            </div>
            <div className="flex-1">
              <PayoutTimeline />
            </div>
          </div>
        </RevealItem>
      </RevealGroup>
    </section>
  );
}
