import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { paymentLinks, type PaymentLink } from '@/db/schema';
import { NotFoundError } from '@/lib/errors';

export interface ResolvedCheckout {
  link: PaymentLink;
}

/** Resolve um slug público para o link. O antigo modo `priceMode === 'offer'` (produto+oferta
 *  vinculados diretamente ao link) foi removido junto com as colunas de preço de
 *  `payment_links` (Task 2) — preço agora vive inteiramente em `link_plans` (Task 6). */
export async function resolveCheckoutBySlug(db: DB, slug: string): Promise<ResolvedCheckout> {
  const [link] = await db.select().from(paymentLinks).where(eq(paymentLinks.slug, slug));
  if (!link) throw new NotFoundError('link não encontrado');
  return { link };
}
