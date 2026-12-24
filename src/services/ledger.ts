import { sql, eq, and, gte, sql as dsql } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import type { DB } from '@/db/client';
import { contas, transacoes, ledgerEntries } from '@/db/schema';
import { InsufficientFundsError, DailyLimitExceededError, DomainError } from '@/lib/errors';
import { walletFromProvider, type WalletId } from '@/lib/payments/types';

export type AnyDb = DB | Parameters<Parameters<DB['transaction']>[0]>[0];
export type Wallet = WalletId;

/** Resolve a coluna de saldo de `contas` correspondente a cada carteira (substitui ternários binários). */
const WALLET_BALANCE_COLUMN = {
  onlyup: contas.saldoOnlyupCents,
  ggpix: contas.saldoGgpixCents,
  asaas: contas.saldoAsaasCents,
  efi: contas.saldoEfiCents,
} as const satisfies Record<WalletId, AnyPgColumn>;

/** Nome da propriedade (camelCase) da coluna de saldo de cada carteira em `contas`, pro
 *  objeto `.set()` do drizzle. Exaustivo sobre WalletId (o `satisfies` obriga adicionar
 *  toda carteira nova aqui — sem isso, TS quebra em compile-time, nunca silenciosamente).
 *  Substitui os ternários binários que ignoravam qualquer carteira fora do trio original. */
const WALLET_SET_KEY = {
  onlyup: 'saldoOnlyupCents',
  ggpix: 'saldoGgpixCents',
  asaas: 'saldoAsaasCents',
  efi: 'saldoEfiCents',
} as const satisfies Record<WalletId, keyof typeof contas.$inferInsert>;

/** Constrói o fragmento `{ saldoXCents: coluna ± delta }` pra `.set()` — soma (+total) ou
 *  débito (-total), derivado da carteira sem hardcode. */
function walletBalanceDelta(provider: WalletId, delta: ReturnType<typeof sql>) {
  return { [WALLET_SET_KEY[provider]]: delta } as Record<string, ReturnType<typeof sql>>;
}

export async function getSaldo(db: AnyDb, userId: string): Promise<number> {
  const [c] = await db.select({ s: contas.saldoDisponivelCents })
    .from(contas).where(eq(contas.userId, userId));
  return c?.s ?? 0;
}

/** Saldo real de cada carteira — cada wallet só pode sacar o que ela mesma recebeu. */
export async function getSaldoPorCarteira(db: AnyDb, userId: string): Promise<Record<Wallet, number>> {
  const [c] = await db.select({
    onlyup: contas.saldoOnlyupCents, ggpix: contas.saldoGgpixCents, asaas: contas.saldoAsaasCents,
    efi: contas.saldoEfiCents,
  }).from(contas).where(eq(contas.userId, userId));
  return { onlyup: c?.onlyup ?? 0, ggpix: c?.ggpix ?? 0, asaas: c?.asaas ?? 0, efi: c?.efi ?? 0 };
}

export interface CreditCashInArgs {
  userId: string;
  idempotencyKey: string;
  valorBaseCents: number;
  taxaCents: number;
  custoGatewayCents: number;
  provider: Wallet;
  contraparte?: string;
  providerRef?: string;
}

/** Credita líquido (bruto - taxa) no saldo disponível E no saldo da carteira específica.
 *  Idempotente via unique(idempotencyKey).
 *
 *  NOTA (limitação conhecida, ver account-deletion.ts): esta função não checa `users.status` e só
 *  trava a linha de `contas` no `UPDATE contas` final (não no início da transação) — em janela
 *  estreita de corrida com uma deleção de conta concorrente, um crédito pode landar numa conta já
 *  suspensa/anonimizada. Aceito por ora; ver comentário detalhado em
 *  `src/services/account-deletion.ts`. */
export async function creditCashIn(db: AnyDb, args: CreditCashInArgs): Promise<{ created: boolean }> {
  if (args.valorBaseCents < 0 || args.taxaCents < 0 || args.custoGatewayCents < 0) {
    throw new DomainError('valores de cash-in não podem ser negativos', 'INVALID_AMOUNT');
  }
  const liquido = args.valorBaseCents - args.taxaCents;
  if (liquido < 0) throw new DomainError('taxa não pode exceder o valor base', 'INVALID_AMOUNT');
  return db.transaction(async (tx) => {
    const inserted = await tx.insert(transacoes).values({
      userId: args.userId, direcao: 'cash_in', estado: 'completed',
      valorBaseCents: args.valorBaseCents, taxaCents: args.taxaCents,
      custoGatewayCents: args.custoGatewayCents, liquidoCents: liquido,
      provider: args.provider,
      contraparte: args.contraparte, providerRef: args.providerRef,
      idempotencyKey: args.idempotencyKey,
    }).onConflictDoNothing({ target: transacoes.idempotencyKey }).returning();

    if (inserted.length === 0) return { created: false };

    const txRow = inserted[0];
    const [conta] = await tx.select().from(contas).where(eq(contas.userId, args.userId));

    await tx.insert(ledgerEntries).values([
      { contaId: conta.id, transacaoId: txRow.id, categoria: 'bruto', valorCents: args.valorBaseCents },
      { contaId: conta.id, transacaoId: txRow.id, categoria: 'taxa', valorCents: -args.taxaCents },
    ]);

    await tx.update(contas)
      .set({
        saldoDisponivelCents: sql`${contas.saldoDisponivelCents} + ${liquido}`,
        ...walletBalanceDelta(args.provider, sql`${WALLET_BALANCE_COLUMN[args.provider]} + ${liquido}`),
        updatedAt: new Date(),
      })
      .where(eq(contas.userId, args.userId));

    const { gerarComissaoSeIndicado } = await import('@/services/affiliate-commission');
    await gerarComissaoSeIndicado(tx, { transacaoId: txRow.id });

    return { created: true };
  });
}

export interface DebitCashOutArgs {
  userId: string;
  idempotencyKey: string;
  amountCents: number;
  taxaCents: number;
  custoGatewayCents: number;
  provider: Wallet;
  contraparte?: string;
  /** Destino do envio — persistido pra habilitar "Tentar novamente" no admin. */
  pixKey?: string;
  pixKeyType?: string;
  recipientDocument?: string;
  /** Transação original quando este débito é uma retentativa admin. */
  retryOf?: string;
}

/** Débito atômico de cash-out. ORDEM CRÍTICA (idempotência explícita antes de mutar saldo):
 *  1. INSERT da transação com onConflictDoNothing(idempotencyKey) — se já existe, retorna a
 *     transação existente SEM debitar (no-op gracioso para retry/duplo-submit).
 *  2. Checa limite diário (excluindo a própria linha recém-inserida).
 *  3. UPDATE condicional `saldo_da_carteira >= total` (atômico: sem overdraft NEM entre
 *     carteiras — uma carteira só pode sacar o que ela mesma recebeu, mesmo que o saldo
 *     TOTAL do usuário seja suficiente via outra carteira).
 *  4. Insere as linhas de ledger.
 *  Qualquer throw (limite/saldo) faz ROLLBACK de TODA a transação — incluindo a linha
 *  inserida no passo 1 — então nunca há débito órfão nem transação órfã.
 *
 *  Por que inserir primeiro: torna a idempotência uma garantia explícita (não um efeito
 *  colateral do rollback-on-throw) e detecta duplicata ANTES de qualquer mutação de saldo.
 *
 *  NOTA (limitação conhecida, ver account-deletion.ts): mesma ressalva de `creditCashIn` — sem
 *  checagem de `users.status` e lock de `contas` só no `UPDATE` final, não no início da
 *  transação. */
export async function debitCashOut(
  db: DB, args: DebitCashOutArgs,
): Promise<{ transacaoId: string; duplicate: boolean }> {
  const total = args.amountCents + args.taxaCents;
  return db.transaction(async (tx) => {
    const inserted = await tx.insert(transacoes).values({
      userId: args.userId, direcao: 'cash_out', estado: 'processing',
      valorBaseCents: args.amountCents, taxaCents: args.taxaCents,
      custoGatewayCents: args.custoGatewayCents, liquidoCents: -total,
      provider: args.provider,
      contraparte: args.contraparte, idempotencyKey: args.idempotencyKey,
      pixKey: args.pixKey, pixKeyType: args.pixKeyType,
      recipientDocument: args.recipientDocument, retryOf: args.retryOf,
    }).onConflictDoNothing({ target: transacoes.idempotencyKey }).returning();

    if (inserted.length === 0) {
      const [existing] = await tx.select({ id: transacoes.id })
        .from(transacoes).where(eq(transacoes.idempotencyKey, args.idempotencyKey));
      return { transacaoId: existing.id, duplicate: true };
    }
    const txRow = inserted[0];

    const [conta] = await tx.select().from(contas).where(eq(contas.userId, args.userId));

    const sumRows = await tx.execute<{ sum: number }>(dsql`
      SELECT COALESCE(SUM(valor_base_cents + taxa_cents), 0)::bigint AS sum
      FROM transacoes
      WHERE user_id = ${args.userId} AND direcao = 'cash_out'
        AND estado IN ('processing','completed')
        AND id <> ${txRow.id}
        AND (created_at AT TIME ZONE 'America/Sao_Paulo')::date = (now() AT TIME ZONE 'America/Sao_Paulo')::date
    `) as unknown as Array<{ sum: number }>;
    const dayTotal = Number(sumRows[0]?.sum ?? 0);
    if (dayTotal + total > conta.dailyLimitCents) throw new DailyLimitExceededError();

    const walletFilter = gte(WALLET_BALANCE_COLUMN[args.provider], total);

    const updated = await tx.update(contas)
      .set({
        saldoDisponivelCents: dsql`${contas.saldoDisponivelCents} - ${total}`,
        ...walletBalanceDelta(args.provider, dsql`${WALLET_BALANCE_COLUMN[args.provider]} - ${total}`),
        updatedAt: new Date(),
      })
      .where(and(eq(contas.userId, args.userId), walletFilter))
      .returning({ id: contas.id });
    if (updated.length === 0) throw new InsufficientFundsError(args.provider);

    await tx.insert(ledgerEntries).values([
      { contaId: conta.id, transacaoId: txRow.id, categoria: 'bruto', valorCents: -args.amountCents },
      { contaId: conta.id, transacaoId: txRow.id, categoria: 'taxa', valorCents: -args.taxaCents },
    ]);

    return { transacaoId: txRow.id, duplicate: false };
  });
}

export interface DebitManualArgs {
  userId: string;
  wallet: Wallet;
  cents: number;
  motivo: string;
}

/** Débito administrativo direto numa carteira específica — correção manual do admin,
 *  sem provedor por trás e sem checagem de limite diário de saque (não é uma retirada
 *  real). Nunca deixa a carteira negativa: UPDATE condicional `saldo_carteira >= cents`,
 *  atômico, igual ao debitCashOut. Espelha creditCashIn/creditarSaldoManual do lado do
 *  crédito — mesma transação (`transacoes` + `ledger_entries`), só que direcao 'cash_out'
 *  e delta negativo. */
export async function debitManual(db: DB, args: DebitManualArgs): Promise<void> {
  if (!Number.isInteger(args.cents) || args.cents <= 0) throw new DomainError('valor inválido', 'INVALID_AMOUNT');
  if (!args.motivo.trim()) throw new DomainError('motivo é obrigatório', 'MISSING_REQUIRED_FIELD');

  await db.transaction(async (tx) => {
    const [conta] = await tx.select().from(contas).where(eq(contas.userId, args.userId));
    if (!conta) throw new DomainError('conta não encontrada', 'ACCOUNT_NOT_FOUND');

    const inserted = await tx.insert(transacoes).values({
      userId: args.userId, direcao: 'cash_out', estado: 'completed',
      valorBaseCents: args.cents, taxaCents: 0, custoGatewayCents: 0, liquidoCents: -args.cents,
      provider: args.wallet,
      contraparte: `Débito manual (admin): ${args.motivo.trim()}`,
      idempotencyKey: `admin-debit:${args.userId}:${Date.now()}`,
    }).returning();
    const txRow = inserted[0];

    const walletFilter = gte(WALLET_BALANCE_COLUMN[args.wallet], args.cents);
    const updated = await tx.update(contas)
      .set({
        saldoDisponivelCents: dsql`${contas.saldoDisponivelCents} - ${args.cents}`,
        ...walletBalanceDelta(args.wallet, dsql`${WALLET_BALANCE_COLUMN[args.wallet]} - ${args.cents}`),
        updatedAt: new Date(),
      })
      .where(and(eq(contas.userId, args.userId), walletFilter))
      .returning({ id: contas.id });
    if (updated.length === 0) throw new InsufficientFundsError(args.wallet);

    await tx.insert(ledgerEntries).values([
      { contaId: conta.id, transacaoId: txRow.id, categoria: 'bruto', valorCents: -args.cents },
    ]);
  });
}

export interface DebitEstornoArgs {
  userId: string;
  wallet: Wallet;
  cents: number;
  /** Chave determinística — reaplicar o mesmo estorno não debita duas vezes. */
  idempotencyKey: string;
  contraparte: string;
}

/** Débito de ESTORNO: o comprador desfez o pagamento no banco, então o dinheiro sai do
 *  vendedor mesmo que ele já o tenha sacado — o saldo PODE ficar negativo (as constraints de
 *  não-negatividade foram removidas na migration 0074). É a diferença essencial para
 *  `debitManual`, que recusa o débito quando não há saldo: aqui recusar significaria deixar
 *  o vendedor com dinheiro que não é dele.
 *
 *  Idempotente por `idempotencyKey`: um segundo estorno da mesma origem não debita de novo.
 *  Devolve `false` quando já havia sido aplicado. */
export async function debitEstorno(
  db: AnyDb, args: DebitEstornoArgs,
): Promise<{ debited: boolean }> {
  if (!Number.isInteger(args.cents) || args.cents <= 0) {
    throw new DomainError('valor inválido', 'INVALID_AMOUNT');
  }

  const [conta] = await db.select().from(contas).where(eq(contas.userId, args.userId));
  if (!conta) throw new DomainError('conta não encontrada', 'ACCOUNT_NOT_FOUND');

  const inserted = await db
    .insert(transacoes)
    .values({
      userId: args.userId, direcao: 'cash_out', estado: 'completed',
      valorBaseCents: args.cents, taxaCents: 0, custoGatewayCents: 0, liquidoCents: -args.cents,
      provider: args.wallet,
      contraparte: args.contraparte,
      idempotencyKey: args.idempotencyKey,
    })
    .onConflictDoNothing({ target: transacoes.idempotencyKey })
    .returning();
  if (inserted.length === 0) return { debited: false };

  await db.insert(ledgerEntries).values({
    contaId: conta.id, transacaoId: inserted[0].id, categoria: 'estorno', valorCents: -args.cents,
  });

  // Sem filtro de saldo suficiente — de propósito. Ver doc acima.
  await db
    .update(contas)
    .set({
      saldoDisponivelCents: dsql`${contas.saldoDisponivelCents} - ${args.cents}`,
      ...walletBalanceDelta(args.wallet, dsql`${WALLET_BALANCE_COLUMN[args.wallet]} - ${args.cents}`),
      updatedAt: new Date(),
    })
    .where(eq(contas.userId, args.userId));

  return { debited: true };
}

/** Estorna um cash-out em 'processing': devolve valor+taxa ao saldo (total e da carteira
 *  que originou o débito — lida de transacoes.provider) e marca 'failed'.
 *  Idempotente: só age se a transação ainda estiver 'processing'. */
export async function reverseCashOut(db: AnyDb, transacaoId: string): Promise<{ reversed: boolean }> {
  return db.transaction(async (tx) => {
    const moved = await tx.update(transacoes)
      .set({ estado: 'failed' })
      .where(and(eq(transacoes.id, transacaoId), eq(transacoes.estado, 'processing')))
      .returning();
    if (moved.length === 0) return { reversed: false };

    const t = moved[0];
    const total = t.valorBaseCents + t.taxaCents;
    const [conta] = await tx.select().from(contas).where(eq(contas.userId, t.userId));

    await tx.insert(ledgerEntries).values({
      contaId: conta.id, transacaoId: t.id, categoria: 'estorno', valorCents: total,
    });
    // t.provider é texto livre em transacoes — normaliza pra WalletId (efi incluso) via o
    // único helper de mapeamento, senão o estorno cairia sempre em onlyup por default.
    const reverseWallet = walletFromProvider(t.provider);
    await tx.update(contas)
      .set({
        saldoDisponivelCents: dsql`${contas.saldoDisponivelCents} + ${total}`,
        ...walletBalanceDelta(reverseWallet, dsql`${WALLET_BALANCE_COLUMN[reverseWallet]} + ${total}`),
        updatedAt: new Date(),
      })
      .where(eq(contas.userId, t.userId));

    return { reversed: true };
  });
}

/** Confirma um cash-out: 'processing' -> 'completed'. Não altera saldo (já foi debitado). */
export async function completeCashOut(db: AnyDb, transacaoId: string, providerRef: string): Promise<{ completed: boolean }> {
  const moved = await db.update(transacoes)
    .set({ estado: 'completed', providerRef })
    .where(and(eq(transacoes.id, transacaoId), eq(transacoes.estado, 'processing')))
    .returning();
  if (moved.length > 0) {
    const { gerarComissaoSeIndicado } = await import('@/services/affiliate-commission');
    await gerarComissaoSeIndicado(db, { transacaoId });
  }
  return { completed: moved.length > 0 };
}

/** Registra a referência do provedor para um cash-out ainda 'processing' (liquidação assíncrona). */
export async function setCashOutProviderRef(db: AnyDb, transacaoId: string, providerRef: string): Promise<void> {
  await db.update(transacoes)
    .set({ providerRef })
    .where(and(eq(transacoes.id, transacaoId), eq(transacoes.estado, 'processing')));
}
