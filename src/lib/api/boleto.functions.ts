import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

const criarSchema = z.object({
  payerName: z.string().min(1).max(140),
  payerCpfCnpj: z.string().min(11),
  payerEmail: z.string().email().optional(),
  payerPhone: z.string().optional(),
  valorReais: z.number().positive(),
  descricao: z.string().max(500).optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  // Desconto (pagamento antecipado) fica pra fase 2: como o v1 credita o valor de FACE
  // travado na criação (sem reconciliar o valor efetivamente recebido do webhook — ver
  // spec §15), um desconto faria o merchant ser creditado MAIS do que o pagador pagou,
  // um dreno de fundos da plataforma. Juros/multa é o oposto (under-credita) e é seguro,
  // então segue disponível. Reabrir desconto junto com a reconciliação de valor-recebido.
  interestPercent: z.number().positive().max(100).optional(),
  fine: z.object({ valueReais: z.number().positive(), type: z.enum(['FIXED', 'PERCENTAGE']) }).optional(),
  hasDelivery: z.boolean().optional(),
  deliveryContent: z.string().optional(),
  deliveryEmailSubject: z.string().max(200).optional(),
  deliveryEmailBody: z.string().optional(),
  sendEmailOnCreate: z.boolean().optional(),
}).refine((d) => !(d.sendEmailOnCreate || d.hasDelivery) || !!d.payerEmail, { message: 'email do pagador é obrigatório para envio/entrega', path: ['payerEmail'] })
  .refine((d) => !d.hasDelivery || !!d.deliveryContent, { message: 'conteúdo de entrega é obrigatório', path: ['deliveryContent'] });

export const criarBoletoFn = createServerFn({ method: 'POST' }).middleware([authMiddleware])
  .inputValidator(criarSchema)
  .handler(async ({ context, data }) => {
    const { checkRateLimit } = await import('@/lib/server/rate-limit');
    const { DomainError } = await import('@/lib/errors');
    if (!checkRateLimit(`boleto:${context.userId}`, { limit: 30, windowMs: 60_000 })) {
      throw new DomainError('muitas tentativas, tente novamente em instantes', 'RATE_LIMITED');
    }
    const { getDb } = await import('@/lib/server/db.server');
    const { getAsaasBoleto, getAsaasCustomers } = await import('@/lib/payments/instance');
    const { criarBoleto } = await import('@/services/boleto');
    const { reaisToCents } = await import('@/adapters/money');
    const [boletoClient, customersClient] = await Promise.all([getAsaasBoleto(), getAsaasCustomers()]);
    const boleto = await criarBoleto(getDb(), boletoClient, customersClient, {
      userId: context.userId,
      payerName: data.payerName, payerCpfCnpj: data.payerCpfCnpj, payerEmail: data.payerEmail, payerPhone: data.payerPhone,
      valorCents: reaisToCents(data.valorReais), descricao: data.descricao, dueDate: data.dueDate,
      interestPercent: data.interestPercent, fine: data.fine,
      hasDelivery: data.hasDelivery, deliveryContent: data.deliveryContent,
      deliveryEmailSubject: data.deliveryEmailSubject, deliveryEmailBody: data.deliveryEmailBody,
      sendEmailOnCreate: data.sendEmailOnCreate,
    });
    return { id: boleto.id, bankSlipUrl: boleto.bankSlipUrl, invoiceUrl: boleto.invoiceUrl };
  });

export const listBoletosFn = createServerFn({ method: 'GET' }).middleware([authMiddleware])
  .inputValidator(z.object({ filtro: z.enum(['todos', 'pendente', 'vencendo', 'vencido', 'pago', 'cancelado']).optional() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listBoletos } = await import('@/services/boleto');
    return listBoletos(getDb(), context.userId, data.filtro ?? 'todos');
  });

export const getBoletoFn = createServerFn({ method: 'GET' }).middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getBoleto, getIdentificationField, deriveBoletoStatus } = await import('@/services/boleto');
    const { getAsaasBoleto } = await import('@/lib/payments/instance');
    const { centsToReais } = await import('@/adapters/money');
    const db = getDb();
    const boleto = await getBoleto(db, { id: data.id, userId: context.userId });
    if (!boleto) { const { NotFoundError } = await import('@/lib/errors'); throw new NotFoundError('boleto não encontrado'); }
    let linhaDigitavel = boleto.identificationField;
    if (!linhaDigitavel && boleto.status === 'pending') {
      linhaDigitavel = await getIdentificationField(db, await getAsaasBoleto(), { id: data.id, userId: context.userId });
    }
    return {
      id: boleto.id, payerName: boleto.payerName, payerCpfCnpj: boleto.payerCpfCnpj,
      payerEmail: boleto.payerEmail, valorReais: centsToReais(boleto.valorCents),
      descricao: boleto.descricao, dueDate: boleto.dueDate, status: deriveBoletoStatus(boleto),
      bankSlipUrl: boleto.bankSlipUrl, invoiceUrl: boleto.invoiceUrl, identificationField: linhaDigitavel,
      hasDelivery: boleto.hasDelivery, paidAt: boleto.paidAt?.toISOString() ?? null,
      reminders: {
        before: boleto.reminderBeforeSentAt?.toISOString() ?? null,
        due: boleto.reminderDueSentAt?.toISOString() ?? null,
        overdue: boleto.reminderOverdueSentAt?.toISOString() ?? null,
      },
    };
  });

export const cancelarBoletoFn = createServerFn({ method: 'POST' }).middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { cancelarBoleto } = await import('@/services/boleto');
    const { getAsaasBoleto } = await import('@/lib/payments/instance');
    await cancelarBoleto(getDb(), await getAsaasBoleto(), { id: data.id, userId: context.userId });
    return { ok: true };
  });

export const reenviarBoletoEmailFn = createServerFn({ method: 'POST' }).middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { reenviarBoletoPorEmail } = await import('@/services/boleto');
    await reenviarBoletoPorEmail(getDb(), { id: data.id, userId: context.userId });
    return { ok: true };
  });
