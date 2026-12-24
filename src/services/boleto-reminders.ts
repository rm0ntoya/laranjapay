// src/services/boleto-reminders.ts
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { boletoCobrancas, type BoletoCobranca } from '@/db/schema';

export type BoletoReminderKind = 'before' | 'due' | 'overdue';

export interface DueBoletoReminder {
  boleto: BoletoCobranca;
  kind: BoletoReminderKind;
}

/** Três lembretes FIXOS, sem configuração por merchant: 3 dias antes do vencimento,
 *  no dia do vencimento, e 3 dias depois (vencido). Cada `kind` tem sua própria
 *  coluna-trava (`reminder_<kind>_sent_at`) — NULL = ainda não enviado, o que torna
 *  o cron idempotente (reprocessar o mesmo dia não duplica envio). */
export async function findDueBoletoReminders(db: DB, _now: Date): Promise<DueBoletoReminder[]> {
  const out: DueBoletoReminder[] = [];
  type ReminderCol =
    | typeof boletoCobrancas.reminderBeforeSentAt
    | typeof boletoCobrancas.reminderDueSentAt
    | typeof boletoCobrancas.reminderOverdueSentAt;
  const kinds: Array<{ kind: BoletoReminderKind; col: ReminderCol; offset: number }> = [
    { kind: 'before', col: boletoCobrancas.reminderBeforeSentAt, offset: 3 },
    { kind: 'due', col: boletoCobrancas.reminderDueSentAt, offset: 0 },
    { kind: 'overdue', col: boletoCobrancas.reminderOverdueSentAt, offset: -3 },
  ];
  for (const { kind, col, offset } of kinds) {
    const rows = await db.select().from(boletoCobrancas).where(and(
      eq(boletoCobrancas.status, 'pending'),
      isNull(col),
      sql`${boletoCobrancas.payerEmail} IS NOT NULL`,
      // `${offset}` vira um parâmetro bindado ($n) e o Postgres não consegue inferir o tipo
      // em `date + $n` — sem o cast a query inteira falha com
      // `operator is not unique: date + unknown`, derrubando o cron todo (era o 500 do
      // /api/cron/boleto-reminders, invisível enquanto nenhum cron rodava em produção).
      sql`${boletoCobrancas.dueDate} = ((now() AT TIME ZONE 'America/Sao_Paulo')::date + ${offset}::int)`,
    ));
    for (const boleto of rows) out.push({ boleto, kind });
  }
  return out;
}

function toBR(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

/** Envia o email de lembrete e, só em caso de sucesso, marca a coluna-trava do
 *  respectivo `kind`. Se o envio falhar, NÃO marca — assim o próximo tick do cron
 *  tenta de novo (mesma decisão de "não trava em falha transitória"). */
export async function sendBoletoReminder(
  db: DB,
  boleto: BoletoCobranca,
  kind: BoletoReminderKind,
): Promise<{ sent: boolean }> {
  if (!boleto.payerEmail) return { sent: false };

  const { formatBRL } = await import('@/domain/money');
  const { sendBoletoReminderEmail } = await import('@/lib/email/send');
  const { users } = await import('@/db/schema');

  const [u] = await db
    .select({ fullName: users.fullName, username: users.username })
    .from(users)
    .where(eq(users.id, boleto.userId));

  try {
    await sendBoletoReminderEmail(boleto.payerEmail, {
      kind,
      valorReais: formatBRL(boleto.valorCents).replace('R$', '').trim(),
      descricao: boleto.descricao,
      dueDateBR: toBR(boleto.dueDate),
      bankSlipUrl: (await import('@/lib/boleto/url')).boletoPublicUrl(boleto.id, boleto.bankSlipUrl ?? boleto.invoiceUrl),
      identificationField: boleto.identificationField,
      merchantName: u?.fullName ?? u?.username ?? 'LaranjaPay',
      hasInterestOrFine: boleto.interestPercent != null || boleto.fineValue != null,
    });
  } catch (e) {
    console.error('[boleto-reminders] envio falhou', boleto.id, kind, e);
    return { sent: false };
  }

  // Cuidado: Drizzle `set()` espera a chave TS (camelCase) do objeto de colunas, não
  // o nome da coluna SQL — `{ [col.name]: ... }` (ex.: 'reminder_before_sent_at')
  // silenciosamente não bate com nenhuma chave e o update vira um no-op. Por isso um
  // switch explícito em vez de derivar a chave a partir da coluna escolhida acima.
  const patch = kind === 'before'
    ? { reminderBeforeSentAt: new Date() }
    : kind === 'due'
      ? { reminderDueSentAt: new Date() }
      : { reminderOverdueSentAt: new Date() };
  await db.update(boletoCobrancas).set(patch).where(eq(boletoCobrancas.id, boleto.id));

  return { sent: true };
}
