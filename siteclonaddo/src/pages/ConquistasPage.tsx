import { motion } from 'motion/react'
import {
  Trophy, Lock, ShieldCheck, Receipt, Link2, ArrowUpRight, Star, Crown, Check,
} from 'lucide-react'
import PainelShell from '../components/painel/PainelShell'
import LightRays from '../components/reactbits/LightRays/LightRays'
import { formatBRL } from '../lib/painel-mock'

const TOTAL_RECEBIDO = 187450

const TIERS = [
  { valor: 10_000, label: 'R$ 10k' },
  { valor: 100_000, label: 'R$ 100k' },
  { valor: 500_000, label: 'R$ 500k' },
  { valor: 1_000_000, label: 'R$ 1M' },
  { valor: 5_000_000, label: 'R$ 5M' },
  { valor: 10_000_000, label: 'R$ 10M' },
]

const proximoTier = TIERS.find((t) => t.valor > TOTAL_RECEBIDO)
const tierAnterior = [...TIERS].reverse().find((t) => t.valor <= TOTAL_RECEBIDO)
const progressoPct = proximoTier
  ? Math.round((((TOTAL_RECEBIDO - (tierAnterior?.valor ?? 0)) / (proximoTier.valor - (tierAnterior?.valor ?? 0))) * 100))
  : 100

const ACOES = [
  { titulo: 'Verificação concluída', descricao: 'Identidade confirmada', icone: ShieldCheck, desbloqueada: true },
  { titulo: 'Primeira cobrança', descricao: 'Emitiu sua primeira cobrança', icone: Receipt, desbloqueada: true },
  { titulo: 'Primeiro link', descricao: 'Criou um link de pagamento', icone: Link2, desbloqueada: true },
  { titulo: 'Primeira transferência', descricao: 'Enviou um PIX pra alguém', icone: ArrowUpRight, desbloqueada: false, progressoPct: 0, progressoLabel: 'Envie seu primeiro PIX' },
  { titulo: '100 avaliações', descricao: '5 estrelas de clientes', icone: Star, desbloqueada: false, progressoPct: 62, progressoLabel: '62 de 100' },
  { titulo: 'Vendedor Elite', descricao: 'Top 1% da plataforma', icone: Crown, desbloqueada: false, progressoPct: 18, progressoLabel: '18% do caminho' },
]

function TierBadge({ tier, unlocked, current }: { tier: (typeof TIERS)[number]; unlocked: boolean; current: boolean }) {
  return (
    <div className="flex shrink-0 flex-col items-center gap-2">
      <div className="relative">
        {current && (
          <motion.span
            className="absolute inset-0 rounded-full bg-[#ffb566]/30 blur-md"
            animate={{ scale: [1, 1.18, 1], opacity: [0.5, 0.15, 0.5] }}
            transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
          />
        )}
        <span
          className={`relative grid h-16 w-16 place-items-center rounded-full border-2 transition-colors sm:h-20 sm:w-20 ${
            unlocked
              ? 'border-[#ff8a3d] bg-gradient-to-b from-[#ff8a3d] to-[#c24f00] text-white shadow-[0_0_30px_-5px_rgba(255,106,0,0.7)]'
              : current
                ? 'border-[#ffb566]/50 bg-white/[0.04] text-[#ffb566]/70'
                : 'border-white/[0.12] bg-white/[0.03] text-white/25'
          }`}
        >
          {unlocked ? <Trophy className="h-7 w-7 sm:h-8 sm:w-8" /> : <Lock className="h-6 w-6" />}
        </span>
      </div>
      <p className={`font-mono text-[12px] font-semibold tabular-nums ${unlocked ? 'text-white' : current ? 'text-[#ffb566]/80' : 'text-white/35'}`}>{tier.label}</p>
      {current && <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-[#ffb566]/60">próxima</p>}
    </div>
  )
}

export default function ConquistasPage() {
  return (
    <PainelShell title="Conquistas">
      <div className="pointer-events-none fixed inset-0 z-[100] opacity-70">
        <LightRays
          raysOrigin="top-center"
          raysColor="#ff6a00"
          raysSpeed={1.1}
          lightSpread={0.7}
          rayLength={1.5}
          followMouse
          mouseInfluence={0.1}
          noiseAmount={0.06}
          distortion={0.04}
          pulsating
          fadeDistance={1.1}
          saturation={1.1}
        />
      </div>

      <div className="mx-auto max-w-6xl space-y-10">
        {/* Hero */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="relative overflow-hidden rounded-[32px] border border-white/[0.08] bg-gradient-to-b from-[#160c05] to-black px-6 py-14 text-center"
        >
          <div className="pointer-events-none absolute left-1/2 top-0 h-64 w-96 -translate-x-1/2 rounded-full bg-[#ff6a00]/25 blur-[100px]" />
          <div className="relative">
            <Trophy className="mx-auto h-12 w-12 text-[#ff8a3d] drop-shadow-[0_0_20px_rgba(255,106,0,0.5)]" />
            <p className="mt-3 font-mono text-[12px] uppercase tracking-[0.2em] text-white/40">Total recebido na LaranjaPay</p>
            <p className="mt-2 bg-gradient-to-b from-white to-white/70 bg-clip-text text-5xl font-semibold tabular-nums text-transparent sm:text-6xl">
              {formatBRL(TOTAL_RECEBIDO)}
            </p>

            <div className="mx-auto mt-8 max-w-md">
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                <motion.div
                  className="h-full rounded-full bg-gradient-to-r from-[#ff6a00] to-[#ffb566]"
                  initial={{ width: 0 }}
                  animate={{ width: `${progressoPct}%` }}
                  transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1], delay: 0.3 }}
                />
              </div>
              <p className="mt-2.5 text-[13px] text-white/50">
                {proximoTier ? `${progressoPct}% rumo a ${proximoTier.label}` : 'Nível máximo atingido! 🏆'}
              </p>
            </div>

            <p className="mt-5 text-sm font-medium text-white/70">
              {ACOES.filter((a) => a.desbloqueada).length + TIERS.filter((t) => t.valor <= TOTAL_RECEBIDO).length} de{' '}
              {ACOES.length + TIERS.length} conquistas desbloqueadas
            </p>
          </div>
        </motion.div>

        {/* Roadmap de marcos */}
        <section>
          <h2 className="mb-5 font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Marcos de volume</h2>
          <div className="relative overflow-x-auto pb-2">
            <div className="relative flex min-w-max items-start gap-4 px-2 sm:gap-8">
              <div className="absolute left-8 right-8 top-8 h-px bg-gradient-to-r from-[#ff6a00]/60 via-white/10 to-white/5 sm:top-10" />
              {TIERS.map((t) => (
                <TierBadge
                  key={t.label}
                  tier={t}
                  unlocked={t.valor <= TOTAL_RECEBIDO}
                  current={t.label === proximoTier?.label}
                />
              ))}
            </div>
          </div>
        </section>

        {/* Conquistas de ação */}
        <section>
          <h2 className="mb-5 font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Conquistas</h2>
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
            {ACOES.map((a, i) => (
              <motion.div
                key={a.titulo}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.05 * i }}
                className={`relative flex flex-col items-center rounded-2xl border p-4 text-center backdrop-blur-xl ${
                  a.desbloqueada
                    ? 'border-[#ff6a00]/30 bg-gradient-to-b from-[#ff6a00]/[0.08] to-black/40'
                    : 'border-white/[0.06] bg-black/30'
                }`}
              >
                <span
                  className={`mb-2.5 grid h-14 w-14 place-items-center rounded-2xl ${
                    a.desbloqueada
                      ? 'bg-gradient-to-br from-[#ff8a3d] to-[#c24f00] text-white shadow-[0_0_20px_-4px_rgba(255,106,0,0.6)]'
                      : 'bg-white/[0.04] text-white/25'
                  }`}
                >
                  {a.desbloqueada ? <a.icone className="h-6 w-6" /> : <Lock className="h-5 w-5" />}
                </span>
                <p className={`text-[13px] font-semibold ${a.desbloqueada ? 'text-white' : 'text-white/50'}`}>{a.titulo}</p>
                <p className="mt-0.5 text-[11.5px] text-white/40">{a.descricao}</p>

                {!a.desbloqueada && a.progressoPct !== undefined && (
                  <div className="mt-2.5 w-full">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                      <div className="h-full rounded-full bg-[#ff6a00]" style={{ width: `${a.progressoPct}%` }} />
                    </div>
                    {a.progressoLabel && <p className="mt-1 text-[10.5px] text-white/35">{a.progressoLabel}</p>}
                  </div>
                )}
                {a.desbloqueada && (
                  <span className="mt-2.5 flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-400">
                    <Check className="h-3 w-3" /> Desbloqueada
                  </span>
                )}
              </motion.div>
            ))}
          </div>
        </section>
      </div>
    </PainelShell>
  )
}
