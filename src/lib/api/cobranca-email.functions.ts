import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

export const criarCobrancaEmailFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    valorReais: z.number().positive(),
    recipientEmail: z.string().email(),
    descricao: z.string().max(140).optional(),
    primaryColor: z.string().optional(),
    accentColor: z.string().optional(),
    wallet: z.enum(['onlyup', 'ggpix']).optional().default('onlyup'),
    remindersEnabled: z.boolean().optional().default(true),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { criarCobrancaPorEmail } = await import('@/services/cobranca-envio');

    const db = getDb();
    return criarCobrancaPorEmail(db, context.userId, {
      valorReais: data.valorReais,
      recipientEmail: data.recipientEmail,
      descricao: data.descricao,
      primaryColor: data.primaryColor,
      accentColor: data.accentColor,
      wallet: data.wallet,
      remindersEnabled: data.remindersEnabled,
    });
  });

/** Últimas 50 cobranças por email do usuário logado, mais recentes primeiro. */
export const listarCobrancasEmailFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarCobrancasPorEmail } = await import('@/services/cobranca-envio');

    return listarCobrancasPorEmail(getDb(), context.userId);
  });

/** Status público de uma cobrança por email — usado pela página /cobranca-email/$id,
 *  sem login. Só devolve o mínimo necessário pra exibir o pagamento ao pagador. */
export const getCobrancaEmailStatusPublicFn = createServerFn({ method: 'GET' })
  .inputValidator(z.object({ id: z.string() }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getCobrancaById } = await import('@/services/cobranca');
    const { centsToReais } = await import('@/adapters/money');

    const db = getDb();
    const cob = await getCobrancaById(db, data.id);
    if (!cob || !cob.recipientEmail) {
      return { status: 'not_found' as const };
    }

    const { resolveMerchantDisplayName } = await import('@/services/username');
    const merchantName = await resolveMerchantDisplayName(db, cob.userId);
    const expiresAt = new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'America/Sao_Paulo',
    }).format(cob.expiresAt);

    return {
      status: cob.status,
      valorReais: centsToReais(cob.valorBaseCents),
      descricao: cob.descricao,
      qrCode: cob.qrCode,
      merchantName,
      expiresAt,
    };
  });
