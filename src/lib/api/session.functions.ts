import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

/** Estado da sessão + preferência de logout automático, para o card "Sessão" em
 *  /app/config/seguranca e para o hook useIdleLogout no AppShell. */
export const getSessionInfoFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getAutoLogoutPref } = await import('@/services/auto-logout');
    const { getSession, normalizeSession } = await import('@/lib/session');
    const pref = await getAutoLogoutPref(getDb(), context.userId);
    const { mode } = normalizeSession(await getSession());
    return { mode, autoLogout: pref };
  });

/** Chamada pelo AppShell no carregamento, informando se está rodando como PWA instalado
 *  (standalone). Serve para dois casos: migrar quem já estava logado antes desta feature e
 *  corrigir o modo de quem instalou o app depois de logar. No navegador, reaplica o TTL da
 *  preferência atual — assim a sessão nunca fica presa num TTL antigo. */
export const touchSessionFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ standalone: z.boolean() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getAutoLogoutPref } = await import('@/services/auto-logout');
    const { updateSession, ttlFromPreferencia } = await import('@/lib/session');

    if (data.standalone) {
      await updateSession({ mode: 'app' });
      return { mode: 'app' as const, autoLogout: await getAutoLogoutPref(getDb(), context.userId) };
    }

    const pref = await getAutoLogoutPref(getDb(), context.userId);
    await updateSession({ mode: 'web', ttlSeconds: ttlFromPreferencia(pref.enabled, pref.minutes) });
    return { mode: 'web' as const, autoLogout: pref };
  });

export const setAutoLogoutFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ enabled: z.boolean(), minutes: z.number().int() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { setAutoLogoutPref } = await import('@/services/auto-logout');
    const { getSession, normalizeSession, updateSession, ttlFromPreferencia } = await import('@/lib/session');

    const pref = await setAutoLogoutPref(getDb(), context.userId, data);

    // A sessão do app tem TTL próprio e não é afetada pela preferência; só a web é re-selada,
    // para a mudança valer já nesta resposta em vez de no próximo login.
    const { mode } = normalizeSession(await getSession());
    if (mode === 'web') {
      await updateSession({ mode: 'web', ttlSeconds: ttlFromPreferencia(pref.enabled, pref.minutes) });
    }
    return { ok: true as const, mode, autoLogout: pref };
  });
