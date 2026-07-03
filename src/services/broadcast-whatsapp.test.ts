// src/services/broadcast-whatsapp.test.ts
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { users, linkAssets, whatsappBroadcastRecipients } from '@/db/schema';
import { DomainError, NotFoundError } from '@/lib/errors';
import {
  countEligibleWhatsappUsers,
  criarBroadcastWhatsapp,
  processarLoteBroadcastWhatsapp,
  getBroadcastWhatsapp,
  findNextActiveBroadcast,
} from './broadcast-whatsapp';

async function setWhatsapp(userId: string, whatsapp: string | null) {
  await testDb.update(users).set({ whatsapp }).where(eq(users.id, userId));
}

async function setFullName(userId: string, fullName: string | null) {
  await testDb.update(users).set({ fullName }).where(eq(users.id, userId));
}

async function setOptedOutWhatsapp(userId: string, optedOut: boolean) {
  await testDb.update(users).set({ optedOutWhatsapp: optedOut }).where(eq(users.id, userId));
}

async function createImageAsset(ownerId: string) {
  const [row] = await testDb.insert(linkAssets).values({
    userId: ownerId, mime: 'image/png', sizeBytes: 3, data: Buffer.from([1, 2, 3]),
  }).returning();
  return row;
}

describe('broadcast-whatsapp', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => {
    await truncateAll();
    process.env.WHATSAPP_SERVICE_URL = 'https://ec2.example.com';
    process.env.WHATSAPP_SERVICE_API_KEY = 'test-key';
    process.env.APP_URL = 'https://app.example';
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('countEligibleWhatsappUsers / criarBroadcastWhatsapp', () => {
    it('conta e popula recipients só pra usuários com whatsapp cadastrado', async () => {
      const { user: admin } = await createUser({ role: 'admin' });
      const { user: u1 } = await createUser();
      const { user: u2 } = await createUser();
      const { user: u3 } = await createUser();
      await setWhatsapp(u1.id, '11988887777');
      await setWhatsapp(u2.id, '21977776666');
      // u3 fica sem whatsapp (null) — não deve virar recipient

      expect(await countEligibleWhatsappUsers(testDb)).toBe(2);

      const asset = await createImageAsset(admin.id);
      const broadcast = await criarBroadcastWhatsapp(testDb, {
        adminId: admin.id, imageAssetId: asset.id, caption: 'Promoção!',
      });

      expect(broadcast.status).toBe('queued');
      expect(broadcast.totalTargets).toBe(2);
      expect(broadcast.sentCount).toBe(0);
      expect(broadcast.failedCount).toBe(0);

      const recipients = await testDb.select().from(whatsappBroadcastRecipients)
        .where(eq(whatsappBroadcastRecipients.broadcastId, broadcast.id));
      expect(recipients).toHaveLength(2);
      const recipientUserIds = recipients.map((r) => r.userId).sort();
      expect(recipientUserIds).toEqual([u1.id, u2.id].sort());
      expect(recipients.every((r) => r.status === 'pending')).toBe(true);
    });

    it('exclui usuário com opt-out de whatsapp da contagem e dos recipients (Task 5 — LGPD)', async () => {
      const { user: admin } = await createUser({ role: 'admin' });
      const { user: u1 } = await createUser();
      const { user: optedOut } = await createUser();
      await setWhatsapp(u1.id, '11988887777');
      await setWhatsapp(optedOut.id, '21977776666');
      await setOptedOutWhatsapp(optedOut.id, true);

      expect(await countEligibleWhatsappUsers(testDb)).toBe(1); // só u1 (opted-out não conta mesmo tendo whatsapp)

      const asset = await createImageAsset(admin.id);
      const broadcast = await criarBroadcastWhatsapp(testDb, {
        adminId: admin.id, imageAssetId: asset.id, caption: 'Promoção!',
      });
      expect(broadcast.totalTargets).toBe(1);

      const recipients = await testDb.select().from(whatsappBroadcastRecipients)
        .where(eq(whatsappBroadcastRecipients.broadcastId, broadcast.id));
      const recipientUserIds = recipients.map((r) => r.userId);
      expect(recipientUserIds).not.toContain(optedOut.id);
      expect(recipientUserIds).toEqual([u1.id]);
    });

    it('lança DomainError NO_RECIPIENTS quando ninguém tem whatsapp cadastrado', async () => {
      const { user: admin } = await createUser({ role: 'admin' });
      await createUser(); // sem whatsapp
      const asset = await createImageAsset(admin.id);

      let caught: unknown;
      try {
        await criarBroadcastWhatsapp(testDb, { adminId: admin.id, imageAssetId: asset.id, caption: 'oi' });
      } catch (e) {
        caught = e;
      }
      expect(caught).toBeInstanceOf(DomainError);
      expect((caught as DomainError).code).toBe('NO_RECIPIENTS');
    });

    it('lança DomainError quando a legenda é vazia/só espaços', async () => {
      const { user: admin } = await createUser({ role: 'admin' });
      const { user: u1 } = await createUser();
      await setWhatsapp(u1.id, '11988887777');
      const asset = await createImageAsset(admin.id);

      await expect(
        criarBroadcastWhatsapp(testDb, { adminId: admin.id, imageAssetId: asset.id, caption: '   ' }),
      ).rejects.toBeInstanceOf(DomainError);
    });
  });

  describe('processarLoteBroadcastWhatsapp', () => {
    async function setupBroadcast(nRecipients: number) {
      const { user: admin } = await createUser({ role: 'admin' });
      const asset = await createImageAsset(admin.id);
      const recipientUsers: string[] = [];
      for (let i = 0; i < nRecipients; i++) {
        const { user } = await createUser();
        await setWhatsapp(user.id, `1198887${String(i).padStart(4, '0')}`);
        recipientUsers.push(user.id);
      }
      const broadcast = await criarBroadcastWhatsapp(testDb, {
        adminId: admin.id, imageAssetId: asset.id, caption: 'Novidade chegando!',
      });
      return { admin, asset, broadcast, recipientUsers };
    }

    it('envia pros pending do lote, marca sent, e atualiza os contadores do broadcast', async () => {
      const { broadcast } = await setupBroadcast(3);
      const mockFetch = vi.fn().mockResolvedValue({ ok: true, text: async () => '' });
      vi.stubGlobal('fetch', mockFetch);

      const result = await processarLoteBroadcastWhatsapp(testDb, broadcast.id, { sleepMs: 0 });

      expect(result.processed).toBe(3);
      expect(result.sent).toBe(3);
      expect(result.failed).toBe(0);
      expect(result.remainingPending).toBe(0);
      expect(result.status).toBe('done');
      expect(mockFetch).toHaveBeenCalledTimes(3);

      const [url, opts] = mockFetch.mock.calls[0];
      expect(url).toBe('https://ec2.example.com/send');
      const body = JSON.parse(opts.body);
      expect(body.sessionId).toBe('admin-broadcast');
      expect(body.imageUrl).toBe(`https://app.example/api/link-asset/${broadcast.imageAssetId}`);
      expect(body.caption).toBe('Novidade chegando!');
      expect(body.phone).toMatch(/^55/);

      const updated = await getBroadcastWhatsapp(testDb, broadcast.id);
      expect(updated?.status).toBe('done');
      expect(updated?.sentCount).toBe(3);
      expect(updated?.failedCount).toBe(0);
      expect(updated?.finishedAt).not.toBeNull();

      const recipients = await testDb.select().from(whatsappBroadcastRecipients)
        .where(eq(whatsappBroadcastRecipients.broadcastId, broadcast.id));
      expect(recipients.every((r) => r.status === 'sent' && r.sentAt !== null)).toBe(true);
    });

    it('interpola {nome} com o nome do destinatário e {aleatorio} com um hash diferente por mensagem', async () => {
      const { user: admin } = await createUser({ role: 'admin' });
      const asset = await createImageAsset(admin.id);
      const { user: joao } = await createUser();
      await setWhatsapp(joao.id, '11988870000');
      await setFullName(joao.id, 'João Silva');
      const { user: semNome } = await createUser();
      await setWhatsapp(semNome.id, '11988870001');

      const broadcast = await criarBroadcastWhatsapp(testDb, {
        adminId: admin.id, imageAssetId: asset.id, caption: 'Oi {nome}! Código: {aleatorio}',
      });

      const mockFetch = vi.fn().mockResolvedValue({ ok: true, text: async () => '' });
      vi.stubGlobal('fetch', mockFetch);

      await processarLoteBroadcastWhatsapp(testDb, broadcast.id, { sleepMs: 0 });

      expect(mockFetch).toHaveBeenCalledTimes(2);
      const captions = mockFetch.mock.calls.map(([, opts]) => JSON.parse(opts.body).caption as string);

      const joaoCaption = captions.find((c) => c.startsWith('Oi João!'));
      expect(joaoCaption).toBeDefined();
      const semNomeCaption = captions.find((c) => c.startsWith('Oi cliente!'));
      expect(semNomeCaption).toBeDefined();

      // {aleatorio} vira um hash não-vazio, e diferente em cada mensagem (evita
      // padrão idêntico de texto repetido, que provedores tratam como spam).
      const hashes = captions.map((c) => c.replace(/^Oi (João|cliente)! Código: /, ''));
      expect(hashes[0]).not.toBe('');
      expect(hashes[0]).not.toBe(hashes[1]);
      expect(captions.some((c) => c.includes('{nome}') || c.includes('{aleatorio}'))).toBe(false);
    });

    it('marca failed com o erro quando o serviço EC2 responde não-2xx, sem travar os outros do lote', async () => {
      const { broadcast } = await setupBroadcast(2);
      const mockFetch = vi.fn()
        .mockResolvedValueOnce({ ok: false, status: 500, text: async () => 'boom' })
        .mockResolvedValueOnce({ ok: true, text: async () => '' });
      vi.stubGlobal('fetch', mockFetch);

      const result = await processarLoteBroadcastWhatsapp(testDb, broadcast.id, { sleepMs: 0 });

      expect(result.sent).toBe(1);
      expect(result.failed).toBe(1);
      expect(result.status).toBe('done');

      const recipients = await testDb.select().from(whatsappBroadcastRecipients)
        .where(eq(whatsappBroadcastRecipients.broadcastId, broadcast.id));
      const failedOne = recipients.find((r) => r.status === 'failed');
      expect(failedOne?.error).toMatch(/500/);
      const sentOne = recipients.find((r) => r.status === 'sent');
      expect(sentOne).toBeTruthy();
    });

    it('respeita o limite de batchSize por tick e deixa o resto pending', async () => {
      const { broadcast } = await setupBroadcast(5);
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, text: async () => '' }));

      const first = await processarLoteBroadcastWhatsapp(testDb, broadcast.id, { batchSize: 2, sleepMs: 0 });
      expect(first.processed).toBe(2);
      expect(first.remainingPending).toBe(3);
      expect(first.status).toBe('sending');

      const afterFirst = await getBroadcastWhatsapp(testDb, broadcast.id);
      expect(afterFirst?.status).toBe('sending');
      expect(afterFirst?.sentCount).toBe(2);

      const second = await processarLoteBroadcastWhatsapp(testDb, broadcast.id, { batchSize: 2, sleepMs: 0 });
      expect(second.processed).toBe(2);
      expect(second.remainingPending).toBe(1);
      expect(second.status).toBe('sending');

      const third = await processarLoteBroadcastWhatsapp(testDb, broadcast.id, { batchSize: 2, sleepMs: 0 });
      expect(third.processed).toBe(1);
      expect(third.remainingPending).toBe(0);
      expect(third.status).toBe('done');

      const finalBroadcast = await getBroadcastWhatsapp(testDb, broadcast.id);
      expect(finalBroadcast?.sentCount).toBe(5);
      expect(finalBroadcast?.status).toBe('done');
    });

    it('espera sleepMs entre cada envio individual do lote (throttle), não depois do último', async () => {
      const { broadcast } = await setupBroadcast(3);
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, text: async () => '' }));
      const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout');

      await processarLoteBroadcastWhatsapp(testDb, broadcast.id, { sleepMs: 5 });

      const throttleCalls = setTimeoutSpy.mock.calls.filter(([, ms]) => ms === 5);
      // 3 destinatários => 2 pausas (nunca depois do último envio do lote)
      expect(throttleCalls).toHaveLength(2);
    });

    it('é no-op num broadcast já done/cancelled', async () => {
      const { broadcast } = await setupBroadcast(1);
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, text: async () => '' }));
      await processarLoteBroadcastWhatsapp(testDb, broadcast.id, { sleepMs: 0 });
      const done = await getBroadcastWhatsapp(testDb, broadcast.id);
      expect(done?.status).toBe('done');

      const mockFetch = vi.fn();
      vi.stubGlobal('fetch', mockFetch);
      const result = await processarLoteBroadcastWhatsapp(testDb, broadcast.id, { sleepMs: 0 });
      expect(result.processed).toBe(0);
      expect(result.status).toBe('done');
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('lança NotFoundError pra broadcast inexistente', async () => {
      await expect(
        processarLoteBroadcastWhatsapp(testDb, '00000000-0000-0000-0000-000000000000', { sleepMs: 0 }),
      ).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('findNextActiveBroadcast', () => {
    it('retorna o broadcast queued/sending mais antigo, ignorando done', async () => {
      const { user: admin } = await createUser({ role: 'admin' });
      const { user: u1 } = await createUser();
      await setWhatsapp(u1.id, '11988887777');
      const asset = await createImageAsset(admin.id);

      const b1 = await criarBroadcastWhatsapp(testDb, { adminId: admin.id, imageAssetId: asset.id, caption: 'primeiro' });
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, text: async () => '' }));
      await processarLoteBroadcastWhatsapp(testDb, b1.id, { sleepMs: 0 }); // termina done

      const { user: u2 } = await createUser();
      await setWhatsapp(u2.id, '21977776666');
      const b2 = await criarBroadcastWhatsapp(testDb, { adminId: admin.id, imageAssetId: asset.id, caption: 'segundo' });

      const next = await findNextActiveBroadcast(testDb);
      expect(next?.id).toBe(b2.id);
    });

    it('retorna null quando não há nenhum broadcast ativo', async () => {
      expect(await findNextActiveBroadcast(testDb)).toBeNull();
    });
  });
});
