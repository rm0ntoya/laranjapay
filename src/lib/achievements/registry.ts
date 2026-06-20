import { TIERS_CENTS, progressoPct } from './tiers';

export interface AchievementStats {
  totalRecebidoCents: number;
  numRecebimentos: number;
  temPrimeiraCobranca: boolean;
  temVendaLink: boolean;
  temPrimeiroSaque: boolean;
  contaVerificada: boolean;
}

export interface AchievementResult {
  id: string;
  titulo: string;
  descricao: string;
  icone: string;        // nome do ícone lucide (ex: 'Trophy')
  tipo: 'volume' | 'acao';
  desbloqueada: boolean;
  progressoPct?: number;     // 0-100 (para os com progresso)
  progressoLabel?: string;   // ex: '47/100'
}

const VOLUME_LABELS: Record<number, string> = {
  1_000_000: '10k', 10_000_000: '100k', 50_000_000: '500k',
  100_000_000: '1M', 500_000_000: '5M', 1_000_000_000: '10M',
};

function volumeAchievements(s: AchievementStats): AchievementResult[] {
  return TIERS_CENTS.filter((t) => t > 0).map((marco) => ({
    id: `volume_${VOLUME_LABELS[marco]}`,
    titulo: `R$ ${VOLUME_LABELS[marco]} recebidos`,
    descricao: `Receba R$ ${VOLUME_LABELS[marco]} no total.`,
    icone: 'Trophy',
    tipo: 'volume' as const,
    desbloqueada: s.totalRecebidoCents >= marco,
    progressoPct: s.totalRecebidoCents >= marco ? 100 : Math.min(99, Math.round((s.totalRecebidoCents / marco) * 100)),
  }));
}

interface ActionDef {
  id: string; titulo: string; descricao: string; icone: string;
  done: (s: AchievementStats) => boolean;
  progress?: (s: AchievementStats) => { pct: number; label: string };
}

const ACTIONS: ActionDef[] = [
  { id: 'conta_verificada', titulo: 'Conta verificada', descricao: 'Verifique email e documentos.', icone: 'ShieldCheck', done: (s) => s.contaVerificada },
  { id: 'primeira_cobranca', titulo: 'Primeira cobrança paga', descricao: 'Receba seu primeiro pagamento.', icone: 'Receipt', done: (s) => s.numRecebimentos >= 1 },
  { id: 'venda_link', titulo: 'Primeira venda por link', descricao: 'Venda usando um link de pagamento.', icone: 'Link2', done: (s) => s.temVendaLink },
  { id: 'primeiro_saque', titulo: 'Primeiro saque', descricao: 'Saque dinheiro da conta.', icone: 'ArrowUpRight', done: (s) => s.temPrimeiroSaque },
  { id: 'recebimentos_10', titulo: '10 recebimentos', descricao: 'Receba 10 pagamentos.', icone: 'Star', done: (s) => s.numRecebimentos >= 10, progress: (s) => ({ pct: Math.min(100, Math.round((s.numRecebimentos / 10) * 100)), label: `${Math.min(s.numRecebimentos, 10)}/10` }) },
  { id: 'recebimentos_100', titulo: '100 recebimentos', descricao: 'Receba 100 pagamentos.', icone: 'Star', done: (s) => s.numRecebimentos >= 100, progress: (s) => ({ pct: Math.min(100, Math.round((s.numRecebimentos / 100) * 100)), label: `${Math.min(s.numRecebimentos, 100)}/100` }) },
  { id: 'recebimentos_1000', titulo: '1000 recebimentos', descricao: 'Receba 1000 pagamentos.', icone: 'Crown', done: (s) => s.numRecebimentos >= 1000, progress: (s) => ({ pct: Math.min(100, Math.round((s.numRecebimentos / 1000) * 100)), label: `${Math.min(s.numRecebimentos, 1000)}/1000` }) },
];

function actionAchievements(s: AchievementStats): AchievementResult[] {
  return ACTIONS.map((a) => {
    const desbloqueada = a.done(s);
    const p = a.progress?.(s);
    return {
      id: a.id, titulo: a.titulo, descricao: a.descricao, icone: a.icone, tipo: 'acao' as const,
      desbloqueada,
      ...(p ? { progressoPct: desbloqueada ? 100 : p.pct, progressoLabel: p.label } : {}),
    };
  });
}

export function evaluateAchievements(s: AchievementStats): AchievementResult[] {
  return [...volumeAchievements(s), ...actionAchievements(s)];
}

// reexport para conveniência
export { progressoPct };
