import { createServerFn } from '@tanstack/react-start';
import { authMiddleware } from '@/lib/auth-middleware';

const DIAS_RELATORIO = 7;
const DIA_MS = 24 * 60 * 60 * 1000;

export const getDashboardFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { obterResumoDashboard } = await import('@/services/dashboard');
    const { listarTransacoes } = await import('@/services/extrato');
    const { centsToReais } = await import('@/adapters/money');
    const { toTxView } = await import('@/adapters/transacao');
    const { eq } = await import('drizzle-orm');
    const { users, securityKeys } = await import('@/db/schema');

    const db = getDb();
    const userId = context.userId;

    const resumo = await obterResumoDashboard(db, userId);

    const { isKycEnabled } = await import('@/services/platform-settings');
    const [[u], kycEnabled] = await Promise.all([
      db.select({
        fullName: users.fullName,
        username: users.username,
        email: users.email,
        kycStatus: users.kycStatus,
      }).from(users).where(eq(users.id, userId)),
      isKycEnabled(db),
    ]);

    // PIN de segurança configurado? (existe linha em security_keys)
    const [pin] = await db.select({ userId: securityKeys.userId }).from(securityKeys).where(eq(securityKeys.userId, userId));
    const hasPin = !!pin;

    const nome = u?.fullName
      ?? (u?.username ? capitalize(u.username) : undefined)
      ?? (u?.email ? capitalize(u.email.split('@')[0]) : 'Usuário');
    const primeiroNome = nome.split(' ')[0];

    // janela dos últimos DIAS_RELATORIO dias (incluindo hoje), para o gráfico de fluxo diário
    const hoje = new Date();
    const inicioPeriodo = new Date(hoje.getTime() - (DIAS_RELATORIO - 1) * DIA_MS);
    const deStr = inicioPeriodo.toISOString().slice(0, 10);
    const ateStr = hoje.toISOString().slice(0, 10);

    const periodoRes = await listarTransacoes(db, userId, {
      estado: 'completed',
      de: deStr,
      ate: ateStr,
      limit: 100,
    });

    // agrega entradas/saídas por dia (chave dd/mm)
    const porDia = new Map<string, { entradas: number; saidas: number }>();
    const reportData: { dia: string; entradas: number; saidas: number }[] = [];
    for (let i = 0; i < DIAS_RELATORIO; i++) {
      const d = new Date(inicioPeriodo.getTime() + i * DIA_MS);
      const chave = formatDiaMes(d);
      porDia.set(chave, { entradas: 0, saidas: 0 });
      reportData.push({ dia: chave, entradas: 0, saidas: 0 });
    }
    for (const tx of periodoRes.items) {
      const chave = formatDiaMes(tx.createdAt);
      const acc = porDia.get(chave);
      if (!acc) continue;
      if (tx.direcao === 'cash_in') {
        acc.entradas += centsToReais(tx.valorBaseCents);
      } else {
        acc.saidas += centsToReais(tx.valorBaseCents + tx.taxaCents);
      }
    }
    for (const d of reportData) {
      const acc = porDia.get(d.dia)!;
      d.entradas = round2(acc.entradas);
      d.saidas = round2(acc.saidas);
    }

    // saldoData: saldo acumulado ao longo do período, terminando no saldo atual
    const saldoAtual = centsToReais(resumo.saldoDisponivelCents);
    const saldoData: { dia: string; saldo: number }[] = [];
    {
      // soma de (entradas - saidas) a partir de cada dia até o fim, subtraída do saldo atual dá o saldo no início daquele dia
      let acumulado = saldoAtual;
      const saldosReversos: number[] = [];
      for (let i = reportData.length - 1; i >= 0; i--) {
        saldosReversos.push(round2(acumulado));
        acumulado -= reportData[i].entradas - reportData[i].saidas;
      }
      saldosReversos.reverse();
      for (let i = 0; i < reportData.length; i++) {
        saldoData.push({ dia: reportData[i].dia, saldo: saldosReversos[i] });
      }
    }

    // dashboardStats
    const totalEntradas = round2(reportData.reduce((acc, d) => acc + d.entradas, 0));
    const totalTransacoes = periodoRes.items.length;
    const ticketMedio = totalTransacoes > 0
      ? round2(periodoRes.items.reduce((acc, t) => acc + centsToReais(t.valorBaseCents), 0) / totalTransacoes)
      : 0;
    const mediaDiaria = round2(totalEntradas / DIAS_RELATORIO);

    const dashboardStats = [
      {
        label: 'Saldo a receber',
        valor: formatBRL(centsToReais(resumo.saldoALiberarCents)),
        sub: 'Valores pendentes de liberação',
        icon: 'receivable' as const,
      },
      {
        label: 'Ticket médio',
        valor: formatBRL(ticketMedio),
        sub: 'Valor médio por transação',
        icon: 'ticket' as const,
      },
      {
        label: 'Média diária',
        valor: formatBRL(mediaDiaria),
        sub: 'Média diária de entradas',
        icon: 'daily' as const,
      },
      {
        label: 'Qtd. de transações',
        valor: String(totalTransacoes),
        sub: 'Total no período',
        icon: 'count' as const,
      },
    ];

    // transações recentes (top 5)
    const recentesRes = await listarTransacoes(db, userId, { limit: 5 });
    const transacoesView = recentesRes.items.map(toTxView);

    return {
      user: {
        nome,
        primeiroNome,
        saldo: saldoAtual,
        entradasMes: totalEntradas,
        saidasMes: round2(reportData.reduce((acc, d) => acc + d.saidas, 0)),
        kycStatus: (u?.kycStatus ?? 'pending') as string,
        kycRequired: kycEnabled,
        hasPin,
      },
      dashboardStats,
      reportData,
      saldoData,
      transacoes: transacoesView,
    };
  });

function capitalize(s: string): string {
  return s.split(/[._-]/).filter(Boolean).map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
}

function formatDiaMes(d: Date): string {
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}`;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
}
