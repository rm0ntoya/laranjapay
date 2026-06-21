import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { paymentLinks, products, offers, type PaymentLink, type Product, type Offer } from '@/db/schema';
import { DomainError, NotFoundError } from '@/lib/errors';

export interface ResolvedCheckout {
  link: PaymentLink;
  product: Product | null;
  offer: Offer | null;
}

/** Resolve um slug público para o link e (se priceMode === 'offer') o produto+oferta associados.
 *  Oferta inativa bloqueia o checkout (mesmo padrão de link pausado/expirado). */
export async function resolveCheckoutBySlug(db: DB, slug: string): Promise<ResolvedCheckout> {
  const [link] = await db.select().from(paymentLinks).where(eq(paymentLinks.slug, slug));
  if (!link) throw new NotFoundError('link não encontrado');
  if (link.priceMode !== 'offer' || !link.offerId) return { link, product: null, offer: null };

  const [row] = await db.select({ offer: offers, product: products })
    .from(offers).innerJoin(products, eq(offers.productId, products.id))
    .where(eq(offers.id, link.offerId));
  if (!row) throw new NotFoundError('oferta não encontrada');
  if (!row.offer.isActive) throw new DomainError('oferta indisponível', 'OFFER_INACTIVE');

  return { link, product: row.product, offer: row.offer };
}
