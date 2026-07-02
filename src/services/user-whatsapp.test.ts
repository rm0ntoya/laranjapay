import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { userWhatsappNumbers } from '@/db/schema';
import {
  iniciarConexaoWhatsapp,
  statusConexaoWhatsapp,
  desconectarWhatsapp,
  resolverSessaoEnvio,
} from './user-whatsapp';

function mockFetchOnce(status: number, body: unknown) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
    json: async () => body,
  });
}

describe('user-whatsapp', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => {
    await truncateAll();
    process.env.WHATSAPP_SERVICE_URL = 'https://ec2.example.com';
    process.env.WHATSAPP_SERVICE_API_KEY = 'test-key';
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  describe('iniciarConexaoWhatsapp', () => {
    it('cria linha pending e chama POST /sessions com sessionId e x-api-key', async () => {
      const { user } = await createUser({});
      const mockFetch = mockFetchOnce(200, { ok: true });
      vi.stubGlobal('fetch', mockFetch);

      const result = await iniciarConexaoWhatsapp(testDb, user.id);

      expect(result.sessionId).toBe(`u-${user.id}`);
      expect(mockFetch).toHaveBeenCalledTimes(1);
      const [url, opts] = mockFetch.mock.calls[0];
      expect(url).toBe('https://ec2.example.com/sessions');
      expect(opts.method).toBe('POST');
      expect(opts.headers['x-api-key']).toBe('test-key');
      expect(JSON.parse(opts.body)).toEqual({ sessionId: `u-${user.id}` });
      expect(opts.signal).toBeInstanceOf(AbortSignal);

      const [row] = await testDb.select().from(userWhatsappNumbers).where(eq(userWhatsappNumbers.userId, user.id));
      expect(row.status).toBe('pending');
      expect(row.sessionId).toBe(`u-${user.id}`);
    });

    it('lança erro quando o EC2 responde com falha', async () => {
      const { user } = await createUser({});
      vi.stubGlobal('fetch', mockFetchOnce(500, { error: 'boom' }));

      await expect(iniciarConexaoWhatsapp(testDb, user.id)).rejects.toThrow();
    });
  });

  describe('statusConexaoWhatsapp', () => {
    it('sincroniza status vindo do EC2 e grava connectedAt na 1ª conexão', async () => {
      const { user } = await createUser({});
      vi.stubGlobal('fetch', mockFetchOnce(200, { ok: true }));
      await iniciarConexaoWhatsapp(testDb, user.id);

      vi.stubGlobal('fetch', mockFetchOnce(200, { status: 'connected' }));
      const result = await statusConexaoWhatsapp(testDb, user.id);

      expect(result.status).toBe('connected');
      const [row] = await testDb.select().from(userWhatsappNumbers).where(eq(userWhatsappNumbers.userId, user.id));
      expect(row.status).toBe('connected');
      expect(row.connectedAt).not.toBeNull();
    });

    it('retorna not_found quando o usuário nunca iniciou conexão', async () => {
      const { user } = await createUser({});
      const result = await statusConexaoWhatsapp(testDb, user.id);
      expect(result.status).toBe('not_found');
    });
  });

  describe('desconectarWhatsapp', () => {
    it('chama DELETE /sessions/:id e marca disconnected local', async () => {
      const { user } = await createUser({});
      vi.stubGlobal('fetch', mockFetchOnce(200, { ok: true }));
      await iniciarConexaoWhatsapp(testDb, user.id);

      const mockDelete = mockFetchOnce(200, { ok: true });
      vi.stubGlobal('fetch', mockDelete);
      await desconectarWhatsapp(testDb, user.id);

      const [url, opts] = mockDelete.mock.calls[0];
      expect(url).toBe(`https://ec2.example.com/sessions/u-${user.id}`);
      expect(opts.method).toBe('DELETE');

      const [row] = await testDb.select().from(userWhatsappNumbers).where(eq(userWhatsappNumbers.userId, user.id));
      expect(row.status).toBe('disconnected');
    });
  });

  describe('resolverSessaoEnvio', () => {
    it('retorna platform/false quando usuário não tem número conectado', async () => {
      const { user } = await createUser({});
      const result = await resolverSessaoEnvio(testDb, user.id);
      expect(result).toEqual({ sessionId: 'platform', ownNumber: false });
    });

    it('retorna u-<userId>/true quando status é connected', async () => {
      const { user } = await createUser({});
      vi.stubGlobal('fetch', mockFetchOnce(200, { ok: true }));
      await iniciarConexaoWhatsapp(testDb, user.id);
      vi.stubGlobal('fetch', mockFetchOnce(200, { status: 'connected' }));
      await statusConexaoWhatsapp(testDb, user.id);

      const result = await resolverSessaoEnvio(testDb, user.id);
      expect(result).toEqual({ sessionId: `u-${user.id}`, ownNumber: true });
    });
  });
});
