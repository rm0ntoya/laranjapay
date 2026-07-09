"use client";

import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { Accent, SectionHeader } from "./primitives";
import { RevealGroup, RevealItem } from "./Reveal";

const STEPS = [
  { n: "1", title: "Crie sua conta", desc: "E-mail e senha. Sem papelada para começar a operar." },
  { n: "2", title: "Gere sua cobrança", desc: "QR Code, link de pagamento ou direto pela API." },
  { n: "3", title: "Receba na hora", desc: "Liquidação instantânea e saque protegido por chave de segurança." },
];

export function HowItWorks() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.8", "end 0.5"] });
  const pathLength = useTransform(scrollYProgress, [0, 1], [0, 1]);

  return (
    <section id="como-funciona" aria-labelledby="como-title" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-24 md:px-8 md:py-32">
      <SectionHeader
        id="como-title"
        align="center"
        eyebrow="Como funciona"
        title={<>Do cadastro ao primeiro PIX em <Accent>minutos</Accent>.</>}
      />
      <div ref={ref} className="relative">
        {/* linha horizontal desktop */}
        <svg aria-hidden className="absolute left-0 top-7 hidden w-full md:block" height="2" preserveAspectRatio="none" viewBox="0 0 100 2">
          <line x1="0" y1="1" x2="100" y2="1" stroke="var(--lp2-border)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          <motion.line
            x1="0" y1="1" x2="100" y2="1"
            stroke="var(--lp2-orange-vivid)" strokeWidth="2" vectorEffect="non-scaling-stroke"
            style={{ pathLength: reduce ? 1 : pathLength }}
          />
        </svg>
        <RevealGroup className="relative grid gap-12 md:grid-cols-3 md:gap-8">
          {STEPS.map((s) => (
            <RevealItem key={s.n} className="relative pl-10 md:pl-0 md:text-center">
              {/* linha vertical mobile */}
              <span aria-hidden className="absolute left-[3px] top-2 h-full w-px bg-[var(--lp2-border)] md:hidden" />
              <span aria-hidden className="absolute left-0 top-2 h-2 w-2 rounded-full bg-[var(--lp2-orange-vivid)] md:hidden" />
              <p
                aria-hidden
                className="font-sora text-6xl font-bold leading-none"
                style={{ color: "transparent", WebkitTextStroke: "1px rgba(255,106,0,0.35)" }}
              >
                {s.n}
              </p>
              <h3 className="mt-4 text-xl font-semibold text-[var(--lp2-text)]">
                <span className="sr-only">Passo {s.n}: </span>{s.title}
              </h3>
              <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-[var(--lp2-text-muted)]" style={{ textWrap: "pretty" }}>
                {s.desc}
              </p>
            </RevealItem>
          ))}
        </RevealGroup>
      </div>
    </section>
  );
}
