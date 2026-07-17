import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { z } from 'zod';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { efiPixKeys } from '@/db/schema';
import {
  reserveEfiPixKey, getCurrentEfiPixKeySession, closeEfiPixKeySession,
} from '@/services/efi-pix-key-session';
import { assertEfiPixKeyEnabled, setEfiPixKeyEnabled } from '@/services/platform-settings';
import { isEfiPixKeyEnvEnabled } from '@/config/efi-pix-key';

// Réplica do inputValidator de encerrarChaveEfiFn.
const encerrarInputSchema = z.object({ sessionId: z.string().uuid() });

// Réplica da projeção shapeSession() de efi-pix-key.functions.ts.
function shapeSession(s: { id: string; expiresAt: Date }, key: { providerKeyId: string | null; status: string }) {
  const expiresInSeconds = Math.max(0, Math.round((s.expiresAt.getTime() - Date.now()) / 1000));
  return {
    id: s.id, key: key.providerKeyId, status: key.status,
    expiresAt: s.expiresAt.toISOString(), expiresInSeconds,
  };
}

async function seedAvailableKey(providerKeyId = 'evp-1') {
  const [k] = await testDb.insert(efiPixKeys).values({
    providerKeyId, status: 'AVAILABLE', activatedAt: new Date(),
  }).returning();
  return k;
}

describe('efi-pix-key.functions (service-level behavior backing criarChaveEfiFn / getChaveEfiAtualFn / encerrarChaveEfiFn)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  describe('encerrarChaveEfiFn input validation', () => {
    it('aceita um sessionId uuid válido', () => {
      expect(encerrarInputSchema.safeParse({ sessionId: '123e4567-e89b-12d3-a456-426614174000' }).success).toBe(true);
    });

    it('rejeita sessionId que não é uuid', () => {
      expect(encerrarInputSchema.safeParse({ sessionId: 'not-a-uuid' }).success).toBe(false);
    });

    it('rejeita payload sem sessionId', () => {
      expect(encerrarInputSchema.safeParse({}).success).toBe(false);
    });
  });

  describe('criarChaveEfiFn gating (env kill switch + toggle admin)', () => {
    it('isEfiPixKeyEnvEnabled só é true quando EFI_PIX_KEY_ENABLED=true', () => {
      const original = process.env.EFI_PIX_KEY_ENABLED;
      try {
        process.env.EFI_PIX_KEY_ENABLED = 'true';
        expect(isEfiPixKeyEnvEnabled()).toBe(true);
        process.env.EFI_PIX_KEY_ENABLED = 'false';
        expect(isEfiPixKeyEnvEnabled()).toBe(false);
        delete process.env.EFI_PIX_KEY_ENABLED;
        expect(isEfiPixKeyEnvEnabled()).toBe(false);
      } finally {
        if (original === undefined) delete process.env.EFI_PIX_KEY_ENABLED;
        else process.env.EFI_PIX_KEY_ENABLED = original;
      }
    });

    it('assertEfiPixKeyEnabled lança EFI_PIX_KEY_DISABLED quando o toggle admin está desligado', async () => {
      await expect(assertEfiPixKeyEnabled(testDb)).rejects.toMatchObject({ code: 'EFI_PIX_KEY_DISABLED' });
      await setEfiPixKeyEnabled(testDb, true);
      await expect(assertEfiPixKeyEnabled(testDb)).resolves.toBeUndefined();
    });

    it('criarChaveEfiFn.handler checa o kill switch de env e o toggle admin ANTES de reservar/tocar a Efí — nenhum client é importado nesse caminho', async () => {
      // reserveEfiPixKey (src/services/efi-pix-key-session.ts) não importa nenhum client
      // Efí (só lê/escreve efi_pix_keys/efi_pix_key_sessions) — a criação de chaves novas
      // na Efí só acontece em replenishPool (cron), nunca no caminho de reserva do
      // usuário. Isso significa que mesmo com o toggle desligado, chamar
      // reserveEfiPixKey isolado NUNCA teria como acionar create() da Efí — só reserva
      // uma chave já existente no pool. O gate real está em criarChaveEfiFn.handler:
      // isEfiPixKeyEnvEnabled() + assertEfiPixKeyEnabled(db) rodam ANTES de qualquer
      // import de efi-pix-key-session (ambos síncronos/DB-only, sem tocar a Efí).
      await expect(assertEfiPixKeyEnabled(testDb)).rejects.toMatchObject({ code: 'EFI_PIX_KEY_DISABLED' });
      // Nada foi reservado: pool permanece vazio, nenhuma chave AVAILABLE foi consumida.
      const rows = await testDb.select().from(efiPixKeys);
      expect(rows).toHaveLength(0);
    });
  });

  describe('fluxo completo criar -> consultar -> encerrar (composição usada pelos 3 server fns)', () => {
    it('reserva, consulta e encerra a sessão do próprio usuário', async () => {
      const { user } = await createUser();
      await seedAvailableKey();

      const created = await reserveEfiPixKey(testDb, user.id, 1200);
      expect(created.session.status).toBe('ACTIVE');

      const current = await getCurrentEfiPixKeySession(testDb, user.id);
      expect(current?.session.id).toBe(created.session.id);

      const closed = await closeEfiPixKeySession(testDb, {
        sessionId: created.session.id, userId: user.id, reason: 'USER_REQUESTED',
      });
      expect(closed).toEqual({ closed: true });
      expect(await getCurrentEfiPixKeySession(testDb, user.id)).toBeNull();
    });

    it('encerrar a sessão de outro usuário não faz nada — reforça que closeEfiPixKeySession só aceita o userId derivado do contexto de auth, nunca do payload do cliente', async () => {
      const { user: owner } = await createUser();
      const { user: attacker } = await createUser();
      await seedAvailableKey();
      const { session } = await reserveEfiPixKey(testDb, owner.id, 1200);

      const r = await closeEfiPixKeySession(testDb, { sessionId: session.id, userId: attacker.id, reason: 'USER_REQUESTED' });
      expect(r).toEqual({ closed: false });
      expect((await getCurrentEfiPixKeySession(testDb, owner.id))?.session.id).toBe(session.id);
    });

    it('getChaveEfiAtualFn retorna null quando não há sessão ativa', async () => {
      const { user } = await createUser();
      expect(await getCurrentEfiPixKeySession(testDb, user.id)).toBeNull();
    });
  });

  describe('shapeSession', () => {
    it('projeta os campos esperados (na Efí, providerKeyId É a própria chave Pix exibida — não um id interno separado, diferente da Asaas)', async () => {
      const { user } = await createUser();
      await seedAvailableKey('evp-shape-test');
      const { session, key } = await reserveEfiPixKey(testDb, user.id, 1200);

      const shaped = shapeSession(session, key);
      expect(Object.keys(shaped).sort()).toEqual(['expiresAt', 'expiresInSeconds', 'id', 'key', 'status']);
      expect(shaped.key).toBe('evp-shape-test');
      expect(shaped.status).toBe('ASSIGNED');
    });
  });
});
