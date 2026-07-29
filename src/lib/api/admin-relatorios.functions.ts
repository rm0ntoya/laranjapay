import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from './admin.functions';

export const exportarCsvTransacoesFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ de: z.string().optional(), ate: z.string().optional() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { gerarCsvTransacoes } = await import('@/services/admin/relatorios');
    const { adminAudit } = await import('@/services/admin/access');
    const csv = await gerarCsvTransacoes(getDb(), data);
    await adminAudit(getDb(), { actorUserId: context.adminUserId, action: 'admin.relatorio.export_csv', resource: `${data.de ?? ''}:${data.ate ?? ''}`, ip: context.ip, userAgent: context.userAgent, result: 'success' });
    return { csv };
  });
