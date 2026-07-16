import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { users, cobrancas, userWhatsappNumbers } from '@/db/schema';
import { setWhatsappFeeConfig } from '@/services/whatsapp-fee';
import {
  criarCobrancaPorEmail,
  criarCobrancaPorWhatsapp,
  listarCobrancasPorEmail,
  listarCobrancasPorWhatsapp,
  buildWhatsappCobrancaMessage,
} from './cobranca-envio';

vi.mock('@/lib/email/send', () => ({
  sendCobrancaEmail: vi.fn().mockResolvedValue(undefined),
}));

function mockFetchOnce(status: number, body: unknown = {}) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
    json: async () => body,
  });
}

async function verify(userId: string) {
  await testDb.update(users).set({ emailVerified: true }).where(eq(users.id, userId));
}

describe('cobranca-envio', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => {
    await truncateAll();
    process.env.APP_URL = 'https://app.test';
    process.env.WHATSAPP_SERVICE_URL = 'https://ec2.example.com';
    process.env.WHATSAPP_SERVICE_API_KEY = 'test-key';
    vi.clearAllMocks();
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  describe('criarCobrancaPorEmail', () => {
    it('NOT_VERIFIED quando usuário não completou verificação', async () => {
      const { user } = await createUser({ kycStatus: 'pending' });
      await expect(criarCobrancaPorEmail(testDb, user.id, {
        valorReais: 10, recipientEmail: 'a@b.com', wallet: 'onlyup', remindersEnabled: true,
      })).rejects.toMatchObject({ code: 'NOT_VERIFIED' });
    });

    it('cria a cobrança, envia o email e marca emailSentAt/emailSent', async () => {
      const { user } = await createUser({});
      await verify(user.id);
      const { sendCobrancaEmail } = await import('@/lib/email/send');

      const result = await criarCobrancaPorEmail(testDb, user.id, {
        valorReais: 100, recipientEmail: 'cliente@ex.com', descricao: 'Pedido X',
        wallet: 'onlyup', remindersEnabled: true,
      });

      expect(result.emailSent).toBe(true);
      expect(result.recipientEmail).toBe('cliente@ex.com');
      expect(result.valor).toBe(100);
      expect(result.status).toBe('pending');
      expect(sendCobrancaEmail).toHaveBeenCalledTimes(1);
      expect(sendCobrancaEmail).toHaveBeenCalledWith('cliente@ex.com', expect.objectContaining({
        descricao: 'Pedido X',
      }));

      const [row] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, result.id));
      expect(row.emailSentAt).not.toBeNull();
      expect(row.provider).toBe('onlyup');
      expect(row.recipientEmail).toBe('cliente@ex.com');
    });

    it('respeita a wallet informada (grava provider = ggpix)', async () => {
      const { user } = await createUser({});
      await verify(user.id);

      const result = await criarCobrancaPorEmail(testDb, user.id, {
        valorReais: 50, recipientEmail: 'x@y.com', wallet: 'ggpix', remindersEnabled: true,
      });

      const [row] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, result.id));
      expect(row.provider).toBe('ggpix');
    });

    it('falha no envio do email não derruba a operação — cobrança criada, emailSent: false', async () => {
      const { user } = await createUser({});
      await verify(user.id);
      const { sendCobrancaEmail } = await import('@/lib/email/send');
      (sendCobrancaEmail as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('smtp indisponível'));

      const result = await criarCobrancaPorEmail(testDb, user.id, {
        valorReais: 20, recipientEmail: 'falha@ex.com', wallet: 'onlyup', remindersEnabled: true,
      });

      expect(result.emailSent).toBe(false);
      const [row] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, result.id));
      expect(row.status).toBe('pending');
      expect(row.emailSentAt).toBeNull();
    });

    it('RATE_LIMITED — segunda cobrança por email antes de 5min lança DomainError', async () => {
      const { user } = await createUser({});
      await verify(user.id);

      await criarCobrancaPorEmail(testDb, user.id, {
        valorReais: 10, recipientEmail: 'a@b.com', wallet: 'onlyup', remindersEnabled: true,
      });

      await expect(criarCobrancaPorEmail(testDb, user.id, {
        valorReais: 10, recipientEmail: 'a@b.com', wallet: 'onlyup', remindersEnabled: true,
      })).rejects.toMatchObject({ code: 'RATE_LIMITED', message: expect.stringContaining('email') });
    });

    it('rate limit de email é independente do canal WhatsApp (não bloqueia entre canais)', async () => {
      const { user } = await createUser({});
      await verify(user.id);

      await criarCobrancaPorWhatsapp(testDb, user.id, {
        valorReais: 10, recipientPhone: '11987654321', wallet: 'onlyup', remindersEnabled: true,
      });

      // não deve lançar RATE_LIMITED — canal email não tem cobrança recente
      const result = await criarCobrancaPorEmail(testDb, user.id, {
        valorReais: 10, recipientEmail: 'a@b.com', wallet: 'onlyup', remindersEnabled: true,
      });
      expect(result.id).toBeTruthy();
    });
  });

  describe('criarCobrancaPorWhatsapp', () => {
    it('NOT_VERIFIED quando usuário não completou verificação', async () => {
      const { user } = await createUser({ kycStatus: 'pending' });
      await expect(criarCobrancaPorWhatsapp(testDb, user.id, {
        valorReais: 10, recipientPhone: '11987654321', wallet: 'onlyup', remindersEnabled: true,
      })).rejects.toMatchObject({ code: 'NOT_VERIFIED' });
    });

    it('sem número próprio conectado — usa sessão platform, sem fee adicional (config zerada)', async () => {
      const { user } = await createUser({});
      await verify(user.id);
      const mockFetch = mockFetchOnce(200, { ok: true });
      vi.stubGlobal('fetch', mockFetch);

      const result = await criarCobrancaPorWhatsapp(testDb, user.id, {
        valorReais: 100, recipientPhone: '11987654321', wallet: 'onlyup', remindersEnabled: true,
      });

      expect(result.whatsappSent).toBe(true);
      expect(mockFetch).toHaveBeenCalledTimes(1);
      const [url, opts] = mockFetch.mock.calls[0];
      expect(url).toBe('https://ec2.example.com/send');
      expect(JSON.parse(opts.body).sessionId).toBe('platform');

      const [row] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, result.id));
      expect(row.whatsappSentAt).not.toBeNull();
      expect(row.recipientPhone).toBe('5511987654321');
      // sem config de fee (zerada por default) -> taxaCents = fee normal, sem extra
      expect(row.taxaCents).toBe(250); // 2% + 50 centavos, DEFAULT_FEE_CONFIG.cashIn sobre 10000 cents
    });

    it('número próprio conectado — usa sessão do usuário e aplica fee ownNumber', async () => {
      const { user } = await createUser({});
      await verify(user.id);
      await testDb.insert(userWhatsappNumbers).values({
        userId: user.id, sessionId: `u-${user.id}`, status: 'connected',
      });
      await setWhatsappFeeConfig(testDb, {
        platformNumberPercentBps: 0, platformNumberFixedCents: 0,
        ownNumberPercentBps: 500, ownNumberFixedCents: 10,
      });
      const mockFetch = mockFetchOnce(200, { ok: true });
      vi.stubGlobal('fetch', mockFetch);

      const result = await criarCobrancaPorWhatsapp(testDb, user.id, {
        valorReais: 100, recipientPhone: '11987654321', wallet: 'onlyup', remindersEnabled: true,
      });

      expect(result.whatsappSent).toBe(true);
      const [url, opts] = mockFetch.mock.calls[0];
      expect(url).toBe('https://ec2.example.com/send');
      expect(JSON.parse(opts.body).sessionId).toBe(`u-${user.id}`);

      const [row] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, result.id));
      // extraFeeCents = floor(500 * 10000 / 10000) + 10 = 500 + 10 = 510
      // taxaCents = fee normal (250) + extraFeeCents (510) = 760
      expect(row.taxaCents).toBe(760);
    });

    it('fallback pra sessão platform quando sessão própria responde 409', async () => {
      const { user } = await createUser({});
      await verify(user.id);
      await testDb.insert(userWhatsappNumbers).values({
        userId: user.id, sessionId: `u-${user.id}`, status: 'connected',
      });
      const mockFetch = vi.fn()
        .mockResolvedValueOnce({ ok: false, status: 409, text: async () => 'sessao caiu' })
        .mockResolvedValueOnce({ ok: true, status: 200, text: async () => '' });
      vi.stubGlobal('fetch', mockFetch);

      const result = await criarCobrancaPorWhatsapp(testDb, user.id, {
        valorReais: 100, recipientPhone: '11987654321', wallet: 'onlyup', remindersEnabled: true,
      });

      expect(result.whatsappSent).toBe(true);
      expect(mockFetch).toHaveBeenCalledTimes(2);
      expect(JSON.parse(mockFetch.mock.calls[0][1].body).sessionId).toBe(`u-${user.id}`);
      expect(JSON.parse(mockFetch.mock.calls[1][1].body).sessionId).toBe('platform');
    });

    it('falha total no envio (própria e fallback) não derruba a operação — whatsappSent: false', async () => {
      const { user } = await createUser({});
      await verify(user.id);
      vi.stubGlobal('fetch', mockFetchOnce(500, { error: 'boom' }));

      const result = await criarCobrancaPorWhatsapp(testDb, user.id, {
        valorReais: 100, recipientPhone: '11987654321', wallet: 'onlyup', remindersEnabled: true,
      });

      expect(result.whatsappSent).toBe(false);
      const [row] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, result.id));
      expect(row.status).toBe('pending');
    });

    it('whatsapp-service reporta restricted (463) — whatsappSent false, whatsappRestricted true, sem whatsappSentAt', async () => {
      const { user } = await createUser({});
      await verify(user.id);
      vi.stubGlobal('fetch', mockFetchOnce(200, { ok: true, restricted: true, error: 'account_restricted' }));

      const result = await criarCobrancaPorWhatsapp(testDb, user.id, {
        valorReais: 100, recipientPhone: '11987654321', wallet: 'onlyup', remindersEnabled: true,
      });

      expect(result.whatsappSent).toBe(false);
      expect(result.whatsappRestricted).toBe(true);
      const [row] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, result.id));
      expect(row.whatsappSentAt).toBeNull();
    });

    it('RATE_LIMITED — segunda cobrança por WhatsApp antes de 5min lança DomainError', async () => {
      const { user } = await createUser({});
      await verify(user.id);
      vi.stubGlobal('fetch', mockFetchOnce(200, { ok: true }));

      await criarCobrancaPorWhatsapp(testDb, user.id, {
        valorReais: 10, recipientPhone: '11987654321', wallet: 'onlyup', remindersEnabled: true,
      });

      await expect(criarCobrancaPorWhatsapp(testDb, user.id, {
        valorReais: 10, recipientPhone: '11987654321', wallet: 'onlyup', remindersEnabled: true,
      })).rejects.toMatchObject({ code: 'RATE_LIMITED', message: expect.stringContaining('WhatsApp') });
    });
  });

  describe('buildWhatsappCobrancaMessage', () => {
    it('inclui nome do merchant, valor, descrição, código copia-e-cola e link de status', () => {
      const msg = buildWhatsappCobrancaMessage({
        merchantName: 'Loja X', valorFormatado: 'R$ 10,00', descricao: 'Pedido #1',
        copyPasteCode: '000201...', statusUrl: 'https://app/status/1',
      });
      expect(msg).toContain('Loja X');
      expect(msg).toContain('R$ 10,00');
      expect(msg).toContain('Pedido #1');
      expect(msg).toContain('000201...');
      expect(msg).toContain('https://app/status/1');
    });
  });

  describe('listarCobrancasPorEmail / listarCobrancasPorWhatsapp', () => {
    it('lista só as cobranças do canal certo, do usuário certo, mais recentes primeiro', async () => {
      const { user: u1 } = await createUser({});
      const { user: u2 } = await createUser({});
      await verify(u1.id);
      await verify(u2.id);
      vi.stubGlobal('fetch', mockFetchOnce(200, { ok: true }));

      const e1 = await criarCobrancaPorEmail(testDb, u1.id, {
        valorReais: 10, recipientEmail: 'a@b.com', wallet: 'onlyup', remindersEnabled: true,
      });
      const w1 = await criarCobrancaPorWhatsapp(testDb, u1.id, {
        valorReais: 10, recipientPhone: '11987654321', wallet: 'onlyup', remindersEnabled: true,
      });
      await criarCobrancaPorEmail(testDb, u2.id, {
        valorReais: 10, recipientEmail: 'c@d.com', wallet: 'onlyup', remindersEnabled: true,
      });

      const emailList = await listarCobrancasPorEmail(testDb, u1.id);
      expect(emailList).toHaveLength(1);
      expect(emailList[0].id).toBe(e1.id);
      expect(emailList[0].recipientEmail).toBe('a@b.com');

      const whatsappList = await listarCobrancasPorWhatsapp(testDb, u1.id);
      expect(whatsappList).toHaveLength(1);
      expect(whatsappList[0].id).toBe(w1.id);
      expect(whatsappList[0].recipientPhone).toBe('5511987654321');
    });
  });
});
