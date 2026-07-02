import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  ADMIN_BROADCAST_SESSION_ID,
  iniciarSessaoBroadcast,
  statusSessaoBroadcast,
  desconectarSessaoBroadcast,
} from './admin-broadcast-whatsapp';

function mockFetchOnce(status: number, body: unknown) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
    json: async () => body,
  });
}

describe('admin-broadcast-whatsapp', () => {
  beforeEach(() => {
    process.env.WHATSAPP_SERVICE_URL = 'https://ec2.example.com';
    process.env.WHATSAPP_SERVICE_API_KEY = 'test-key';
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  describe('iniciarSessaoBroadcast', () => {
    it('chama POST /sessions com sessionId fixo admin-broadcast e x-api-key', async () => {
      const mockFetch = mockFetchOnce(200, { ok: true });
      vi.stubGlobal('fetch', mockFetch);

      const result = await iniciarSessaoBroadcast();

      expect(result.sessionId).toBe(ADMIN_BROADCAST_SESSION_ID);
      expect(mockFetch).toHaveBeenCalledTimes(1);
      const [url, opts] = mockFetch.mock.calls[0];
      expect(url).toBe('https://ec2.example.com/sessions');
      expect(opts.method).toBe('POST');
      expect(opts.headers['x-api-key']).toBe('test-key');
      expect(JSON.parse(opts.body)).toEqual({ sessionId: 'admin-broadcast' });
      expect(opts.signal).toBeInstanceOf(AbortSignal);
    });

    it('lança erro quando o EC2 responde com falha', async () => {
      vi.stubGlobal('fetch', mockFetchOnce(500, { error: 'boom' }));
      await expect(iniciarSessaoBroadcast()).rejects.toThrow();
    });

    it('lança erro quando WHATSAPP_SERVICE_URL não está configurada', async () => {
      delete process.env.WHATSAPP_SERVICE_URL;
      await expect(iniciarSessaoBroadcast()).rejects.toThrow('WHATSAPP_SERVICE_URL');
    });
  });

  describe('statusSessaoBroadcast', () => {
    it('retorna o status vindo do EC2 pra sessionId fixo', async () => {
      const mockFetch = mockFetchOnce(200, { status: 'qr_pending' });
      vi.stubGlobal('fetch', mockFetch);

      const result = await statusSessaoBroadcast();

      expect(result).toEqual({ status: 'qr_pending' });
      const [url, opts] = mockFetch.mock.calls[0];
      expect(url).toBe(`https://ec2.example.com/sessions/${ADMIN_BROADCAST_SESSION_ID}/status`);
      expect(opts.method).toBe('GET');
      expect(opts.headers['x-api-key']).toBe('test-key');
    });

    it('lança erro quando o EC2 responde com falha', async () => {
      vi.stubGlobal('fetch', mockFetchOnce(500, { error: 'boom' }));
      await expect(statusSessaoBroadcast()).rejects.toThrow();
    });
  });

  describe('desconectarSessaoBroadcast', () => {
    it('chama DELETE /sessions/:id pra sessionId fixo', async () => {
      const mockFetch = mockFetchOnce(200, { ok: true });
      vi.stubGlobal('fetch', mockFetch);

      await desconectarSessaoBroadcast();

      const [url, opts] = mockFetch.mock.calls[0];
      expect(url).toBe(`https://ec2.example.com/sessions/${ADMIN_BROADCAST_SESSION_ID}`);
      expect(opts.method).toBe('DELETE');
    });

    it('lança erro quando o EC2 responde com falha', async () => {
      vi.stubGlobal('fetch', mockFetchOnce(500, { error: 'boom' }));
      await expect(desconectarSessaoBroadcast()).rejects.toThrow();
    });
  });
});
