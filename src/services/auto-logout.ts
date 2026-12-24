import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { users } from '@/db/schema';
import { DomainError } from '@/lib/errors';
import { MAX_AUTO_LOGOUT_MINUTES, MIN_AUTO_LOGOUT_MINUTES } from '@/lib/session';

/** Preferência de logout automático por inatividade. Vale só no navegador — no PWA instalado
 *  a sessão é sempre longa (ver `SessionMode` em src/lib/session.ts). */
export interface AutoLogoutPref {
  enabled: boolean;
  minutes: number;
}

/** 5 minutos: o valor que `useIdleTimeout` já aplicava hardcoded antes desta feature. */
export const AUTO_LOGOUT_PADRAO: AutoLogoutPref = { enabled: true, minutes: 5 };

export async function getAutoLogoutPref(db: DB, userId: string): Promise<AutoLogoutPref> {
  const [u] = await db
    .select({ enabled: users.autoLogoutEnabled, minutes: users.autoLogoutMinutes })
    .from(users)
    .where(eq(users.id, userId));
  if (!u) return AUTO_LOGOUT_PADRAO;
  return { enabled: u.enabled, minutes: u.minutes };
}

/** O limite do input na tela é conveniência; a validação que importa é esta, no servidor. */
export async function setAutoLogoutPref(
  db: DB, userId: string, pref: AutoLogoutPref,
): Promise<AutoLogoutPref> {
  if (
    !Number.isInteger(pref.minutes) ||
    pref.minutes < MIN_AUTO_LOGOUT_MINUTES ||
    pref.minutes > MAX_AUTO_LOGOUT_MINUTES
  ) {
    throw new DomainError(
      `tempo de inatividade deve ser um número inteiro entre ${MIN_AUTO_LOGOUT_MINUTES} e ${MAX_AUTO_LOGOUT_MINUTES} minutos`,
      'INVALID_AUTO_LOGOUT',
    );
  }

  await db
    .update(users)
    .set({ autoLogoutEnabled: pref.enabled, autoLogoutMinutes: pref.minutes })
    .where(eq(users.id, userId));

  return pref;
}
