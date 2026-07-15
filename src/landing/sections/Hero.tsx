import { motion } from 'motion/react'
import ColorBends from '../components/reactbits/ColorBends/ColorBends'
import GradualBlur from '../components/GradualBlur'
import DotField from '../components/DotField'
import RotatingText from '../components/RotatingText'
import ClientOnly from '../ClientOnly'

const rotatingNiches = ['I-Gaming', 'Black', 'White', 'Hot', 'Rifa']

const codeLines = [
  <>
    <span className="text-white/80">POST</span>{' '}
    <span className="text-[#ff8a3d]">/v2/transactions/cashin</span>
  </>,
  <>
    <span className="text-white/60">Authorization:</span>{' '}
    <span className="text-white/50">Bearer SEU_TOKEN</span>
  </>,
  <>&nbsp;</>,
  <>{'{'}</>,
  <>
    &nbsp;&nbsp;<span className="text-white/60">"amount"</span>:{' '}
    <span className="text-[#ffb566]">49.90</span>,
  </>,
  <>
    &nbsp;&nbsp;<span className="text-white/60">"description"</span>:{' '}
    <span className="rounded bg-white/[0.07] px-1.5 py-0.5 text-[#ff8a3d]">
      "Pedido #1234"
    </span>
  </>,
  <>{'}'}</>,
  <>&nbsp;</>,
  <>
    <span className="text-white/60">// resposta em milissegundos</span>
  </>,
  <>
    <span className="text-white/80">200 OK</span>{' '}
    <span className="text-white/50">{'{ status: '}</span>
    <span className="text-[#ffb566]">"confirmado"</span>
    <span className="text-white/50">{' }'}</span>
  </>,
]

export default function Hero() {
  return (
    <section className="relative min-h-screen overflow-hidden">
      <div className="absolute inset-0">
        <ClientOnly>
          <ColorBends
            color="#F97316"
            speed={0.2}
            frequency={1.0}
            noise={0.15}
            bandWidth={0.14}
            rotation={90}
            fadeTop={0.75}
            iterations={1}
            intensity={1.3}
          />
        </ClientOnly>
      </div>
      <div className="pointer-events-none absolute inset-0">
        <ClientOnly>
          <DotField
            dotRadius={1}
            dotSpacing={11}
            bulgeStrength={38}
            glowRadius={0}
            sparkle
            waveAmplitude={1}
            cursorRadius={650}
            cursorForce={0.09}
            gradientFrom="rgba(255,138,61,0.35)"
            gradientTo="rgba(255,106,0,0.06)"
            glowColor="transparent"
          />
        </ClientOnly>
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-48 bg-gradient-to-b from-transparent to-[#050505]" />
      <GradualBlur
        target="parent"
        position="top"
        height="7rem"
        strength={2.5}
        divCount={6}
        curve="ease-out"
        zIndex={5}
      />

      <div className="relative mx-auto grid max-w-[1720px] items-center gap-16 px-6 pb-24 pt-44 lg:grid-cols-2 lg:px-14 lg:pt-56">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        >
          <a
            href="#recursos"
            className="group inline-flex items-center gap-3 rounded-full border border-white/[0.1] bg-black/30 py-1.5 pl-1.5 pr-4 backdrop-blur-md"
          >
            <span className="rounded-full bg-gradient-to-b from-[#ff8a3d] to-[#ff6a00] px-3 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-white">
              Novo recurso
            </span>
            <span className="font-mono text-[11.5px] uppercase tracking-[0.14em] text-white/70">
              Boleto Brandado
            </span>
            <span className="text-white/60 transition-transform group-hover:translate-x-1">→</span>
          </a>

          <h1 className="mt-8 text-5xl font-medium leading-[1.1] tracking-[-0.02em] text-white md:text-[68px]">
            Pagamentos para
            <br />
            <span className="flex flex-wrap items-baseline gap-x-3">
              <span>nicho de</span>
              <RotatingText
                texts={rotatingNiches}
                mainClassName="inline-flex font-bold text-[#ff8a3d]"
                staggerFrom="first"
                initial={{ y: '100%', opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: '-100%', opacity: 0 }}
                staggerDuration={0.015}
                transition={{ type: 'tween', duration: 0.5, ease: 'easeInOut' }}
                rotationInterval={3200}
              />
            </span>
          </h1>
          <p className="mt-7 max-w-md text-lg leading-relaxed text-white/60">
            Infraestrutura PIX altamente customizável que se conecta ao seu projeto e faz seu
            faturamento se destacar na hora
          </p>
          <a
            href="#recursos"
            className="btn-brand mt-9 inline-block rounded-xl px-7 py-3.5 font-mono text-[13px] font-medium uppercase tracking-[0.1em] text-white"
          >
            Explorar Recursos
          </a>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
          className="hidden lg:block"
        >
          <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-black/40 shadow-[0_40px_120px_-20px_rgba(0,0,0,0.8)] backdrop-blur-xl">
            <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-3.5">
              <div className="flex gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
              </div>
              <button className="flex items-center gap-2 rounded-lg border border-white/[0.08] px-3 py-1 font-mono text-[12px] text-white/60">
                cashin.http <span className="text-[10px]">⌄</span>
              </button>
            </div>
            <div className="px-6 py-6 font-mono text-[13.5px] leading-[1.9] text-white/50">
              {codeLines.map((line, i) => (
                <div key={i}>{line}</div>
              ))}
            </div>
            <div className="border-t border-white/[0.06] px-6 py-3 font-mono text-[11px] uppercase tracking-[0.14em] text-white/30">
              Copie, cole, receba
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  )
}
