'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { formatBRL } from '@/src/domain/money';
import { Badge } from '@/components/ui/badge';
import { DIRECAO_LABELS, ESTADO_LABELS, ESTADO_BADGE_CLASS, formatDateTime, type Direcao, type Estado } from '@/src/domain/transacao';

interface TransacaoDetalhe {
  id: string;
  direcao: Direcao;
  estado: Estado;
  valorBaseCents: number;
  taxaCents: number;
  custoBspayCents: number;
  liquidoCents: number;
  contraparte: string | null;
  bspayRef: string | null;
  createdAt: string;
}

export default function ExtratoDetalhePage() {
  const params = useParams<{ id: string }>();
  const id = params.id;

  const [tx, setTx] = useState<TransacaoDetalhe | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchTx = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotFound(false);
    try {
      const res = await fetch(`/api/transacoes/${id}`);
      if (res.status === 404) { setNotFound(true); return; }
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setError(j.error ?? 'Erro ao carregar a transação.');
        return;
      }
      setTx(await res.json());
    } catch {
      setError('Falha de conexão. Verifique sua internet e tente novamente.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { fetchTx(); }, [fetchTx]);

  const entrada = tx?.direcao === 'cash_in';
  const Icon = entrada ? ArrowDownLeft : ArrowUpRight;

  return (
    <main className="mx-auto w-full max-w-[560px] p-4 lg:p-8">
      <Link href="/app/extrato" className="text-sm text-primary underline">← Voltar ao extrato</Link>

      {loading && <p className="mt-4 text-sm text-fg-muted">Carregando...</p>}

      {!loading && notFound && (
        <div className="mt-4 glass-card rounded-[24px] p-6 text-center">
          <p className="text-sm text-fg-muted">Transação não encontrada.</p>
        </div>
      )}

      {!loading && !notFound && error && (
        <div className="mt-4 glass-card rounded-[24px] p-6 text-center">
          <p className="text-sm text-destructive">{error}</p>
          <button onClick={fetchTx} className="mt-2 text-sm text-primary underline">Tentar novamente</button>
        </div>
      )}

      {!loading && !notFound && !error && tx && (
        <div className="anim-up mt-4 glass-card rounded-[24px] p-6">
          <div className="anim-up-1 flex flex-col items-center text-center">
            <span className={`flex size-14 items-center justify-center rounded-full glass-inset ${entrada ? 'text-success' : 'text-destructive'}`}>
              <Icon className="size-6" />
            </span>
            <p className="mt-3 text-xs font-medium text-fg-muted">{DIRECAO_LABELS[tx.direcao]}</p>
            <p className={`tnum mt-1 text-3xl font-bold ${entrada ? 'text-success' : 'text-destructive'}`}>
              {entrada ? '+' : '−'} {formatBRL(tx.liquidoCents)}
            </p>
            <Badge variant="outline" className={`mt-3 ${ESTADO_BADGE_CLASS[tx.estado]}`}>
              {ESTADO_LABELS[tx.estado]}
            </Badge>
          </div>

          <dl className="anim-up-2 mt-6 divide-y divide-border/60 text-sm">
            <div className="flex items-center justify-between gap-3 py-3">
              <dt className="text-fg-muted">{entrada ? 'De' : 'Para'}</dt>
              <dd className="min-w-0 truncate text-right text-foreground">{tx.contraparte ?? '—'}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-3">
              <dt className="text-fg-muted">Data e hora</dt>
              <dd className="text-right text-foreground">{formatDateTime(tx.createdAt)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-3">
              <dt className="text-fg-muted">Valor bruto</dt>
              <dd className="tnum text-right text-foreground">{formatBRL(tx.valorBaseCents)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-3">
              <dt className="text-fg-muted">Taxa</dt>
              <dd className="tnum text-right text-foreground">{formatBRL(tx.taxaCents)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-3">
              <dt className="text-fg-muted">Valor líquido</dt>
              <dd className="tnum text-right font-semibold text-foreground">{formatBRL(tx.liquidoCents)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-3">
              <dt className="text-fg-muted">ID da transação</dt>
              <dd className="min-w-0 truncate text-right text-foreground">{tx.id}</dd>
            </div>
            {tx.bspayRef && (
              <div className="flex items-center justify-between gap-3 py-3">
                <dt className="text-fg-muted">Referência do provedor</dt>
                <dd className="min-w-0 truncate text-right text-foreground">{tx.bspayRef}</dd>
              </div>
            )}
          </dl>
        </div>
      )}
    </main>
  );
}
