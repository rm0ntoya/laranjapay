import { createServerFn } from '@tanstack/react-start';

export const getAchievementsFn = createServerFn({ method: 'GET' }).handler(async () => {
  const { getUserId } = await import('@/lib/session');
  const userId = await getUserId();
  if (!userId) {
    return { loggedIn: false as const };
  }
  const { getDb } = await import('@/lib/server/db.server');
  const { users } = await import('@/db/schema');
  const { eq } = await import('drizzle-orm');
  const { buildStats } = await import('@/services/achievements');
  const { evaluateAchievements } = await import('@/lib/achievements/registry');
  const { tierAtual, proximoTier, progressoPct } = await import('@/lib/achievements/tiers');

  const db = getDb();
  const stats = await buildStats(db, userId);
  const conquistas = evaluateAchievements(stats);
  const [u] = await db.select({ nome: users.fullName, username: users.username, email: users.email, avatarAssetId: users.avatarAssetId }).from(users).where(eq(users.id, userId));

  return {
    loggedIn: true as const,
    userNome: u?.nome ?? u?.username ?? 'Você',
    userEmail: u?.email ?? '',
    userAvatarAssetId: u?.avatarAssetId ?? null,
    totalRecebidoCents: stats.totalRecebidoCents,
    tierAtualCents: tierAtual(stats.totalRecebidoCents),
    proximoTierCents: proximoTier(stats.totalRecebidoCents),
    progressoPct: progressoPct(stats.totalRecebidoCents),
    conquistas,
    totalDesbloqueadas: conquistas.filter((c) => c.desbloqueada).length,
    totalConquistas: conquistas.length,
  };
});
