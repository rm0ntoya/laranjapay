import Reveal from '../components/Reveal'

const chipsRow1 = [
  'PIX Instantâneo',
  'Boleto Brandado',
  'Link de Pagamento',
  'QR Code Dinâmico',
  'Split de Pagamento',
  'Webhooks',
  'Saques 24/7',
  'Checkout',
  'Assinaturas',
]
const chipsRow2 = [
  'Antifraude',
  'API REST',
  'Dashboard',
  'Notificações',
  'Relatórios',
  'Multi-conta',
  'Tesouraria',
  'KYC Automático',
  'Sandbox',
]

function ChipTrack({ chips, reverse = false }: { chips: string[]; reverse?: boolean }) {
  const doubled = [...chips, ...chips]
  return (
    <div className="flex overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_12%,black_88%,transparent)]">
      <div
        className={`flex shrink-0 gap-3 pr-3 ${reverse ? 'animate-marquee-reverse' : 'animate-marquee'}`}
      >
        {doubled.map((c, i) => (
          <span
            key={i}
            className="whitespace-nowrap rounded-lg border border-white/[0.08] bg-white/[0.03] px-4 py-2 font-mono text-[12.5px] text-white/60"
          >
            {c}
          </span>
        ))}
      </div>
    </div>
  )
}

function Card({
  title,
  desc,
  children,
  className = '',
}: {
  title: string
  desc: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <div
      className={`glass-card group flex flex-col justify-between overflow-hidden rounded-2xl transition-colors duration-300 hover:border-white/[0.12] ${className}`}
    >
      <div className="relative flex min-h-[230px] flex-1 items-center justify-center overflow-hidden">
        {children}
      </div>
      <div className="border-t border-white/[0.05] px-6 py-5">
        <h3 className="text-[17px] font-medium text-white">{title}</h3>
        <p className="mt-1.5 text-[14.5px] leading-relaxed text-white/50">{desc}</p>
      </div>
    </div>
  )
}

const glassIcon =
  'flex h-16 w-16 items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.03] text-white/70'

export default function WhatsInside() {
  return (
    <section id="recursos" className="mx-auto max-w-[1720px] px-6 py-28 lg:px-14">
      <Reveal>
        <h2 className="text-4xl font-medium tracking-tight text-white md:text-[54px]">
          O que tem dentro
        </h2>
      </Reveal>

      <div className="mt-14 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        <Reveal>
          <Card
            title="Pagamentos completos"
            desc="PIX, boletos, links e checkout. Tudo que você construiria do zero, já pronto."
          >
            <div className="marquee-pause flex w-full flex-col gap-3 px-2">
              <ChipTrack chips={chipsRow1} />
              <ChipTrack chips={chipsRow2} reverse />
            </div>
          </Card>
        </Reveal>

        <Reveal delay={0.08}>
          <Card
            title="Painéis visuais"
            desc="Dashboard completo pra acompanhar transações, cobranças e sacar na hora."
          >
            <div className="relative flex items-center justify-center">
              <div className={`${glassIcon} -mr-3 translate-y-6 -rotate-6 transition-transform duration-500 group-hover:-translate-x-2 group-hover:rotate-[-10deg]`}>
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="M3 13h6V3H3v10Zm0 8h6v-6H3v6Zm8 0h10V11H11v10Zm0-18v6h10V3H11Z" />
                </svg>
              </div>
              <div className={`${glassIcon} z-10 -translate-y-4 transition-transform duration-500 group-hover:-translate-y-6`}>
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="M3 17l6-6 4 4 8-8" />
                  <path d="M15 7h6v6" />
                </svg>
              </div>
              <div className={`${glassIcon} -ml-3 translate-y-6 rotate-6 transition-transform duration-500 group-hover:translate-x-2 group-hover:rotate-[10deg]`}>
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <rect x="2" y="5" width="20" height="14" rx="2" />
                  <path d="M2 10h20" />
                </svg>
              </div>
            </div>
          </Card>
        </Reveal>

        <Reveal delay={0.16}>
          <Card
            title="Tudo organizado"
            desc="Categorias claras pra você não rolar por um muro de recursos soltos."
          >
            <div className="relative flex h-full w-full items-center justify-center">
              <div className="absolute h-44 w-44 rounded-full border border-white/[0.06]" />
              <div className="absolute h-64 w-64 rounded-full border border-white/[0.04]" />
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/[0.1] bg-white/[0.04]">
                <img src="/laranjapay-icon.png" alt="" className="h-9 w-9 rounded-lg" />
              </div>
              {[
                { x: '-84px', y: '-38px', d: 'M13 2 3 14h7l-1 8 10-12h-7l1-8Z' },
                { x: '86px', y: '-52px', d: 'M12 2v20M2 12h20' },
                { x: '96px', y: '34px', d: 'M4 4h16v16H4z' },
                { x: '-96px', y: '42px', d: 'M12 3a9 9 0 1 0 9 9' },
              ].map((it, i) => (
                <div
                  key={i}
                  className="absolute flex h-11 w-11 items-center justify-center rounded-full border border-white/[0.08] bg-[#0d0906] text-white/50"
                  style={{ transform: `translate(${it.x}, ${it.y})` }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                    <path d={it.d} />
                  </svg>
                </div>
              ))}
            </div>
          </Card>
        </Reveal>

        <Reveal>
          <Card
            title="Escolha sua stack"
            desc="Node, Python, PHP ou REST puro. SDK oficial em todos os sabores."
          >
            <div className="w-full space-y-3 px-8">
              {['Node.js', 'Python', 'PHP', 'REST API'].map((s, i) => (
                <div
                  key={s}
                  className="flex items-center gap-4 rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3"
                >
                  <span className="h-2 w-2 rounded-full bg-[#ff6a00]/70" />
                  <span className="font-mono text-[12.5px] text-white/60">{s}</span>
                  <span
                    className="ml-auto h-2 rounded-full bg-white/[0.06]"
                    style={{ width: `${88 - i * 16}px` }}
                  />
                  <span className="h-2 w-10 rounded-full bg-white/[0.04]" />
                </div>
              ))}
            </div>
          </Card>
        </Reveal>

        <Reveal delay={0.08}>
          <Card
            title="Pronto pra IA"
            desc="Servidor MCP oficial. Seu agente cria cobrança, checa status e saca sem você escrever integração nenhuma."
          >
            <div className="w-full px-8">
              <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#080503]">
                <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-2.5">
                  <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/35">
                    MCP
                  </span>
                  <span className="font-mono text-[11px] text-white/35">mcp.laranja.site</span>
                </div>
                <div className="space-y-1.5 px-4 py-4 font-mono text-[12.5px] leading-relaxed">
                  <div>
                    <span className="text-white/50">&gt; "cria uma cobrança pix de R$ 49,90"</span>
                  </div>
                  <div>&nbsp;</div>
                  <div>
                    <span className="text-white/70">tool:</span>{' '}
                    <span className="text-[#ffb566]">criar_cobranca_pix</span>
                    <span className="text-white/50">({'{'} valor: </span>
                    <span className="text-[#ff8a3d]">49.90</span>
                    <span className="text-white/50"> {'}'})</span>
                  </div>
                  <div>
                    <span className="text-white/40">✓ cobrança criada</span>
                  </div>
                </div>
              </div>
            </div>
          </Card>
        </Reveal>

        <Reveal delay={0.16}>
          <Card
            title="Crescendo rápido"
            desc="A infraestrutura PIX que mais cresce no Brasil. Nem chega perto."
          >
            <div className="text-center">
              <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/35">
                Processados via PIX
              </div>
              <div className="mt-3 bg-gradient-to-b from-white to-white/40 bg-clip-text font-mono text-6xl font-medium tracking-tight text-transparent">
                R$ 2,4M+
              </div>
            </div>
          </Card>
        </Reveal>
      </div>
    </section>
  )
}
