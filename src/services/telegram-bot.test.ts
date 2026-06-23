import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createMockTelegram } from '@/lib/telegram/mock';
import { criarBot, listarBots, obterBot, getBotDecryptedToken } from './telegram-bot';
import { users } from '@/db/schema';

let userId: string;
beforeAll(async () => {
  await ensureMigrated();
  process.env.TOKEN_ENC_KEY = Buffer.alloc(32, 9).toString('base64');
});
beforeEach(async () => {
  await truncateAll();
  const [u] = await testDb.insert(users).values({
    email: `bot-${Date.now()}@t.com`, cpf: '00000000000', username: `u${Date.now()}`,
    passwordHash: 'x',
  }).returning();
  userId = u.id;
});

describe('telegram-bot service', () => {
  it('cria bot validando token e nunca expõe o token', async () => {
    const tg = createMockTelegram();
    const view = await criarBot(testDb, tg, { userId, name: 'Meu Bot', token: '123:ABCDWXYZ' });
    expect(view.username).toBe('mock_bot');
    expect(view.tokenMask).toBe('****WXYZ');
    expect(JSON.stringify(view)).not.toContain('ABCDWXYZ');
  });
  it('lista e obtém respeitando o tenant', async () => {
    const tg = createMockTelegram();
    await criarBot(testDb, tg, { userId, name: 'B2', token: '9:TOKEN1234' });
    const list = await listarBots(testDb, userId);
    expect(list.length).toBeGreaterThanOrEqual(1);
    const one = await obterBot(testDb, userId, list[0].id);
    expect(one.id).toBe(list[0].id);
  });
  it('getBotDecryptedToken devolve o token original', async () => {
    const tg = createMockTelegram();
    const v = await criarBot(testDb, tg, { userId, name: 'B3', token: '5:ROUNDTRIP99' });
    const { token } = await getBotDecryptedToken(testDb, v.id);
    expect(token).toBe('5:ROUNDTRIP99');
  });
});
