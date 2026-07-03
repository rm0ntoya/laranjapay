// src/services/broadcast-email.test.ts
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { emailBroadcastRecipients, users } from '@/db/schema';
import { DomainError, NotFoundError } from '@/lib/errors';
import { verifyUnsubscribeToken } from '@/lib/unsubscribe-token';
import {
  countEligibleEmailUsers,
  criarBroadcastEmail,
  processarLoteBroadcastEmail,
  getBroadcastEmail,
  findNextActiveEmailBroadcast,
  injectUnsubscribeFooter,
  previewBroadcastEmail,
} from './broadcast-email';

async function setOptedOutEmail(userId: string, optedOut: boolean) {
  await testDb.update(users).set({ optedOutEmail: optedOut }).where(eq(users.id, userId));
}

vi.mock('@/lib/email/send', () => ({
  sendBroadcastEmail: vi.fn(async () => {}),
}));

describe('broadcast-email', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => {
    await truncateAll();
    process.env.APP_URL = 'https://app.example';
    vi.clearAllMocks();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('injectUnsubscribeFooter', () => {
    it('injeta um link de descadastro de preview mesmo sem URL explícita', () => {
      const html = '<html><body><p>Oi!</p></body></html>';
      const out = injectUnsubscribeFooter(html);
      expect(out).toContain('/unsubscribe/preview');
      expect(out).toContain('Oi!');
    });

    it('usa a unsubscribeUrl passada quando fornecida', () => {
      const html = '<html><body><p>Oi!</p></body></html>';
      const out = injectUnsubscribeFooter(html, 'https://app.example/unsubscribe/abc123');
      expect(out).toContain('https://app.example/unsubscribe/abc123');
      expect(out).not.toContain('/unsubscribe/preview');
    });

    it('injeta o rodapé mesmo quando o admin não colocou </body> no HTML (não é opcional)', () => {
      const html = '<p>HTML cru sem estrutura de documento</p>';
      const out = injectUnsubscribeFooter(html);
      expect(out).toContain('HTML cru sem estrutura de documento');
      expect(out).toContain('/unsubscribe/preview');
    });

    it('injeta o rodapé antes de </body> quando presente, preservando o resto do documento', () => {
      const html = '<html><body><p>conteúdo</p></body></html>';
      const out = injectUnsubscribeFooter(html);
      const bodyCloseIdx = out.toLowerCase().lastIndexOf('</body>');
      const footerIdx = out.indexOf('/unsubscribe/preview');
      expect(footerIdx).toBeGreaterThan(-1);
      expect(footerIdx).toBeLessThan(bodyCloseIdx);
    });
  });

  describe('previewBroadcastEmail', () => {
    it('renderiza o HTML com o rodapé injetado sem tocar no banco nem enviar nada', () => {
      const html = '<html><body><h1>Promoção</h1></body></html>';
      const rendered = previewBroadcastEmail(html);
      expect(rendered).toContain('Promoção');
      expect(rendered).toContain('/unsubscribe/preview');
    });
  });

  describe('countEligibleEmailUsers / criarBroadcastEmail', () => {
    it('conta e popula recipients pra todo usuário cadastrado (email é NOT NULL)', async () => {
      const { user: admin } = await createUser({ role: 'admin' });
      const { user: u1 } = await createUser();
      const { user: u2 } = await createUser();

      expect(await countEligibleEmailUsers(testDb)).toBe(3); // admin + u1 + u2

      const broadcast = await criarBroadcastEmail(testDb, {
        adminId: admin.id, subject: 'Promoção!', htmlBody: '<p>Oi</p>',
      });

      expect(broadcast.status).toBe('queued');
      expect(broadcast.totalTargets).toBe(3);
      expect(broadcast.sentCount).toBe(0);
      expect(broadcast.failedCount).toBe(0);

      const recipients = await testDb.select().from(emailBroadcastRecipients)
        .where(eq(emailBroadcastRecipients.broadcastId, broadcast.id));
      expect(recipients).toHaveLength(3);
      const recipientUserIds = recipients.map((r) => r.userId).sort();
      expect(recipientUserIds).toEqual([admin.id, u1.id, u2.id].sort());
      expect(recipients.every((r) => r.status === 'pending')).toBe(true);
    });

    it('exclui usuário com opt-out de email da contagem e dos recipients (Task 5 — LGPD)', async () => {
      const { user: admin } = await createUser({ role: 'admin' });
      const { user: u1 } = await createUser();
      const { user: optedOut } = await createUser();
      await setOptedOutEmail(optedOut.id, true);

      expect(await countEligibleEmailUsers(testDb)).toBe(2); // admin + u1 (não conta o opted-out)

      const broadcast = await criarBroadcastEmail(testDb, {
        adminId: admin.id, subject: 'Promoção!', htmlBody: '<p>Oi</p>',
      });
      expect(broadcast.totalTargets).toBe(2);

      const recipients = await testDb.select().from(emailBroadcastRecipients)
        .where(eq(emailBroadcastRecipients.broadcastId, broadcast.id));
      const recipientUserIds = recipients.map((r) => r.userId);
      expect(recipientUserIds).not.toContain(optedOut.id);
      expect(recipientUserIds.sort()).toEqual([admin.id, u1.id].sort());
    });

    it('lança DomainError SUBJECT_REQUIRED quando o assunto é vazio/só espaços', async () => {
      const { user: admin } = await createUser({ role: 'admin' });
      let caught: unknown;
      try {
        await criarBroadcastEmail(testDb, { adminId: admin.id, subject: '   ', htmlBody: '<p>oi</p>' });
      } catch (e) {
        caught = e;
      }
      expect(caught).toBeInstanceOf(DomainError);
      expect((caught as DomainError).code).toBe('SUBJECT_REQUIRED');
    });

    it('lança DomainError HTML_BODY_REQUIRED quando o HTML é vazio/só espaços', async () => {
      const { user: admin } = await createUser({ role: 'admin' });
      let caught: unknown;
      try {
        await criarBroadcastEmail(testDb, { adminId: admin.id, subject: 'Oi', htmlBody: '   ' });
      } catch (e) {
        caught = e;
      }
      expect(caught).toBeInstanceOf(DomainError);
      expect((caught as DomainError).code).toBe('HTML_BODY_REQUIRED');
    });
  });

  describe('processarLoteBroadcastEmail', () => {
    // setupBroadcast(n) cria n usuários "extras" além do admin — como email é
    // NOT NULL pra todo mundo (diferente do whatsapp na Task 3, que fica null por
    // padrão), o próprio admin também vira um destinatário elegível. totalTargets
    // acaba sendo n + 1.
    async function setupBroadcast(nExtraRecipients: number) {
      const { user: admin } = await createUser({ role: 'admin' });
      const recipientUsers: string[] = [admin.id];
      for (let i = 0; i < nExtraRecipients; i++) {
        const { user } = await createUser();
        recipientUsers.push(user.id);
      }
      const broadcast = await criarBroadcastEmail(testDb, {
        adminId: admin.id, subject: 'Novidade chegando!', htmlBody: '<html><body><p>Oi</p></body></html>',
      });
      return { admin, broadcast, recipientUsers };
    }

    it('envia pros pending do lote, marca sent, e atualiza os contadores do broadcast', async () => {
      const { sendBroadcastEmail } = await import('@/lib/email/send');
      const { broadcast } = await setupBroadcast(2); // + admin = 3 destinatários

      const result = await processarLoteBroadcastEmail(testDb, broadcast.id, { sleepMs: 0 });

      expect(result.processed).toBe(3);
      expect(result.sent).toBe(3);
      expect(result.failed).toBe(0);
      expect(result.remainingPending).toBe(0);
      expect(result.status).toBe('done');
      expect(sendBroadcastEmail).toHaveBeenCalledTimes(3);

      const [to, subject, html] = (sendBroadcastEmail as ReturnType<typeof vi.fn>).mock.calls[0];
      expect(typeof to).toBe('string');
      expect(subject).toBe('Novidade chegando!');
      // rodapé de descadastro sempre injetado, com o token HMAC real do destinatário
      // (Task 5) — não mais o placeholder da Task 4.
      const match = html.match(/\/unsubscribe\/([\w.-]+)/);
      expect(match).not.toBeNull();
      const token = match![1];
      expect(token).not.toContain('PLACEHOLDER');
      const decodedUserId = verifyUnsubscribeToken(token);
      expect(decodedUserId).not.toBeNull();

      const updated = await getBroadcastEmail(testDb, broadcast.id);
      expect(updated?.status).toBe('done');
      expect(updated?.sentCount).toBe(3);
      expect(updated?.failedCount).toBe(0);
      expect(updated?.finishedAt).not.toBeNull();

      const recipients = await testDb.select().from(emailBroadcastRecipients)
        .where(eq(emailBroadcastRecipients.broadcastId, broadcast.id));
      expect(recipients.every((r) => r.status === 'sent' && r.sentAt !== null)).toBe(true);
    });

    it('marca failed com o erro quando o envio falha, sem travar os outros do lote', async () => {
      const { sendBroadcastEmail } = await import('@/lib/email/send');
      (sendBroadcastEmail as ReturnType<typeof vi.fn>)
        .mockRejectedValueOnce(new Error('smtp respondeu 500'))
        .mockResolvedValueOnce(undefined);
      const { broadcast } = await setupBroadcast(1); // + admin = 2 destinatários

      const result = await processarLoteBroadcastEmail(testDb, broadcast.id, { sleepMs: 0 });

      expect(result.sent).toBe(1);
      expect(result.failed).toBe(1);
      expect(result.status).toBe('done');

      const recipients = await testDb.select().from(emailBroadcastRecipients)
        .where(eq(emailBroadcastRecipients.broadcastId, broadcast.id));
      const failedOne = recipients.find((r) => r.status === 'failed');
      expect(failedOne?.error).toMatch(/500/);
      const sentOne = recipients.find((r) => r.status === 'sent');
      expect(sentOne).toBeTruthy();
    });

    it('respeita o limite de batchSize por tick e deixa o resto pending', async () => {
      const { broadcast } = await setupBroadcast(4); // + admin = 5 destinatários

      const first = await processarLoteBroadcastEmail(testDb, broadcast.id, { batchSize: 2, sleepMs: 0 });
      expect(first.processed).toBe(2);
      expect(first.remainingPending).toBe(3);
      expect(first.status).toBe('sending');

      const afterFirst = await getBroadcastEmail(testDb, broadcast.id);
      expect(afterFirst?.status).toBe('sending');
      expect(afterFirst?.sentCount).toBe(2);

      const second = await processarLoteBroadcastEmail(testDb, broadcast.id, { batchSize: 2, sleepMs: 0 });
      expect(second.processed).toBe(2);
      expect(second.remainingPending).toBe(1);
      expect(second.status).toBe('sending');

      const third = await processarLoteBroadcastEmail(testDb, broadcast.id, { batchSize: 2, sleepMs: 0 });
      expect(third.processed).toBe(1);
      expect(third.remainingPending).toBe(0);
      expect(third.status).toBe('done');

      const finalBroadcast = await getBroadcastEmail(testDb, broadcast.id);
      expect(finalBroadcast?.sentCount).toBe(5);
      expect(finalBroadcast?.status).toBe('done');
    });

    it('espera sleepMs entre cada envio individual do lote (throttle), não depois do último', async () => {
      const { broadcast } = await setupBroadcast(2); // + admin = 3 destinatários
      const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout');

      await processarLoteBroadcastEmail(testDb, broadcast.id, { sleepMs: 5 });

      const throttleCalls = setTimeoutSpy.mock.calls.filter(([, ms]) => ms === 5);
      // 3 destinatários => 2 pausas (nunca depois do último envio do lote)
      expect(throttleCalls).toHaveLength(2);
    });

    it('é no-op num broadcast já done/cancelled', async () => {
      const { sendBroadcastEmail } = await import('@/lib/email/send');
      const { broadcast } = await setupBroadcast(1);
      await processarLoteBroadcastEmail(testDb, broadcast.id, { sleepMs: 0 });
      const done = await getBroadcastEmail(testDb, broadcast.id);
      expect(done?.status).toBe('done');

      vi.clearAllMocks();
      const result = await processarLoteBroadcastEmail(testDb, broadcast.id, { sleepMs: 0 });
      expect(result.processed).toBe(0);
      expect(result.status).toBe('done');
      expect(sendBroadcastEmail).not.toHaveBeenCalled();
    });

    it('lança NotFoundError pra broadcast inexistente', async () => {
      await expect(
        processarLoteBroadcastEmail(testDb, '00000000-0000-0000-0000-000000000000', { sleepMs: 0 }),
      ).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('findNextActiveEmailBroadcast', () => {
    it('retorna o broadcast queued/sending mais antigo, ignorando done', async () => {
      const { user: admin } = await createUser({ role: 'admin' });
      await createUser();

      const b1 = await criarBroadcastEmail(testDb, { adminId: admin.id, subject: 'primeiro', htmlBody: '<p>a</p>' });
      await processarLoteBroadcastEmail(testDb, b1.id, { sleepMs: 0 }); // termina done

      await createUser();
      const b2 = await criarBroadcastEmail(testDb, { adminId: admin.id, subject: 'segundo', htmlBody: '<p>b</p>' });

      const next = await findNextActiveEmailBroadcast(testDb);
      expect(next?.id).toBe(b2.id);
    });

    it('retorna null quando não há nenhum broadcast ativo', async () => {
      expect(await findNextActiveEmailBroadcast(testDb)).toBeNull();
    });
  });
});
