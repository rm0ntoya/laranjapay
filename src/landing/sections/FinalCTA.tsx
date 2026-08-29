import { Link } from '@tanstack/react-router'
import { track } from "@/lib/analytics/client";
import Reveal from '../components/Reveal'
import ColorBends from '../components/reactbits/ColorBends/ColorBends'
import ClientOnly from '../ClientOnly'

export default function FinalCTA() {
  return (
    <section className="relative mx-auto max-w-[1720px] overflow-hidden px-6 pb-24 pt-10 lg:px-14">
      <div className="relative isolate overflow-hidden rounded-[40px] border border-white/[0.06] bg-[#060402] py-32 text-center md:py-44">
        <div className="absolute inset-0 opacity-70">
          <ClientOnly>
            <ColorBends
              color="#ff6a00"
              speed={0.12}
              frequency={0.7}
              noise={0.1}
              bandWidth={0.1}
              rotation={135}
              fadeTop={0.55}
              iterations={1}
              intensity={0.9}
            />
          </ClientOnly>
        </div>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#060402] via-transparent to-[#060402]" />
        <div className="pointer-events-none absolute inset-0 bg-[#060402] [mask-image:radial-gradient(60%_55%_at_50%_45%,transparent,black)]" />

        <div className="relative">
          <Reveal>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.12] bg-black/30 px-4 py-1.5 font-mono text-[11px] uppercase tracking-[0.16em] text-white/70 backdrop-blur-md">
              Comece hoje
            </span>
          </Reveal>

          <Reveal delay={0.06}>
            <h2 className="mx-auto mt-8 max-w-3xl text-5xl font-medium leading-[1.05] tracking-tight text-white md:text-[76px]">
              Pare de perder vendas.
            </h2>
          </Reveal>

          <Reveal delay={0.12}>
            <p className="relative mx-auto mt-7 max-w-xl text-lg leading-relaxed text-white/55">
              Pagamentos PIX bonitos e instantâneos que você pluga em qualquer projeto. Sem
              mensalidade. Taxa só quando você vende.
            </p>
          </Reveal>

          <Reveal delay={0.18}>
            <div className="relative mt-11 flex flex-wrap items-center justify-center gap-4">
              <Link
                to="/auth"
                onClick={() => track({ name: "cta_cadastro_click", params: { secao: "final_cta" } })}
                className="rounded-xl bg-white px-8 py-4 font-mono text-[13px] font-medium uppercase tracking-[0.1em] text-black shadow-[0_20px_60px_-15px_rgba(255,255,255,0.35)] transition-transform hover:-translate-y-0.5"
              >
                Abrir Conta →
              </Link>
              <a
                href="#recursos"
                className="rounded-xl border border-white/[0.14] px-8 py-4 font-mono text-[13px] uppercase tracking-[0.1em] text-white/80 transition-colors hover:border-white/[0.3] hover:text-white"
              >
                Falar com o time
              </a>
            </div>
          </Reveal>

          <Reveal delay={0.24}>
            <p className="relative mt-8 font-mono text-[11.5px] uppercase tracking-[0.14em] text-white/30">
              Sem cartão de crédito · Sem mensalidade · Cancele quando quiser
            </p>
          </Reveal>
        </div>
      </div>
    </section>
  )
}
