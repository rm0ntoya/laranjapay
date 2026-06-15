import { describe, it, expect, beforeAll } from 'vitest';
import { sealSession, unsealSession } from '@/lib/session';

beforeAll(() => {
  process.env.SESSION_SECRET = 'x'.repeat(40);
});

describe('session seal', () => {
  it('round-trip preserva userId', async () => {
    const sealed = await sealSession({ userId: 'u-123' });
    expect(await unsealSession(sealed)).toEqual({ userId: 'u-123' });
  });

  it('cookie adulterado retorna vazio', async () => {
    expect(await unsealSession('lixo')).toEqual({});
  });
});
