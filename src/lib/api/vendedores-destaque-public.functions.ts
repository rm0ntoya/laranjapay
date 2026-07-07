import { createServerFn } from '@tanstack/react-start';
import { authMiddleware } from '@/lib/auth-middleware';

export const listarVendedoresDestaquePublicoFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async () => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarVendedoresDestaqueRanking } = await import('@/services/vendedor-destaque');
    const ranking = await listarVendedoresDestaqueRanking(getDb());
    return ranking.map((v) => ({
      id: v.id,
      nomeExibicao: v.nomeExibicao,
      usernameExibicao: v.usernameExibicao,
      avatarAssetId: v.avatarAssetId,
      valorAtualCents: v.valorAtualCents,
    }));
  });
