export type Direcao = 'cash_in' | 'cash_out';
export type Estado = 'pending_payment' | 'processing' | 'confirmed' | 'completed' | 'failed' | 'rejected' | 'expired';

export const DIRECAO_LABELS: Record<Direcao, string> = {
  cash_in: 'Entrada',
  cash_out: 'Saída',
};

export const ESTADO_LABELS: Record<Estado, string> = {
  pending_payment: 'Pendente',
  processing: 'Processando',
  confirmed: 'Confirmado',
  completed: 'Concluído',
  failed: 'Falhou',
  rejected: 'Rejeitado',
  expired: 'Expirado',
};

export const ESTADO_BADGE_CLASS: Record<Estado, string> = {
  pending_payment: 'bg-warning/20 text-warning',
  processing: 'bg-warning/20 text-warning',
  confirmed: 'bg-success/20 text-success',
  completed: 'bg-success/20 text-success',
  failed: 'bg-destructive/20 text-destructive',
  rejected: 'bg-destructive/20 text-destructive',
  expired: 'bg-muted text-muted-foreground',
};

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}
