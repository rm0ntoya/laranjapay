import Reveal from '../components/Reveal'

type T = { handle: string; text: string; avatar: number }

const col1: T[] = [
  { handle: '@camila.modas', text: 'Nunca mais perdi venda por medo de golpe. O antifraude da LaranjaPay pega o que eu não pegaria sozinho.', avatar: 5 },
  { handle: '@devmariana', text: 'Migrei pra LaranjaPay e minha conversão no checkout subiu quase 20%. Cliente paga e já recebe na hora, sem enrolação.', avatar: 9 },
  { handle: '@pedro_ship', text: 'O que mais me deixa tranquilo é saber que meu dinheiro tá seguro. Suporte responde rápido quando precisei.', avatar: 12 },
]
const col2: T[] = [
  { handle: '@ana.artesanato', text: 'Configurei meu link de pagamento em 5 minutos, sem entender nada de tecnologia. Foi só copiar e mandar pro cliente.', avatar: 20 },
  { handle: '@joao_indie', text: 'Cliente reclamava de boleto feio antes. Agora com nossa marca no boleto, parece coisa de empresa grande.', avatar: 33 },
  { handle: '@techdobruno', text: 'O saque cai na hora, mesmo de madrugada. Isso mudou meu fluxo de caixa completamente.', avatar: 15 },
]
const col3: T[] = [
  { handle: '@rafa.saas', text: 'Testei três plataformas antes de decidir. Nenhuma tinha esse nível de facilidade pra quem não é da área técnica.', avatar: 22 },
  { handle: '@carladev_', text: 'Minha conversão de carrinho abandonado melhorou muito depois que troquei pra PIX instantâneo com a LaranjaPay.', avatar: 26 },
  { handle: '@mateus.mvp', text: 'Já indiquei pra três amigos que também vendem online. A segurança e a rapidez fazem toda diferença no dia a dia.', avatar: 8 },
]

function TCard({ t }: { t: T }) {
  return (
    <div className="glass-card rounded-2xl p-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <img
            src={`https://i.pravatar.cc/64?img=${t.avatar}`}
            alt=""
            className="h-8 w-8 rounded-full object-cover"
          />
          <span className="font-mono text-[13px] text-white/50">{t.handle}</span>
        </div>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" className="text-white/25">
          <path d="M18.9 2H22l-6.8 7.8L23.2 22h-6.3l-4.9-6.4L6.4 22H3.3l7.3-8.3L1.6 2H8l4.4 5.9L18.9 2Zm-1.1 18h1.7L7.1 3.7H5.3L17.8 20Z" />
        </svg>
      </div>
      <p className="mt-4 text-[15px] leading-relaxed text-white/75">{t.text}</p>
    </div>
  )
}

function Column({ items, reverse = false, className = '' }: { items: T[]; reverse?: boolean; className?: string }) {
  const doubled = [...items, ...items]
  return (
    <div className={`h-[560px] overflow-hidden [mask-image:linear-gradient(to_bottom,transparent,black_12%,black_88%,transparent)] ${className}`}>
      <div className={`flex flex-col gap-5 ${reverse ? 'marquee-y-reverse' : 'marquee-y'}`}>
        {doubled.map((t, i) => (
          <TCard key={i} t={t} />
        ))}
      </div>
    </div>
  )
}

export default function Testimonials() {
  return (
    <section className="mx-auto max-w-[1720px] px-6 py-28 lg:px-14">
      <Reveal>
        <h2 className="text-4xl font-medium tracking-tight text-white md:text-[54px]">
          Amado por quem vende
        </h2>
      </Reveal>
      <div className="mt-14 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        <Column items={col1} />
        <Column items={col2} reverse className="hidden md:block" />
        <Column items={col3} className="hidden xl:block" />
      </div>
    </section>
  )
}
