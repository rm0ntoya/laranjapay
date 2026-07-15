// src/services/cobranca-reminders.test.ts
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { cobrancas, paymentLinks, linkPayments, cobrancaRemindersSent, reminderSendLog, userWhatsappNumbers } from '@/db/schema';
import { criarCobranca } from '@/services/cobranca';
import { createMockGgpix } from '@/lib/payments/ggpix/mock';
import { createMockAsaas } from '@/lib/payments/asaas/mock';
import { setWhatsappFeeConfig } from '@/services/whatsapp-fee';
import { setWalletSettings } from '@/services/platform-settings';
import {
  upsertChargeMessageConfig,
  resolveReminderTarget,
  findDueReminders,
  sendReminder,
  acceptOrderBump,
} from './cobranca-reminders';

vi.mock('@/lib/email/send', () => ({
  sendCobrancaReminderEmail: vi.fn().mockResolvedValue(undefined),
  sendCobrancaThankYouEmail: vi.fn().mockResolvedValue(undefined),
}));

const POSTBACK = 'https://app.example/api/webhooks/bspay/tok';

async function createPendingCobranca(userId: string, overrides: Partial<{ recipientEmail: string; recipientPhone: string; valorCents: number }> = {}) {
  const bspay = createMockGgpix();
  return criarCobranca(testDb, bspay, {
    userId,
    valorCents: overrides.valorCents ?? 10000,
    postbackUrl: POSTBACK,
    recipientEmail: overrides.recipientEmail,
    recipientPhone: overrides.recipientPhone,
  });
}

// Cobrança provider='asaas' — usada pelas regressões do bug de roteamento 2-way
// (Task 14b: sendReminder/acceptOrderBump esmagavam 'asaas' em 'onlyup' via
// `provider === 'ggpix' ? 'ggpix' : 'onlyup'`). Habilita a carteira e usa o mock Asaas
// pra evitar dependência de rede/API key real; Cliente Fixo (default ligado) resolve
// o customer sozinho, sem precisar de asaasPayer explícito.
async function createPendingAsaasCobranca(userId: string, overrides: Partial<{ recipientEmail: string; valorCents: number }> = {}) {
  await setWalletSettings(testDb, { asaasEnabled: true });
  const asaas = createMockAsaas();
  return criarCobranca(testDb, asaas, {
    userId,
    valorCents: overrides.valorCents ?? 10000,
    postbackUrl: POSTBACK,
    wallet: 'asaas',
    recipientEmail: overrides.recipientEmail,
  });
}

describe('resolveReminderTarget', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); vi.clearAllMocks(); });

  it('usa recipientEmail/recipientPhone quando presentes (Cobrar por Email/WhatsApp)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id, { recipientEmail: 'a@b.com', recipientPhone: '11988887777' });
    const target = await resolveReminderTarget(testDb, cob);
    expect(target?.email).toBe('a@b.com');
    expect(target?.phone).toBeTruthy();
  });

  it('cai pro payerEmail de linkPayments quando a cobrança veio de payment link (sem telefone)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id);
    const [link] = await testDb.insert(paymentLinks).values({
      userId: user.id, slug: `slug-${Date.now()}`, title: 'T', priceMode: 'fixed', amountCents: 10000,
    }).returning();
    await testDb.update(cobrancas).set({ paymentLinkId: link.id }).where(eq(cobrancas.id, cob.id));
    await testDb.insert(linkPayments).values({
      paymentLinkId: link.id, cobrancaId: cob.id, payerEmail: 'payer@example.com', grossAmountCents: 10000,
    });

    const updated = { ...cob, paymentLinkId: link.id };
    const target = await resolveReminderTarget(testDb, updated);
    expect(target?.email).toBe('payer@example.com');
    expect(target?.phone).toBeUndefined();
  });

  it('retorna null quando não há nenhum jeito de contatar o pagador', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id);
    const target = await resolveReminderTarget(testDb, cob);
    expect(target).toBeNull();
  });
});

describe('findDueReminders', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); vi.clearAllMocks(); });

  it('não considera lembrete antes do delay configurado ter passado', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id, { recipientEmail: 'a@b.com' });
    await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 30, messageTemplate: 'oi {{nome}}',
    });

    const due = await findDueReminders(testDb, new Date(Date.now() + 5 * 60000));
    expect(due).toHaveLength(0);
  });

  it('encontra o lembrete devido depois do delay elapsed', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id, { recipientEmail: 'a@b.com' });
    await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 10, messageTemplate: 'oi {{nome}}',
    });

    const due = await findDueReminders(testDb, new Date(Date.now() + 11 * 60000));
    expect(due).toHaveLength(1);
    expect(due[0].cobranca.id).toBe(cob.id);
    expect(due[0].config.stepNumber).toBe(1);
  });

  it('nunca pula pro step 2 antes do step 1 ter sido enviado, mesmo se step 2 já venceu', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id, { recipientEmail: 'a@b.com' });
    await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 10, messageTemplate: 'step1 {{nome}}',
    });
    await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 2, delayMinutes: 20, messageTemplate: 'step2 {{nome}}',
    });

    const due = await findDueReminders(testDb, new Date(Date.now() + 25 * 60000));
    expect(due).toHaveLength(1);
    expect(due[0].config.stepNumber).toBe(1);
  });

  it('depois do step 1 enviado, considera o step 2 a partir do delay contado da criação original (sem desconto)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id, { recipientEmail: 'a@b.com' });
    await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 10, messageTemplate: 'step1 {{nome}}',
    });
    await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 2, delayMinutes: 20, messageTemplate: 'step2 {{nome}}',
    });
    await testDb.insert(cobrancaRemindersSent).values({ cobrancaId: cob.id, channel: 'email', stepNumber: 1 });

    const due = await findDueReminders(testDb, new Date(Date.now() + 25 * 60000));
    expect(due).toHaveLength(1);
    expect(due[0].config.stepNumber).toBe(2);
  });

  it('anda a cadeia de discountCobrancaId pra medir o delay a partir da cobrança viva mais recente', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id, { recipientEmail: 'a@b.com' });
    const discounted = await createPendingCobranca(user.id, { recipientEmail: 'a@b.com', valorCents: 8000 });

    await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 10, messageTemplate: 'step1', discountPercent: 20,
    });
    await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 2, delayMinutes: 5, messageTemplate: 'step2',
    });
    await testDb.insert(cobrancaRemindersSent).values({
      cobrancaId: cob.id, channel: 'email', stepNumber: 1, discountCobrancaId: discounted.id,
    });

    // só 3 min desde a criação da cobrança com desconto (que é bem mais recente que a original)
    // — não deve estar due ainda mesmo que a original tenha sido criada há muito tempo.
    const notYetDue = await findDueReminders(testDb, new Date(discounted.createdAt.getTime() + 3 * 60000));
    expect(notYetDue).toHaveLength(0);

    const due = await findDueReminders(testDb, new Date(discounted.createdAt.getTime() + 6 * 60000));
    expect(due).toHaveLength(1);
    expect(due[0].cobranca.id).toBe(discounted.id);
  });

  it('cobrança-filha (discountCobrancaId de um step anterior) não vira uma cobrança ORIGINAL própria — não deve gerar sua própria cadeia de steps 1/2/3', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id, { recipientEmail: 'a@b.com' });
    const discounted = await createPendingCobranca(user.id, { recipientEmail: 'a@b.com', valorCents: 8000 });

    // step1 já foi enviado pra `cob`, gerando `discounted` como cobrança com desconto.
    await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 10, messageTemplate: 'step1', discountPercent: 20,
    });
    // step2 é a continuação legítima da cadeia de `cob` (via `discounted` como "viva").
    await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 2, delayMinutes: 5, messageTemplate: 'step2',
    });
    await testDb.insert(cobrancaRemindersSent).values({
      cobrancaId: cob.id, channel: 'email', stepNumber: 1, discountCobrancaId: discounted.id,
    });

    // `discounted` está pending na tabela cobrancas como qualquer cobrança — sem o filtro,
    // seria tratada como uma cobrança ORIGINAL nova e teria seu próprio step1 devido aqui
    // (12min >= delayMinutes=10 do step1), além do step2 legítimo da cadeia de `cob`.
    const due = await findDueReminders(testDb, new Date(discounted.createdAt.getTime() + 12 * 60000));
    expect(due).toHaveLength(1);
    expect(due[0].cobranca.id).toBe(discounted.id);
    expect(due[0].config.stepNumber).toBe(2);
  });

  it('pula WhatsApp para cobranças de origem payment-link (sem telefone)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id);
    const [link] = await testDb.insert(paymentLinks).values({
      userId: user.id, slug: `slug-${Date.now()}`, title: 'T', priceMode: 'fixed', amountCents: 10000,
    }).returning();
    await testDb.update(cobrancas).set({ paymentLinkId: link.id }).where(eq(cobrancas.id, cob.id));
    await testDb.insert(linkPayments).values({
      paymentLinkId: link.id, cobrancaId: cob.id, payerEmail: 'payer@example.com', grossAmountCents: 10000,
    });

    await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'whatsapp', kind: 'reminder', stepNumber: 1, delayMinutes: 10, messageTemplate: 'oi',
    });
    await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 10, messageTemplate: 'oi email',
    });

    const due = await findDueReminders(testDb, new Date(Date.now() + 15 * 60000));
    expect(due).toHaveLength(1);
    expect(due[0].config.channel).toBe('email');
  });

  it('cobrança com reminders_enabled=false (opt-out) nunca aparece, mesmo com delay vencido e config habilitada', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id, { recipientEmail: 'a@b.com' });
    await testDb.update(cobrancas).set({ remindersEnabled: false }).where(eq(cobrancas.id, cob.id));
    await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 10, messageTemplate: 'oi {{nome}}',
    });

    const due = await findDueReminders(testDb, new Date(Date.now() + 11 * 60000));
    expect(due).toHaveLength(0);
  });

  // -------------------------------------------------------------------------
  // Task 5 — hardening: novas condições movidas pro WHERE (expires_at, janela de
  // 7 dias, EXISTS de config de lembrete habilitada) + regressão dos cenários
  // que já existiam antes desta task.
  // -------------------------------------------------------------------------

  it('[Task 5] cobrança com expires_at no passado (relativo ao `now` passado) nunca aparece, mesmo com delay vencido e config habilitada', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id, { recipientEmail: 'a@b.com' });
    // expira 1min ANTES do `now` usado abaixo (Date.now()+11min) — mesmo assim
    // o delay (10min) já teria vencido se o corte de expiração não existisse.
    await testDb.update(cobrancas).set({ expiresAt: new Date(Date.now() + 10 * 60000) }).where(eq(cobrancas.id, cob.id));
    await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 10, messageTemplate: 'oi {{nome}}',
    });

    const due = await findDueReminders(testDb, new Date(Date.now() + 11 * 60000));
    expect(due).toHaveLength(0);
  });

  it('[Task 5] cobrança com expires_at logo DEPOIS do `now` passado continua aparecendo normalmente (não é um off-by-one)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id, { recipientEmail: 'a@b.com' });
    await testDb.update(cobrancas).set({ expiresAt: new Date(Date.now() + 12 * 60000) }).where(eq(cobrancas.id, cob.id));
    await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 10, messageTemplate: 'oi {{nome}}',
    });

    const due = await findDueReminders(testDb, new Date(Date.now() + 11 * 60000));
    expect(due).toHaveLength(1);
    expect(due[0].cobranca.id).toBe(cob.id);
  });

  it('[Task 5] cobrança criada há mais de 7 dias nunca aparece, mesmo com expiração válida, delay vencido e config habilitada', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id, { recipientEmail: 'a@b.com' });
    const eightDaysAgo = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
    const farFutureExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await testDb.update(cobrancas)
      .set({ createdAt: eightDaysAgo, expiresAt: farFutureExpiry })
      .where(eq(cobrancas.id, cob.id));
    await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 10, messageTemplate: 'oi {{nome}}',
    });

    const due = await findDueReminders(testDb, new Date());
    expect(due).toHaveLength(0);
  });

  it('[Task 5] cobrança criada há 6 dias (dentro da janela de 7 dias) continua aparecendo normalmente', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id, { recipientEmail: 'a@b.com' });
    const sixDaysAgo = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000);
    const farFutureExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await testDb.update(cobrancas)
      .set({ createdAt: sixDaysAgo, expiresAt: farFutureExpiry })
      .where(eq(cobrancas.id, cob.id));
    await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 10, messageTemplate: 'oi {{nome}}',
    });

    const due = await findDueReminders(testDb, new Date());
    expect(due).toHaveLength(1);
    expect(due[0].cobranca.id).toBe(cob.id);
  });

  it('[Task 5] cobrança de usuário sem NENHUMA config de lembrete cadastrada nunca aparece (EXISTS corta antes do resolveReminderTarget)', async () => {
    const { user } = await createUser({ saldo: 0 });
    await createPendingCobranca(user.id, { recipientEmail: 'a@b.com' });
    // nenhuma config criada pra este usuário.

    const due = await findDueReminders(testDb, new Date(Date.now() + 60 * 60000));
    expect(due).toHaveLength(0);
  });

  it('[Task 5] cobrança de usuário cuja única config de lembrete está desabilitada (enabled=false) nunca aparece', async () => {
    const { user } = await createUser({ saldo: 0 });
    await createPendingCobranca(user.id, { recipientEmail: 'a@b.com' });
    await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 10, messageTemplate: 'oi {{nome}}', enabled: false,
    });

    const due = await findDueReminders(testDb, new Date(Date.now() + 11 * 60000));
    expect(due).toHaveLength(0);
  });

  it('[Task 5] cobrança de usuário que só tem config de thank_you (nenhuma de reminder) nunca aparece', async () => {
    const { user } = await createUser({ saldo: 0 });
    await createPendingCobranca(user.id, { recipientEmail: 'a@b.com' });
    await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'thank_you', messageTemplate: 'valeu {{nome}}',
    });

    const due = await findDueReminders(testDb, new Date(Date.now() + 11 * 60000));
    expect(due).toHaveLength(0);
  });

  it('[Task 5] REGRESSÃO: due, delay não vencido, opt-out, sem contato e cadeia com desconto continuam com o mesmo resultado da versão pré-hardening quando combinados', async () => {
    const now = new Date(Date.now() + 11 * 60000);

    // 1) devido: delay (10min) já vencido, contato e config ok.
    const { user: userDue } = await createUser({ saldo: 0 });
    const due1 = await createPendingCobranca(userDue.id, { recipientEmail: 'due@b.com' });
    await upsertChargeMessageConfig(testDb, userDue.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 10, messageTemplate: 'oi',
    });

    // 2) delay (30min) ainda não vencido aos +11min simulados.
    const { user: userNotDue } = await createUser({ saldo: 0 });
    await createPendingCobranca(userNotDue.id, { recipientEmail: 'notdue@b.com' });
    await upsertChargeMessageConfig(testDb, userNotDue.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 30, messageTemplate: 'oi',
    });

    // 3) opt-out por cobrança (Task 4), mesmo com delay vencido e config habilitada.
    const { user: userOptOut } = await createUser({ saldo: 0 });
    const optOut = await createPendingCobranca(userOptOut.id, { recipientEmail: 'optout@b.com' });
    await testDb.update(cobrancas).set({ remindersEnabled: false }).where(eq(cobrancas.id, optOut.id));
    await upsertChargeMessageConfig(testDb, userOptOut.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 10, messageTemplate: 'oi',
    });

    // 4) sem jeito de contatar o pagador -> resolveReminderTarget retorna null.
    const { user: userNoContact } = await createUser({ saldo: 0 });
    await createPendingCobranca(userNoContact.id);
    await upsertChargeMessageConfig(testDb, userNoContact.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 10, messageTemplate: 'oi',
    });

    // 5) cadeia com desconto: `original` já teve step1 enviado gerando `discountChild`;
    //    só o step2 (via discountChild, a cobrança viva) deve estar due — `original`
    //    NUNCA gera seu próprio step1 de novo, e `discountChild` nunca vira uma
    //    cobrança ORIGINAL própria (bug de fan-out, ver comentário em findDueReminders).
    const { user: userChain } = await createUser({ saldo: 0 });
    const original = await createPendingCobranca(userChain.id, { recipientEmail: 'chain@b.com' });
    const discountChild = await createPendingCobranca(userChain.id, { recipientEmail: 'chain@b.com', valorCents: 8000 });
    await upsertChargeMessageConfig(testDb, userChain.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 10, messageTemplate: 'step1', discountPercent: 20,
    });
    await upsertChargeMessageConfig(testDb, userChain.id, {
      channel: 'email', kind: 'reminder', stepNumber: 2, delayMinutes: 5, messageTemplate: 'step2',
    });
    await testDb.insert(cobrancaRemindersSent).values({
      cobrancaId: original.id, channel: 'email', stepNumber: 1, discountCobrancaId: discountChild.id,
    });

    const due = await findDueReminders(testDb, now);
    const dueIds = due.map((d) => d.cobranca.id).sort();
    expect(dueIds).toEqual([discountChild.id, due1.id].sort());
  });
});

describe('cadeia completa via findDueReminders + sendReminder (integração)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); vi.clearAllMocks(); });

  it('progride step1 -> step2 -> step3 mesmo com desconto (cobranca-filha) nos steps 1 e 2', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id, { recipientEmail: 'a@b.com' });
    const bspay = createMockGgpix();

    await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 10, messageTemplate: 'step1', discountPercent: 20,
    });
    await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 2, delayMinutes: 5, messageTemplate: 'step2', discountPercent: 10,
    });
    await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 3, delayMinutes: 5, messageTemplate: 'step3',
    });

    // step 1 due
    let due = await findDueReminders(testDb, new Date(cob.createdAt.getTime() + 11 * 60000));
    expect(due).toHaveLength(1);
    expect(due[0].config.stepNumber).toBe(1);
    let result = await sendReminder(testDb, bspay, due[0].cobranca, due[0].config, due[0].target, due[0].originalCobrancaId);
    expect(result.sent).toBe(true);
    const step1Child = result.newCobranca!;

    // step 2 due, 6min depois da criação da filha do step1
    due = await findDueReminders(testDb, new Date(step1Child.createdAt.getTime() + 6 * 60000));
    expect(due).toHaveLength(1);
    expect(due[0].config.stepNumber).toBe(2);
    result = await sendReminder(testDb, bspay, due[0].cobranca, due[0].config, due[0].target, due[0].originalCobrancaId);
    expect(result.sent).toBe(true);
    const step2Child = result.newCobranca!;

    // step 3 due — este era o caso travado pelo bug: marcador do step2 gravado sob o
    // id da cobranca-filha (não da original) fazia cobSent nunca ver o step2 como
    // enviado, travando a cadeia pra sempre nesse step e nunca chegando no step3.
    due = await findDueReminders(testDb, new Date(step2Child.createdAt.getTime() + 6 * 60000));
    expect(due).toHaveLength(1);
    expect(due[0].config.stepNumber).toBe(3);
    result = await sendReminder(testDb, bspay, due[0].cobranca, due[0].config, due[0].target, due[0].originalCobrancaId);
    expect(result.sent).toBe(true);

    // depois do step3, nada mais fica due pra essa cobrança.
    const finalDue = await findDueReminders(testDb, new Date(step2Child.createdAt.getTime() + 60 * 60000));
    expect(finalDue).toHaveLength(0);
  });
});

describe('sendReminder', () => {
  const originalFetch = global.fetch;
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => {
    await truncateAll();
    vi.clearAllMocks();
    global.fetch = vi.fn().mockResolvedValue(new Response('{}', { status: 200 })) as unknown as typeof fetch;
  });

  it('sem desconto: envia apontando pra cobrança original e grava cobranca_reminders_sent sem discountCobrancaId', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id, { recipientEmail: 'a@b.com' });
    const config = await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 10, messageTemplate: 'oi {{nome}}, pague {{valor}}',
    });
    const target = await resolveReminderTarget(testDb, cob);
    const bspay = createMockGgpix();

    const result = await sendReminder(testDb, bspay, cob, config, target!);
    expect(result.sent).toBe(true);
    expect(result.newCobranca).toBeUndefined();

    const [row] = await testDb.select().from(cobrancaRemindersSent).where(eq(cobrancaRemindersSent.cobrancaId, cob.id));
    expect(row.discountCobrancaId).toBeNull();
    expect(row.stepNumber).toBe(1);

    const { sendCobrancaReminderEmail } = await import('@/lib/email/send');
    expect(sendCobrancaReminderEmail).toHaveBeenCalledTimes(1);
  });

  it('com desconto: gera nova cobranca mais barata e grava discountCobrancaId apontando pra ela', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id, { recipientEmail: 'a@b.com', valorCents: 10000 });
    const config = await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 10, messageTemplate: 'oi {{nome}}, {{desconto}}', discountPercent: 20,
    });
    const target = await resolveReminderTarget(testDb, cob);
    const bspay = createMockGgpix();

    const result = await sendReminder(testDb, bspay, cob, config, target!);
    expect(result.sent).toBe(true);
    expect(result.newCobranca).toBeDefined();
    expect(result.newCobranca!.valorBaseCents).toBe(8000);
    expect(result.newCobranca!.id).not.toBe(cob.id);

    const [row] = await testDb.select().from(cobrancaRemindersSent).where(eq(cobrancaRemindersSent.cobrancaId, cob.id));
    expect(row.discountCobrancaId).toBe(result.newCobranca!.id);
  });

  it('cobrança asaas com desconto: gera cobrança-filha como asaas, não onlyup (Task 14b — remanescente do bug de roteamento 2-way)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingAsaasCobranca(user.id, { recipientEmail: 'a@b.com', valorCents: 10000 });
    expect(cob.provider).toBe('asaas');
    const config = await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 10, messageTemplate: 'oi {{nome}}, {{desconto}}', discountPercent: 20,
    });
    const target = await resolveReminderTarget(testDb, cob);
    const asaas = createMockAsaas();

    const result = await sendReminder(testDb, asaas, cob, config, target!);
    expect(result.sent).toBe(true);
    expect(result.newCobranca).toBeDefined();
    // Bug antigo: `cobranca.provider === 'ggpix' ? 'ggpix' : 'onlyup'` esmagava 'asaas' em
    // 'onlyup' aqui — a cobrança-filha (re-emitida pro lembrete) recreava a cobrança no
    // provedor errado. Com walletFromProvider, o provider original é preservado.
    expect(result.newCobranca!.provider).toBe('asaas');
  });

  it('não lança e claima a linha quando o envio falha (não reprocessa no próximo cron)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id, { recipientEmail: 'a@b.com' });
    const config = await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 10, messageTemplate: 'oi',
    });
    const target = await resolveReminderTarget(testDb, cob);
    const bspay = createMockGgpix();

    const { sendCobrancaReminderEmail } = await import('@/lib/email/send');
    (sendCobrancaReminderEmail as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('smtp down'));

    const result = await sendReminder(testDb, bspay, cob, config, target!);
    expect(result.sent).toBe(false);

    // Claim acontece ANTES do envio: falha não deve gerar retry infinito no
    // próximo tick do cron (era a causa do loop de QR codes duplicados).
    const rows = await testDb.select().from(cobrancaRemindersSent).where(eq(cobrancaRemindersSent.cobrancaId, cob.id));
    expect(rows).toHaveLength(1);
    expect(rows[0].discountCobrancaId).toBeNull();
  });

  it('com desconto via WhatsApp número próprio (BYON): aplica extraFeeCents de own_number na nova cobrança', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id, { recipientPhone: '11988887777', valorCents: 10000 });
    await testDb.insert(userWhatsappNumbers).values({
      userId: user.id, sessionId: `u-${user.id}`, status: 'connected',
    });
    await setWhatsappFeeConfig(testDb, {
      platformNumberPercentBps: 0, platformNumberFixedCents: 0,
      ownNumberPercentBps: 500, ownNumberFixedCents: 50, // 5% + R$0,50
    });
    const config = await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'whatsapp', kind: 'reminder', stepNumber: 1, delayMinutes: 10, messageTemplate: 'oi {{nome}}, {{desconto}}', discountPercent: 20,
    });
    const target = await resolveReminderTarget(testDb, cob);
    const bspay = createMockGgpix();

    const result = await sendReminder(testDb, bspay, cob, config, target!);
    expect(result.sent).toBe(true);
    expect(result.newCobranca).toBeDefined();
    expect(result.newCobranca!.valorBaseCents).toBe(8000);

    // extraFeeCents esperado: 5% de 8000 + 50 = 400 + 50 = 450, somado ao taxaCents normal.
    const baseFeeCob = await createPendingCobranca(user.id, { valorCents: 8000 });
    const expectedExtraFee = Math.floor((500 * 8000) / 10000) + 50;
    expect(result.newCobranca!.taxaCents).toBe(baseFeeCob.taxaCents + expectedExtraFee);
  });

  it('com desconto via WhatsApp número da plataforma: aplica extraFeeCents de platform_number (não o de own_number)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id, { recipientPhone: '11988887777', valorCents: 10000 });
    // sem linha em userWhatsappNumbers (ou status != connected) => resolverSessaoEnvio cai pra platform.
    await setWhatsappFeeConfig(testDb, {
      platformNumberPercentBps: 200, platformNumberFixedCents: 20, // 2% + R$0,20
      ownNumberPercentBps: 500, ownNumberFixedCents: 50,
    });
    const config = await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'whatsapp', kind: 'reminder', stepNumber: 1, delayMinutes: 10, messageTemplate: 'oi {{nome}}, {{desconto}}', discountPercent: 20,
    });
    const target = await resolveReminderTarget(testDb, cob);
    const bspay = createMockGgpix();

    const result = await sendReminder(testDb, bspay, cob, config, target!);
    expect(result.sent).toBe(true);
    expect(result.newCobranca).toBeDefined();
    expect(result.newCobranca!.valorBaseCents).toBe(8000);

    const baseFeeCob = await createPendingCobranca(user.id, { valorCents: 8000 });
    const expectedExtraFee = Math.floor((200 * 8000) / 10000) + 20;
    expect(result.newCobranca!.taxaCents).toBe(baseFeeCob.taxaCents + expectedExtraFee);
  });

  it('com desconto via email: NÃO aplica fee diferenciado de WhatsApp mesmo com config own_number setada', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id, { recipientEmail: 'a@b.com', valorCents: 10000 });
    await testDb.insert(userWhatsappNumbers).values({
      userId: user.id, sessionId: `u-${user.id}`, status: 'connected',
    });
    await setWhatsappFeeConfig(testDb, {
      platformNumberPercentBps: 200, platformNumberFixedCents: 20,
      ownNumberPercentBps: 500, ownNumberFixedCents: 50,
    });
    const config = await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 10, messageTemplate: 'oi {{nome}}, {{desconto}}', discountPercent: 20,
    });
    const target = await resolveReminderTarget(testDb, cob);
    const bspay = createMockGgpix();

    const result = await sendReminder(testDb, bspay, cob, config, target!);
    expect(result.sent).toBe(true);
    expect(result.newCobranca!.valorBaseCents).toBe(8000);

    const baseFeeCob = await createPendingCobranca(user.id, { valorCents: 8000 });
    expect(result.newCobranca!.taxaCents).toBe(baseFeeCob.taxaCents);
  });

  it('com bump configurado: interpola {{bump_titulo}}/{{bump_valor}}/{{bump_link}} usando originalCobrancaId no link', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id, { recipientEmail: 'a@b.com' });
    const config = await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 10,
      messageTemplate: 'oi {{nome}}: {{bump_titulo}} por {{bump_valor}} em {{bump_link}}',
      bumpTitle: 'Suporte prioritário', bumpDescription: 'Atendimento em até 1h', bumpAmountCents: 1990,
    });
    const target = await resolveReminderTarget(testDb, cob);
    const bspay = createMockGgpix();

    await sendReminder(testDb, bspay, cob, config, target!, cob.id);

    const { sendCobrancaReminderEmail } = await import('@/lib/email/send');
    const call = (sendCobrancaReminderEmail as ReturnType<typeof vi.fn>).mock.calls[0][1];
    expect(call.bodyText).toContain('Suporte prioritário por R$ 19,90 em');
    expect(call.bodyText).toContain(`/cobranca-bump/${cob.id}/${config.id}`);
    expect(call.bumpTitle).toBe('Suporte prioritário');
    expect(call.bumpValorReais).toBe('R$ 19,90');
    expect(call.bumpLink).toContain(`/cobranca-bump/${cob.id}/${config.id}`);
  });

  it('sem bump configurado: variáveis de bump interpolam vazias', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id, { recipientEmail: 'a@b.com' });
    const config = await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 10,
      messageTemplate: 'oi {{nome}}: [{{bump_titulo}}][{{bump_valor}}][{{bump_link}}]',
    });
    const target = await resolveReminderTarget(testDb, cob);
    const bspay = createMockGgpix();

    await sendReminder(testDb, bspay, cob, config, target!, cob.id);

    const { sendCobrancaReminderEmail } = await import('@/lib/email/send');
    const call = (sendCobrancaReminderEmail as ReturnType<typeof vi.fn>).mock.calls[0][1];
    expect(call.bodyText).toContain('oi ');
    expect(call.bodyText).toContain('[][][]');
    expect(call.bumpTitle).toBeUndefined();
  });

  it('com bump via WhatsApp: caption ganha linha extra do bump mesmo sem {{bump_link}} no template do merchant', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id, { recipientPhone: '11988887777' });
    const config = await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'whatsapp', kind: 'reminder', stepNumber: 1, delayMinutes: 10,
      messageTemplate: 'oi {{nome}}, pague {{valor}}',
      bumpTitle: 'Frete expresso', bumpAmountCents: 500,
    });
    const target = await resolveReminderTarget(testDb, cob);
    const bspay = createMockGgpix();

    await sendReminder(testDb, bspay, cob, config, target!, cob.id);

    const fetchMock = global.fetch as ReturnType<typeof vi.fn>;
    const sendCall = fetchMock.mock.calls.find((c) => String(c[0]).includes('/send'));
    const body = JSON.parse(sendCall![1].body as string);
    expect(body.caption).toContain('Frete expresso');
    expect(body.caption).toContain('R$ 5,00');
    expect(body.caption).toContain(`/cobranca-bump/${cob.id}/${config.id}`);
  });

  afterAll(() => { global.fetch = originalFetch; });
});

describe('acceptOrderBump', () => {
  const originalFetch = global.fetch;
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => {
    await truncateAll();
    vi.clearAllMocks();
    global.fetch = vi.fn().mockResolvedValue(new Response('{}', { status: 200 })) as unknown as typeof fetch;
  });
  afterAll(() => { global.fetch = originalFetch; });

  const resolvePix = async () => createMockGgpix();

  async function setupSentReminderWithBump(overrides: { valorCents?: number; bumpAmountCents?: number } = {}) {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id, { recipientEmail: 'a@b.com', valorCents: overrides.valorCents ?? 10000 });
    const config = await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 10,
      messageTemplate: 'oi {{nome}}: {{bump_link}}',
      bumpTitle: 'Garantia estendida', bumpDescription: '+1 ano de garantia', bumpAmountCents: overrides.bumpAmountCents ?? 2500,
    });
    const target = await resolveReminderTarget(testDb, cob);
    await sendReminder(testDb, createMockGgpix(), cob, config, target!, cob.id);
    return { user, cob, config };
  }

  it('cobrança asaas gera bump como asaas, não onlyup — resolvePix chamado com "asaas" (Task 14b)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingAsaasCobranca(user.id, { recipientEmail: 'a@b.com', valorCents: 10000 });
    expect(cob.provider).toBe('asaas');
    const config = await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 10,
      messageTemplate: 'oi {{nome}}: {{bump_link}}',
      bumpTitle: 'Garantia estendida', bumpAmountCents: 2500,
    });
    const target = await resolveReminderTarget(testDb, cob);
    await sendReminder(testDb, createMockAsaas(), cob, config, target!, cob.id);

    const asaasProvider = createMockAsaas();
    const resolvePixSpy = vi.fn().mockResolvedValue(asaasProvider);

    const result = await acceptOrderBump(testDb, resolvePixSpy, cob.id, config.id);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('esperava ok:true');
    // Bug antigo: `live.provider === 'ggpix' ? 'ggpix' : 'onlyup'` esmagava 'asaas' em
    // 'onlyup' aqui — resolvePix recebia a carteira errada pro aceite do order bump.
    expect(resolvePixSpy).toHaveBeenCalledWith('asaas');
    expect(result.cobranca.provider).toBe('asaas');
  });

  it('cria cobrança-bump com valor = cobrança-base + bumpAmountCents', async () => {
    const { cob, config } = await setupSentReminderWithBump({ valorCents: 10000, bumpAmountCents: 2500 });

    const result = await acceptOrderBump(testDb, resolvePix, cob.id, config.id);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('esperava ok:true');
    expect(result.cobranca.valorBaseCents).toBe(12500);
    expect(result.cobranca.id).not.toBe(cob.id);
    expect(result.alreadyAccepted).toBe(false);
  });

  it('aceite repetido (segunda visita) não duplica — devolve a MESMA cobrança-bump já criada', async () => {
    const { cob, config } = await setupSentReminderWithBump();

    const first = await acceptOrderBump(testDb, resolvePix, cob.id, config.id);
    expect(first.ok).toBe(true);
    if (!first.ok) throw new Error('esperava ok:true');

    const second = await acceptOrderBump(testDb, resolvePix, cob.id, config.id);
    expect(second.ok).toBe(true);
    if (!second.ok) throw new Error('esperava ok:true');
    expect(second.cobranca.id).toBe(first.cobranca.id);
    expect(second.alreadyAccepted).toBe(true);

    // confere que só existe UMA cobranca-bump gravada na linha de tracking.
    const [row] = await testDb.select().from(cobrancaRemindersSent).where(eq(cobrancaRemindersSent.cobrancaId, cob.id));
    expect(row.bumpCobrancaId).toBe(first.cobranca.id);
  });

  it('aceite de cobrança-base já paga: não cria bump, devolve not_pending com a cobrança viva', async () => {
    const { cob, config } = await setupSentReminderWithBump();
    await testDb.update(cobrancas).set({ status: 'paid', paidAt: new Date() }).where(eq(cobrancas.id, cob.id));

    const result = await acceptOrderBump(testDb, resolvePix, cob.id, config.id);
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('esperava ok:false');
    expect(result.reason).toBe('not_pending');
    if (result.reason !== 'not_pending') throw new Error('esperava reason not_pending');
    expect(result.cobranca.id).toBe(cob.id);
    expect(result.cobranca.status).toBe('paid');

    // nenhuma cobranca-bump deve ter sido criada.
    const [row] = await testDb.select().from(cobrancaRemindersSent).where(eq(cobrancaRemindersSent.cobrancaId, cob.id));
    expect(row.bumpCobrancaId).toBeNull();
  });

  it('aceite de cobrança-base expirada (por tempo, mesmo status pending no banco): not_pending', async () => {
    const { cob, config } = await setupSentReminderWithBump();
    await testDb.update(cobrancas).set({ expiresAt: new Date(Date.now() - 60000) }).where(eq(cobrancas.id, cob.id));

    const result = await acceptOrderBump(testDb, resolvePix, cob.id, config.id);
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('esperava ok:false');
    expect(result.reason).toBe('not_pending');
  });

  it('configId sem bump configurado (ou inexistente): not_found', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id, { recipientEmail: 'a@b.com' });
    const configSemBump = await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 10, messageTemplate: 'oi',
    });

    const result = await acceptOrderBump(testDb, resolvePix, cob.id, configSemBump.id);
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('esperava ok:false');
    expect(result.reason).toBe('not_found');

    const result2 = await acceptOrderBump(testDb, resolvePix, cob.id, '00000000-0000-0000-0000-000000000000');
    expect(result2.ok).toBe(false);
  });

  it('cobrancaId inexistente: not_found', async () => {
    const { user } = await createUser({ saldo: 0 });
    const config = await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 10, messageTemplate: 'oi',
      bumpTitle: 'X', bumpAmountCents: 100,
    });

    const result = await acceptOrderBump(testDb, resolvePix, '00000000-0000-0000-0000-000000000000', config.id);
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('esperava ok:false');
    expect(result.reason).toBe('not_found');
  });

  it('resolve a cobrança VIVA (não a original) quando um step anterior com desconto já criou uma cobrança-filha', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id, { recipientEmail: 'a@b.com', valorCents: 10000 });
    const discounted = await createPendingCobranca(user.id, { recipientEmail: 'a@b.com', valorCents: 8000 });

    await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 10, messageTemplate: 'step1', discountPercent: 20,
    });
    await testDb.insert(cobrancaRemindersSent).values({
      cobrancaId: cob.id, channel: 'email', stepNumber: 1, discountCobrancaId: discounted.id,
    });
    const config2 = await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 2, delayMinutes: 5,
      messageTemplate: 'step2 {{bump_link}}', bumpTitle: 'Brinde', bumpAmountCents: 1000,
    });
    await testDb.insert(cobrancaRemindersSent).values({ cobrancaId: cob.id, channel: 'email', stepNumber: 2 });

    const result = await acceptOrderBump(testDb, resolvePix, cob.id, config2.id);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('esperava ok:true');
    // base é a cobrança viva (8000, com desconto do step1), não a original (10000).
    expect(result.cobranca.valorBaseCents).toBe(9000);
  });
});

describe('reminder_send_log (observabilidade)', () => {
  const originalFetch = global.fetch;
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => {
    await truncateAll();
    vi.clearAllMocks();
    global.fetch = vi.fn().mockResolvedValue(new Response('{}', { status: 200 })) as unknown as typeof fetch;
  });
  afterAll(() => { global.fetch = originalFetch; });

  it('grava log de sucesso quando o lembrete por email é enviado', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id, { recipientEmail: 'a@b.com' });
    const config = await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'reminder', stepNumber: 1, delayMinutes: 10, messageTemplate: 'oi {{nome}}',
    });
    const target = await resolveReminderTarget(testDb, cob);
    const result = await sendReminder(testDb, createMockGgpix(), cob, config, target!);
    expect(result.sent).toBe(true);

    const logs = await testDb.select().from(reminderSendLog).where(eq(reminderSendLog.cobrancaId, cob.id));
    expect(logs).toHaveLength(1);
    expect(logs[0].userId).toBe(user.id);
    expect(logs[0].channel).toBe('email');
    expect(logs[0].kind).toBe('reminder');
    expect(logs[0].stepNumber).toBe(1);
    expect(logs[0].success).toBe(true);
    expect(logs[0].error).toBeNull();
  });

  it('grava log de falha (com mensagem de erro) quando o envio de whatsapp falha via fetch', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id, { recipientPhone: '11988887777' });
    const config = await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'whatsapp', kind: 'reminder', stepNumber: 1, delayMinutes: 10, messageTemplate: 'oi',
    });
    const target = await resolveReminderTarget(testDb, cob);

    global.fetch = vi.fn().mockResolvedValue(new Response('boom', { status: 500 })) as unknown as typeof fetch;

    const result = await sendReminder(testDb, createMockGgpix(), cob, config, target!);
    expect(result.sent).toBe(false);

    const logs = await testDb.select().from(reminderSendLog).where(eq(reminderSendLog.cobrancaId, cob.id));
    expect(logs).toHaveLength(1);
    expect(logs[0].success).toBe(false);
    expect(logs[0].channel).toBe('whatsapp');
    expect(logs[0].error).toContain('500');

    // claim já existe (feito antes do envio) mesmo com falha — evita retry infinito.
    const sentRows = await testDb.select().from(cobrancaRemindersSent).where(eq(cobrancaRemindersSent.cobrancaId, cob.id));
    expect(sentRows).toHaveLength(1);
  });

  it('grava log de sucesso e de falha no agradecimento (sendThankYouMessage)', async () => {
    const { sendThankYouMessage } = await import('./cobranca-reminders');
    const { user } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id, { recipientEmail: 'a@b.com' });
    await upsertChargeMessageConfig(testDb, user.id, {
      channel: 'email', kind: 'thank_you', messageTemplate: 'obrigado {{nome}}',
    });

    await sendThankYouMessage(testDb, cob);
    let logs = await testDb.select().from(reminderSendLog).where(eq(reminderSendLog.cobrancaId, cob.id));
    expect(logs).toHaveLength(1);
    expect(logs[0].kind).toBe('thank_you');
    expect(logs[0].stepNumber).toBe(0);
    expect(logs[0].success).toBe(true);

    // segunda cobrança, agora com falha de email
    const cob2 = await createPendingCobranca(user.id, { recipientEmail: 'a@b.com' });
    const { sendCobrancaThankYouEmail } = await import('@/lib/email/send');
    (sendCobrancaThankYouEmail as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('smtp down'));

    await sendThankYouMessage(testDb, cob2);
    logs = await testDb.select().from(reminderSendLog).where(eq(reminderSendLog.cobrancaId, cob2.id));
    expect(logs).toHaveLength(1);
    expect(logs[0].success).toBe(false);
    expect(logs[0].error).toContain('smtp down');
  });

  it('listReminderSendLogs retorna só os logs do usuário, mais recentes primeiro, limitado a 20', async () => {
    const { listReminderSendLogs } = await import('./cobranca-reminders');
    const { user } = await createUser({ saldo: 0 });
    const { user: other } = await createUser({ saldo: 0 });
    const cob = await createPendingCobranca(user.id, { recipientEmail: 'a@b.com' });
    const cobOther = await createPendingCobranca(other.id, { recipientEmail: 'x@y.com' });

    for (let i = 0; i < 25; i++) {
      await testDb.insert(reminderSendLog).values({
        userId: user.id, cobrancaId: cob.id, channel: 'email', kind: 'reminder',
        stepNumber: 1, success: true, createdAt: new Date(Date.now() - i * 60000),
      });
    }
    await testDb.insert(reminderSendLog).values({
      userId: other.id, cobrancaId: cobOther.id, channel: 'email', kind: 'reminder', stepNumber: 1, success: false,
    });

    const logs = await listReminderSendLogs(testDb, user.id, 20);
    expect(logs).toHaveLength(20);
    expect(logs.every((l) => l.userId === user.id)).toBe(true);
    for (let i = 1; i < logs.length; i++) {
      expect(logs[i - 1].createdAt.getTime()).toBeGreaterThanOrEqual(logs[i].createdAt.getTime());
    }
  });
});
