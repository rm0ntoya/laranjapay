import Reveal from '../components/Reveal'
import ShinyText from '../components/reactbits/ShinyText/ShinyText'

function StepCard({
  step,
  title,
  desc,
  children,
}: {
  step: string
  title: string
  desc: string
  children: React.ReactNode
}) {
  return (
    <div className="glass-card group flex flex-col overflow-hidden rounded-2xl transition-colors duration-300 hover:border-white/[0.12]">
      <div className="relative flex min-h-[220px] flex-1 items-center justify-center overflow-hidden">
        {children}
      </div>
      <div className="border-t border-white/[0.05] px-6 py-5">
        <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#ff8a3d]">
          {step}
        </span>
        <h3 className="mt-1.5 text-[17px] font-medium text-white">{title}</h3>
        <p className="mt-1.5 text-[14.5px] leading-relaxed text-white/50">{desc}</p>
      </div>
    </div>
  )
}

const glassIcon =
  'flex h-16 w-16 items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.03] text-white/70'

export default function Showcase() {
  return (
    <section id="acao" className="mx-auto max-w-[1720px] px-6 py-28 lg:px-14">
      <Reveal>
        <h2 className="text-4xl font-medium tracking-tight text-white md:text-[54px]">
          Rápido e fácil
        </h2>
      </Reveal>
      <Reveal delay={0.04}>
        <p className="mt-4 max-w-lg text-lg text-white/50">
          Do cadastro ao dinheiro na conta, sem burocracia no meio do caminho.
        </p>
      </Reveal>

      <div className="mt-14 grid gap-5 md:grid-cols-3">
        <Reveal>
          <StepCard
            step="Passo 1"
            title="Cadastrou"
            desc="Conta aprovada em minutos. Sem mensalidade, sem letra miúda."
          >
            <div className={`${glassIcon} transition-transform duration-500 group-hover:-translate-y-1.5`}>
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                <circle cx="12" cy="8" r="4" />
                <path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8" />
              </svg>
            </div>
          </StepCard>
        </Reveal>

        <Reveal delay={0.08}>
          <StepCard
            step="Passo 2"
            title="Vendeu"
            desc="PIX, boleto, link ou cartão. Confirmação chega antes do cliente guardar o celular."
          >
            <div className="flex h-full min-h-[220px] items-center justify-center">
              <ShinyText
                text="Pagamento Aprovado"
                speed={3}
                color="rgba(255,255,255,0.35)"
                shineColor="#ffb566"
                className="text-2xl font-semibold tracking-tight"
              />
            </div>
          </StepCard>
        </Reveal>

        <Reveal delay={0.16}>
          <StepCard
            step="Passo 3"
            title="Sacou"
            desc="Saque pra sua conta 24 horas por dia, todos os dias — inclusive fim de semana."
          >
            <div className={`${glassIcon} transition-transform duration-500 group-hover:-translate-y-1.5`}>
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                <rect x="2" y="5" width="20" height="14" rx="2" />
                <path d="M2 10h20" />
                <path d="M6 15h4" />
              </svg>
            </div>
          </StepCard>
        </Reveal>
      </div>
    </section>
  )
}
