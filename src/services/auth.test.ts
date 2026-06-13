import { describe, it, expect } from 'vitest';
import { hashPassword, verifyPassword } from '@/src/services/auth';

describe('password hashing', () => {
  it('hashes and verifies a correct password', async () => {
    const hash = await hashPassword('s3nh4-Forte!');
    expect(hash).not.toContain('s3nh4'); // não armazena texto puro
    expect(await verifyPassword(hash, 's3nh4-Forte!')).toBe(true);
  });
  it('rejects a wrong password', async () => {
    const hash = await hashPassword('s3nh4-Forte!');
    expect(await verifyPassword(hash, 'errada')).toBe(false);
  });
});
