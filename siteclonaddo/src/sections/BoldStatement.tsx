import BlurText from '../components/BlurText'

export default function BoldStatement() {
  return (
    <section className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <BlurText
        text="Pagamentos anônimos? Vai de"
        delay={90}
        animateBy="words"
        direction="top"
        className="mx-auto justify-center text-3xl font-medium tracking-tight text-white/70 md:text-5xl"
      />
      <BlurText
        text="LaranjaPay."
        delay={90}
        animateBy="letters"
        direction="top"
        className="mx-auto mt-2 justify-center text-6xl font-black tracking-tight text-white md:text-[9rem]"
      />
    </section>
  )
}
