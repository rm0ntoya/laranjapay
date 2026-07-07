import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { webPushSubscriptions } from '@/db/schema';
import { saveSubscription, removeSubscription, sendWebPushToUser } from './web-push';

vi.mock('web-push', () => ({
  default: {
    setVapidDetails: vi.fn(),
    sendNotification: vi.fn().mockResolvedValue(undefined),
  },
}));

describe('web-push service', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('saveSubscription insere uma assinatura nova', async () => {
    const { user } = await createUser({});
    await saveSubscription(testDb, user.id, {
      endpoint: 'https://web.push.apple.com/abc123',
      keys: { p256dh: 'p256dh-key', auth: 'auth-key' },
    });
    const rows = await testDb.select().from(webPushSubscriptions).where(eq(webPushSubscriptions.userId, user.id));
    expect(rows).toHaveLength(1);
    expect(rows[0].endpoint).toBe('https://web.push.apple.com/abc123');
  });

  it('saveSubscription faz upsert por endpoint (reinstalar não duplica)', async () => {
    const { user } = await createUser({});
    const sub = { endpoint: 'https://web.push.apple.com/dup', keys: { p256dh: 'k1', auth: 'a1' } };
    await saveSubscription(testDb, user.id, sub);
    await saveSubscription(testDb, user.id, { ...sub, keys: { p256dh: 'k2', auth: 'a2' } });
    const rows = await testDb.select().from(webPushSubscriptions).where(eq(webPushSubscriptions.endpoint, sub.endpoint));
    expect(rows).toHaveLength(1);
    expect(rows[0].p256dh).toBe('k2');
  });

  it('removeSubscription remove só a assinatura do próprio usuário', async () => {
    const { user: userA } = await createUser({});
    const { user: userB } = await createUser({});
    await saveSubscription(testDb, userA.id, { endpoint: 'https://x/a', keys: { p256dh: 'p', auth: 'a' } });
    await saveSubscription(testDb, userB.id, { endpoint: 'https://x/b', keys: { p256dh: 'p', auth: 'a' } });

    await removeSubscription(testDb, userA.id, 'https://x/a');

    const remaining = await testDb.select().from(webPushSubscriptions);
    expect(remaining).toHaveLength(1);
    expect(remaining[0].userId).toBe(userB.id);
  });

  it('sendWebPushToUser não faz nada se o usuário não tem assinatura', async () => {
    const { user } = await createUser({});
    const webpush = await import('web-push');
    await sendWebPushToUser(testDb, user.id, 'Título', 'Corpo');
    expect(webpush.default.sendNotification).not.toHaveBeenCalled();
  });

  it('sendWebPushToUser envia pra todas as assinaturas do usuário', async () => {
    const { user } = await createUser({});
    await saveSubscription(testDb, user.id, { endpoint: 'https://x/1', keys: { p256dh: 'p1', auth: 'a1' } });
    await saveSubscription(testDb, user.id, { endpoint: 'https://x/2', keys: { p256dh: 'p2', auth: 'a2' } });

    const webpush = await import('web-push');
    vi.mocked(webpush.default.sendNotification).mockClear();
    await sendWebPushToUser(testDb, user.id, 'PIX recebido', 'Você recebeu R$ 50,00');

    expect(webpush.default.sendNotification).toHaveBeenCalledTimes(2);
  });

  it('sendWebPushToUser remove a assinatura quando o provedor retorna 410 (expirada)', async () => {
    const { user } = await createUser({});
    await saveSubscription(testDb, user.id, { endpoint: 'https://x/dead', keys: { p256dh: 'p', auth: 'a' } });

    const webpush = await import('web-push');
    vi.mocked(webpush.default.sendNotification).mockRejectedValueOnce({ statusCode: 410 });

    await sendWebPushToUser(testDb, user.id, 'Título', 'Corpo');

    const rows = await testDb.select().from(webPushSubscriptions).where(eq(webPushSubscriptions.userId, user.id));
    expect(rows).toHaveLength(0);
  });

  it('sendWebPushToUser nunca lança mesmo se o envio falhar por outro motivo', async () => {
    const { user } = await createUser({});
    await saveSubscription(testDb, user.id, { endpoint: 'https://x/err', keys: { p256dh: 'p', auth: 'a' } });

    const webpush = await import('web-push');
    vi.mocked(webpush.default.sendNotification).mockRejectedValueOnce(new Error('rede fora'));

    await expect(sendWebPushToUser(testDb, user.id, 'Título', 'Corpo')).resolves.toBeUndefined();
  });
});
