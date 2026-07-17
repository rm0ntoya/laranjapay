import { createServerFn } from '@tanstack/react-start';
import { authMiddleware } from '@/lib/auth-middleware';

const DIAS_TREND = 30;
const DIA_MS = 24 * 60 * 60 * 1000;

export const getDashboardFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { obterResumoDashboard, contarCobrancasPendentes } = await import('@/services/dashboard');
    const { getSaldoPorCarteira } = await import('@/services/ledger');
    const { listarTransacoes } = await import('@/services/extrato');
    const { centsToReais } = await import('@/adapters/money');
    const { toTxView } = await import('@/adapters/transacao');
    const { eq } = await import('drizzle-orm');
    const { users, securityKeys } = await import('@/db/schema');
    const { getAutoWithdrawal } = await import('@/services/auto-withdrawal');
    const { toAutoWithdrawView } = await import('@/adapters/auto-withdraw');

    const db = getDb();
    const userId = context.userId;

    const { isKycEnabled, getWalletSettings } = await import('@/services/platform-settings');
    const [resumo, porCarteiraCents, [u], kycEnabled, autoWithdrawCfg, walletSettings] = await Promise.all([
      obterResumoDashboard(db, userId),
      getSaldoPorCarteira(db, userId),
      db.select({
        fullName: users.fullName,
        username: users.username,
        email: users.email,
        kycStatus: users.kycStatus,
      }).from(users).where(eq(users.id, userId)),
      isKycEnabled(db),
      getAutoWithdrawal(db, userId),
      getWalletSettings(db),
    ]);

    // PIN de segurança configurado? (existe linha em security_keys)
    const [pin] = await db.select({ userId: securityKeys.userId }).from(securityKeys).where(eq(securityKeys.userId, userId));
    const hasPin = !!pin;

    const nome = u?.fullName
      ?? (u?.username ? capitalize(u.username) : undefined)
      ?? (u?.email ? capitalize(u.email.split('@')[0]) : 'Usuário');
    const primeiroNome = nome.split(' ')[0];

    // janela dos últimos DIAS_TREND dias (incluindo hoje), pra alimentar o TrendChart
    // de recebimentos (toggle 7/30 dias é só um slice client-side dos mesmos dados).
    const hoje = new Date();
    const inicioPeriodo = new Date(hoje.getTime() - (DIAS_TREND - 1) * DIA_MS);
    const deStr = inicioPeriodo.toISOString().slice(0, 10);
    const ateStr = hoje.toISOString().slice(0, 10);

    const periodoRes = await listarTransacoes(db, userId, {
      estado: 'completed',
      de: deStr,
      ate: ateStr,
      limit: 100,
    });

    // agrega entradas/saídas por dia (chave ISO yyyy-mm-dd, bucket por dia UTC — mesma
    // lógica de agrupamento de antes, só trocando o formato da chave de "dd/mm" pra ISO
    // pra casar com o formato que o TrendChart espera)
    const porDia = new Map<string, { entradas: number; saidas: number }>();
    const trendSeries: { date: string; entradas: number; saidas: number }[] = [];
    for (let i = 0; i < DIAS_TREND; i++) {
      const d = new Date(inicioPeriodo.getTime() + i * DIA_MS);
      const iso = d.toISOString().slice(0, 10);
      porDia.set(iso, { entradas: 0, saidas: 0 });
      trendSeries.push({ date: iso, entradas: 0, saidas: 0 });
    }
    for (const tx of periodoRes.items) {
      const iso = new Date(tx.createdAt).toISOString().slice(0, 10);
      const acc = porDia.get(iso);
      if (!acc) continue;
      if (tx.direcao === 'cash_in') {
        acc.entradas += centsToReais(tx.valorBaseCents);
      } else {
        acc.saidas += centsToReais(tx.valorBaseCents + tx.taxaCents);
      }
    }
    for (const d of trendSeries) {
      const acc = porDia.get(d.date)!;
      d.entradas = round2(acc.entradas);
      d.saidas = round2(acc.saidas);
    }

    const trendD30 = trendSeries.map((d) => ({ date: d.date, value: d.entradas }));
    const trendD7 = trendD30.slice(-7);

    // taxa média efetiva no período (30d): soma da taxa cobrada sobre soma do valor base,
    // olhando entradas e saídas — reaproveita periodoRes já buscado acima, sem query nova.
    let taxaSumCents = 0;
    let baseSumCents = 0;
    for (const tx of periodoRes.items) {
      taxaSumCents += tx.taxaCents;
      baseSumCents += tx.valorBaseCents;
    }
    const taxaMediaPct = baseSumCents > 0 ? round2((taxaSumCents / baseSumCents) * 100) : 0;

    const cobrancasPendentes = await contarCobrancasPendentes(db, userId);

    // variação do dia: recebido hoje - enviado hoje, comparado ao saldo de ontem (saldo
    // atual menos a própria variação de hoje).
    const variacaoHojeCents = resumo.recebidoHojeCents - resumo.enviadoHojeCents;
    const saldoOntemCents = resumo.saldoDisponivelCents - variacaoHojeCents;
    const variacaoPct = saldoOntemCents !== 0
      ? round2((variacaoHojeCents / Math.abs(saldoOntemCents)) * 100)
      : (variacaoHojeCents > 0 ? 100 : 0);

    const saldoAtual = centsToReais(resumo.saldoDisponivelCents);

    // transações recentes (top 5)
    const recentesRes = await listarTransacoes(db, userId, { limit: 5 });
    const transacoesView = recentesRes.items.map(toTxView);

    return {
      user: {
        nome,
        primeiroNome,
        saldo: saldoAtual,
        kycStatus: (u?.kycStatus ?? 'pending') as string,
        kycRequired: kycEnabled,
        hasPin,
      },
      saldoPorCarteira: {
        onlyup: centsToReais(porCarteiraCents.onlyup),
        ggpix: centsToReais(porCarteiraCents.ggpix),
        asaas: centsToReais(porCarteiraCents.asaas),
        efi: centsToReais(porCarteiraCents.efi),
      },
      walletsEnabled: {
        onlyup: walletSettings.onlyupEnabled,
        ggpix: walletSettings.ggpixEnabled,
        asaas: walletSettings.asaasEnabled,
        // Efí (chave Pix temporária) não tem toggle de "carteira habilitada" pro seletor de
        // Receber (não gera cobrança direta) — o card aparece quando há saldo parado nela
        // (regra `enabled || saldo>0` no consumidor). Task C liga a geração de chave do usuário.
        efi: false,
      },
      variacaoDia: {
        valor: centsToReais(variacaoHojeCents),
        pct: variacaoPct,
        direction: (variacaoHojeCents >= 0 ? 'up' : 'down') as 'up' | 'down',
      },
      statsHoje: {
        recebidoHoje: centsToReais(resumo.recebidoHojeCents),
        enviadoHoje: centsToReais(resumo.enviadoHojeCents),
        cobrancasPendentes,
        taxaMediaPct,
      },
      trend: {
        d7: trendD7,
        d30: trendD30,
      },
      saldoPendenteCartao: centsToReais(resumo.saldoALiberarCents),
      transacoes: transacoesView,
      autoWithdraw: toAutoWithdrawView(autoWithdrawCfg),
    };
  });

function capitalize(s: string): string {
  return s.split(/[._-]/).filter(Boolean).map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
