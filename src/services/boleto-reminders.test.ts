// src/services/boleto-reminders.test.ts
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { boletoCobrancas, type BoletoCobranca } from '@/db/schema';
import { findDueBoletoReminders, sendBoletoReminder } from './boleto-reminders';

const { sendBoletoReminderEmail } = vi.hoisted(() => ({
  sendBoletoReminderEmail: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/lib/email/send', () => ({ sendBoletoReminderEmail }));

/** Data-calendário (YYYY-MM-DD) em América/São_Paulo, com offset em dias — usada pra
 *  bater com a comparação `(now() AT TIME ZONE 'America/Sao_Paulo')::date + offset`
 *  que a query do serviço faz no banco. */
function spDate(offsetDays: number): string {
  const now = new Date();
  const spNowStr = now.toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' });
  const spNow = new Date(spNowStr);
  spNow.setDate(spNow.getDate() + offsetDays);
  return spNow.toLocaleDateString('en-CA'); // YYYY-MM-DD, sem fuso adicional
}

async function insertBoleto(
  userId: string,
  overrides: Partial<{
    payerEmail: string | null;
    dueDate: string;
    status: 'pending' | 'paid' | 'canceled';
    valorCents: number;
  }> = {},
): Promise<BoletoCobranca> {
  const [row] = await testDb.insert(boletoCobrancas).values({
    userId,
    payerName: 'Fulano Pagador',
    payerCpfCnpj: '12345678909',
    payerEmail: overrides.payerEmail === undefined ? 'pagador@test.com' : overrides.payerEmail,
    valorCents: overrides.valorCents ?? 10000,
    taxaCents: 100,
    liquidoCents: 9900,
    custoGatewayCents: 0,
    descricao: 'Cobrança de teste',
    dueDate: overrides.dueDate ?? spDate(0),
    status: overrides.status ?? 'pending',
    bankSlipUrl: 'https://fake.local/boleto.pdf',
    identificationField: '00000.00000 00000.000000 00000.000000 0 00000000000000',
  }).returning();
  return row;
}

describe('findDueBoletoReminders', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); vi.clearAllMocks(); });

  it('gatilho "before": due_date = hoje+3 e reminder_before_sent_at NULL', async () => {
    const { user } = await createUser({ saldo: 0 });
    const boleto = await insertBoleto(user.id, { dueDate: spDate(3) });

    const due = await findDueBoletoReminders(testDb, new Date());
    expect(due).toHaveLength(1);
    expect(due[0].kind).toBe('before');
    expect(due[0].boleto.id).toBe(boleto.id);
  });

  it('gatilho "due": due_date = hoje e reminder_due_sent_at NULL', async () => {
    const { user } = await createUser({ saldo: 0 });
    const boleto = await insertBoleto(user.id, { dueDate: spDate(0) });

    const due = await findDueBoletoReminders(testDb, new Date());
    expect(due).toHaveLength(1);
    expect(due[0].kind).toBe('due');
    expect(due[0].boleto.id).toBe(boleto.id);
  });

  it('gatilho "overdue": due_date = hoje-3 e reminder_overdue_sent_at NULL', async () => {
    const { user } = await createUser({ saldo: 0 });
    const boleto = await insertBoleto(user.id, { dueDate: spDate(-3) });

    const due = await findDueBoletoReminders(testDb, new Date());
    expect(due).toHaveLength(1);
    expect(due[0].kind).toBe('overdue');
    expect(due[0].boleto.id).toBe(boleto.id);
  });

  it('idempotência: após sendBoletoReminder, a coluna-trava é preenchida e o boleto não aparece de novo', async () => {
    const { user } = await createUser({ saldo: 0 });
    const boleto = await insertBoleto(user.id, { dueDate: spDate(0) });

    const before = await findDueBoletoReminders(testDb, new Date());
    expect(before).toHaveLength(1);

    const result = await sendBoletoReminder(testDb, before[0].boleto, before[0].kind);
    expect(result.sent).toBe(true);
    expect(sendBoletoReminderEmail).toHaveBeenCalledTimes(1);

    const [row] = await testDb.select().from(boletoCobrancas).where(eq(boletoCobrancas.id, boleto.id));
    expect(row.reminderDueSentAt).not.toBeNull();

    const after = await findDueBoletoReminders(testDb, new Date());
    expect(after).toHaveLength(0);
  });

  it('boleto sem payer_email nunca aparece', async () => {
    const { user } = await createUser({ saldo: 0 });
    await insertBoleto(user.id, { dueDate: spDate(0), payerEmail: null });

    const due = await findDueBoletoReminders(testDb, new Date());
    expect(due).toHaveLength(0);
  });

  it('boleto "paid" nunca aparece', async () => {
    const { user } = await createUser({ saldo: 0 });
    await insertBoleto(user.id, { dueDate: spDate(0), status: 'paid' });

    const due = await findDueBoletoReminders(testDb, new Date());
    expect(due).toHaveLength(0);
  });

  it('boleto "canceled" nunca aparece', async () => {
    const { user } = await createUser({ saldo: 0 });
    await insertBoleto(user.id, { dueDate: spDate(0), status: 'canceled' });

    const due = await findDueBoletoReminders(testDb, new Date());
    expect(due).toHaveLength(0);
  });
});

describe('sendBoletoReminder', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); vi.clearAllMocks(); });

  it('retorna {sent:false} e NÃO marca a coluna-trava quando o email falha (permite retry)', async () => {
    sendBoletoReminderEmail.mockRejectedValueOnce(new Error('smtp indisponível'));
    const { user } = await createUser({ saldo: 0 });
    const boleto = await insertBoleto(user.id, { dueDate: spDate(3) });

    const result = await sendBoletoReminder(testDb, boleto, 'before');
    expect(result.sent).toBe(false);

    const [row] = await testDb.select().from(boletoCobrancas).where(eq(boletoCobrancas.id, boleto.id));
    expect(row.reminderBeforeSentAt).toBeNull();
  });

  it('sem payerEmail retorna {sent:false} sem tentar enviar', async () => {
    const { user } = await createUser({ saldo: 0 });
    const boleto = await insertBoleto(user.id, { dueDate: spDate(0), payerEmail: null });

    const result = await sendBoletoReminder(testDb, boleto, 'due');
    expect(result.sent).toBe(false);
    expect(sendBoletoReminderEmail).not.toHaveBeenCalled();
  });

  it('marca a coluna-trava específica do kind (before/due/overdue) de forma independente', async () => {
    const { user } = await createUser({ saldo: 0 });
    const boleto = await insertBoleto(user.id, { dueDate: spDate(-3) });

    await sendBoletoReminder(testDb, boleto, 'overdue');

    const [row] = await testDb.select().from(boletoCobrancas).where(eq(boletoCobrancas.id, boleto.id));
    expect(row.reminderOverdueSentAt).not.toBeNull();
    expect(row.reminderBeforeSentAt).toBeNull();
    expect(row.reminderDueSentAt).toBeNull();
  });
});
