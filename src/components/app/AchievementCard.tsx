import { motion } from 'framer-motion';
import { Lock, Trophy, ShieldCheck, Receipt, Link2, ArrowUpRight, Star, Crown, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

const ICONS: Record<string, LucideIcon> = { Trophy, ShieldCheck, Receipt, Link2, ArrowUpRight, Star, Crown };

export interface AchievementCardData {
  id: string; titulo: string; descricao: string; icone: string;
  tipo: 'volume' | 'acao'; desbloqueada: boolean; progressoPct?: number; progressoLabel?: string;
}

export function AchievementCard({ a, index }: { a: AchievementCardData; index: number }) {
  const Icon = ICONS[a.icone] ?? Trophy;
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: Math.min(index * 0.03, 0.3) }}
      className={cn(
        'relative flex flex-col items-center rounded-2xl border p-4 text-center',
        a.desbloqueada ? 'border-lp-orange/40 bg-gradient-to-b from-lp-orange/10 to-card shadow-soft' : 'border-border bg-muted/30',
      )}
    >
      <span className={cn(
        'mb-2 grid h-14 w-14 place-items-center rounded-2xl',
        a.desbloqueada ? 'bg-gradient-brand text-primary-foreground shadow-glow-mint' : 'bg-muted text-muted-foreground',
      )}>
        {a.desbloqueada ? <Icon className="h-7 w-7" /> : <Lock className="h-6 w-6" />}
      </span>
      <p className={cn('text-sm font-semibold', a.desbloqueada ? 'text-foreground' : 'text-muted-foreground')}>{a.titulo}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{a.descricao}</p>
      {!a.desbloqueada && a.progressoPct !== undefined && (
        <div className="mt-2 w-full">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-lp-orange" style={{ width: `${a.progressoPct}%` }} />
          </div>
          {a.progressoLabel && <p className="mt-1 text-[11px] text-muted-foreground">{a.progressoLabel}</p>}
        </div>
      )}
      {a.desbloqueada && (
        <span className="mt-2 rounded-full bg-success/15 px-2 py-0.5 text-[11px] font-semibold text-success">Desbloqueada</span>
      )}
    </motion.div>
  );
}
