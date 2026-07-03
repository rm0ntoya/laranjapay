// src/services/broadcast-optout.test.ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { users } from '@/db/schema';
import { unsubscribeEmail, setBroadcastOptOut, computeReceberComunicados } from './broadcast-optout';

describe('broadcast-optout', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  describe('unsubscribeEmail', () => {
    it('marca opted_out_email = true, sem tocar em opted_out_whatsapp', async () => {
      const { user } = await createUser();
      expect(user.optedOutEmail).toBe(false);
      expect(user.optedOutWhatsapp).toBe(false);

      await unsubscribeEmail(testDb, user.id);

      const [row] = await testDb.select().from(users).where(eq(users.id, user.id));
      expect(row!.optedOutEmail).toBe(true);
      expect(row!.optedOutWhatsapp).toBe(false);
    });

    it('é idempotente — chamar de novo num usuário já opted-out não lança erro', async () => {
      const { user } = await createUser();
      await unsubscribeEmail(testDb, user.id);
      await expect(unsubscribeEmail(testDb, user.id)).resolves.not.toThrow();

      const [row] = await testDb.select().from(users).where(eq(users.id, user.id));
      expect(row!.optedOutEmail).toBe(true);
    });

    it('é no-op silencioso (sem erro) pra um userId que não existe', async () => {
      await expect(
        unsubscribeEmail(testDb, '00000000-0000-0000-0000-000000000000'),
      ).resolves.not.toThrow();
    });
  });

  describe('computeReceberComunicados', () => {
    it('true quando nenhum canal está opted-out', () => {
      expect(computeReceberComunicados(false, false)).toBe(true);
    });

    it('false quando só o whatsapp está opted-out', () => {
      expect(computeReceberComunicados(true, false)).toBe(false);
    });

    it('false quando só o email está opted-out (ex.: veio do link de descadastro)', () => {
      expect(computeReceberComunicados(false, true)).toBe(false);
    });

    it('false quando os dois estão opted-out', () => {
      expect(computeReceberComunicados(true, true)).toBe(false);
    });
  });

  describe('setBroadcastOptOut', () => {
    it('liga os dois flags juntos (opted_out_whatsapp e opted_out_email)', async () => {
      const { user } = await createUser();

      await setBroadcastOptOut(testDb, user.id, true);

      const [row] = await testDb.select().from(users).where(eq(users.id, user.id));
      expect(row!.optedOutWhatsapp).toBe(true);
      expect(row!.optedOutEmail).toBe(true);
    });

    it('desliga os dois flags juntos', async () => {
      const { user } = await createUser();
      await setBroadcastOptOut(testDb, user.id, true);

      await setBroadcastOptOut(testDb, user.id, false);

      const [row] = await testDb.select().from(users).where(eq(users.id, user.id));
      expect(row!.optedOutWhatsapp).toBe(false);
      expect(row!.optedOutEmail).toBe(false);
    });
  });
});
