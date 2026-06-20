import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { motion } from 'framer-motion';
import { Trophy } from 'lucide-react';
import { getAchievementsFn } from '@/lib/api/achievements.functions';
import { formatBRL } from '@/lib/mock-data';

function tierLabel(cents: number | null): string {
  if (cents === null) return '10M+';
  const map: Record<number, string> = { 0: 'Início', 1_000_000: '10k', 10_000_000: '100k', 50_000_000: '500k', 100_000_000: '1M', 500_000_000: '5M', 1_000_000_000: '10M' };
  return map[cents] ?? '';
}

export function MetaWidget() {
  const { data } = useQuery({ queryKey: ['achievements'], queryFn: () => getAchievementsFn() });
  if (!data || !data.loggedIn) return null;
  const pct = data.progressoPct;
  const proximo = data.proximoTierCents;

  return (
    <Link
      to="/app/conquistas"
      className="hidden items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 transition-colors hover:border-lp-orange-light/60 sm:flex"
      title="Suas conquistas"
    >
      <Trophy className="h-4 w-4 text-lp-orange" />
      <span className="text-xs font-semibold tabular-nums text-foreground">{formatBRL(data.totalRecebidoCents / 100)}</span>
      <span className="relative h-1.5 w-16 overflow-hidden rounded-full bg-muted">
        <motion.span
          className="absolute inset-y-0 left-0 rounded-full bg-gradient-brand"
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
        />
      </span>
      <span className="text-[11px] text-muted-foreground">{proximo === null ? 'máx' : tierLabel(proximo)}</span>
    </Link>
  );
}
