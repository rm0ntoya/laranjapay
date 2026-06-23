import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { cobrancas } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { criarCobranca } from '@/services/cobranca';
import { createMockGgpix } from '@/lib/payments/ggpix/mock';
import { reaisToCents, centsToReais } from '@/adapters/money';

const POSTBACK = 'http://x/api/webhook/bspay';

describe('cobranca.functions (service-level behavior backing criarCobrancaFn)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('creates a pending cobrança with a qrCode/copy-paste string persisted', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();

    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 18490, postbackUrl: POSTBACK });

    expect(cob.status).toBe('pending');
    expect(typeof cob.qrCode).toBe('string');
    expect(cob.qrCode!.length).toBeGreaterThan(0);

    const [row] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, cob.id));
    expect(row.status).toBe('pending');
    expect(row.qrCode).toBe(cob.qrCode);
    expect(row.valorBaseCents).toBe(18490);
  });

  it('maps valorReais to valorCents the same way the server fn does', () => {
    const valorReais = 184.9;
    expect(reaisToCents(valorReais)).toBe(18490);
    expect(centsToReais(18490)).toBe(184.9);
  });
});
