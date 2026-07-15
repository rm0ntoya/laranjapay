import Reveal from '../components/Reveal'
import ScrollFloat from '../components/ScrollFloat'
import MagicRings from '../components/reactbits/MagicRings/MagicRings'
import ClientOnly from '../ClientOnly'

export default function Partnership() {
  return (
    <section className="relative mx-auto max-w-[1720px] overflow-hidden px-6 py-28 lg:px-14">
      <div className="relative overflow-hidden rounded-[32px] border border-white/[0.06] bg-[#0a0603]">
        <div className="absolute inset-0">
          <ClientOnly>
            <MagicRings
              color="#ff6a00"
              colorTwo="#ffb566"
              ringCount={5}
              speed={0.7}
              attenuation={9}
              lineThickness={1.6}
              baseRadius={0.3}
              radiusStep={0.12}
              opacity={0.8}
              noiseAmount={0.06}
              followMouse
              mouseInfluence={0.15}
              parallax={0.03}
            />
          </ClientOnly>
        </div>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0a0603]/40 via-transparent to-[#0a0603]/70" />

        <div className="relative px-8 py-24 text-center md:py-32">
          <Reveal>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.12] bg-black/30 px-4 py-1.5 font-mono text-[11px] uppercase tracking-[0.16em] text-white/70 backdrop-blur-md">
              Parceria
            </span>
          </Reveal>

          <ClientOnly>
            <ScrollFloat
              containerClassName="mt-6 justify-center"
              textClassName="text-4xl font-medium tracking-tight text-white md:text-[54px]"
              animationDuration={1}
              ease="back.inOut(2)"
              scrollStart="center bottom+=30%"
              scrollEnd="bottom bottom-=20%"
              stagger={0.02}
            >
              LaranjaPay × Rise
            </ScrollFloat>
          </ClientOnly>

          <Reveal delay={0.1}>
            <div className="mx-auto mt-10 flex max-w-md items-center justify-center gap-6">
              <img
                src="/laranjapay-icon.png"
                alt="LaranjaPay"
                className="h-16 w-16 rounded-2xl border border-white/[0.1] bg-black/30 p-2.5 shadow-[0_20px_60px_-15px_rgba(255,106,0,0.5)]"
              />
              <span className="font-mono text-2xl text-white/30">×</span>
              <img
                src="/assets/rise-logo.png"
                alt="Rise Bots"
                className="h-16 w-16 rounded-2xl border border-white/[0.1] bg-black/30 p-2.5 shadow-[0_20px_60px_-15px_rgba(255,255,255,0.15)]"
              />
            </div>
          </Reveal>

          <Reveal delay={0.16}>
            <p className="mx-auto mt-8 max-w-2xl text-lg leading-relaxed text-white/60">
              A Rise é a plataforma completa pra vender no Telegram — e agora com a LaranjaPay
              embutida no checkout. Bot vende, cobra via PIX, libera o acesso e renova a
              assinatura sozinho. Você só acompanha o dinheiro entrando.
            </p>
          </Reveal>

          <Reveal delay={0.2}>
            <div className="mx-auto mt-12 grid max-w-3xl gap-x-10 gap-y-7 text-left sm:grid-cols-2">
              {[
                {
                  title: 'Bots e grupos VIP',
                  desc: 'Vende, cobra, libera e renova o acesso no automático.',
                },
                {
                  title: 'PIX com fallback + cartão',
                  desc: 'Cadeia de gateways PIX e Stripe no mesmo checkout — caiu um, o outro assume.',
                },
                {
                  title: 'Recuperação de vendas',
                  desc: 'Order bump, upsell e downsell disparados por gatilho.',
                },
                {
                  title: 'Vitrine + checkout web',
                  desc: 'Página pública estilo Instagram com checkout embutido.',
                },
                {
                  title: 'Pixel da Meta por bot',
                  desc: 'Eventos de conversão direto na API da Meta, por bot.',
                },
                {
                  title: 'PWA + push de vendas',
                  desc: 'Notificação no bolso a cada venda paga.',
                },
              ].map((f) => (
                <div
                  key={f.title}
                  className="rounded-2xl border border-white/[0.06] bg-black/25 p-5 backdrop-blur-sm"
                >
                  <p className="text-[15px] font-semibold text-white">{f.title}</p>
                  <p className="mt-1.5 text-sm leading-relaxed text-white/55">{f.desc}</p>
                </div>
              ))}
            </div>
          </Reveal>

          <Reveal delay={0.26}>
            <a
              href="https://laranja.meusbots.vip"
              className="btn-brand mt-11 inline-block rounded-xl px-7 py-3.5 font-mono text-[13px] font-medium uppercase tracking-[0.1em] text-white"
            >
              Saiba mais
            </a>
          </Reveal>
        </div>
      </div>
    </section>
  )
}
