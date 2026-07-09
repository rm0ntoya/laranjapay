"use client";

import { ArrowRight } from "lucide-react";
import { Accent, CtaButton } from "./primitives";
import { Reveal } from "./Reveal";
import laranjaIcon from "@/assets/laranajapay-icon.png";

export function FinalCta() {
  return (
    <section id="cta" aria-labelledby="cta-title" className="lp2-grid-bg lp2-noise relative overflow-hidden px-5 py-32 text-center">
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 h-[500px] w-[700px] -translate-x-1/2 -translate-y-1/2"
        style={{ background: "var(--lp2-glow)" }}
      />
      <img
        src={laranjaIcon}
        alt=""
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 w-[500px] max-w-none -translate-x-1/2 -translate-y-1/2 opacity-[0.03]"
      />
      <div className="relative mx-auto max-w-2xl">
        <Reveal>
          <h2
            id="cta-title"
            className="font-sora text-4xl font-bold leading-[1.05] tracking-[-0.03em] text-[var(--lp2-text)] md:text-6xl"
            style={{ textWrap: "balance" }}
          >
            O futuro dos pagamentos é mais <Accent>laranja</Accent>.
          </h2>
        </Reveal>
        <Reveal delay={0.1}>
          <p className="mt-5 text-lg text-[var(--lp2-text-muted)]">
            Crie sua conta e receba seu primeiro PIX hoje.
          </p>
        </Reveal>
        <Reveal delay={0.2}>
          <div className="mt-9 flex justify-center">
            <CtaButton to="/auth" size="lg">
              Criar conta grátis <ArrowRight className="h-5 w-5" strokeWidth={1.5} />
            </CtaButton>
          </div>
        </Reveal>
        <Reveal delay={0.3}>
          <p className="mt-5 text-[13px] text-[var(--lp2-text-faint)]">
            Leva menos de 2 minutos. Cancele quando quiser.
          </p>
        </Reveal>
      </div>
    </section>
  );
}
