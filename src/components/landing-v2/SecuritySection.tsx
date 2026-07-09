"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Activity, Fingerprint, KeyRound, Landmark, ShieldCheck, Wallet, Webhook } from "lucide-react";
import { Accent, SectionHeader } from "./primitives";
import { Reveal, RevealGroup, RevealItem, EASE } from "./Reveal";

function KeyFlow() {
  const reduce = useReducedMotion();
  return (
    <div className="mt-6 flex items-center justify-between gap-2" aria-hidden>
      <div className="flex flex-col items-center gap-2">
        <Wallet className="h-7 w-7 text-[var(--lp2-text-muted)]" strokeWidth={1.5} />
        <span className="text-[11px] text-[var(--lp2-text-faint)]">Saldo</span>
      </div>
      <svg className="h-2 flex-1" viewBox="0 0 100 2" preserveAspectRatio="none">
        <line x1="0" y1="1" x2="100" y2="1" stroke="var(--lp2-border)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        <motion.line
          x1="0" y1="1" x2="100" y2="1" stroke="var(--lp2-orange-vivid)" strokeWidth="2" vectorEffect="non-scaling-stroke"
          initial={{ pathLength: reduce ? 1 : 0 }}
          whileInView={{ pathLength: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.9, delay: 0.3, ease: EASE }}
        />
      </svg>
      <div className="flex flex-col items-center gap-2">
        <span className="relative">
          <ShieldCheck className="h-9 w-9 text-[var(--lp2-orange)]" strokeWidth={1.5} />
          <Fingerprint className="absolute -bottom-1 -right-1 h-4 w-4 text-[var(--lp2-text)]" strokeWidth={1.5} />
        </span>
        <span className="text-[11px] text-[var(--lp2-text-faint)]">Sua chave</span>
      </div>
      <svg className="h-2 flex-1" viewBox="0 0 100 2" preserveAspectRatio="none">
        <line x1="0" y1="1" x2="100" y2="1" stroke="var(--lp2-border)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        <motion.line
          x1="0" y1="1" x2="100" y2="1" stroke="var(--lp2-success)" strokeWidth="2" vectorEffect="non-scaling-stroke"
          initial={{ pathLength: reduce ? 1 : 0 }}
          whileInView={{ pathLength: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.9, delay: 1.1, ease: EASE }}
        />
      </svg>
      <div className="flex flex-col items-center gap-2">
        <Landmark className="h-7 w-7 text-[var(--lp2-text-muted)]" strokeWidth={1.5} />
        <span className="text-[11px] text-[var(--lp2-text-faint)]">Sua conta</span>
      </div>
    </div>
  );
}

const SMALL = [
  { icon: KeyRound, title: "Autenticação em 2 fatores", desc: "Camada extra no login e nas ações sensíveis da conta." },
  { icon: Webhook, title: "Webhooks assinados", desc: "Toda notificação vem com assinatura HMAC-SHA256 para você validar.", mono: "sha256=f3a1b2c4…" },
  { icon: Activity, title: "Monitoramento antifraude", desc: "Padrões anômalos são sinalizados antes de virarem problema." },
];

export function SecuritySection() {
  return (
    <section
      id="seguranca"
      aria-labelledby="seguranca-title"
      className="scroll-mt-24 py-24 md:py-32 dark:bg-[radial-gradient(80%_60%_at_50%_0%,#08131A_0%,#050505_60%)]"
    >
      <div className="mx-auto max-w-6xl px-5 md:px-8">
        <SectionHeader
          id="seguranca-title"
          eyebrow="Segurança"
          title={<>Seu dinheiro sai <Accent>só</Accent> quando você manda.</>}
        />
        <RevealGroup className="grid gap-4 md:grid-cols-12">
          <RevealItem className="md:col-span-7">
            <div className="lp2-glass h-full rounded-2xl p-7" style={{ borderColor: "var(--lp2-border-accent)" }}>
              <Fingerprint className="h-[22px] w-[22px] text-[var(--lp2-orange)]" strokeWidth={1.5} />
              <h3 className="mt-3 text-xl font-semibold text-[var(--lp2-text)]">Chave de segurança de saques</h3>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-[var(--lp2-text-muted)]" style={{ textWrap: "pretty" }}>
                Nenhum saque acontece sem a sua chave. Nem nós movemos o seu dinheiro — só quem tem
                a chave autoriza a saída.
              </p>
              <KeyFlow />
            </div>
          </RevealItem>
          <div className="flex flex-col gap-4 md:col-span-5">
            {SMALL.map((s) => (
              <RevealItem key={s.title}>
                <div className="lp2-glass lp2-glass-hover rounded-2xl p-5">
                  <s.icon className="h-[22px] w-[22px] text-[var(--lp2-orange)]" strokeWidth={1.5} />
                  <h3 className="mt-2.5 text-base font-semibold text-[var(--lp2-text)]">{s.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-[var(--lp2-text-muted)]" style={{ textWrap: "pretty" }}>{s.desc}</p>
                  {"mono" in s && s.mono && (
                    <p className="mt-2 font-mono text-[11px] text-[var(--lp2-text-faint)]">{s.mono}</p>
                  )}
                </div>
              </RevealItem>
            ))}
          </div>
        </RevealGroup>
        <Reveal delay={0.2}>
          <p className="mt-10 text-center text-[13px] text-[var(--lp2-text-faint)]">
            Infraestrutura monitorada 24/7. Seus fundos, suas regras.
          </p>
        </Reveal>
      </div>
    </section>
  );
}
