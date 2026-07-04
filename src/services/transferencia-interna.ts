import { eq, and, gte, sql, desc, like } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { contas, transacoes, ledgerEntries } from '@/db/schema';
import { InsufficientFundsError, DailyLimitExceededError, DomainError } from '@/lib/errors';
import { buscarPorUsername, type UsuarioPublico } from './username';

export interface TransferirInternoInput {
  fromUserId: string;
  toUserId: string;
  fromUsername: string;
  toUsername: string;
  amountCents: number;
  idempotencyKey: string;
}

export interface TransferirInternoResult {
  outTxId: string;
  inTxId: string;
  duplicate: boolean;
}

export async function transferirInterno(db: DB, input: TransferirInternoInput): Promise<TransferirInternoResult> {
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
    throw new DomainError('valor deve ser positivo', 'INVALID_AMOUNT');
  }
  if (input.fromUserId === input.toUserId) {
    throw new DomainError('não é possível transferir para si mesmo', 'SELF_TRANSFER');
  }

  const outKey = input.idempotencyKey;
  const inKey = `${input.idempotencyKey}:credit`;

  return db.transaction(async (tx) => {
    const [existingOut] = await tx.select({ id: transacoes.id })
      .from(transacoes).where(eq(transacoes.idempotencyKey, outKey));
    if (existingOut) {
      const [existingIn] = await tx.select({ id: transacoes.id })
        .from(transacoes).where(eq(transacoes.idempotencyKey, inKey));
      return { outTxId: existingOut.id, inTxId: existingIn?.id ?? '', duplicate: true };
    }

    const [outTx] = await tx.insert(transacoes).values({
      userId: input.fromUserId,
      direcao: 'cash_out',
      estado: 'completed',
      valorBaseCents: input.amountCents,
      taxaCents: 0,
      custoGatewayCents: 0,
      liquidoCents: -input.amountCents,
      contraparte: `@${input.toUsername}`,
      idempotencyKey: outKey,
    }).returning();

    const [fromConta] = await tx.select().from(contas).where(eq(contas.userId, input.fromUserId));

    const dayRows = await tx.execute<{ sum: number }>(sql`
      SELECT COALESCE(SUM(valor_base_cents + taxa_cents), 0)::bigint AS sum
      FROM transacoes
      WHERE user_id = ${input.fromUserId} AND direcao = 'cash_out'
        AND estado IN ('processing','completed')
        AND id <> ${outTx.id}
        AND (created_at AT TIME ZONE 'America/Sao_Paulo')::date = (now() AT TIME ZONE 'America/Sao_Paulo')::date
    `) as unknown as Array<{ sum: number }>;
    const dayTotal = Number(dayRows[0]?.sum ?? 0);
    if (dayTotal + input.amountCents > fromConta.dailyLimitCents) throw new DailyLimitExceededError();

    // Transferência interna não passa por provedor externo — debita/credita a carteira
    // padrão (onlyup). O saldo TOTAL é o que efetivamente governa essa movimentação P2P.
    const updated = await tx.update(contas)
      .set({
        saldoDisponivelCents: sql`${contas.saldoDisponivelCents} - ${input.amountCents}`,
        saldoOnlyupCents: sql`${contas.saldoOnlyupCents} - ${input.amountCents}`,
        updatedAt: new Date(),
      })
      .where(and(
        eq(contas.userId, input.fromUserId),
        gte(contas.saldoDisponivelCents, input.amountCents),
        gte(contas.saldoOnlyupCents, input.amountCents),
      ))
      .returning({ id: contas.id });
    if (updated.length === 0) throw new InsufficientFundsError();

    await tx.insert(ledgerEntries).values({
      contaId: fromConta.id, transacaoId: outTx.id, categoria: 'bruto', valorCents: -input.amountCents,
    });

    const [inTx] = await tx.insert(transacoes).values({
      userId: input.toUserId,
      direcao: 'cash_in',
      estado: 'completed',
      valorBaseCents: input.amountCents,
      taxaCents: 0,
      custoGatewayCents: 0,
      liquidoCents: input.amountCents,
      contraparte: `@${input.fromUsername}`,
      idempotencyKey: inKey,
    }).returning();

    const [toConta] = await tx.select().from(contas).where(eq(contas.userId, input.toUserId));
    await tx.update(contas)
      .set({
        saldoDisponivelCents: sql`${contas.saldoDisponivelCents} + ${input.amountCents}`,
        saldoOnlyupCents: sql`${contas.saldoOnlyupCents} + ${input.amountCents}`,
        updatedAt: new Date(),
      })
      .where(eq(contas.userId, input.toUserId));

    await tx.insert(ledgerEntries).values({
      contaId: toConta.id, transacaoId: inTx.id, categoria: 'bruto', valorCents: input.amountCents,
    });

    return { outTxId: outTx.id, inTxId: inTx.id, duplicate: false };
  });
}

/** Últimos destinatários de transferências P2P enviadas pelo usuário — permite
 *  reselecionar rapidamente sem digitar o username de novo. Só transferências internas
 *  (contraparte sempre gravada como "@username" em transferirInterno, nunca em envios
 *  externos por chave PIX), deduplicadas mantendo a ocorrência mais recente por username,
 *  e revalidadas via buscarPorUsername — mesma regra de visibilidade da busca manual
 *  (só usuários approved+active aparecem; alguém desativado desde então some da lista). */
export async function listarDestinatariosRecentes(db: DB, userId: string, limit = 5): Promise<UsuarioPublico[]> {
  const rows = await db.select({ contraparte: transacoes.contraparte })
    .from(transacoes)
    .where(and(
      eq(transacoes.userId, userId),
      eq(transacoes.direcao, 'cash_out'),
      eq(transacoes.estado, 'completed'),
      like(transacoes.contraparte, '@%'),
    ))
    .orderBy(desc(transacoes.createdAt))
    .limit(limit * 5); // margem pra deduplicar por username antes de cortar no limit

  const usernames: string[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const uname = row.contraparte?.slice(1);
    if (!uname || seen.has(uname)) continue;
    seen.add(uname);
    usernames.push(uname);
    if (usernames.length >= limit) break;
  }
  if (usernames.length === 0) return [];

  const resolved = await Promise.all(usernames.map((u) => buscarPorUsername(db, u)));
  return resolved.filter((r): r is UsuarioPublico => r !== null);
}
