import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';

/** Cookie jar falso: o módulo de sessão só fala com o request via estas três funções, então
 *  mockando-as dá para exercitar o ciclo real (escrever → ler → reescrever) fora de um
 *  request HTTP. É o que permite testar as invariantes de segurança da impersonação. */
const jar = new Map<string, string>();
vi.mock('@tanstack/react-start/server', () => ({
  getCookie: (name: string) => jar.get(name),
  setCookie: (name: string, value: string) => { jar.set(name, value); },
  deleteCookie: (name: string) => { jar.delete(name); },
}));

import {
  APP_TTL, DEFAULT_WEB_TTL, IMPERSONATION_TTL,
  getSession, setSession, startImpersonation, stopImpersonation, updateSession,
  renewSessionIfStale, clearSession,
} from '@/lib/session';

beforeAll(() => { process.env.SESSION_SECRET = 'x'.repeat(40); });
beforeEach(() => { jar.clear(); });

describe('startImpersonation', () => {
  it('a sessão passa a ser do usuário, com o admin registrado por trás', async () => {
    await setSession('admin-1', { mode: 'web' });
    await startImpersonation('usuario-1', 'admin-1');

    const s = await getSession();
    expect(s.userId).toBe('usuario-1');       // o app inteiro age como o usuário
    expect(s.impersonatorId).toBe('admin-1'); // e sabe quem responde por isso
    expect(s.ttl).toBe(IMPERSONATION_TTL);
    expect(s.mode).toBe('web');
  });
});

describe('stopImpersonation', () => {
  it('devolve a sessão ao admin e apaga o vínculo', async () => {
    await startImpersonation('usuario-1', 'admin-1');

    const restaurado = await stopImpersonation();

    expect(restaurado).toBe('admin-1');
    const s = await getSession();
    expect(s.userId).toBe('admin-1');
    expect(s.impersonatorId).toBeUndefined();
    expect(s.ttl).toBe(DEFAULT_WEB_TTL);
  });

  it('é no-op numa sessão normal (não promove ninguém a admin)', async () => {
    await setSession('usuario-comum', { mode: 'web' });

    expect(await stopImpersonation()).toBeNull();
    expect((await getSession()).userId).toBe('usuario-comum');
  });
});

describe('invariantes de segurança da sessão de suporte', () => {
  it('renovar mantém o vínculo com o admin (senão o admin ficaria preso na conta alheia)', async () => {
    await startImpersonation('usuario-1', 'admin-1');
    // força a sessão a parecer velha o bastante para renovar
    const antiga = await getSession();
    await startImpersonationComRenewedAt(antiga.userId!, antiga.impersonatorId!, 0);

    expect(await renewSessionIfStale()).toBe(true);

    const s = await getSession();
    expect(s.impersonatorId).toBe('admin-1');
    expect(s.ttl).toBe(IMPERSONATION_TTL);
  });

  it('touchSessionFn NÃO transforma suporte em sessão de PWA de 90 dias', async () => {
    await startImpersonation('usuario-1', 'admin-1');

    // é exatamente o que o shell chama ao detectar PWA instalado
    await updateSession({ mode: 'app' });

    const s = await getSession();
    expect(s.mode).toBe('web');
    expect(s.ttl).toBe(IMPERSONATION_TTL);
    expect(s.ttl).toBeLessThan(APP_TTL);
    expect(s.impersonatorId).toBe('admin-1');
  });

  it('a preferência do usuário impersonado não estende a sessão de suporte', async () => {
    await startImpersonation('usuario-1', 'admin-1');

    // usuário com "sem logout automático" → normalmente viraria APP_TTL
    await updateSession({ mode: 'web', ttlSeconds: APP_TTL });

    expect((await getSession()).ttl).toBe(IMPERSONATION_TTL);
  });

  it('logout durante a impersonação não deixa sessão pendurada', async () => {
    await startImpersonation('usuario-1', 'admin-1');
    await clearSession();
    expect(await getSession()).toEqual({});
  });

  it('sessão normal continua respeitando modo e TTL pedidos', async () => {
    await setSession('u-1', { mode: 'web' });
    await updateSession({ mode: 'app' });

    const s = await getSession();
    expect(s.mode).toBe('app');
    expect(s.ttl).toBe(APP_TTL);
    expect(s.impersonatorId).toBeUndefined();
  });
});

/** Helper: reescreve a sessão com um `renewedAt` antigo, para exercitar a renovação sem
 *  precisar de fake timers atravessando o seal do iron. */
async function startImpersonationComRenewedAt(userId: string, adminId: string, renewedAt: number) {
  const { sealSession } = await import('@/lib/session');
  const sealed = await sealSession({
    userId, mode: 'web', ttl: IMPERSONATION_TTL, renewedAt, impersonatorId: adminId,
  });
  jar.set('ultrapay_session', sealed);
}
