import { createServerFn } from '@tanstack/react-start';
import { authMiddleware } from '@/lib/auth-middleware';

export const iniciarConexaoWhatsappFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { iniciarConexaoWhatsapp } = await import('@/services/user-whatsapp');
    return iniciarConexaoWhatsapp(getDb(), context.userId);
  });

export const statusConexaoWhatsappFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { statusConexaoWhatsapp } = await import('@/services/user-whatsapp');
    return statusConexaoWhatsapp(getDb(), context.userId);
  });

export const desconectarWhatsappFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { desconectarWhatsapp } = await import('@/services/user-whatsapp');
    await desconectarWhatsapp(getDb(), context.userId);
    return { ok: true as const };
  });
