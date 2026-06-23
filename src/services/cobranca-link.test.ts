import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { createMockGgpix } from '@/lib/payments/ggpix/mock';
import { criarLink, criarCheckoutCobranca } from './payment-link';
import { criarCupom } from './coupon';
import { processCobrancaWebhook } from './cobranca';
import { paymentLinks, coupons, linkPayments } from '@/db/schema';

const bspay = createMockGgpix();
const POSTBACK = 'https://app.example/api/webhook/bspay';

describe('webhook: bookkeeping de link', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('pagamento marca link_payment pago, incrementa usedCount e redeemedCount', async () => {
    const { user } = await createUser({ saldo: 0 });
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'fixed', amountCents: 10000 });
    await criarCupom(testDb, { userId: user.id, code: 'C1', discountType: 'fixed', discountValue: 500 });
    const r = await criarCheckoutCobranca(testDb, bspay, { slug: l.slug, payerName: 'J', couponCode: 'C1', postbackUrl: POSTBACK });

    await processCobrancaWebhook(testDb, { providerEventId: 'evt-1', externalId: r.cobrancaId, status: 'confirmed', contraparte: 'J' });

    const [lp] = await testDb.select().from(linkPayments).where(eq(linkPayments.cobrancaId, r.cobrancaId));
    expect(lp.status).toBe('paid');
    const [link] = await testDb.select().from(paymentLinks).where(eq(paymentLinks.id, l.id));
    expect(link.usedCount).toBe(1);
    const [c] = await testDb.select().from(coupons).where(eq(coupons.userId, user.id));
    expect(c.redeemedCount).toBe(1);
  });

  it('reentrega não duplica contadores (idempotente)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'fixed', amountCents: 10000 });
    const r = await criarCheckoutCobranca(testDb, bspay, { slug: l.slug, payerName: 'J', postbackUrl: POSTBACK });
    await processCobrancaWebhook(testDb, { providerEventId: 'evt-2', externalId: r.cobrancaId, status: 'confirmed' });
    await processCobrancaWebhook(testDb, { providerEventId: 'evt-2', externalId: r.cobrancaId, status: 'confirmed' });
    const [link] = await testDb.select().from(paymentLinks).where(eq(paymentLinks.id, l.id));
    expect(link.usedCount).toBe(1);
  });
});
