import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

// `buildWhatsappCobrancaMessage` foi extraída pra `src/services/cobranca-envio.ts`
// (agora compartilhada com as rotas mobile v2 de cobrança). Não é reexportada
// daqui com `export … from` (import estático) de propósito: este arquivo é
// alcançável do bundle client (mesmo motivo do `authMiddleware` acima), e um
// export estático arrastaria o resto de `cobranca-envio.ts` (db, nodemailer,
// fetch de serviço externo) pro bundle do client — mesma classe de bug corrigida
// em `fix(cobranca-bump)`. Nada neste repo importa o símbolo por este caminho hoje.

export const criarCobrancaWhatsappFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    valorReais: z.number().positive(),
    recipientPhone: z.string().min(10).max(15),
    descricao: z.string().max(140).optional(),
    primaryColor: z.string().optional(),
    accentColor: z.string().optional(),
    wallet: z.enum(['onlyup', 'ggpix']).optional().default('onlyup'),
    remindersEnabled: z.boolean().optional().default(true),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { criarCobrancaPorWhatsapp } = await import('@/services/cobranca-envio');

    const db = getDb();
    return criarCobrancaPorWhatsapp(db, context.userId, {
      valorReais: data.valorReais,
      recipientPhone: data.recipientPhone,
      descricao: data.descricao,
      primaryColor: data.primaryColor,
      accentColor: data.accentColor,
      wallet: data.wallet,
      remindersEnabled: data.remindersEnabled,
    });
  });

/** Últimas 50 cobranças por WhatsApp do usuário logado, mais recentes primeiro. */
export const listarCobrancasWhatsappFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarCobrancasPorWhatsapp } = await import('@/services/cobranca-envio');

    return listarCobrancasPorWhatsapp(getDb(), context.userId);
  });

/** Status público de uma cobrança por WhatsApp — usado pela página /cobranca-whatsapp/$id,
 *  sem login. Só devolve o mínimo necessário pra exibir o pagamento ao pagador. */
export const getCobrancaWhatsappStatusPublicFn = createServerFn({ method: 'GET' })
  .inputValidator(z.object({ id: z.string() }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getCobrancaById } = await import('@/services/cobranca');
    const { centsToReais } = await import('@/adapters/money');

    const db = getDb();
    const cob = await getCobrancaById(db, data.id);
    if (!cob || !cob.recipientPhone) {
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
