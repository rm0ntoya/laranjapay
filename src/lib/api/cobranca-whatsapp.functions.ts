import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

/** Monta a mensagem enviada como legenda da imagem do QR code no WhatsApp.
 *  Texto monoespaçado (backticks) pro código copia-e-cola ser fácil de copiar no app. */
export function buildWhatsappCobrancaMessage(args: {
  merchantName: string;
  valorFormatado: string;
  descricao?: string | null;
  copyPasteCode: string;
  statusUrl: string;
}): string {
  const linhas = [
    `💰 *${args.merchantName}* está te cobrando *${args.valorFormatado}*`,
  ];
  if (args.descricao) linhas.push(args.descricao);
  linhas.push('', 'Pague com o QR code acima ou copie o código PIX abaixo:', `\`${args.copyPasteCode}\``);
  linhas.push('', `Acompanhe o pagamento: ${args.statusUrl}`);
  return linhas.join('\n');
}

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
    const { getPixProvider } = await import('@/lib/payments/instance');
    const { criarCobranca } = await import('@/services/cobranca');
    const { reaisToCents, centsToReais } = await import('@/adapters/money');
    const { assertVerified } = await import('@/services/verification');
    const { cobrancas } = await import('@/db/schema');
    const { eq, and, isNotNull, desc } = await import('drizzle-orm');
    const { resolverSessaoEnvio } = await import('@/services/user-whatsapp');
    const { getWhatsappFeeConfig, aplicarFeeWhatsapp } = await import('@/services/whatsapp-fee');

    const db = getDb();
    await assertVerified(db, context.userId);

    const [lastSent] = await db.select({ createdAt: cobrancas.createdAt }).from(cobrancas)
      .where(and(eq(cobrancas.userId, context.userId), isNotNull(cobrancas.recipientPhone)))
      .orderBy(desc(cobrancas.createdAt)).limit(1);
    if (lastSent && Date.now() - lastSent.createdAt.getTime() < 5 * 60 * 1000) {
      const waitMs = 5 * 60 * 1000 - (Date.now() - lastSent.createdAt.getTime());
      throw new Error(`Aguarde ${Math.ceil(waitMs / 60000)} min pra enviar outra cobrança por WhatsApp.`);
    }

    const wallet = data.wallet;
    const valorCents = reaisToCents(data.valorReais);
    const phoneDigits = data.recipientPhone.replace(/\D/g, '');
    const pixProvider = getPixProvider(wallet);

    // Resolve qual sessão vai enviar (número próprio do usuário vs. plataforma) e
    // calcula o fee adicional correspondente ANTES de criar a cobrança, pra já
    // gravar taxaCents/liquidoCents corretos (decisão do plano: sem coluna nova).
    const { sessionId, ownNumber } = await resolverSessaoEnvio(db, context.userId);
    const feeCfg = await getWhatsappFeeConfig(db);
    const extraFeeCents = aplicarFeeWhatsapp(valorCents, feeCfg, ownNumber);

    const cob = await criarCobranca(db, pixProvider, {
      userId: context.userId,
      valorCents,
      descricao: data.descricao,
      wallet,
      recipientPhone: phoneDigits,
      primaryColor: data.primaryColor,
      accentColor: data.accentColor,
      postbackUrl: `${process.env.APP_URL}/api/webhook/ggpix`,
      extraFeeCents,
      remindersEnabled: data.remindersEnabled,
    });

    let whatsappSent = false;
    try {
      const appUrl = process.env.APP_URL ?? 'https://www.laranja.site';
      const qrCodeImageUrl = `${appUrl}/api/cobranca-email/${cob.id}/qrcode`;
      const statusUrl = `${appUrl}/cobranca-whatsapp/${cob.id}`;
      const { resolveMerchantDisplayName } = await import('@/services/username');
      const merchantName = await resolveMerchantDisplayName(db, context.userId);
      const valorFormatado = `R$ ${centsToReais(cob.valorBaseCents).toFixed(2).replace('.', ',')}`;

      const caption = buildWhatsappCobrancaMessage({
        merchantName,
        valorFormatado,
        descricao: cob.descricao,
        copyPasteCode: cob.qrCode ?? '',
        statusUrl,
      });

      const sendViaSession = async (sid: string) => fetch(`${process.env.WHATSAPP_SERVICE_URL}/send`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': process.env.WHATSAPP_SERVICE_API_KEY ?? '',
        },
        body: JSON.stringify({
          sessionId: sid,
          phone: cob.recipientPhone ?? phoneDigits,
          imageUrl: qrCodeImageUrl,
          caption,
        }),
        signal: AbortSignal.timeout(10000),
      });

      let res = await sendViaSession(sessionId);

      // Fallback: se a sessão própria caiu no meio, tenta 1x pela sessão da
      // plataforma. O serviço EC2 real responde 409 (sessão não conectada) no
      // POST /send — 503/404 mantidos por robustez a versões futuras do serviço.
      // A cobrança já foi criada com o fee do número próprio — não recalculamos,
      // só logamos a divergência pra auditoria manual.
      if (!res.ok && ownNumber && (res.status === 409 || res.status === 503 || res.status === 404)) {
        console.warn('[cobranca-whatsapp] sessão própria falhou, tentando fallback pela plataforma', cob.id, res.status);
        res = await sendViaSession('platform');
        if (res.ok) {
          console.warn('[cobranca-whatsapp] enviado via fallback platform, mas fee cobrado foi de own-number', cob.id, extraFeeCents);
        }
      }

      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`whatsapp service respondeu ${res.status}: ${body}`);
      }

      await db.update(cobrancas).set({ whatsappSentAt: new Date() }).where(eq(cobrancas.id, cob.id));
      whatsappSent = true;
    } catch (err) {
      console.error('[cobranca-whatsapp] falha ao enviar mensagem da cobrança', cob.id, err);
    }

    return {
      id: cob.id,
      valor: centsToReais(cob.valorBaseCents),
      recipientPhone: cob.recipientPhone,
      descricao: cob.descricao,
      status: cob.status,
      createdAt: cob.createdAt,
      whatsappSent,
    };
  });

/** Últimas 50 cobranças por WhatsApp do usuário logado, mais recentes primeiro. */
export const listarCobrancasWhatsappFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { cobrancas } = await import('@/db/schema');
    const { and, eq, isNotNull, desc } = await import('drizzle-orm');
    const { centsToReais } = await import('@/adapters/money');

    const rows = await getDb()
      .select()
      .from(cobrancas)
      .where(and(eq(cobrancas.userId, context.userId), isNotNull(cobrancas.recipientPhone)))
      .orderBy(desc(cobrancas.createdAt))
      .limit(50);

    return rows.map((r) => ({
      id: r.id,
      valorReais: centsToReais(r.valorBaseCents),
      descricao: r.descricao,
      recipientPhone: r.recipientPhone,
      status: r.status,
      createdAt: r.createdAt,
      paidAt: r.paidAt,
      whatsappSentAt: r.whatsappSentAt,
    }));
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
