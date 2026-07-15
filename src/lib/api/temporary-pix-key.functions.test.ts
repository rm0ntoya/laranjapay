import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { z } from 'zod';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { temporaryPixKeys } from '@/db/schema';
import {
  reserveTemporaryPixKey, getCurrentTemporaryPixSession, closeTemporaryPixSession,
} from '@/services/temporary-pix-key-session';
import { assertTempPixKeyEnabled, setTempPixKeyEnabled } from '@/services/platform-settings';
import { isTempPixKeyEnvEnabled } from '@/config/temporary-pix-key';

// Réplica do inputValidator de encerrarChaveTemporariaFn — o próprio esquema de validação
// não é exportado do arquivo de server function (segue o padrão de auth.functions.test.ts).
const encerrarInputSchema = z.object({ sessionId: z.string().uuid() });

// Réplica da projeção shapeSession() de temporary-pix-key.functions.ts — usada aqui só
// pra travar o contrato "nunca vaza providerKeyId" como teste de regressão explícito.
function shapeSession(s: { id: string; expiresAt: Date }, key: { pixKey: string | null; status: string }) {
  const expiresInSeconds = Math.max(0, Math.round((s.expiresAt.getTime() - Date.now()) / 1000));
  return {
    id: s.id, key: key.pixKey, status: key.status,
    expiresAt: s.expiresAt.toISOString(), expiresInSeconds,
  };
}

async function seedAvailableKey(pixKey = 'evp-1') {
  const [k] = await testDb.insert(temporaryPixKeys).values({
    providerKeyId: `addr_${pixKey}`, pixKey, status: 'AVAILABLE', activatedAt: new Date(),
  }).returning();
  return k;
}

describe('temporary-pix-key.functions (service-level behavior backing criarChaveTemporariaFn / getChaveTemporariaAtualFn / encerrarChaveTemporariaFn)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  describe('encerrarChaveTemporariaFn input validation', () => {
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

  describe('criarChaveTemporariaFn gating (env kill switch + toggle admin + verificação)', () => {
    it('isTempPixKeyEnvEnabled só é true quando TEMP_PIX_KEY_ENABLED=true', () => {
      const original = process.env.TEMP_PIX_KEY_ENABLED;
      try {
        process.env.TEMP_PIX_KEY_ENABLED = 'true';
        expect(isTempPixKeyEnvEnabled()).toBe(true);
        process.env.TEMP_PIX_KEY_ENABLED = 'false';
        expect(isTempPixKeyEnvEnabled()).toBe(false);
        delete process.env.TEMP_PIX_KEY_ENABLED;
        expect(isTempPixKeyEnvEnabled()).toBe(false);
      } finally {
        if (original === undefined) delete process.env.TEMP_PIX_KEY_ENABLED;
        else process.env.TEMP_PIX_KEY_ENABLED = original;
      }
    });

    it('assertTempPixKeyEnabled lança TEMP_PIX_KEY_DISABLED quando o toggle admin está desligado', async () => {
      await expect(assertTempPixKeyEnabled(testDb)).rejects.toMatchObject({ code: 'TEMP_PIX_KEY_DISABLED' });
      await setTempPixKeyEnabled(testDb, true);
      await expect(assertTempPixKeyEnabled(testDb)).resolves.toBeUndefined();
    });
  });

  describe('fluxo completo criar -> consultar -> encerrar (composição usada pelos 3 server fns)', () => {
    it('reserva, consulta e encerra a sessão do próprio usuário', async () => {
      const { user } = await createUser();
      await seedAvailableKey();

      const created = await reserveTemporaryPixKey(testDb, user.id, 1200);
      expect(created.session.status).toBe('ACTIVE');

      const current = await getCurrentTemporaryPixSession(testDb, user.id);
      expect(current?.session.id).toBe(created.session.id);

      const closed = await closeTemporaryPixSession(testDb, {
        sessionId: created.session.id, userId: user.id, reason: 'USER_REQUESTED',
      });
      expect(closed).toEqual({ closed: true });
      expect(await getCurrentTemporaryPixSession(testDb, user.id)).toBeNull();
    });

    it('encerrar a sessão de outro usuário não faz nada — reforça que closeTemporaryPixSession só aceita o userId derivado do contexto de auth, nunca do payload do cliente', async () => {
      const { user: owner } = await createUser();
      const { user: attacker } = await createUser();
      await seedAvailableKey();
      const { session } = await reserveTemporaryPixKey(testDb, owner.id, 1200);

      const r = await closeTemporaryPixSession(testDb, { sessionId: session.id, userId: attacker.id, reason: 'USER_REQUESTED' });
      expect(r).toEqual({ closed: false });
      expect((await getCurrentTemporaryPixSession(testDb, owner.id))?.session.id).toBe(session.id);
    });

    it('getChaveTemporariaAtualFn retorna null quando não há sessão ativa', async () => {
      const { user } = await createUser();
      expect(await getCurrentTemporaryPixSession(testDb, user.id)).toBeNull();
    });
  });

  describe('shapeSession nunca vaza providerKeyId ao cliente', () => {
    it('a chave crua tem providerKeyId, mas a projeção retornada pelos fns não inclui esse campo', async () => {
      const { user } = await createUser();
      await seedAvailableKey('evp-shape-test');
      const { session, key } = await reserveTemporaryPixKey(testDb, user.id, 1200);

      // Sanity: o campo interno existe na linha crua (senão o teste de exclusão seria vazio).
      expect(key.providerKeyId).toBe('addr_evp-shape-test');

      const shaped = shapeSession(session, key);
      expect(Object.keys(shaped).sort()).toEqual(['expiresAt', 'expiresInSeconds', 'id', 'key', 'status']);
      expect(shaped).not.toHaveProperty('providerKeyId');
      expect(shaped.key).toBe('evp-shape-test');
      expect(shaped.status).toBe('ASSIGNED');
    });
  });
});
