import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { userPushTokens } from '@/db/schema';
import { registerPushToken, removePushToken, sendPushToUser } from './push';

function mockFetchOnce(status: number, body: unknown) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  });
}

describe('push', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });
  afterEach(() => { vi.unstubAllGlobals(); });

  describe('registerPushToken', () => {
    it('cria uma nova linha na primeira chamada', async () => {
      const { user } = await createUser({});
      await registerPushToken(testDb, user.id, 'ExponentPushToken[abc]', 'iPhone 15');

      const rows = await testDb.select().from(userPushTokens).where(eq(userPushTokens.userId, user.id));
      expect(rows).toHaveLength(1);
      expect(rows[0].expoToken).toBe('ExponentPushToken[abc]');
      expect(rows[0].deviceInfo).toBe('iPhone 15');
    });

    it('faz upsert por expo_token — mesma linha, não duplica', async () => {
      const { user } = await createUser({});
      await registerPushToken(testDb, user.id, 'ExponentPushToken[abc]', 'iPhone 15');
      await registerPushToken(testDb, user.id, 'ExponentPushToken[abc]', 'iPhone 15 Pro');

      const rows = await testDb.select().from(userPushTokens).where(eq(userPushTokens.expoToken, 'ExponentPushToken[abc]'));
      expect(rows).toHaveLength(1);
      expect(rows[0].deviceInfo).toBe('iPhone 15 Pro');
    });

    it('reatribui o token pra outro usuário quando o mesmo aparelho loga em outra conta', async () => {
      const { user: userA } = await createUser({});
      const { user: userB } = await createUser({});
      await registerPushToken(testDb, userA.id, 'ExponentPushToken[shared]');
      await registerPushToken(testDb, userB.id, 'ExponentPushToken[shared]');

      const rows = await testDb.select().from(userPushTokens).where(eq(userPushTokens.expoToken, 'ExponentPushToken[shared]'));
      expect(rows).toHaveLength(1);
      expect(rows[0].userId).toBe(userB.id);
    });
  });

  describe('removePushToken', () => {
    it('remove o token do usuário', async () => {
      const { user } = await createUser({});
      await registerPushToken(testDb, user.id, 'ExponentPushToken[abc]');
      await removePushToken(testDb, user.id, 'ExponentPushToken[abc]');

      const rows = await testDb.select().from(userPushTokens).where(eq(userPushTokens.userId, user.id));
      expect(rows).toHaveLength(0);
    });

    it('não remove token de outro usuário (no-op silencioso)', async () => {
      const { user: userA } = await createUser({});
      const { user: userB } = await createUser({});
      await registerPushToken(testDb, userA.id, 'ExponentPushToken[abc]');

      await removePushToken(testDb, userB.id, 'ExponentPushToken[abc]');

      const rows = await testDb.select().from(userPushTokens).where(eq(userPushTokens.expoToken, 'ExponentPushToken[abc]'));
      expect(rows).toHaveLength(1);
    });
  });

  describe('sendPushToUser', () => {
    it('não chama fetch quando o usuário não tem tokens registrados', async () => {
      const { user } = await createUser({});
      const mockFetch = mockFetchOnce(200, { data: [] });
      vi.stubGlobal('fetch', mockFetch);

      await sendPushToUser(testDb, user.id, 'Título', 'Corpo');

      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('POSTa pra exp.host com to/title/body/data/sound pra cada token do usuário', async () => {
      const { user } = await createUser({});
      await registerPushToken(testDb, user.id, 'ExponentPushToken[t1]');
      await registerPushToken(testDb, user.id, 'ExponentPushToken[t2]');

      const mockFetch = mockFetchOnce(200, { data: [{ status: 'ok' }, { status: 'ok' }] });
      vi.stubGlobal('fetch', mockFetch);

      await sendPushToUser(testDb, user.id, 'PIX recebido', 'Você recebeu R$ 10,00 de João', { type: 'pix_recebido' });

      expect(mockFetch).toHaveBeenCalledTimes(1);
      const [url, opts] = mockFetch.mock.calls[0];
      expect(url).toBe('https://exp.host/--/api/v2/push/send');
      expect(opts.method).toBe('POST');
      const payload = JSON.parse(opts.body);
      expect(payload).toHaveLength(2);
      expect(payload.map((m: { to: string }) => m.to).sort()).toEqual(['ExponentPushToken[t1]', 'ExponentPushToken[t2]']);
      for (const m of payload) {
        expect(m.title).toBe('PIX recebido');
        expect(m.body).toBe('Você recebeu R$ 10,00 de João');
        expect(m.data).toEqual({ type: 'pix_recebido' });
        expect(m.sound).toBe('default');
      }
    });

    it('deleta o token quando a Expo responde DeviceNotRegistered', async () => {
      const { user } = await createUser({});
      await registerPushToken(testDb, user.id, 'ExponentPushToken[dead]');
      await registerPushToken(testDb, user.id, 'ExponentPushToken[alive]');

      // A ordem dos tickets na resposta segue a ordem em que os tokens foram enviados no body —
      // o teste não assume qual token é "dead", só confere que sobrou exatamente um vivo.
      vi.stubGlobal('fetch', vi.fn().mockImplementation(async (_url: string, opts: { body: string }) => {
        const sent = JSON.parse(opts.body) as { to: string }[];
        const data = sent.map((m) => (
          m.to === 'ExponentPushToken[dead]'
            ? { status: 'error', message: 'not registered', details: { error: 'DeviceNotRegistered' } }
            : { status: 'ok' }
        ));
        return { ok: true, status: 200, json: async () => ({ data }) };
      }));

      await sendPushToUser(testDb, user.id, 'Título', 'Corpo');

      const rows = await testDb.select().from(userPushTokens).where(eq(userPushTokens.userId, user.id));
      expect(rows).toHaveLength(1);
      expect(rows[0].expoToken).toBe('ExponentPushToken[alive]');
    });

    it('não lança quando a Expo responde não-2xx (best-effort)', async () => {
      const { user } = await createUser({});
      await registerPushToken(testDb, user.id, 'ExponentPushToken[t1]');
      vi.stubGlobal('fetch', mockFetchOnce(500, { error: 'boom' }));

      await expect(sendPushToUser(testDb, user.id, 'Título', 'Corpo')).resolves.toBeUndefined();
    });

    it('propaga erro de rede pro chamador decidir (fetch rejeita)', async () => {
      const { user } = await createUser({});
      await registerPushToken(testDb, user.id, 'ExponentPushToken[t1]');
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));

      await expect(sendPushToUser(testDb, user.id, 'Título', 'Corpo')).rejects.toThrow('network down');
    });
  });
});
