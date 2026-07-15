import Reveal from '../components/Reveal'
import MagicBento from '../components/MagicBento'
import ClientOnly from '../ClientOnly'

export default function FeatureBento() {
  return (
    <section className="mx-auto max-w-[1720px] px-6 py-28 lg:px-14">
      <Reveal>
        <h2 className="text-4xl font-medium tracking-tight text-white md:text-[54px]">
          Feito pra vender mais
        </h2>
      </Reveal>
      <Reveal delay={0.04}>
        <p className="mt-4 max-w-lg text-lg text-white/50">
          Cada recurso pensado pra tirar obstáculo do seu caminho, não pra criar mais um.
        </p>
      </Reveal>

      <div className="mt-14">
        <ClientOnly>
          <MagicBento
            textAutoHide
            enableStars
            enableSpotlight
            enableBorderGlow
            enableTilt={false}
            enableMagnetism
            clickEffect
            spotlightRadius={380}
            particleCount={10}
            glowColor="255, 106, 0"
          />
        </ClientOnly>
      </div>
    </section>
  )
}
