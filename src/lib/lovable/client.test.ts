import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const BASE = 'https://api.exemplo.test';

function mockFetch(status: number, body: unknown) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response);
}

describe('lib/lovable/client', () => {
  beforeEach(() => {
    process.env.LOVABLE_API_BASE = BASE;
    process.env.LOVABLE_ADMIN_SECRET = 'segredo-de-teste';
    vi.resetModules();
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('adminCreateUser envia o segredo no header e converte a resposta', async () => {
    const f = mockFetch(201, {
      user: {
        id: '11111111-1111-1111-1111-111111111111',
        email: 'a@b.com', name: 'A', is_active: true,
        access_expires_at: '2026-09-01T00:00:00.000Z',
        device_id: null, bound_at: null, last_seen_at: null,
      },
    });
    vi.stubGlobal('fetch', f);
    const { adminCreateUser } = await import('./client');

    const user = await adminCreateUser({ email: 'a@b.com', name: 'A', password: 'senhaforte1', accessDays: 30 });

    expect(f).toHaveBeenCalledOnce();
    const [url, init] = f.mock.calls[0];
    expect(url).toBe(`${BASE}/api/admin/users`);
    expect((init as RequestInit).method).toBe('POST');
    expect((init as RequestInit).headers).toMatchObject({ 'x-admin-secret': 'segredo-de-teste' });
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({
      email: 'a@b.com', name: 'A', password: 'senhaforte1', access_days: 30,
    });
    expect(user.accessExpiresAt).toBeInstanceOf(Date);
    expect(user.deviceId).toBeNull();
    expect(user.isActive).toBe(true);
  });

  it('accessDays null vira access_days null (vitalício)', async () => {
    const f = mockFetch(201, { user: { id: 'x', email: 'a@b.com', name: null, is_active: true, access_expires_at: null, device_id: null, bound_at: null, last_seen_at: null } });
    vi.stubGlobal('fetch', f);
    const { adminCreateUser } = await import('./client');
    const u = await adminCreateUser({ email: 'a@b.com', password: 'senhaforte1', accessDays: null });
    expect(JSON.parse(f.mock.calls[0][1].body).access_days).toBeNull();
    expect(u.accessExpiresAt).toBeNull();
  });

  it('409 vira DomainError LOVABLE_EMAIL_TAKEN', async () => {
    vi.stubGlobal('fetch', mockFetch(409, { error: 'E-mail já cadastrado.' }));
    const { adminCreateUser } = await import('./client');
    await expect(adminCreateUser({ email: 'a@b.com', password: 'senhaforte1', accessDays: null }))
      .rejects.toMatchObject({ code: 'LOVABLE_EMAIL_TAKEN' });
  });

  it('500 vira DomainError LOVABLE_UNAVAILABLE', async () => {
    vi.stubGlobal('fetch', mockFetch(500, { error: 'boom' }));
    const { adminListUsers } = await import('./client');
    await expect(adminListUsers(['x'])).rejects.toMatchObject({ code: 'LOVABLE_UNAVAILABLE' });
  });

  it('falha de rede vira LOVABLE_UNAVAILABLE, não vaza o erro cru', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('ECONNREFUSED')));
    // Import dinâmico (pós vi.resetModules) para casar a mesma instância de módulo
    // que ./client usa internamente — import estático no topo do arquivo capturaria
    // uma classe DomainError diferente e quebraria o toBeInstanceOf.
    const { DomainError } = await import('@/lib/errors');
    const { adminListUsers } = await import('./client');
    const err = await adminListUsers(['x']).catch((e) => e);
    expect(err).toBeInstanceOf(DomainError);
    expect(err.code).toBe('LOVABLE_UNAVAILABLE');
  });

  it('adminListUsers com lista vazia não chama a rede', async () => {
    const f = mockFetch(200, { users: [] });
    vi.stubGlobal('fetch', f);
    const { adminListUsers } = await import('./client');
    expect(await adminListUsers([])).toEqual([]);
    expect(f).not.toHaveBeenCalled();
  });

  it('sem LOVABLE_ADMIN_SECRET no ambiente falha antes de chamar a rede', async () => {
    delete process.env.LOVABLE_ADMIN_SECRET;
    const f = mockFetch(200, { users: [] });
    vi.stubGlobal('fetch', f);
    const { adminListUsers } = await import('./client');
    await expect(adminListUsers(['x'])).rejects.toMatchObject({ code: 'LOVABLE_UNAVAILABLE' });
    expect(f).not.toHaveBeenCalled();
  });

  it('adminPatchUser monta PATCH no id e traduz o patch', async () => {
    const f = mockFetch(200, { user: { id: 'abc', email: 'a@b.com', name: null, is_active: true, access_expires_at: null, device_id: null, bound_at: null, last_seen_at: null } });
    vi.stubGlobal('fetch', f);
    const { adminPatchUser } = await import('./client');
    await adminPatchUser('abc', { unbindDevice: true });
    expect(f.mock.calls[0][0]).toBe(`${BASE}/api/admin/users/abc`);
    expect(f.mock.calls[0][1].method).toBe('PATCH');
    expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({ unbind_device: true });
  });

  it('adminDeleteUser usa DELETE e não devolve nada', async () => {
    const f = mockFetch(200, { ok: true });
    vi.stubGlobal('fetch', f);
    const { adminDeleteUser } = await import('./client');
    await expect(adminDeleteUser('abc')).resolves.toBeUndefined();
    expect(f.mock.calls[0][1].method).toBe('DELETE');
  });
});
