import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from '@/lib/api/admin.functions';

export const listarVendedoresDestaqueAdminFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .handler(async () => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarVendedoresDestaqueRanking } = await import('@/services/vendedor-destaque');
    return listarVendedoresDestaqueRanking(getDb());
  });

const CriarInput = z.object({
  nomeExibicao: z.string().min(1).max(80),
  usernameExibicao: z.string().min(1).max(60),
  avatarAssetId: z.string().uuid().optional(),
  valorBaseCents: z.number().int().min(0),
  mediaDiariaCents: z.number().int().min(0).optional(),
});

export const criarVendedorDestaqueAdminFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(CriarInput)
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { criarVendedorDestaque } = await import('@/services/vendedor-destaque');
    return criarVendedorDestaque(getDb(), data);
  });

const EditarInput = z.object({
  id: z.string().uuid(),
  nomeExibicao: z.string().min(1).max(80).optional(),
  usernameExibicao: z.string().min(1).max(60).optional(),
  avatarAssetId: z.string().uuid().nullable().optional(),
  valorBaseCents: z.number().int().min(0).optional(),
  mediaDiariaCents: z.number().int().min(0).optional(),
});

export const editarVendedorDestaqueAdminFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(EditarInput)
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { editarVendedorDestaque } = await import('@/services/vendedor-destaque');
    const { id, ...resto } = data;
    return editarVendedorDestaque(getDb(), id, resto);
  });

export const removerVendedorDestaqueAdminFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { removerVendedorDestaque } = await import('@/services/vendedor-destaque');
    await removerVendedorDestaque(getDb(), data.id);
    return { ok: true as const };
  });
