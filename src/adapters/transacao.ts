import { centsToReais } from './money';
import type { Transacao } from '@/db/schema';
import type { Transacao as TxView } from '@/lib/mock-data';

const STATUS: Record<string, TxView['status']> = {
  completed: 'concluido',
  confirmed: 'concluido',
  pending_payment: 'pendente',
  processing: 'pendente',
  failed: 'falhou',
  rejected: 'falhou',
  expired: 'falhou',
};

export function toTxView(t: Transacao): TxView {
  return {
    id: t.id,
    tipo: t.direcao === 'cash_in' ? 'recebido' : 'enviado',
    status: STATUS[t.estado] ?? 'pendente',
    contraparte: t.contraparte ?? 'LaranjaPay',
    valor: centsToReais(t.valorBaseCents),
    valorBruto: centsToReais(t.valorBaseCents),
    taxa: centsToReais(t.taxaCents),
    valorLiquido: centsToReais(t.liquidoCents),
    data: t.createdAt.toISOString(),
    // reenvio de webhook (extrato) só faz sentido pra cobrança (cash-in) gerada via API
    geradaPorApi: t.direcao === 'cash_in' && t.apiAppId != null,
  };
}
