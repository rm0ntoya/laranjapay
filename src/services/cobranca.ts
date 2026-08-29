import { eq, and, sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import type { PixProvider, WalletId } from "@/lib/payments/types";
import { walletFromProvider } from "@/lib/payments/types";
import type { AsaasPayerInput } from "@/services/asaas-customer";
import {
  cobrancas,
  transacoes,
  users,
  webhookEventos,
  paymentLinks,
  coupons,
  linkPayments,
  apiApps,
  type Cobranca,
} from "@/db/schema";
import { cashInFace, cashInNet, fee, MIN_PIX_CENTS } from "@/domain/fee/fee-engine";
import { creditCashIn } from "@/services/ledger";
import { enqueueWebhook } from "@/services/webhook-delivery";
import { NotFoundError, DomainError } from "@/lib/errors";
import { formatBRL } from "@/domain/money";

const COBRANCA_TTL_MS = 30 * 60 * 1000;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Normaliza telefone pra digits-only prefixado com 55 (DDI Brasil), igual ao
 *  `normalizePhone` do serviço de WhatsApp. Aceita com ou sem DDI já incluso. */
function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  return digits.startsWith("55") ? digits : `55${digits}`;
}

function isPlausibleBrazilianPhone(digits: string): boolean {
  // sem DDI: 10 ou 11 dígitos (DDD + número)
  return digits.length === 10 || digits.length === 11;
}

export interface CriarCobrancaInput {
  userId: string;
  valorCents: number;
  descricao?: string;
  postbackUrl: string;
  /** Pagador informado (nem sempre é o dono da conta). Se ausente, usa os dados do usuário. */
  payerName?: string;
  payerDocument?: string;
  /** Carteira de recebimento: 'onlyup' (padrão), 'ggpix' ou 'asaas'. */
  wallet?: WalletId;
  /** Só carteira Asaas: pagador informado (vence o Cliente Fixo). Validação de
   *  completude (name+cpfCnpj) é responsabilidade da borda (zod/route). */
  asaasPayer?: AsaasPayerInput;
  /** absorb = taxa sai do recebível; pass = taxa somada ao QR (gross-up). */
  feeMode?: 'absorb' | 'pass';
  /** "Cobrar por Email": destinatário + customização de marca. Envio real acontece
   *  na camada de server function, depois que criarCobranca retorna (serviço fica puro). */
  recipientEmail?: string;
  primaryColor?: string;
  accentColor?: string;
  /** "Cobrar por WhatsApp": destinatário. Normalizado (digits-only, prefixo 55) e
   *  persistido do mesmo jeito que recipientEmail. Envio real acontece na camada
   *  de server function, depois que criarCobranca retorna (serviço fica puro). */
  recipientPhone?: string;
  /** Fee adicional (em cents) cobrado por cima do fee normal de cash-in — usado no
   *  "Cobrar por WhatsApp" com número próprio/plataforma (ver `whatsapp-fee.ts`).
   *  Somado a `taxaCents` e subtraído de `liquidoCents`; NÃO gera coluna nova,
   *  fica transparente pro resto do ledger. */
  extraFeeCents?: number;
  /** Opt-out de lembretes automáticos por cobrança (default true = lembretes ligados).
   *  Quando false, `findDueReminders` nunca considera esta cobrança. */
  remindersEnabled?: boolean;
}

async function getPayerInfo(db: DB, userId: string): Promise<{ name: string; document: string }> {
  const [user] = await db
    .select({ fullName: users.fullName, cpf: users.cpf })
    .from(users)
    .where(eq(users.id, userId));
  if (!user) throw new NotFoundError("usuário não encontrado");
  return { name: user.fullName ?? "Cliente LaranjaPay", document: user.cpf };
}

/** Resolve o pagador: usa o informado (validando CPF/CNPJ) ou cai pro dono da conta. */
async function resolvePayer(
  db: DB,
  input: CriarCobrancaInput,
): Promise<{ name: string; document: string }> {
  if (input.payerDocument && input.payerDocument.trim()) {
    const doc = input.payerDocument.replace(/\D/g, "");
    if (doc.length !== 11 && doc.length !== 14) {
      throw new DomainError("CPF/CNPJ do pagador inválido", "INVALID_PAYER_DOCUMENT");
    }
    const name = input.payerName?.trim();
    if (!name) throw new DomainError("nome do pagador é obrigatório", "INVALID_PAYER_NAME");
    return { name, document: doc };
  }
  return getPayerInfo(db, input.userId);
}

export async function criarCobranca(
  db: DB,
  pix: PixProvider,
  input: CriarCobrancaInput,
): Promise<Cobranca> {
  if (!Number.isInteger(input.valorCents) || input.valorCents <= 0) {
    throw new DomainError("valor da cobrança deve ser positivo", "INVALID_AMOUNT");
  }
  if (input.valorCents < MIN_PIX_CENTS) {
    throw new DomainError(
      `valor mínimo é R$ ${(MIN_PIX_CENTS / 100).toFixed(2).replace(".", ",")}`,
      "AMOUNT_BELOW_MIN",
    );
  }
  if (input.recipientEmail && !EMAIL_RE.test(input.recipientEmail)) {
    throw new DomainError('email inválido', 'INVALID_EMAIL');
  }
  let recipientPhone: string | undefined;
  if (input.recipientPhone) {
    const stripped = input.recipientPhone.replace(/\D/g, "");
    const withoutDdi = stripped.startsWith("55") && stripped.length > 11 ? stripped.slice(2) : stripped;
    if (!isPlausibleBrazilianPhone(withoutDdi)) {
      throw new DomainError('telefone inválido', 'INVALID_PHONE');
    }
    recipientPhone = normalizePhone(input.recipientPhone);
  }
  const wallet = input.wallet ?? 'onlyup';
  const { assertWalletEnabled } = await import("@/services/platform-settings");
  await assertWalletEnabled(db, wallet);

  let asaasCustomerId: string | undefined;
  if (wallet === 'asaas') {
    const { resolveAsaasCustomerId } = await import("@/services/asaas-customer");
    const { getAsaasCustomers } = await import("@/lib/payments/instance");
    const asaasCustomers = await getAsaasCustomers();
    asaasCustomerId = await resolveAsaasCustomerId(db, asaasCustomers, input.userId, input.asaasPayer);
  }

  const feeMode = input.feeMode ?? 'absorb';
  const { resolveFeeConfig } = await import("@/services/fee");
  const feeCfg = await resolveFeeConfig(db, input.userId, wallet);
  const feeResult = feeMode === 'pass'
    ? cashInNet(input.valorCents, feeCfg.cashIn)
    : cashInFace(input.valorCents, feeCfg.cashIn);
  const { feeCents, netCreditCents, payerPaysCents } = feeResult;
  const qrAmountCents = feeMode === 'pass' ? payerPaysCents : input.valorCents;
  const custoGatewayCents = fee(qrAmountCents, feeCfg.supplierCashIn);
  const payer = await resolvePayer(db, input);
  const extraFeeCents = input.extraFeeCents ?? 0;
  const taxaCents = feeCents + extraFeeCents;
  const liquidoCents = netCreditCents - extraFeeCents;

  const [cob] = await db
    .insert(cobrancas)
    .values({
      userId: input.userId,
      valorBaseCents: qrAmountCents,
      taxaCents,
      liquidoCents,
      custoGatewayCents,
      descricao: input.descricao,
      status: "pending",
      provider: wallet,
      expiresAt: new Date(Date.now() + COBRANCA_TTL_MS),
      recipientEmail: input.recipientEmail,
      primaryColor: input.primaryColor,
      accentColor: input.accentColor,
      recipientPhone,
      remindersEnabled: input.remindersEnabled,
    })
    .returning();

  const qr = await pix.cashIn({
    amountCents: qrAmountCents,
    externalId: cob.id,
    description: input.descricao ?? "Cobrança LaranjaPay",
    payer,
    ...(asaasCustomerId ? { asaasCustomerId } : {}),
  });

  const [updated] = await db
    .update(cobrancas)
    .set({ providerRef: qr.providerRef, qrCode: qr.copyPaste })
    .where(eq(cobrancas.id, cob.id))
    .returning();

  return updated;
}

export async function getCobranca(
  db: DB,
  args: { id: string; userId: string },
): Promise<Cobranca | null> {
  const [row] = await db
    .select()
    .from(cobrancas)
    .where(and(eq(cobrancas.id, args.id), eq(cobrancas.userId, args.userId)));
  return row ?? null;
}

/** Busca por id sem checar dono — usado só pelas rotas públicas de "Cobrar por Email"
 *  (QR code image + status page), que precisam ser acessíveis sem login. IDs são UUIDs
 *  praticamente impossíveis de adivinhar. */
export async function getCobrancaById(db: DB, id: string): Promise<Cobranca | null> {
  const [row] = await db.select().from(cobrancas).where(eq(cobrancas.id, id));
  return row ?? null;
}

export async function retryCobrancaQrCode(
  db: DB,
  pix: PixProvider,
  args: { id: string; userId: string },
): Promise<Cobranca> {
  const cob = await getCobranca(db, args);
  if (!cob) throw new NotFoundError("cobrança não encontrada");
  if (cob.status !== "pending")
    throw new DomainError("cobrança não está pendente", "INVALID_STATE");

  const payer = await getPayerInfo(db, args.userId);
  const qr = await pix.cashIn({
    amountCents: cob.valorBaseCents,
    externalId: cob.id,
    description: cob.descricao ?? "Cobrança LaranjaPay",
    payer,
  });

  const [updated] = await db
    .update(cobrancas)
    .set({ providerRef: qr.providerRef, qrCode: qr.copyPaste })
    .where(eq(cobrancas.id, cob.id))
    .returning();

  return updated;
}

export interface CobrancaWebhookEvent {
  providerEventId: string;
  externalId: string;
  status: string;
  contraparte?: string;
}

export async function processCobrancaWebhook(
  db: DB,
  ev: CobrancaWebhookEvent,
): Promise<{
  processed: boolean;
  creditedUserId?: string;
  /** Preenchido só quando esta cobrança é a primeira paga do usuário. O
   *  disparo ao GA4 acontece no chamador, depois do commit — Measurement
   *  Protocol é I/O externo e não pode segurar a transação. */
  primeiraVenda?: { clientId: string | null; userId: string; valorCents: number };
}> {
  let primeiraVenda: { clientId: string | null; userId: string; valorCents: number } | undefined;
  return db.transaction(async (tx) => {
    const dedupe = await tx
      .insert(webhookEventos)
      .values({ providerEventId: ev.providerEventId })
      .onConflictDoNothing({ target: webhookEventos.providerEventId })
      .returning();
    if (dedupe.length === 0) return { processed: false };

    const isPaid = ev.status === "PAID" || ev.status === "confirmed";
    if (!isPaid) return { processed: true };

    if (!UUID_RE.test(ev.externalId)) throw new NotFoundError("cobrança não encontrada");
    const [cob] = await tx.select().from(cobrancas).where(eq(cobrancas.id, ev.externalId));
    if (!cob) throw new NotFoundError("cobrança não encontrada");
    if (cob.status === "paid") return { processed: true };

    await creditCashIn(tx, {
      userId: cob.userId,
      idempotencyKey: cob.id,
      valorBaseCents: cob.valorBaseCents,
      taxaCents: cob.taxaCents,
      custoGatewayCents: cob.custoGatewayCents,
      provider: walletFromProvider(cob.provider),
      contraparte: ev.contraparte,
      providerRef: ev.providerEventId,
    });

    const [createdTx] = await tx
      .select({ id: transacoes.id })
      .from(transacoes)
      .where(eq(transacoes.idempotencyKey, cob.id));

    await tx
      .update(cobrancas)
      .set({ status: "paid", paidAt: new Date(), transacaoId: createdTx.id })
      .where(eq(cobrancas.id, cob.id));

    // "Primeira venda" = esta é a única cobrança paga do usuário. A contagem
    // roda dentro da transação, logo após o update, para leitura consistente;
    // o envio ao GA4 fica por conta do chamador, após o commit.
    const [{ pagas }] = await tx
      .select({ pagas: sql<number>`count(*)::int` })
      .from(cobrancas)
      .where(and(eq(cobrancas.userId, cob.userId), eq(cobrancas.status, "paid")));
    if (pagas === 1) {
      const [dono] = await tx
        .select({ gaClientId: users.gaClientId })
        .from(users)
        .where(eq(users.id, cob.userId));
      primeiraVenda = {
        clientId: dono?.gaClientId ?? null,
        userId: cob.userId,
        valorCents: cob.valorBaseCents,
      };
    }

    // bookkeeping de link de pagamento (se a cobrança veio de um checkout)
    const [lp] = await tx.select().from(linkPayments).where(eq(linkPayments.cobrancaId, cob.id));
    if (lp && lp.status === "pending") {
      await tx.update(linkPayments).set({ status: "paid" }).where(eq(linkPayments.id, lp.id));
      await tx
        .update(paymentLinks)
        .set({ usedCount: sql`${paymentLinks.usedCount} + 1` })
        .where(eq(paymentLinks.id, lp.paymentLinkId));
      if (lp.couponId) {
        await tx
          .update(coupons)
          .set({ redeemedCount: sql`${coupons.redeemedCount} + 1` })
          .where(eq(coupons.id, lp.couponId));
      }
    }

    // webhook para o app de API que gerou a cobrança
    // cob.webhookUrl (enviado na criação via API) tem prioridade sobre o
    // webhook_url padrão cadastrado no app — permite override por requisição.
    if (cob.apiAppId) {
      const [app] = await tx
        .select({ webhookUrl: apiApps.webhookUrl })
        .from(apiApps)
        .where(eq(apiApps.id, cob.apiAppId));
      const targetUrl = cob.webhookUrl ?? app?.webhookUrl;
      if (targetUrl) {
        await enqueueWebhook(
          tx as unknown as DB,
          cob.apiAppId,
          "cashin.confirmed",
          {
            transaction_id: createdTx?.id,
            external_id: cob.externalId,
            amount: cob.valorBaseCents / 100,
            fee: cob.taxaCents / 100,
            net: cob.liquidoCents / 100,
            currency: "BRL",
            contraparte: ev.contraparte,
            paid_at: new Date().toISOString(),
          },
          targetUrl,
        );
      }
    }

    return { processed: true, creditedUserId: cob.userId, primeiraVenda };
  });
}

/** Dispara a mensagem de agradecimento (se configurada) quando uma cobrança é
 *  confirmada. Chamado FORA da transação principal do webhook (best-effort — uma
 *  falha de envio não deve reverter a confirmação do pagamento). */
export async function notifyCobrancaPaid(db: DB, cobrancaId: string): Promise<void> {
  const [cob] = await db.select().from(cobrancas).where(eq(cobrancas.id, cobrancaId));
  if (!cob || cob.status !== 'paid') return;
  const { sendThankYouMessage } = await import('@/services/cobranca-reminders');
  await sendThankYouMessage(db, cob);

  // Notificações (Plano 4, Task 0.6 + formalização 2026-07-11) — fire-and-forget, igual
  // sendThankYouMessage: falha de notificação nunca pode derrubar o processamento do webhook.
  let contraparte = 'alguém';
  try {
    if (cob.transacaoId) {
      const [tx] = await db
        .select({ contraparte: transacoes.contraparte })
        .from(transacoes)
        .where(eq(transacoes.id, cob.transacaoId));
      if (tx?.contraparte) contraparte = tx.contraparte;
    }
    const titulo = 'PIX recebido';
    const mensagem = `Você recebeu ${formatBRL(cob.valorBaseCents)} de ${contraparte}`;
    const { criarNotificacao } = await import('@/services/notificacoes');
    await criarNotificacao(db, cob.userId, { tipo: 'pix_recebido', titulo, mensagem });
    const { sendPushToUser } = await import('@/services/push');
    await sendPushToUser(db, cob.userId, titulo, mensagem);
    const { sendWebPushToUser } = await import('@/services/web-push');
    await sendWebPushToUser(db, cob.userId, titulo, mensagem);
  } catch (e) {
    console.error('[notifyCobrancaPaid] notificação falhou', e);
  }

  // Email de PIX recebido (Plano email 2026-07-06, Task 2) — best-effort, mesmo padrão.
  try {
    const [u] = await db.select({ email: users.email, fullName: users.fullName, username: users.username })
      .from(users).where(eq(users.id, cob.userId));
    if (u?.email) {
      const { sendTransferReceivedEmail } = await import('@/lib/email/send');
      await sendTransferReceivedEmail(
        u.email,
        u.fullName ?? u.username ?? 'Usuário',
        cob.valorBaseCents / 100,
        contraparte === 'alguém' ? undefined : contraparte,
      );
    }
  } catch (e) {
    console.error('[notifyCobrancaPaid] email de PIX recebido falhou', e);
  }
}

/**
 * Reenvia o webhook cashin.confirmed de uma cobrança já paga, gerada via API.
 * Uso do próprio usuário (extrato) — só refaz a entrega HTTP; não credita/
 * debita nada. Risco real: pode duplicar saldo do lado do integrador se ele
 * não checar idempotência por transaction_id — por isso a tela precisa
 * avisar antes de chamar isso.
 */
export async function resendCashinWebhook(db: DB, userId: string, transacaoId: string): Promise<void> {
  const [cob] = await db.select().from(cobrancas)
    .where(and(eq(cobrancas.transacaoId, transacaoId), eq(cobrancas.userId, userId)));
  if (!cob) throw new NotFoundError('cobrança não encontrada para esta transação');
  if (cob.status !== 'paid') throw new DomainError('cobrança ainda não foi paga', 'NOT_PAID');
  if (!cob.apiAppId) throw new DomainError('esta cobrança não foi gerada via API', 'NOT_API_GENERATED');

  const [app] = await db.select({ webhookUrl: apiApps.webhookUrl }).from(apiApps).where(eq(apiApps.id, cob.apiAppId));
  const targetUrl = cob.webhookUrl ?? app?.webhookUrl;
  if (!targetUrl) throw new DomainError('nenhum webhook configurado para este app', 'NO_WEBHOOK_CONFIGURED');

  const [tx] = await db.select({ contraparte: transacoes.contraparte }).from(transacoes).where(eq(transacoes.id, transacaoId));

  await enqueueWebhook(
    db,
    cob.apiAppId,
    'cashin.confirmed',
    {
      transaction_id: transacaoId,
      external_id: cob.externalId,
      amount: cob.valorBaseCents / 100,
      fee: cob.taxaCents / 100,
      net: cob.liquidoCents / 100,
      currency: 'BRL',
      contraparte: tx?.contraparte ?? null,
      paid_at: (cob.paidAt ?? cob.createdAt).toISOString(),
      resent: true,
    },
    targetUrl,
  );
}
