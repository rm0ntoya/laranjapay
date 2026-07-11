import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Trophy } from 'lucide-react';
import { getAchievementsFn } from '@/lib/api/achievements.functions';
import { BrandLoader } from '@/components/ui/brand-loader';
import { AchievementCard } from '@/components/app/AchievementCard';
import { formatBRL } from '@/lib/mock-data';

export const Route = createFileRoute('/app/conquistas')({
  head: () => ({ meta: [{ title: 'Conquistas — LaranjaPay' }] }),
  component: Conquistas,
});

function tierLabel(cents: number | null): string {
  if (cents === null) return '10M+';
  const map: Record<number, string> = { 1_000_000: 'R$ 10k', 10_000_000: 'R$ 100k', 50_000_000: 'R$ 500k', 100_000_000: 'R$ 1M', 500_000_000: 'R$ 5M', 1_000_000_000: 'R$ 10M' };
  return map[cents] ?? '';
}

function Conquistas() {
  const { data, isLoading } = useQuery({ queryKey: ['achievements'], queryFn: () => getAchievementsFn() });
  if (isLoading) return <div className="flex justify-center py-20"><BrandLoader /></div>;
  if (!data || !data.loggedIn) return null;

  const volume = data.conquistas.filter((c) => c.tipo === 'volume');
  const acoes = data.conquistas.filter((c) => c.tipo === 'acao');

  return (
    <div className="space-y-8">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-3xl border border-border bg-[#0d0d0d] p-6 text-center text-white">
        <div className="pointer-events-none absolute left-1/2 top-0 h-48 w-72 -translate-x-1/2 rounded-full bg-lp-orange/20 blur-3xl" />
        <div className="relative">
          <Trophy className="mx-auto h-10 w-10 text-lp-orange" />
          <p className="mt-2 text-sm text-white/60">Total recebido</p>
          <p className="text-4xl font-extrabold tabular-nums">{formatBRL(data.totalRecebidoCents / 100)}</p>
          <div className="mx-auto mt-4 max-w-md">
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-gradient-brand" style={{ width: `${data.progressoPct}%` }} />
            </div>
            <p className="mt-2 flex items-center justify-center gap-1 text-xs text-white/60">
              {data.proximoTierCents === null ? <>Nível máximo atingido! <Trophy className="h-3.5 w-3.5" /></> : `${data.progressoPct}% rumo a ${tierLabel(data.proximoTierCents)}`}
            </p>
          </div>
          <p className="mt-4 text-sm font-medium text-white/80">{data.totalDesbloqueadas} de {data.totalConquistas} conquistas desbloqueadas</p>
        </div>
      </div>

      {/* Marcos de volume */}
      <section>
        <h2 className="mb-3 text-base font-bold text-foreground">Marcos de volume</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {volume.map((a, i) => <AchievementCard key={a.id} a={a} index={i} />)}
        </div>
      </section>

      {/* Conquistas de ação */}
      <section>
        <h2 className="mb-3 text-base font-bold text-foreground">Conquistas</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {acoes.map((a, i) => <AchievementCard key={a.id} a={a} index={i} />)}
        </div>
      </section>
    </div>
  );
}
