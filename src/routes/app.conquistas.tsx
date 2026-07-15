import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  Trophy, Lock, ShieldCheck, Receipt, Link2, ArrowUpRight, Star, Crown, Check, type LucideIcon,
} from 'lucide-react';
import { getAchievementsFn } from '@/lib/api/achievements.functions';
import { BrandLoader } from '@/components/ui/brand-loader';
import { SectionLabel } from '@/components/ui-pro/glass';
import { formatBRL } from '@/lib/mock-data';

export const Route = createFileRoute('/app/conquistas')({
  head: () => ({ meta: [{ title: 'Conquistas — LaranjaPay' }] }),
  component: Conquistas,
});

const ICONS: Record<string, LucideIcon> = { Trophy, ShieldCheck, Receipt, Link2, ArrowUpRight, Star, Crown };

/** Rótulo curto do tier a partir do valor em centavos vindo do servidor. */
function tierLabel(cents: number | null): string {
  if (cents === null) return '10M+';
  const map: Record<number, string> = {
    1_000_000: 'R$ 10k', 10_000_000: 'R$ 100k', 50_000_000: 'R$ 500k',
    100_000_000: 'R$ 1M', 500_000_000: 'R$ 5M', 1_000_000_000: 'R$ 10M',
  };
  return map[cents] ?? '';
}

interface Conquista {
  id: string; titulo: string; descricao: string; icone: string;
  tipo: 'volume' | 'acao'; desbloqueada: boolean; progressoPct?: number; progressoLabel?: string;
}

function TierBadge({ label, unlocked, current }: { label: string; unlocked: boolean; current: boolean }) {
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
      <p className={`font-mono text-[12px] font-semibold tabular-nums ${unlocked ? 'text-white' : current ? 'text-[#ffb566]/80' : 'text-white/35'}`}>{label}</p>
      {current && <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-[#ffb566]/60">próxima</p>}
    </div>
  );
}

function Conquistas() {
  const { data, isLoading } = useQuery({ queryKey: ['achievements'], queryFn: () => getAchievementsFn() });
  if (isLoading) return <div className="flex justify-center py-20"><BrandLoader /></div>;
  if (!data || !data.loggedIn) return null;

  const conquistas = data.conquistas as Conquista[];
  const volume = conquistas.filter((c) => c.tipo === 'volume');
  const acoes = conquistas.filter((c) => c.tipo === 'acao');

  // O primeiro marco de volume ainda não desbloqueado é a "próxima" (== proximoTier do servidor).
  const proximaVolumeId = volume.find((c) => !c.desbloqueada)?.id;

  return (
    <div className="relative mx-auto max-w-6xl space-y-10">
      {/* Luz ambiente laranja (CSS puro, substitui o SideRays/ogl do mock) */}
      <div className="pointer-events-none fixed right-0 top-0 z-0 h-[70vh] w-[45vw] rounded-full bg-[#ff6a00]/20 blur-[120px]" />

      {/* Hero */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 overflow-hidden rounded-[32px] border border-white/[0.08] bg-gradient-to-b from-[#160c05] to-black px-6 py-14 text-center"
      >
        <div className="pointer-events-none absolute left-1/2 top-0 h-64 w-96 -translate-x-1/2 rounded-full bg-[#ff6a00]/25 blur-[100px]" />
        <div className="relative">
          <Trophy className="mx-auto h-12 w-12 text-[#ff8a3d] drop-shadow-[0_0_20px_rgba(255,106,0,0.5)]" />
          <p className="mt-3 font-mono text-[12px] uppercase tracking-[0.2em] text-white/40">Total recebido na LaranjaPay</p>
          <p className="mt-2 bg-gradient-to-b from-white to-white/70 bg-clip-text text-5xl font-semibold tabular-nums text-transparent sm:text-6xl">
            {formatBRL(data.totalRecebidoCents / 100)}
          </p>

          <div className="mx-auto mt-8 max-w-md">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-[#ff6a00] to-[#ffb566]"
                initial={{ width: 0 }}
                animate={{ width: `${data.progressoPct}%` }}
                transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1], delay: 0.3 }}
              />
            </div>
            <p className="mt-2.5 flex items-center justify-center gap-1 text-[13px] text-white/50">
              {data.proximoTierCents === null ? <>Nível máximo atingido! <Trophy className="h-3.5 w-3.5" /></> : `${data.progressoPct}% rumo a ${tierLabel(data.proximoTierCents)}`}
            </p>
          </div>

          <p className="mt-5 text-sm font-medium text-white/70">
            {data.totalDesbloqueadas} de {data.totalConquistas} conquistas desbloqueadas
          </p>
        </div>
      </motion.div>

      {/* Roadmap de marcos */}
      <section className="relative z-10">
        <SectionLabel className="mb-5">Marcos de volume</SectionLabel>
        <div className="relative overflow-x-auto pb-2">
          <div className="relative mx-auto flex w-fit items-start justify-center gap-4 px-2 sm:gap-8">
            <div className="absolute left-8 right-8 top-8 h-px bg-gradient-to-r from-[#ff6a00]/60 via-white/10 to-white/5 sm:top-10" />
            {volume.map((t) => (
              <TierBadge
                key={t.id}
                label={t.titulo.replace(/\s*recebidos$/i, '')}
                unlocked={t.desbloqueada}
                current={t.id === proximaVolumeId}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Conquistas de ação */}
      <section className="relative z-10">
        <SectionLabel className="mb-5">Conquistas</SectionLabel>
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
          {acoes.map((a, i) => {
            const Icon = ICONS[a.icone] ?? Trophy;
            return (
              <motion.div
                key={a.id}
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
                  {a.desbloqueada ? <Icon className="h-6 w-6" /> : <Lock className="h-5 w-5" />}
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
            );
          })}
        </div>
      </section>
    </div>
  );
}
