"use client";

import { ArrowRight, Check } from "lucide-react";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { Accent, CtaButton, GhostButton } from "./primitives";
import { Reveal } from "./Reveal";
import { HeroMockup } from "./HeroMockup";
import laranjaIcon from "@/assets/laranajapay-icon.png";

const PROOFS = ["Taxa única R$ 0,50", "PIX em segundos", "Comece hoje"];

export function Hero() {
  const reduce = useReducedMotion();
  const { scrollY } = useScroll();
  const parallaxY = useTransform(scrollY, [0, 600], [0, -20]);

  return (
    <section
      aria-labelledby="hero-title"
      className="lp2-grid-bg lp2-noise relative overflow-hidden pt-36 pb-24 md:pt-40 md:pb-32"
      style={{ background: "var(--lp2-gradient-hero)" }}
    >
      {/* Glow único da seção */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-32 right-0 h-[600px] w-[600px]"
        style={{ background: "var(--lp2-glow)" }}
      />
      {/* Marca em baixa opacidade */}
      <img
        src={laranjaIcon}
        alt=""
        aria-hidden
        className="pointer-events-none absolute -right-24 -top-12 w-[380px] opacity-[0.04] dark:opacity-[0.05]"
      />

      <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-5 md:px-8 lg:grid-cols-[1.05fr_0.95fr]">
        <div>
          <Reveal>
            <span className="lp2-glass inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium uppercase tracking-[0.08em] text-[var(--lp2-text-faint)]">
              <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-[var(--lp2-orange-vivid)]" />
              Gateway de pagamentos PIX
            </span>
          </Reveal>
          <Reveal delay={0.08}>
            <h1
              id="hero-title"
              className="font-sora mt-6 text-[2.75rem] font-bold leading-[1.02] tracking-[-0.03em] text-[var(--lp2-text)] sm:text-6xl lg:text-[4.25rem]"
              style={{ textWrap: "balance" }}
            >
              Receba e envie <Accent>PIX</Accent> com taxa única.
            </h1>
          </Reveal>
          <Reveal delay={0.16}>
            <p className="mt-6 max-w-xl text-[1.0625rem] leading-relaxed text-[var(--lp2-text-muted)]" style={{ textWrap: "pretty" }}>
              Liquidação instantânea, saques protegidos e API pronta para escalar. Sem burocracia
              para começar.
            </p>
          </Reveal>
          <Reveal delay={0.24}>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <CtaButton to="/auth" size="lg">
                Criar conta grátis <ArrowRight className="h-5 w-5" strokeWidth={1.5} />
              </CtaButton>
              <GhostButton href="#taxas">Ver taxas</GhostButton>
            </div>
          </Reveal>
          <Reveal delay={0.32}>
            <ul className="mt-7 flex flex-wrap gap-x-5 gap-y-1.5">
              {PROOFS.map((p) => (
                <li key={p} className="flex items-center gap-1.5 text-[13px] text-[var(--lp2-text-muted)]">
                  <Check className="h-3.5 w-3.5 text-[var(--lp2-orange)]" strokeWidth={2} />
                  {p}
                </li>
              ))}
            </ul>
          </Reveal>
        </div>

        <motion.div style={reduce ? undefined : { y: parallaxY }} className="mt-4 lg:mt-0">
          <HeroMockup />
        </motion.div>
      </div>
    </section>
  );
}
