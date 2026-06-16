import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { uploadAsset, getAsset } from './link-asset';

describe('link-asset service', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('armazena e recupera um asset png', async () => {
    const { user } = await createUser({});
    const bytes = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
    const { id } = await uploadAsset(testDb, { userId: user.id, mime: 'image/png', bytes });
    const got = await getAsset(testDb, id);
    expect(got?.mime).toBe('image/png');
    expect(Buffer.from(got!.data).equals(bytes)).toBe(true);
  });

  it('rejeita mime fora da whitelist', async () => {
    const { user } = await createUser({});
    await expect(uploadAsset(testDb, { userId: user.id, mime: 'image/svg+xml', bytes: Buffer.from([1]) }))
      .rejects.toThrow();
  });

  it('rejeita acima de 1MB', async () => {
    const { user } = await createUser({});
    const big = Buffer.alloc(1_048_577, 1);
    await expect(uploadAsset(testDb, { userId: user.id, mime: 'image/png', bytes: big }))
      .rejects.toThrow();
  });

  it('getAsset retorna null para id inexistente', async () => {
    expect(await getAsset(testDb, '00000000-0000-0000-0000-000000000000')).toBeNull();
  });
});
