'use client';
import { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Gauge } from 'lucide-react';
import StatCard from './stat-card';
import SaldoCard from './saldo-card';
import { Progress } from '@/components/ui/progress';
import { formatBRL } from '@/components/format';

interface Resumo {
  saldoDisponivelCents: number;
  dailyLimitCents: number;
  recebidoHojeCents: number;
  enviadoHojeCents: number;
  qtdRecebidoHoje: number;
  qtdEnviadoHoje: number;
  limiteDiarioRestanteCents: number;
}

export default function StatsRow() {
  const [r, setR] = useState<Resumo | null>(null);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    let vivo = true;
    fetch('/api/dashboard')
      .then((res) => { if (!res.ok) throw new Error(); return res.json(); })
      .then((j) => { if (vivo) setR(j); })
      .catch(() => { if (vivo) setErro(true); });
    return () => { vivo = false; };
  }, []);

  if (erro) {
    return (
      <div className="rounded-lg border border-border bg-card p-4 text-sm text-fg-muted">
        Não foi possível carregar o resumo da conta.
      </div>
    );
  }

  if (!r) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-[104px] animate-pulse rounded-lg border border-border bg-surface-2" />
        ))}
      </div>
    );
  }

  const usadoPct = r.dailyLimitCents > 0
    ? Math.min(100, Math.round((r.enviadoHojeCents / r.dailyLimitCents) * 100))
    : 0;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <SaldoCard valor={formatBRL(r.saldoDisponivelCents)} />

      <StatCard
        titulo="Recebido hoje"
        valor={formatBRL(r.recebidoHojeCents)}
        icon={ArrowDownLeft}
        iconClassName="text-success"
        sub={`${r.qtdRecebidoHoje} ${r.qtdRecebidoHoje === 1 ? 'transação' : 'transações'} hoje`}
      />

      <StatCard
        titulo="Enviado hoje"
        valor={formatBRL(r.enviadoHojeCents)}
        icon={ArrowUpRight}
        iconClassName="text-destructive"
        sub={`${r.qtdEnviadoHoje} ${r.qtdEnviadoHoje === 1 ? 'transação' : 'transações'} hoje`}
      />

      <StatCard
        titulo="Limite diário restante"
        valor={formatBRL(r.limiteDiarioRestanteCents)}
        icon={Gauge}
        sub={`${formatBRL(r.enviadoHojeCents)} de ${formatBRL(r.dailyLimitCents)} usados`}
      >
        <Progress value={usadoPct} className="mt-3 h-1.5" />
      </StatCard>
    </div>
  );
}
