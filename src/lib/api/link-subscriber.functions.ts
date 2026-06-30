import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

export const subscribeLinkFn = createServerFn({ method: 'POST' })
  .inputValidator(z.object({
    linkId: z.string().uuid(),
    email: z.string().email(),
    name: z.string().max(100).optional(),
  }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { eq } = await import('drizzle-orm');
    const { linkSubscribers, paymentLinks } = await import('@/db/schema');
    const db = getDb();

    // Verify link exists and is active
    const [link] = await db.select({ id: paymentLinks.id, status: paymentLinks.status })
      .from(paymentLinks).where(eq(paymentLinks.id, data.linkId));
    if (!link) throw new Error('Link não encontrado');

    await db.insert(linkSubscribers)
      .values({ linkId: data.linkId, email: data.email.toLowerCase(), name: data.name ?? null })
      .onConflictDoNothing({ target: [linkSubscribers.linkId, linkSubscribers.email] });

    return { ok: true };
  });

export const listarInscritosFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ linkId: z.string().uuid().optional() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { eq, desc, and } = await import('drizzle-orm');
    const { linkSubscribers, paymentLinks } = await import('@/db/schema');
    const db = getDb();

    const query = db.select({
      id: linkSubscribers.id,
      email: linkSubscribers.email,
      name: linkSubscribers.name,
      createdAt: linkSubscribers.createdAt,
      linkTitle: paymentLinks.title,
      linkId: linkSubscribers.linkId,
    })
    .from(linkSubscribers)
    .innerJoin(paymentLinks, eq(linkSubscribers.linkId, paymentLinks.id))
    .where(
      data.linkId
        ? and(eq(paymentLinks.userId, context.userId), eq(linkSubscribers.linkId, data.linkId))
        : eq(paymentLinks.userId, context.userId)
    )
    .orderBy(desc(linkSubscribers.createdAt));

    return query;
  });

export const listarLinksComInscritosFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { eq, count } = await import('drizzle-orm');
    const { linkSubscribers, paymentLinks } = await import('@/db/schema');
    const db = getDb();

    return db.select({
      id: paymentLinks.id,
      title: paymentLinks.title,
      slug: paymentLinks.slug,
      subscriberCount: count(linkSubscribers.id),
    })
    .from(paymentLinks)
    .leftJoin(linkSubscribers, eq(linkSubscribers.linkId, paymentLinks.id))
    .where(eq(paymentLinks.userId, context.userId))
    .groupBy(paymentLinks.id, paymentLinks.title, paymentLinks.slug)
    .orderBy(paymentLinks.title);
  });
