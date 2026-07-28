import { and, asc, eq } from 'drizzle-orm';
import type { DB, Tx } from '@/db/client';
import { linkPlans, paymentLinks, type LinkPlan } from '@/db/schema';
import { DomainError, NotFoundError } from '@/lib/errors';

export interface CriarPlanoArgs {
  linkId: string;
  userId: string;
  name: string | null;
  priceMode: 'fixed' | 'open';
  amountCents?: number | null;
  minAmountCents?: number | null;
  maxAmountCents?: number | null;
  isDefault: boolean;
  sortOrder: number;
  deliveryType: 'none' | 'email_content' | 'lovable_account';
  deliveryContent?: string | null;
  deliveryEmailSubject?: string | null;
  deliveryEmailBody?: string | null;
  /** Só para deliveryType='lovable_account'. Null = acesso vitalício. */
  lovableAccessDays?: number | null;
}

async function assertOwnership(db: DB | Tx, linkId: string, userId: string): Promise<void> {
  const [l] = await db.select({ id: paymentLinks.id }).from(paymentLinks)
    .where(and(eq(paymentLinks.id, linkId), eq(paymentLinks.userId, userId)));
  if (!l) throw new NotFoundError('link não encontrado');
}

function validatePlanPricing(p: Pick<CriarPlanoArgs, 'priceMode' | 'amountCents' | 'minAmountCents' | 'maxAmountCents'>): void {
  if (p.priceMode === 'fixed') {
    if (!p.amountCents || p.amountCents <= 0) throw new DomainError('preço do plano inválido', 'INVALID_PLAN_PRICE');
  } else {
    const min = p.minAmountCents ?? 0;
    const max = p.maxAmountCents ?? 0;
    if (min <= 0 || max <= 0 || min > max) throw new DomainError('faixa de valores do plano inválida', 'INVALID_PLAN_RANGE');
  }
}

export async function criarPlano(db: DB, args: CriarPlanoArgs): Promise<LinkPlan> {
  await assertOwnership(db, args.linkId, args.userId);
  validatePlanPricing(args);
  const [row] = await db.insert(linkPlans).values({
    linkId: args.linkId,
    name: args.name,
    priceMode: args.priceMode,
    amountCents: args.priceMode === 'fixed' ? args.amountCents : null,
    minAmountCents: args.priceMode === 'open' ? args.minAmountCents : null,
    maxAmountCents: args.priceMode === 'open' ? args.maxAmountCents : null,
    isDefault: args.isDefault,
    sortOrder: args.sortOrder,
    deliveryType: args.deliveryType,
    deliveryContent: args.deliveryType === 'email_content' ? (args.deliveryContent ?? null) : null,
    deliveryEmailSubject: args.deliveryType === 'email_content' ? (args.deliveryEmailSubject ?? null) : null,
    deliveryEmailBody: args.deliveryType === 'email_content' ? (args.deliveryEmailBody ?? null) : null,
    lovableAccessDays: args.deliveryType === 'lovable_account' ? (args.lovableAccessDays ?? null) : null,
  }).returning();
  return row;
}

export async function listarPlanos(db: DB, linkId: string): Promise<LinkPlan[]> {
  return db.select().from(linkPlans).where(eq(linkPlans.linkId, linkId)).orderBy(asc(linkPlans.sortOrder));
}

/** Regra central da spec: template "creator" (Vitrine) exige 2+ planos — é o único
 *  template cuja identidade visual É a grade de planos. Os outros 3 aceitam 1 (preço
 *  único) ou N. */
export function validarPlanos(
  template: 'simples' | 'formal' | 'completo' | 'creator',
  planos: Array<{ priceMode?: 'fixed' | 'open' }>,
): void {
  if (template === 'creator' && planos.length < 2) {
    throw new DomainError('o modelo Vitrine exige pelo menos 2 planos — escolha outro modelo para preço único', 'VITRINE_REQUER_MULTIPLOS_PLANOS');
  }
  if (planos.length < 1) throw new DomainError('link precisa de pelo menos 1 plano', 'SEM_PLANOS');
  if (planos.length > 5) throw new DomainError('máximo de 5 planos por link', 'MUITOS_PLANOS');
  // O template Vitrine não tem UI de valor no checkout (só seleciona plano fixo) — um
  // plano "open" aqui deixaria o comprador sem como digitar o valor, batendo em
  // AMOUNT_BELOW_MIN sem chance de corrigir. Ver docs/superpowers/plans/2026-07-15-links-pagamento-v2.md.
  if (template === 'creator' && planos.some((p) => p.priceMode === 'open')) {
    throw new DomainError('o modelo Vitrine só aceita planos de preço fixo', 'VITRINE_SO_ACEITA_PRECO_FIXO');
  }
}

export async function substituirPlanos(
  db: DB,
  args: { linkId: string; userId: string; planos: Omit<CriarPlanoArgs, 'linkId' | 'userId'>[] },
): Promise<LinkPlan[]> {
  await assertOwnership(db, args.linkId, args.userId);
  args.planos.forEach(validatePlanPricing);
  return db.transaction(async (tx) => {
    await tx.delete(linkPlans).where(eq(linkPlans.linkId, args.linkId));
    const rows: LinkPlan[] = [];
    for (const p of args.planos) {
      const [row] = await tx.insert(linkPlans).values({
        linkId: args.linkId,
        name: p.name,
        priceMode: p.priceMode,
        amountCents: p.priceMode === 'fixed' ? p.amountCents : null,
        minAmountCents: p.priceMode === 'open' ? p.minAmountCents : null,
        maxAmountCents: p.priceMode === 'open' ? p.maxAmountCents : null,
        isDefault: p.isDefault,
        sortOrder: p.sortOrder,
        deliveryType: p.deliveryType,
        deliveryContent: p.deliveryType === 'email_content' ? (p.deliveryContent ?? null) : null,
        deliveryEmailSubject: p.deliveryType === 'email_content' ? (p.deliveryEmailSubject ?? null) : null,
        deliveryEmailBody: p.deliveryType === 'email_content' ? (p.deliveryEmailBody ?? null) : null,
        lovableAccessDays: p.deliveryType === 'lovable_account' ? (p.lovableAccessDays ?? null) : null,
      }).returning();
      rows.push(row);
    }
    return rows;
  });
}
