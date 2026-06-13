'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { formatBRL } from '@/src/domain/money';

type Direcao = 'cash_in' | 'cash_out';
type Estado = 'pending_payment' | 'processing' | 'confirmed' | 'completed' | 'failed' | 'rejected' | 'expired';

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

const DIRECAO_LABELS: Record<Direcao, string> = {
  cash_in: 'Entrada',
  cash_out: 'Saída',
};

const ESTADO_LABELS: Record<Estado, string> = {
  pending_payment: 'Pendente',
  processing: 'Processando',
  confirmed: 'Confirmado',
  completed: 'Concluído',
  failed: 'Falhou',
  rejected: 'Rejeitado',
  expired: 'Expirado',
};

const ESTADO_BADGE_CLASS: Record<Estado, string> = {
  pending_payment: 'bg-warning/20 text-warning',
  processing: 'bg-warning/20 text-warning',
  confirmed: 'bg-success/20 text-success',
  completed: 'bg-success/20 text-success',
  failed: 'bg-destructive/20 text-destructive',
  rejected: 'bg-destructive/20 text-destructive',
  expired: 'bg-muted text-muted-foreground',
};

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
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

  return (
    <main className="mx-auto max-w-md p-6">
      <Link href="/app/extrato" className="text-sm text-primary underline">← Voltar ao extrato</Link>
      <h1 className="mt-2 text-2xl font-bold">Detalhe da transação</h1>

      {loading && <p className="mt-4 text-sm text-muted-foreground">Carregando...</p>}

      {!loading && notFound && (
        <div className="mt-4 rounded-lg border bg-card p-4 text-center">
          <p className="text-sm text-muted-foreground">Transação não encontrada.</p>
        </div>
      )}

      {!loading && !notFound && error && (
        <div className="mt-4 rounded-lg border bg-card p-4 text-center">
          <p className="text-sm text-destructive">{error}</p>
          <button onClick={fetchTx} className="mt-2 text-sm text-primary underline">Tentar novamente</button>
        </div>
      )}

      {!loading && !notFound && !error && tx && (
        <div className="mt-4 space-y-2 rounded-lg border bg-card p-6">
          <div className="flex items-center justify-between">
            <p className="font-medium">{tx.contraparte ?? '—'}</p>
            <span className={`rounded-full px-2 py-1 text-xs font-medium ${ESTADO_BADGE_CLASS[tx.estado]}`}>
              {ESTADO_LABELS[tx.estado]}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">{formatDateTime(tx.createdAt)} · {DIRECAO_LABELS[tx.direcao]}</p>
          <hr className="my-2" />
          <p><span className="text-muted-foreground">Valor bruto:</span> {formatBRL(tx.valorBaseCents)}</p>
          <p><span className="text-muted-foreground">Taxa:</span> {formatBRL(tx.taxaCents)}</p>
          <p><span className="text-muted-foreground">Valor líquido:</span> {formatBRL(tx.liquidoCents)}</p>
          <hr className="my-2" />
          <p className="text-xs text-muted-foreground">ID da transação: {tx.id}</p>
          {tx.bspayRef && <p className="text-xs text-muted-foreground">Referência do provedor: {tx.bspayRef}</p>}
        </div>
      )}
    </main>
  );
}
