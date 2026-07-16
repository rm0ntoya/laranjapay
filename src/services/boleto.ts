import { and, eq, desc, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import type { AsaasBoletoClient } from '@/lib/payments/asaas/boleto';
import type { AsaasCustomersClient } from '@/lib/payments/asaas/customers';
import {
  boletoCobrancas,
  users,
  webhookEventos,
  linkPayments,
  paymentLinks,
  linkPlans,
  coupons,
  transacoes,
  type BoletoCobranca,
} from '@/db/schema';
import { cashInFace, fee } from '@/domain/fee/fee-engine';
import { creditCashIn } from '@/services/ledger';
import { NotFoundError, DomainError } from '@/lib/errors';

export const MIN_BOLETO_CENTS = 500;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type BoletoStatusDerivado = 'a_vencer' | 'vencendo' | 'vencido' | 'pago' | 'cancelado';

/** Status para UI: paid/canceled diretos; pending vira a_vencer/vencendo/vencido por due_date. */
export function deriveBoletoStatus(row: Pick<BoletoCobranca, 'status' | 'dueDate'>, today = new Date()): BoletoStatusDerivado {
  if (row.status === 'paid') return 'pago';
  if (row.status === 'canceled') return 'cancelado';
  // Ambos os instantes construídos a partir de datas YYYY-MM-DD com offset EXPLÍCITO
  // (-03:00), nunca reparse via TZ do host — o dia "hoje" é o dia-calendário em SP, não
  // no fuso do processo. (toLocaleString('en-CA') já dá o YYYY-MM-DD local de SP.)
  const todayISOSP = today.toLocaleString('en-CA', { timeZone: 'America/Sao_Paulo' }).slice(0, 10);
  const due = new Date(row.dueDate + 'T00:00:00-03:00');
  const todaySP = new Date(todayISOSP + 'T00:00:00-03:00');
  const days = Math.round((due.getTime() - todaySP.getTime()) / 86_400_000);
  if (days < 0) return 'vencido';
  if (days <= 3) return 'vencendo';
  return 'a_vencer';
}

export interface CriarBoletoInput {
  userId: string;
  payerName: string;
  payerCpfCnpj: string;
  payerEmail?: string;
  payerPhone?: string;
  valorCents: number;
  descricao?: string;
  dueDate: string;
  // discount removido do v1 (dreno de fundos: crédito é sobre o face travado, sem
  // reconciliar valor recebido — ver spec §15 e boleto.functions.ts). Fase 2.
  interestPercent?: number;
  fine?: { valueReais: number; type: 'FIXED' | 'PERCENTAGE' };
  hasDelivery?: boolean;
  deliveryContent?: string;
  deliveryEmailSubject?: string;
  deliveryEmailBody?: string;
  sendEmailOnCreate?: boolean;
}

function todayISOSaoPaulo(): string {
  return new Date().toLocaleString('en-CA', { timeZone: 'America/Sao_Paulo' }).slice(0, 10);
}

function normalizePhone(raw: string): string {
  const d = raw.replace(/\D/g, '');
  return d.startsWith('55') ? d : `55${d}`;
}

export async function criarBoleto(
  db: DB,
  boletoClient: AsaasBoletoClient,
  customersClient: AsaasCustomersClient,
  input: CriarBoletoInput,
): Promise<BoletoCobranca> {
  if (!Number.isInteger(input.valorCents) || input.valorCents < MIN_BOLETO_CENTS) {
    throw new DomainError(`valor mínimo do boleto é R$ ${(MIN_BOLETO_CENTS / 100).toFixed(2).replace('.', ',')}`, 'AMOUNT_BELOW_MIN');
  }
  const doc = input.payerCpfCnpj.replace(/\D/g, '');
  if (doc.length !== 11 && doc.length !== 14) throw new DomainError('CPF/CNPJ do pagador inválido', 'INVALID_PAYER_DOCUMENT');
  if (!input.payerName.trim()) throw new DomainError('nome do pagador é obrigatório', 'INVALID_PAYER_NAME');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dueDate) || input.dueDate < todayISOSaoPaulo()) {
    throw new DomainError('data de vencimento inválida (deve ser hoje ou futura)', 'INVALID_DUE_DATE');
  }
  if ((input.sendEmailOnCreate || input.hasDelivery) && (!input.payerEmail || !EMAIL_RE.test(input.payerEmail))) {
    throw new DomainError('email do pagador é obrigatório para envio/entrega', 'PAYER_EMAIL_REQUIRED');
  }
  if (input.hasDelivery && !input.deliveryContent?.trim()) {
    throw new DomainError('conteúdo de entrega é obrigatório', 'DELIVERY_CONTENT_REQUIRED');
  }

  const { assertWalletEnabled } = await import('@/services/platform-settings');
  await assertWalletEnabled(db, 'asaas');

  const { resolveAsaasCustomerId } = await import('@/services/asaas-customer');
  const asaasCustomerId = await resolveAsaasCustomerId(db, customersClient, input.userId, {
    name: input.payerName.trim(), cpfCnpj: doc, email: input.payerEmail, phone: input.payerPhone,
  });

  const { resolveFeeConfig } = await import('@/services/fee');
  const feeCfg = await resolveFeeConfig(db, input.userId, 'asaas');
  const { feeCents, netCreditCents } = cashInFace(input.valorCents, feeCfg.cashIn);
  const custoGatewayCents = fee(input.valorCents, feeCfg.supplierCashIn);

  const [row] = await db.insert(boletoCobrancas).values({
    userId: input.userId,
    payerName: input.payerName.trim(), payerCpfCnpj: doc,
    payerEmail: input.payerEmail ?? null, payerPhone: input.payerPhone ? normalizePhone(input.payerPhone) : null,
    valorCents: input.valorCents, taxaCents: feeCents, liquidoCents: netCreditCents, custoGatewayCents,
    descricao: input.descricao ?? null, dueDate: input.dueDate,
    // discount_* colunas mantidas no schema mas não preenchidas no v1 (feature adiada).
    interestPercent: input.interestPercent != null ? String(input.interestPercent) : null,
    fineValue: input.fine ? String(input.fine.valueReais) : null,
    fineType: input.fine?.type ?? null,
    status: 'pending',
    hasDelivery: input.hasDelivery ?? false,
    deliveryContent: input.deliveryContent ?? null,
    deliveryEmailSubject: input.deliveryEmailSubject ?? null,
    deliveryEmailBody: input.deliveryEmailBody ?? null,
    sendEmailOnCreate: input.sendEmailOnCreate ?? false,
  }).returning();

  let asaasResult;
  try {
    asaasResult = await boletoClient.create({
      asaasCustomerId, valueReais: input.valorCents / 100, dueDate: input.dueDate,
      externalReference: `boleto:${row.id}`, description: input.descricao,
      interest: input.interestPercent != null ? { value: input.interestPercent } : undefined,
      fine: input.fine ? { value: input.fine.valueReais, type: input.fine.type } : undefined,
    });
  } catch (err) {
    // rollback: não deixa boleto pending sem asaas_payment_id
    await db.delete(boletoCobrancas).where(and(eq(boletoCobrancas.id, row.id), eq(boletoCobrancas.status, 'pending')));
    throw err;
  }

  const [updated] = await db.update(boletoCobrancas)
    .set({ asaasPaymentId: asaasResult.paymentId, bankSlipUrl: asaasResult.bankSlipUrl, invoiceUrl: asaasResult.invoiceUrl })
    .where(eq(boletoCobrancas.id, row.id)).returning();

  if (input.sendEmailOnCreate && updated.payerEmail) {
    try { await sendBoletoByEmail(db, updated); }
    catch (e) { console.error('[boleto] envio de email na criação falhou', e); }
  }
  return updated;
}

async function sendBoletoByEmail(db: DB, boleto: BoletoCobranca): Promise<void> {
  if (!boleto.payerEmail) throw new DomainError('boleto sem email do pagador', 'PAYER_EMAIL_REQUIRED');
  const { formatBRL } = await import('@/domain/money');
  const { sendBoletoEmail } = await import('@/lib/email/send');
  const merchantName = await getMerchantName(db, boleto.userId);
  await sendBoletoEmail(boleto.payerEmail, {
    valorReais: formatBRL(boleto.valorCents).replace('R$', '').trim(),
    descricao: boleto.descricao, dueDateBR: toBR(boleto.dueDate),
    bankSlipUrl: (await import('@/lib/boleto/url')).boletoPublicUrl(boleto.id, boleto.bankSlipUrl ?? boleto.invoiceUrl),
    identificationField: boleto.identificationField, merchantName,
  });
  await db.update(boletoCobrancas).set({ emailSentAt: new Date() }).where(eq(boletoCobrancas.id, boleto.id));
}

function toBR(iso: string): string { const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; }

async function getMerchantName(db: DB, userId: string): Promise<string> {
  const [u] = await db.select({ fullName: users.fullName, username: users.username }).from(users).where(eq(users.id, userId));
  return u?.fullName ?? u?.username ?? 'LaranjaPay';
}

export async function getBoleto(db: DB, args: { id: string; userId: string }): Promise<BoletoCobranca | null> {
  const [row] = await db.select().from(boletoCobrancas).where(and(eq(boletoCobrancas.id, args.id), eq(boletoCobrancas.userId, args.userId)));
  return row ?? null;
}

export async function getBoletoById(db: DB, id: string): Promise<BoletoCobranca | null> {
  const [row] = await db.select().from(boletoCobrancas).where(eq(boletoCobrancas.id, id));
  return row ?? null;
}

export async function cancelarBoleto(db: DB, boletoClient: AsaasBoletoClient, args: { id: string; userId: string }): Promise<void> {
  const boleto = await getBoleto(db, args);
  if (!boleto) throw new NotFoundError('boleto não encontrado');
  if (boleto.status !== 'pending') throw new DomainError('só é possível cancelar boletos pendentes', 'INVALID_STATE');
  if (boleto.asaasPaymentId) await boletoClient.cancel(boleto.asaasPaymentId);
  await db.update(boletoCobrancas).set({ status: 'canceled', canceledAt: new Date() }).where(eq(boletoCobrancas.id, boleto.id));
}

export async function getIdentificationField(db: DB, boletoClient: AsaasBoletoClient, args: { id: string; userId: string }): Promise<string | null> {
  const boleto = await getBoleto(db, args);
  if (!boleto) throw new NotFoundError('boleto não encontrado');
  if (boleto.identificationField) return boleto.identificationField;
  if (!boleto.asaasPaymentId || boleto.status !== 'pending') return null;
  try {
    const { identificationField } = await boletoClient.getIdentificationField(boleto.asaasPaymentId);
    if (identificationField) {
      await db.update(boletoCobrancas).set({ identificationField }).where(eq(boletoCobrancas.id, boleto.id));
    }
    return identificationField || null;
  } catch { return null; } // linha digitável ainda não disponível (registro em andamento)
}

export async function reenviarBoletoPorEmail(db: DB, args: { id: string; userId: string }): Promise<void> {
  const boleto = await getBoleto(db, args);
  if (!boleto) throw new NotFoundError('boleto não encontrado');
  if (!boleto.payerEmail) throw new DomainError('este boleto não tem email do pagador cadastrado', 'PAYER_EMAIL_REQUIRED');
  await sendBoletoByEmail(db, boleto);
}

export interface BoletoListItem {
  id: string; payerName: string; payerCpfCnpj: string; valorCents: number;
  dueDate: string; statusDerivado: BoletoStatusDerivado; descricao: string | null;
  createdAt: string; paidAt: string | null;
}
export interface BoletoResumo {
  pendenteTotalCents: number; pendenteCount: number;
  vencendoCount: number; vencidoTotalCents: number; vencidoCount: number; pagoMesCents: number;
}
export type BoletoFiltro = 'todos' | 'pendente' | 'vencendo' | 'vencido' | 'pago' | 'cancelado';

export async function listBoletos(db: DB, userId: string, filtro: BoletoFiltro = 'todos'): Promise<{ items: BoletoListItem[]; resumo: BoletoResumo }> {
  const rows = await db.select().from(boletoCobrancas).where(eq(boletoCobrancas.userId, userId)).orderBy(desc(boletoCobrancas.createdAt));
  const now = new Date();
  const all = rows.map((r) => ({
    id: r.id, payerName: r.payerName, payerCpfCnpj: r.payerCpfCnpj, valorCents: r.valorCents,
    dueDate: r.dueDate, statusDerivado: deriveBoletoStatus(r, now), descricao: r.descricao,
    createdAt: r.createdAt.toISOString(), paidAt: r.paidAt?.toISOString() ?? null,
  }));
  const items = filtro === 'todos' ? all : all.filter((i) => {
    if (filtro === 'pendente') return i.statusDerivado === 'a_vencer' || i.statusDerivado === 'vencendo' || i.statusDerivado === 'vencido';
    if (filtro === 'vencendo') return i.statusDerivado === 'vencendo';
    if (filtro === 'vencido') return i.statusDerivado === 'vencido';
    if (filtro === 'pago') return i.statusDerivado === 'pago';
    if (filtro === 'cancelado') return i.statusDerivado === 'cancelado';
    return true;
  });
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const resumo: BoletoResumo = {
    pendenteTotalCents: all.filter((i) => ['a_vencer', 'vencendo', 'vencido'].includes(i.statusDerivado)).reduce((s, i) => s + i.valorCents, 0),
    pendenteCount: all.filter((i) => ['a_vencer', 'vencendo', 'vencido'].includes(i.statusDerivado)).length,
    vencendoCount: all.filter((i) => i.statusDerivado === 'vencendo').length,
    vencidoTotalCents: all.filter((i) => i.statusDerivado === 'vencido').reduce((s, i) => s + i.valorCents, 0),
    vencidoCount: all.filter((i) => i.statusDerivado === 'vencido').length,
    pagoMesCents: rows.filter((r) => r.status === 'paid' && r.paidAt && r.paidAt >= monthStart).reduce((s, r) => s + r.valorCents, 0),
  };
  return { items, resumo };
}

export interface BoletoWebhookEvent {
  providerEventId: string;
  externalId: string;   // UUID puro (roteador já removeu o prefixo 'boleto:')
  event: string;        // PAYMENT_RECEIVED | PAYMENT_CONFIRMED | PAYMENT_DELETED | ...
  contraparte?: string;
}

const PAID_EVENTS = new Set(['PAYMENT_RECEIVED', 'PAYMENT_CONFIRMED']);
const CANCEL_EVENTS = new Set(['PAYMENT_DELETED', 'PAYMENT_BANK_SLIP_CANCELLED']);

export async function processBoletoWebhook(db: DB, ev: BoletoWebhookEvent): Promise<{ processed: boolean; creditedUserId?: string }> {
  return db.transaction(async (tx) => {
    const dedupe = await tx.insert(webhookEventos).values({ providerEventId: ev.providerEventId })
      .onConflictDoNothing({ target: webhookEventos.providerEventId }).returning();
    if (dedupe.length === 0) return { processed: false };

    if (!UUID_RE.test(ev.externalId)) throw new NotFoundError('boleto não encontrado');
    const [boleto] = await tx.select().from(boletoCobrancas).where(eq(boletoCobrancas.id, ev.externalId));
    if (!boleto) throw new NotFoundError('boleto não encontrado');

    if (CANCEL_EVENTS.has(ev.event)) {
      if (boleto.status === 'pending') {
        await tx.update(boletoCobrancas).set({ status: 'canceled', canceledAt: new Date() }).where(eq(boletoCobrancas.id, boleto.id));
      }
      return { processed: true };
    }
    if (!PAID_EVENTS.has(ev.event)) return { processed: true };
    if (boleto.status === 'paid') return { processed: true };
    if (boleto.status === 'canceled') return { processed: true }; // cancelado não credita

    await creditCashIn(tx, {
      userId: boleto.userId, idempotencyKey: boleto.id,
      valorBaseCents: boleto.valorCents, taxaCents: boleto.taxaCents, custoGatewayCents: boleto.custoGatewayCents,
      provider: 'asaas', contraparte: ev.contraparte ?? boleto.payerName, providerRef: ev.providerEventId,
    });
    const [createdTx] = await tx.select({ id: transacoes.id }).from(transacoes).where(eq(transacoes.idempotencyKey, boleto.id));
    await tx.update(boletoCobrancas).set({ status: 'paid', paidAt: new Date(), transacaoId: createdTx.id }).where(eq(boletoCobrancas.id, boleto.id));

    // bookkeeping de checkout (boleto veio de um Link de Pagamento)
    const [lp] = await tx.select().from(linkPayments).where(eq(linkPayments.boletoCobrancaId, boleto.id));
    if (lp && lp.status === 'pending') {
      await tx.update(linkPayments).set({ status: 'paid' }).where(eq(linkPayments.id, lp.id));
      await tx.update(paymentLinks).set({ usedCount: sql`${paymentLinks.usedCount} + 1` }).where(eq(paymentLinks.id, lp.paymentLinkId));
      if (lp.couponId) await tx.update(coupons).set({ redeemedCount: sql`${coupons.redeemedCount} + 1` }).where(eq(coupons.id, lp.couponId));
    }
    return { processed: true, creditedUserId: boleto.userId };
  });
}

/** Notificação de boleto pago (sino in-app + push Expo/Web + email) — best-effort, FORA
 *  da transação do webhook, mesmo padrão de notifyCobrancaPaid em cobranca.ts. Antes desta
 *  função, boleto pago não disparava NENHUMA notificação (formalização 2026-07-11). */
export async function notifyBoletoPaid(db: DB, boletoId: string): Promise<void> {
  const boleto = await getBoletoById(db, boletoId);
  if (!boleto || boleto.status !== 'paid') return;

  const { formatBRL } = await import('@/domain/money');
  const titulo = 'Boleto pago';
  const mensagem = `Seu boleto de ${formatBRL(boleto.valorCents)} foi pago por ${boleto.payerName}.`;

  try {
    const { criarNotificacao } = await import('@/services/notificacoes');
    await criarNotificacao(db, boleto.userId, { tipo: 'boleto_pago', titulo, mensagem });
    const { sendPushToUser } = await import('@/services/push');
    await sendPushToUser(db, boleto.userId, titulo, mensagem);
    const { sendWebPushToUser } = await import('@/services/web-push');
    await sendWebPushToUser(db, boleto.userId, titulo, mensagem);
  } catch (e) {
    console.error('[notifyBoletoPaid] notificação falhou', e);
  }

  try {
    const { users } = await import('@/db/schema');
    const [u] = await db.select({ email: users.email, fullName: users.fullName, username: users.username })
      .from(users).where(eq(users.id, boleto.userId));
    if (u?.email) {
      const { sendTransferReceivedEmail } = await import('@/lib/email/send');
      await sendTransferReceivedEmail(
        u.email,
        u.fullName ?? u.username ?? 'Usuário',
        boleto.valorCents / 100,
        boleto.payerName,
      );
    }
  } catch (e) {
    console.error('[notifyBoletoPaid] email falhou', e);
  }
}

/** Entrega pós-pagamento (best-effort, FORA da transação do webhook). Cobre boleto avulso
 *  (entrega no próprio boleto) e boleto de checkout (entrega herdada do PLANO pago,
 *  `link_plans` via `linkPayments.planId` — o link em si não tem mais essas colunas
 *  desde a Task 2; cada plano carrega sua própria entrega desde a Task 6/7). */
export async function fulfillBoletoDelivery(db: DB, boletoId: string): Promise<void> {
  const boleto = await getBoletoById(db, boletoId);
  if (!boleto || boleto.status !== 'paid' || boleto.deliverySentAt) return;

  // 1) boleto de checkout → entrega do plano pago
  const [lp] = await db.select().from(linkPayments).where(eq(linkPayments.boletoCobrancaId, boletoId));
  if (lp) {
    const [link] = await db.select().from(paymentLinks).where(eq(paymentLinks.id, lp.paymentLinkId));
    const plan = lp.planId
      ? (await db.select().from(linkPlans).where(eq(linkPlans.id, lp.planId)))[0]
      : undefined;
    if (link && plan?.deliveryType === 'email_content' && plan.deliveryContent && lp.payerEmail) {
      const { sendDeliveryEmail } = await import('@/lib/email/send');
      await sendDeliveryEmail(lp.payerEmail, {
        productName: link.title, buyerName: lp.payerName, deliveryContent: plan.deliveryContent,
        customSubject: plan.deliveryEmailSubject, customBody: plan.deliveryEmailBody,
      });
      await db.update(boletoCobrancas).set({ deliverySentAt: new Date() }).where(eq(boletoCobrancas.id, boletoId));
    }
    return;
  }

  // 2) boleto avulso → entrega própria
  if (boleto.hasDelivery && boleto.deliveryContent && boleto.payerEmail) {
    const { sendDeliveryEmail } = await import('@/lib/email/send');
    await sendDeliveryEmail(boleto.payerEmail, {
      productName: boleto.descricao ?? 'Boleto', buyerName: boleto.payerName, deliveryContent: boleto.deliveryContent,
      customSubject: boleto.deliveryEmailSubject, customBody: boleto.deliveryEmailBody,
    });
    await db.update(boletoCobrancas).set({ deliverySentAt: new Date() }).where(eq(boletoCobrancas.id, boletoId));
  }
}
