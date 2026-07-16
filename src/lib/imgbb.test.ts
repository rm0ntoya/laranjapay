import { describe, it, expect, vi, afterEach } from 'vitest';
import { uploadToImgbb } from './imgbb';

const originalFetch = global.fetch;
afterEach(() => { global.fetch = originalFetch; vi.restoreAllMocks(); });

describe('uploadToImgbb', () => {
  it('retorna a url em caso de sucesso', async () => {
    global.fetch = vi.fn(async () => new Response(JSON.stringify({
      success: true, status: 200, data: { url: 'https://i.ibb.co/abc123/foo.png' },
    }), { status: 200 })) as unknown as typeof fetch;

    const r = await uploadToImgbb('fake-key', 'ZmFrZS1iYXNlNjQ=');
    expect(r).toEqual({ url: 'https://i.ibb.co/abc123/foo.png' });
  });

  it('lança erro quando a resposta não tem status ok', async () => {
    global.fetch = vi.fn(async () => new Response(JSON.stringify({
      success: false, status: 400, error: { message: 'invalid key' },
    }), { status: 400 })) as unknown as typeof fetch;

    await expect(uploadToImgbb('bad-key', 'ZmFrZQ==')).rejects.toThrow(/imgbb/);
  });

  it('lança erro quando a resposta não tem data.url mesmo com status 200', async () => {
    global.fetch = vi.fn(async () => new Response(JSON.stringify({ success: true, status: 200 }), { status: 200 })) as unknown as typeof fetch;

    await expect(uploadToImgbb('key', 'ZmFrZQ==')).rejects.toThrow(/imgbb/);
  });
});
