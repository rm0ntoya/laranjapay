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
    const { getPixProvider } = await import('@/lib/payments/instance');
    const { criarCobranca } = await import('@/services/cobranca');
    const { reaisToCents, centsToReais } = await import('@/adapters/money');
    const { assertVerified } = await import('@/services/verification');
    const { cobrancas } = await import('@/db/schema');
    const { eq, and, isNotNull, desc } = await import('drizzle-orm');
    const { sendCobrancaEmail } = await import('@/lib/email/send');

    const db = getDb();
    await assertVerified(db, context.userId);

    const [lastSent] = await db.select({ createdAt: cobrancas.createdAt }).from(cobrancas)
      .where(and(eq(cobrancas.userId, context.userId), isNotNull(cobrancas.recipientEmail)))
      .orderBy(desc(cobrancas.createdAt)).limit(1);
    if (lastSent && Date.now() - lastSent.createdAt.getTime() < 5 * 60 * 1000) {
      const waitSec = Math.ceil((5 * 60 * 1000 - (Date.now() - lastSent.createdAt.getTime())) / 1000);
      throw new Error(`Aguarde ${Math.ceil(waitSec / 60)} min pra enviar outra cobrança por email.`);
    }

    const wallet = data.wallet;
    const valorCents = reaisToCents(data.valorReais);
    const pixProvider = getPixProvider(wallet);

    const cob = await criarCobranca(db, pixProvider, {
      userId: context.userId,
      valorCents,
      descricao: data.descricao,
      wallet,
      recipientEmail: data.recipientEmail,
      primaryColor: data.primaryColor,
      accentColor: data.accentColor,
      postbackUrl: `${process.env.APP_URL}/api/webhook/ggpix`,
      remindersEnabled: data.remindersEnabled,
    });

    let emailSent = false;
    try {
      const appUrl = process.env.APP_URL ?? 'https://www.laranja.site';
      const qrCodeImageUrl = `${appUrl}/api/cobranca-email/${cob.id}/qrcode`;
      const statusUrl = `${appUrl}/cobranca-email/${cob.id}`;
      const { resolveMerchantDisplayName } = await import('@/services/username');
      const merchantName = await resolveMerchantDisplayName(db, context.userId);
      const expiresAt = new Intl.DateTimeFormat('pt-BR', {
        dateStyle: 'short',
        timeStyle: 'short',
        timeZone: 'America/Sao_Paulo',
      }).format(cob.expiresAt);

      await sendCobrancaEmail(data.recipientEmail, {
        valorReais: centsToReais(cob.valorBaseCents).toFixed(2).replace('.', ','),
        descricao: cob.descricao,
        qrCodeImageUrl,
        copyPasteCode: cob.qrCode ?? '',
        statusUrl,
        merchantName,
        primaryColor: data.primaryColor,
        accentColor: data.accentColor,
        expiresAt: expiresAt.replace(',', ' às'),
      });

      await db.update(cobrancas).set({ emailSentAt: new Date() }).where(eq(cobrancas.id, cob.id));
      emailSent = true;
    } catch (err) {
      console.error('[cobranca-email] falha ao enviar email da cobrança', cob.id, err);
    }

    return {
      id: cob.id,
      valor: centsToReais(cob.valorBaseCents),
      recipientEmail: data.recipientEmail,
      descricao: cob.descricao,
      status: cob.status,
      createdAt: cob.createdAt,
      emailSent,
    };
  });

/** Últimas 50 cobranças por email do usuário logado, mais recentes primeiro. */
export const listarCobrancasEmailFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { cobrancas } = await import('@/db/schema');
    const { and, eq, isNotNull, desc } = await import('drizzle-orm');
    const { centsToReais } = await import('@/adapters/money');

    const rows = await getDb()
      .select()
      .from(cobrancas)
      .where(and(eq(cobrancas.userId, context.userId), isNotNull(cobrancas.recipientEmail)))
      .orderBy(desc(cobrancas.createdAt))
      .limit(50);

    return rows.map((r) => ({
      id: r.id,
      valorReais: centsToReais(r.valorBaseCents),
      descricao: r.descricao,
      recipientEmail: r.recipientEmail,
      status: r.status,
      createdAt: r.createdAt,
      paidAt: r.paidAt,
      emailSentAt: r.emailSentAt,
    }));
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
