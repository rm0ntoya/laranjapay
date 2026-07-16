import { eq, sql } from 'drizzle-orm';
import type { DB, Tx } from '@/db/client';
import type { AsaasCardClient, AsaasCardChargeResult } from '@/lib/payments/asaas/card';
import type { AsaasCustomersClient } from '@/lib/payments/asaas/customers';
import {
  cardCobrancas,
  contas,
  coupons,
  ledgerEntries,
  linkPayments,
  paymentLinks,
  transacoes,
  webhookEventos,
} from '@/db/schema';
import { cashInFace, cashInNet, fee } from '@/domain/fee/fee-engine';
import {
  effectiveFieldModes,
  validateCheckoutFields,
  type EffectiveFieldModes,
} from '@/domain/checkout-fields';
import { resolveCheckoutPricing, sendDeliveryForLinkPayment } from '@/services/payment-link';
import { DomainError, NotFoundError } from '@/lib/errors';
import { luhnOk } from '@/domain/card';

export { luhnOk };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ⚠️ PCI: args.card (PAN/CVV) SÓ transita para cardClient.charge. Jamais em insert,
// log, mensagem de erro ou retorno — o schema card_cobrancas nem tem coluna pra isso.

export interface CriarCardCheckoutArgs {
  slug: string;
  planId: string;
  payerName: string;
  payerEmail: string;
  payerCpf: string;
  postalCode: string;
  addressNumber: string;
  phone: string;
  amountCents?: number; // só usado de fato se o plano resolvido for priceMode='open'
  couponCode?: string;
  installmentCount: number;
  remoteIp: string;
  card: { holderName: string; number: string; expiryMonth: string; expiryYear: string; ccv: string };
}

export type CardCheckoutResult =
  | { ok: true; cardCobrancaId: string; status: 'confirmed' | 'pending'; valorExibicaoCents: number; installmentCount: number }
  | { ok: false; refusedReason: string };

export interface CardCheckoutInput {
  slug: string;
  planId: string;
  payerName: string;
  payerEmail: string;
  payerCpf: string;
  postalCode: string;
  addressNumber: string;
  phone: string;
  amountCents?: number;
  couponCode?: string;
  installmentCount: number;
  card: { holderName: string; number: string; expiryMonth: string; expiryYear: string; ccv: string };
}

/** Lógica completa do checkout de cartão: rate limit anti card-testing + validação
 *  Luhn/validade + delegação a `criarCardCheckout`. Vive aqui (services/, só alcançado via
 *  import dinâmico) e não em lib/api/payment-link.functions.ts — aquele arquivo é importado
 *  estaticamente por componentes client (LinkEditor.tsx) pros outros server fns; um export
 *  de função com corpo real ali puxaria essa cadeia pro bundle do navegador (e o driver
 *  postgres, que não roda no client, quebrando o build). Testável sem depender de contexto
 *  de request HTTP real — `getRequestHeaders()` do TanStack Start só resolve dentro de uma
 *  requisição de verdade, então o handler resolve o IP e repassa como argumento aqui. */
export async function processarCheckoutCartao(
  db: DB,
  cardClient: AsaasCardClient,
  customersClient: AsaasCustomersClient,
  ip: string,
  data: CardCheckoutInput,
): Promise<CardCheckoutResult> {
  const { checkRateLimit } = await import('@/lib/server/rate-limit');
  const { DomainError } = await import('@/lib/errors');

  // anti card-testing: 5/min por IP e 10/h por link+IP.
  if (
    !checkRateLimit(`cardchk:${ip}`, { limit: 5, windowMs: 60_000 }) ||
    !checkRateLimit(`cardchk:${data.slug}:${ip}`, { limit: 10, windowMs: 3_600_000 })
  ) {
    throw new DomainError('Muitas tentativas — aguarde um instante.', 'RATE_LIMITED');
  }

  if (!luhnOk(data.card.number)) {
    throw new DomainError('Número de cartão inválido.', 'INVALID_CARD_NUMBER');
  }

  const now = new Date();
  const expiry = new Date(Number(data.card.expiryYear), Number(data.card.expiryMonth), 0, 23, 59, 59);
  if (expiry < now) {
    throw new DomainError('Cartão vencido.', 'INVALID_CARD_EXPIRY');
  }

  return criarCardCheckout(db, cardClient, customersClient, {
    slug: data.slug,
    planId: data.planId,
    payerName: data.payerName,
    payerEmail: data.payerEmail,
    payerCpf: data.payerCpf,
    postalCode: data.postalCode.replace(/\D/g, ''),
    addressNumber: data.addressNumber,
    phone: data.phone.replace(/\D/g, ''),
    amountCents: data.amountCents,
    couponCode: data.couponCode,
    installmentCount: data.installmentCount,
    remoteIp: ip,
    card: data.card,
  });
}

/** Cria a cobrança de CARTÃO de um checkout. Espelho de `criarCheckoutCobranca`/
 *  `criarBoletoCheckout` (payment-link.ts): transação com revalidação do link + pricing +
 *  inserts; a chamada externa (Asaas) fica FORA da transação, com rollback compensatório.
 *  Recusa da adquirente é fluxo normal → `{ ok: false }`, nunca throw. */
export async function criarCardCheckout(
  db: DB,
  cardClient: AsaasCardClient,
  customersClient: AsaasCustomersClient,
  args: CriarCardCheckoutArgs,
): Promise<CardCheckoutResult> {
  const { assertWalletEnabled } = await import('@/services/platform-settings');
  await assertWalletEnabled(db, 'asaas');

  const computed = await db.transaction(async (tx) => {
    const [l] = await tx.select().from(paymentLinks).where(eq(paymentLinks.slug, args.slug));
    if (!l) throw new NotFoundError('link não encontrado');
    if (l.status !== 'active') throw new DomainError('link indisponível', 'LINK_PAUSED');
    if (l.expiresAt && l.expiresAt.getTime() <= Date.now())
      throw new DomainError('link expirado', 'LINK_EXPIRED');
    if (l.maxUses != null && l.usedCount >= l.maxUses)
      throw new DomainError('link esgotado', 'LINK_EXHAUSTED');
    if (!l.acceptsCard) throw new DomainError('link não aceita cartão', 'CARD_NOT_ACCEPTED');
    if (
      !Number.isInteger(args.installmentCount) ||
      args.installmentCount < 1 ||
      args.installmentCount > l.maxInstallments
    ) {
      throw new DomainError('parcelamento inválido', 'INVALID_INSTALLMENTS');
    }

    const modes = effectiveFieldModes({
      nameFieldMode: l.nameFieldMode,
      emailFieldMode: l.emailFieldMode,
      cpfFieldMode: l.cpfFieldMode,
      hasDigitalDelivery: false,
    });
    // holderInfo da Asaas exige nome+cpf+email do pagador: sempre required no cartão,
    // independente dos field modes do link (mesmo idioma do boleto em criarBoletoCheckout).
    const cardModes: EffectiveFieldModes = { ...modes, name: 'required', email: 'required', cpf: 'required' };
    const payer = validateCheckoutFields(cardModes, {
      payerName: args.payerName,
      payerEmail: args.payerEmail,
      payerCpf: args.payerCpf,
    });

    const { baseCents: base, discountCents, couponId, planId } = await resolveCheckoutPricing(tx, l, {
      planId: args.planId,
      buyerAmountCents: args.amountCents,
      couponCode: args.couponCode,
    });

    const { resolveCardFee, getCardSettings } = await import('@/services/card-fee');
    const { minAmountCents } = await getCardSettings(tx);
    if (base < minAmountCents) {
      throw new DomainError('valor abaixo do mínimo permitido', 'AMOUNT_BELOW_MIN');
    }
    const { charged, cost } = await resolveCardFee(tx, args.installmentCount);
    // feeMode por parcela: até o limite sem juros o vendedor absorve; acima, repassa ao comprador.
    const effectiveFeeMode = args.installmentCount <= l.maxInstallmentsNoInterest ? 'absorb' : 'pass';
    const result = effectiveFeeMode === 'pass' ? cashInNet(base, charged) : cashInFace(base, charged);
    const custoGatewayCents = fee(result.payerPaysCents, cost);

    const [row] = await tx
      .insert(cardCobrancas)
      .values({
        userId: l.userId,
        valorCents: result.payerPaysCents,
        taxaCents: result.feeCents,
        liquidoCents: result.netCreditCents,
        custoGatewayCents,
        descricao: l.title,
        installmentCount: args.installmentCount,
        status: 'pending',
        payerName: payer.payerName as string,
        payerCpfCnpj: payer.payerCpf as string,
        payerEmail: payer.payerEmail,
      })
      .returning();

    await tx.insert(linkPayments).values({
      paymentLinkId: l.id,
      cardCobrancaId: row.id,
      couponId,
      planId,
      payerName: payer.payerName,
      payerEmail: payer.payerEmail,
      payerCpf: payer.payerCpf,
      grossAmountCents: result.payerPaysCents,
      discountCents,
    });

    return { row, title: l.title, userId: l.userId, payer };
  });

  const { row, payer } = computed;

  // Rollback compensatório de recusa/erro: a row de card_cobrancas FICA (auditoria/velocity),
  // mas a link_payment sai — tentativa recusada não é venda nem conta como uso do link.
  const markRefused = async (reason: string) => {
    await db.transaction(async (tx) => {
      await tx
        .update(cardCobrancas)
        .set({ status: 'refused', refusedReason: reason.slice(0, 300) })
        .where(eq(cardCobrancas.id, row.id));
      await tx.delete(linkPayments).where(eq(linkPayments.cardCobrancaId, row.id));
    });
  };

  let charge: AsaasCardChargeResult;
  try {
    const { resolveAsaasCustomerId } = await import('@/services/asaas-customer');
    const asaasCustomerId = await resolveAsaasCustomerId(db, customersClient, computed.userId, {
      name: payer.payerName as string,
      cpfCnpj: payer.payerCpf as string,
      email: payer.payerEmail ?? undefined,
      phone: args.phone,
    });
    charge = await cardClient.charge({
      asaasCustomerId,
      valueReais: row.valorCents / 100,
      externalReference: `card:${row.id}`,
      description: computed.title,
      installmentCount: args.installmentCount,
      remoteIp: args.remoteIp,
      creditCard: args.card,
      holderInfo: {
        name: payer.payerName as string,
        email: payer.payerEmail as string,
        cpfCnpj: payer.payerCpf as string,
        postalCode: args.postalCode,
        addressNumber: args.addressNumber,
        phone: args.phone,
      },
    });
  } catch (err) {
    await markRefused('SYSTEM_ERROR');
    throw err;
  }

  if (!charge.ok) {
    await markRefused(charge.refusedReason);
    return { ok: false, refusedReason: charge.refusedReason };
  }

  const confirmed = charge.status === 'CONFIRMED';
  await db.transaction(async (tx) => {
    await tx
      .update(cardCobrancas)
      .set({ asaasPaymentId: charge.paymentId, cardBrand: charge.brand, cardLast4: charge.last4 })
      .where(eq(cardCobrancas.id, row.id));
    // CONFIRMED síncrono (comum em cartão): já marca pago; senão o webhook resolve.
    if (confirmed) await confirmCardCobranca(tx, row.id);
  });

  return {
    ok: true,
    cardCobrancaId: row.id,
    status: confirmed ? 'confirmed' : 'pending',
    valorExibicaoCents: row.valorCents,
    installmentCount: row.installmentCount,
  };
}

/** Transição → confirmed + bookkeeping do checkout: link_payment paga, usedCount do link
 *  e resgate do cupom (só na transição pending→paid — idempotente por construção). */
async function confirmCardCobranca(tx: Tx, cardCobrancaId: string): Promise<void> {
  await tx
    .update(cardCobrancas)
    .set({ status: 'confirmed', confirmedAt: new Date() })
    .where(eq(cardCobrancas.id, cardCobrancaId));

  const [lp] = await tx.select().from(linkPayments).where(eq(linkPayments.cardCobrancaId, cardCobrancaId));
  if (lp && lp.status === 'pending') {
    await tx.update(linkPayments).set({ status: 'paid' }).where(eq(linkPayments.id, lp.id));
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
}

export interface CardWebhookEvent {
  providerEventId: string;
  cardCobrancaId: string; // UUID puro (roteador já removeu o prefixo 'card:')
  event: 'CONFIRMED' | 'RECEIVED' | 'REFUNDED' | 'CHARGEBACK';
}

/** Processa eventos Asaas de cartão. Idempotente em DUAS camadas (padrão
 *  processBoletoWebhook): dedupe por providerEventId E efeitos com idempotencyKey
 *  determinística (`cardcob:` crédito, `cardrev:` estorno).
 *  Crédito de saldo SÓ no RECEIVED (dinheiro liquidou na Asaas — D+32/antecipação). */
export async function processCardWebhook(
  db: DB,
  ev: CardWebhookEvent,
): Promise<{ processed: boolean; creditedUserId?: string }> {
  return db.transaction(async (tx) => {
    const dedupe = await tx
      .insert(webhookEventos)
      .values({ providerEventId: ev.providerEventId })
      .onConflictDoNothing({ target: webhookEventos.providerEventId })
      .returning();
    if (dedupe.length === 0) return { processed: false };

    if (!UUID_RE.test(ev.cardCobrancaId)) throw new NotFoundError('cobrança de cartão não encontrada');
    let [cob] = await tx.select().from(cardCobrancas).where(eq(cardCobrancas.id, ev.cardCobrancaId));
    if (!cob) throw new NotFoundError('cobrança de cartão não encontrada');

    if (ev.event === 'CONFIRMED') {
      if (cob.status === 'pending') await confirmCardCobranca(tx, cob.id);
      return { processed: true };
    }

    if (ev.event === 'RECEIVED') {
      // RECEIVED tardio pós-estorno/chargeback (ou cobrança recusada) NÃO segura hold.
      if (cob.status !== 'pending' && cob.status !== 'confirmed' && cob.status !== 'received') {
        return { processed: true };
      }
      if (cob.status === 'pending') await confirmCardCobranca(tx, cob.id); // pulou o CONFIRMED
      // NÃO credita saldo aqui — o valor entra em "Saldo Pendente" e é liberado pelo cron
      // card-balance-release após hold_days (evita pagar o vendedor antes do prazo). Idempotente:
      // só marca available_at se ainda não estava 'received'.
      if (cob.status !== 'received') {
        const { getCardSettings } = await import('@/services/card-fee');
        const { holdDays } = await getCardSettings(tx);
        const availableAt = new Date(Date.now() + holdDays * 24 * 60 * 60 * 1000);
        await tx
          .update(cardCobrancas)
          .set({ status: 'received', receivedAt: new Date(), availableAt })
          .where(eq(cardCobrancas.id, cob.id));
      }
      return { processed: true, creditedUserId: cob.userId };
    }

    // REFUNDED / CHARGEBACK
    const newStatus = ev.event === 'CHARGEBACK' ? 'chargeback' : 'refunded';

    // Trava a linha ANTES de checar se o crédito existe: serializa contra o claim do cron
    // (liberarSaldoCartaoVencido, card-balance-release.ts), que é um segundo writer na MESMA
    // linha `card_cobrancas`. Sem isso: este handler pode ler "sem crédito ainda" numa
    // transação separada do cron, o cron então claimar+creditar+commitar concorrentemente, e
    // este handler terminar marcando status='chargeback' sem nunca reverter o crédito que
    // passou a existir — perda financeira silenciosa. Com o FOR UPDATE aqui:
    //  - se o chargeback trava primeiro, o UPDATE de claim do cron (WHERE status='received')
    //    bloqueia até este commit; como o status já não é mais 'received', o claim do cron
    //    afeta 0 linhas e ele corretamente não credita.
    //  - se o cron trava primeiro (claim+credita+commit), esta SELECT FOR UPDATE só prossegue
    //    depois, relê a linha (fresh read sob READ COMMITTED) e encontra o crédito `cardcob:`
    //    já inserido, revertendo-o corretamente abaixo.
    const [lockedCob] = await tx
      .select()
      .from(cardCobrancas)
      .where(eq(cardCobrancas.id, cob.id))
      .for('update');
    if (!lockedCob) throw new NotFoundError('cobrança de cartão não encontrada');
    cob = lockedCob;

    // Estorno só se o crédito do RECEIVED existe; a reversa é idempotente via `cardrev:` —
    // um segundo evento (ex.: REFUNDED depois de CHARGEBACK) não debita de novo.
    const [credit] = await tx
      .select({ id: transacoes.id })
      .from(transacoes)
      .where(eq(transacoes.idempotencyKey, `cardcob:${cob.id}`));
    if (credit) {
      const reversal = await tx
        .insert(transacoes)
        .values({
          userId: cob.userId,
          direcao: 'cash_out',
          estado: 'completed',
          valorBaseCents: cob.liquidoCents,
          taxaCents: 0,
          custoGatewayCents: 0,
          liquidoCents: -cob.liquidoCents,
          provider: 'asaas',
          contraparte: cob.payerName,
          providerRef: ev.providerEventId,
          idempotencyKey: `cardrev:${cob.id}`,
        })
        .onConflictDoNothing({ target: transacoes.idempotencyKey })
        .returning();
      if (reversal.length > 0) {
        const [conta] = await tx.select().from(contas).where(eq(contas.userId, cob.userId));
        await tx.insert(ledgerEntries).values({
          contaId: conta.id,
          transacaoId: reversal[0].id,
          categoria: 'estorno',
          valorCents: -cob.liquidoCents,
        });
        // Chargeback é dívida do vendedor: debita mesmo pós-saque — o saldo PODE ficar
        // NEGATIVO (constraints de não-negatividade removidas na migration 0074).
        await tx
          .update(contas)
          .set({
            saldoDisponivelCents: sql`${contas.saldoDisponivelCents} - ${cob.liquidoCents}`,
            saldoAsaasCents: sql`${contas.saldoAsaasCents} - ${cob.liquidoCents}`,
            updatedAt: new Date(),
          })
          .where(eq(contas.userId, cob.userId));
      }
    }

    if (cob.status !== 'refunded' && cob.status !== 'chargeback') {
      await tx.update(cardCobrancas).set({ status: newStatus }).where(eq(cardCobrancas.id, cob.id));
      // Notificação in-app pro vendedor — best-effort, falha não derruba o webhook.
      try {
        const { criarNotificacao } = await import('@/services/notificacoes');
        const { formatBRL } = await import('@/domain/money');
        await criarNotificacao(tx, cob.userId, {
          tipo: 'card_chargeback',
          titulo: ev.event === 'CHARGEBACK' ? 'Chargeback recebido' : 'Venda no cartão estornada',
          mensagem:
            ev.event === 'CHARGEBACK'
              ? `A venda no cartão de ${formatBRL(cob.valorCents)} (${cob.payerName}) sofreu chargeback e o valor líquido foi debitado do seu saldo.`
              : `A venda no cartão de ${formatBRL(cob.valorCents)} (${cob.payerName}) foi estornada e o valor líquido foi debitado do seu saldo.`,
        });
      } catch (e) {
        console.error('[card-checkout] notificação de chargeback falhou', e);
      }
    }
    return { processed: true };
  });
}

/** Entrega digital do checkout cartão — chamada pelo webhook no CONFIRMED (comprador pagou;
 *  não espera a liquidação D+32). Reusa o mecanismo de entrega do link (payment-link.ts);
 *  no-op se o link não tem entrega ou o pagador não deixou email. */
export async function sendCardDeliveryIfEnabled(db: DB, cardCobrancaId: string): Promise<void> {
  return sendDeliveryForLinkPayment(db, eq(linkPayments.cardCobrancaId, cardCobrancaId));
}
