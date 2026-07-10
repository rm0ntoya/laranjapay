import { eq, and } from "drizzle-orm";
import type { DB } from "@/db/client";
import type { PixProvider, WalletId } from "@/lib/payments/types";
import type { AsaasPayerInput } from "@/services/asaas-customer";

import { cobrancas, users, type Cobranca } from "@/db/schema";
import { cashInFace, MIN_PIX_CENTS } from "@/domain/fee/fee-engine";
import { DomainError } from "@/lib/errors";

const COBRANCA_TTL_MS = 30 * 60 * 1000;

export interface ApiCashinInput {
  userId: string;
  apiAppId: string;
  amountCents: number;
  externalId?: string;
  descricao?: string;
  /** Carteira usada pro cash-in (fee config + provider). Default: onlyup. */
  wallet?: WalletId;
  /** Só carteira Asaas: pagador informado (vence o Cliente Fixo). */
  asaasPayer?: AsaasPayerInput;
  /** Webhook opcional enviado na requisição — sobrepõe o webhook_url do app só pra esta cobrança. */
  webhookUrl?: string;
}

export interface ApiCashinResult {
  transactionId: string;
  externalId: string | null;
  currency: string;
  amount: number;
  fee: number;
  paymentMethod: string;
  paymentInfo: {
    qrcode: string;
    expiration: number;
    expiresAt: string;
  };
  status: string;
  createdAt: string;
}

export async function handleApiCashin(
  db: DB,
  pix: PixProvider,
  input: ApiCashinInput,
): Promise<ApiCashinResult> {
  if (!Number.isInteger(input.amountCents) || input.amountCents < MIN_PIX_CENTS) {
    throw new DomainError(
      `valor mínimo é R$ ${(MIN_PIX_CENTS / 100).toFixed(2).replace(".", ",")}`,
      "INVALID_AMOUNT",
    );
  }

  // Idempotência por external_id por app
  if (input.externalId) {
    const [existing] = await db
      .select()
      .from(cobrancas)
      .where(
        and(eq(cobrancas.apiAppId, input.apiAppId), eq(cobrancas.externalId, input.externalId)),
      );
    if (existing) return toResult(existing);
  }

  const wallet = input.wallet ?? "onlyup";
  const { assertWalletEnabled } = await import("@/services/platform-settings");
  await assertWalletEnabled(db, wallet);

  let asaasCustomerId: string | undefined;
  if (wallet === 'asaas') {
    const { resolveAsaasCustomerId } = await import("@/services/asaas-customer");
    const { getAsaasCustomers } = await import("@/lib/payments/instance");
    const asaasCustomers = await getAsaasCustomers();
    asaasCustomerId = await resolveAsaasCustomerId(db, asaasCustomers, input.userId, input.asaasPayer);
  }

  const { resolveFeeConfig } = await import("@/services/fee");
  const feeCfg = await resolveFeeConfig(db, input.userId, wallet);
  const { feeCents, netCreditCents } = cashInFace(input.amountCents, feeCfg.cashIn);

  const [user] = await db
    .select({ fullName: users.fullName, cpf: users.cpf })
    .from(users)
    .where(eq(users.id, input.userId));
  if (!user) throw new DomainError("usuário não encontrado", "NOT_FOUND");

  const expiresAt = new Date(Date.now() + COBRANCA_TTL_MS);

  const [cob] = await db
    .insert(cobrancas)
    .values({
      userId: input.userId,
      apiAppId: input.apiAppId,
      externalId: input.externalId ?? null,
      valorBaseCents: input.amountCents,
      taxaCents: feeCents,
      liquidoCents: netCreditCents,
      descricao: input.descricao,
      provider: wallet,
      status: "pending",
      expiresAt,
      webhookUrl: input.webhookUrl ?? null,
    })
    .returning();

  const qr = await pix.cashIn({
    amountCents: input.amountCents,
    externalId: cob.id,
    description: input.descricao ?? "Cobrança LaranjaPay",
    payer: { name: user.fullName ?? "Cliente LaranjaPay", document: user.cpf },
    ...(asaasCustomerId ? { asaasCustomerId } : {}),
  });

  const [updated] = await db
    .update(cobrancas)
    .set({ providerRef: qr.providerRef, qrCode: qr.copyPaste })
    .where(eq(cobrancas.id, cob.id))
    .returning();

  return toResult(updated);
}

function toResult(cob: Cobranca): ApiCashinResult {
  return {
    transactionId: cob.id,
    externalId: cob.externalId,
    currency: "BRL",
    amount: cob.valorBaseCents / 100,
    fee: cob.taxaCents / 100,
    paymentMethod: "pix",
    paymentInfo: {
      qrcode: cob.qrCode ?? "",
      expiration: 1800,
      expiresAt: cob.expiresAt.toISOString(),
    },
    status: cob.status === "paid" ? "paid" : cob.status === "expired" ? "expired" : "pending",
    createdAt: cob.createdAt.toISOString(),
  };
}
