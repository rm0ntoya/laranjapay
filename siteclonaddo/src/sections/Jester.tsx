import Reveal from '../components/Reveal'

export default function Jester() {
  return (
    <section className="mx-auto max-w-[1720px] px-6 py-28 lg:px-14">
      <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
        <Reveal>
          <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-white/40">
            Sem letra miúda
          </span>
          <h2 className="mt-4 text-4xl font-medium tracking-tight text-white md:text-[46px]">
            Ninguém quer ser<br />o bobo da corte
          </h2>
          <p className="mt-6 max-w-md text-lg leading-relaxed text-white/55">
            Taxa escondida, prazo que nunca chega, suporte que some — é assim que banco tradicional
            te deixa: sentado, olhando a mesa vazia, sem saber onde foi parar seu dinheiro.
          </p>
          <p className="mt-4 max-w-md text-lg leading-relaxed text-white/55">
            Na LaranjaPay a conta fecha na hora, a taxa é a mesma pra todo mundo e o saque cai todo
            dia — inclusive fim de semana. Sem teatro, sem trono, sem bobagem.
          </p>
        </Reveal>

        <Reveal delay={0.1}>
          <div className="group relative overflow-hidden rounded-[28px] border border-white/[0.08] bg-[#0a0603] shadow-[0_30px_90px_-30px_rgba(0,0,0,0.7)]">
            <img
              src="/images/bobo-da-corte.png"
              alt="Pintura de um bobo da corte sentado sozinho à mesa, olhando para baixo"
              className="aspect-[4/3] w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0a0603]/60 via-transparent to-transparent" />
          </div>
        </Reveal>
      </div>
    </section>
  )
}
