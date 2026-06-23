import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

/** Salva o endereço do usuário (passo "Endereço" do cadastro). */
export const salvarEnderecoFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    cep: z.string().min(8).max(9),
    logradouro: z.string().min(1).max(200),
    numero: z.string().min(1).max(20),
    complemento: z.string().max(100).optional(),
    bairro: z.string().min(1).max(120),
    cidade: z.string().min(1).max(120),
    uf: z.string().length(2),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { users } = await import('@/db/schema');
    const { eq } = await import('drizzle-orm');
    await getDb().update(users).set({
      cep: data.cep.replace(/\D/g, ''),
      logradouro: data.logradouro,
      numero: data.numero,
      complemento: data.complemento ?? null,
      bairro: data.bairro,
      cidade: data.cidade,
      uf: data.uf.toUpperCase(),
    }).where(eq(users.id, context.userId));
    return { ok: true as const };
  });

/** Estado do cadastro para retomar o wizard no passo certo. */
export const getCadastroStatusFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { users } = await import('@/db/schema');
    const { eq } = await import('drizzle-orm');
    const [u] = await getDb().select({
      email: users.email,
      emailVerified: users.emailVerified,
      kycStatus: users.kycStatus,
      cep: users.cep,
    }).from(users).where(eq(users.id, context.userId));
    return {
      email: u?.email ?? null,
      emailVerified: u?.emailVerified ?? false,
      hasAddress: !!u?.cep,
      kycStatus: u?.kycStatus ?? 'pending',
    };
  });
