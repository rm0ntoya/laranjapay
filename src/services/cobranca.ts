import { eq, and, sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import type { PixProvider } from "@/lib/payments/types";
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

const COBRANCA_TTL_MS = 30 * 60 * 1000;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface CriarCobrancaInput {
  userId: string;
  valorCents: number;
  descricao?: string;
  postbackUrl: string;
  /** Pagador informado (nem sempre é o dono da conta). Se ausente, usa os dados do usuário. */
  payerName?: string;
  payerDocument?: string;
  /** Carteira de recebimento: 'onlyup' (padrão) ou 'ggpix'. */
  wallet?: 'onlyup' | 'ggpix';
  /** absorb = taxa sai do recebível; pass = taxa somada ao QR (gross-up). */
  feeMode?: 'absorb' | 'pass';
  /** "Cobrar por Email": destinatário + customização de marca. Envio real acontece
   *  na camada de server function, depois que criarCobranca retorna (serviço fica puro). */
  recipientEmail?: string;
  primaryColor?: string;
  accentColor?: string;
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
  const wallet = input.wallet ?? 'onlyup';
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

  const [cob] = await db
    .insert(cobrancas)
    .values({
      userId: input.userId,
      valorBaseCents: qrAmountCents,
      taxaCents: feeCents,
      liquidoCents: netCreditCents,
      custoGatewayCents,
      descricao: input.descricao,
      status: "pending",
      provider: wallet,
      expiresAt: new Date(Date.now() + COBRANCA_TTL_MS),
      recipientEmail: input.recipientEmail,
      primaryColor: input.primaryColor,
      accentColor: input.accentColor,
    })
    .returning();

  const qr = await pix.cashIn({
    amountCents: qrAmountCents,
    externalId: cob.id,
    description: input.descricao ?? "Cobrança LaranjaPay",
    payer,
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
): Promise<{ processed: boolean; creditedUserId?: string }> {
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
      provider: cob.provider === 'ggpix' ? 'ggpix' : 'onlyup',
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
    if (cob.apiAppId) {
      const [app] = await tx
        .select({ webhookUrl: apiApps.webhookUrl })
        .from(apiApps)
        .where(eq(apiApps.id, cob.apiAppId));
      if (app?.webhookUrl) {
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
          app.webhookUrl,
        );
      }
    }

    return { processed: true, creditedUserId: cob.userId };
  });
}
