import { describe, it, expect, beforeAll, vi } from 'vitest';
import {
  APP_TTL,
  DEFAULT_WEB_TTL,
  IMPERSONATION_TTL,
  MAX_AUTO_LOGOUT_MINUTES,
  MIN_AUTO_LOGOUT_MINUTES,
  normalizeSession,
  sealSession,
  ttlFromPreferencia,
  unsealSession,
} from '@/lib/session';

beforeAll(() => {
  process.env.SESSION_SECRET = 'x'.repeat(40);
});

describe('session seal', () => {
  it('round-trip preserva userId', async () => {
    const sealed = await sealSession({ userId: 'u-123' });
    expect(await unsealSession(sealed)).toEqual({ userId: 'u-123' });
  });

  it('cookie adulterado retorna vazio', async () => {
    expect(await unsealSession('lixo')).toEqual({});
  });

  it('round-trip preserva modo e ttl', async () => {
    const data = { userId: 'u-1', mode: 'app' as const, ttl: APP_TTL, renewedAt: 1000 };
    expect(await unsealSession(await sealSession(data))).toEqual(data);
  });

  it('sessão de 90 dias não é rejeitada pelo default de 14 dias do iron-session', async () => {
    // O prazo é o `exp` embutido no seal; se o unseal recalculasse pelo default da lib,
    // todo PWA seria deslogado aos 14 dias.
    const aberto = await unsealSession(await sealSession({ userId: 'u-1', mode: 'app', ttl: APP_TTL }));
    expect(aberto.userId).toBe('u-1');
    expect(aberto.ttl).toBe(APP_TTL);
  });

  it('seal expirado retorna vazio', async () => {
    const sealed = await sealSession({ userId: 'u-1', mode: 'web', ttl: 60 });
    // O iron aplica 60s de tolerância de relógio (timestampSkewSec) além do TTL, então o
    // avanço tem que passar dos dois — a sessão só morre de fato em ttl + 60s.
    vi.useFakeTimers();
    try {
      vi.setSystemTime(Date.now() + 5 * 60_000);
      expect(await unsealSession(sealed)).toEqual({});
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('impersonação na sessão selada', () => {
  it('preserva o admin por trás no round-trip', async () => {
    const data = {
      userId: 'usuario-alvo', mode: 'web' as const, ttl: IMPERSONATION_TTL,
      renewedAt: 1000, impersonatorId: 'admin-real',
    };
    const aberto = await unsealSession(await sealSession(data));
    expect(aberto).toEqual(data);
    expect(aberto.userId).toBe('usuario-alvo'); // o app age como o usuário
    expect(aberto.impersonatorId).toBe('admin-real'); // e sabe quem é o responsável
  });

  it('sessão normal não tem impersonatorId', async () => {
    const aberto = await unsealSession(await sealSession({ userId: 'u-1', mode: 'web', ttl: DEFAULT_WEB_TTL }));
    expect(aberto.impersonatorId).toBeUndefined();
  });

  it('TTL de impersonação é curto — 1 hora, não o padrão de 8h', () => {
    expect(IMPERSONATION_TTL).toBe(3600);
    expect(IMPERSONATION_TTL).toBeLessThan(DEFAULT_WEB_TTL);
  });

  it('normalizeSession não descarta o TTL curto da impersonação', () => {
    const r = normalizeSession({ userId: 'u', mode: 'web', ttl: IMPERSONATION_TTL, impersonatorId: 'a' });
    expect(r.ttl).toBe(IMPERSONATION_TTL);
  });
});

describe('normalizeSession', () => {
  it('sessão legada (sem mode/ttl) vira web com o TTL histórico de 8h', () => {
    expect(normalizeSession({ userId: 'u-1' })).toEqual({
      mode: 'web',
      ttl: DEFAULT_WEB_TTL,
      renewedAt: 0,
    });
  });

  it('preserva modo app e limita o ttl ao teto', () => {
    const r = normalizeSession({ userId: 'u-1', mode: 'app', ttl: APP_TTL * 10, renewedAt: 42 });
    expect(r).toEqual({ mode: 'app', ttl: APP_TTL, renewedAt: 42 });
  });

  it('ttl inválido cai no default', () => {
    expect(normalizeSession({ userId: 'u-1', ttl: 0 }).ttl).toBe(DEFAULT_WEB_TTL);
    expect(normalizeSession({ userId: 'u-1', ttl: -5 }).ttl).toBe(DEFAULT_WEB_TTL);
  });
});

describe('ttlFromPreferencia', () => {
  it('toggle desligado = sessão longa igual à do app', () => {
    expect(ttlFromPreferencia(false, 5)).toBe(APP_TTL);
  });

  it('tempo curto não encurta o cookie abaixo do piso de 8h', () => {
    // Regressão que isso evita: "lembrar de mim" desliga só o timer do cliente; se o cookie
    // seguisse os 5 min da preferência, o servidor derrubaria a sessão mesmo assim.
    expect(ttlFromPreferencia(true, 5)).toBe(DEFAULT_WEB_TTL);
    expect(ttlFromPreferencia(true, 60)).toBe(DEFAULT_WEB_TTL);
  });

  it('tempo maior que o piso manda no TTL', () => {
    expect(ttlFromPreferencia(true, 24 * 60)).toBe(24 * 60 * 60);
  });

  it('clampa fora do range permitido', () => {
    expect(ttlFromPreferencia(true, 0)).toBe(DEFAULT_WEB_TTL);
    expect(ttlFromPreferencia(true, MIN_AUTO_LOGOUT_MINUTES)).toBe(DEFAULT_WEB_TTL);
    // Acima do máximo, clampa em 30 dias — que é menor que o teto de 90 dias do app.
    expect(ttlFromPreferencia(true, MAX_AUTO_LOGOUT_MINUTES * 10)).toBe(MAX_AUTO_LOGOUT_MINUTES * 60);
  });
});
