import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from './admin.functions';

/** Estorno manual pelo admin: o comprador pediu o dinheiro de volta no banco e o valor tem
 *  de sair do vendedor — mesmo que ele já tenha sacado (saldo fica negativo) e mesmo que o
 *  valor ainda esteja retido (deixa de ser liberado). Ver services/admin/estorno-manual.ts. */

const motivoSchema = z.string().max(300).optional();

export const estornarVendaCartaoFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ cardCobrancaId: z.string().uuid(), motivo: motivoSchema }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { estornarVendaCartao, avisarEstornoManual } = await import('@/services/admin/estorno-manual');
    const { adminAudit } = await import('@/services/admin/access');
    const db = getDb();

    try {
      const r = await estornarVendaCartao(db, data);
      await adminAudit(db, {
        actorUserId: context.adminUserId,
        action: 'admin.estorno.card',
        resource: `${data.cardCobrancaId} debitado=${r.debitadoCents} pendente_cancelado=${r.canceladoPendenteCents} motivo=${data.motivo ?? '-'}`,
        ip: context.ip, userAgent: context.userAgent, result: 'success',
      });
      // Depois do commit: o débito não pode ser desfeito por falha de notificação.
      await avisarEstornoManual(db, r.userId, r);
      return r;
    } catch (err) {
      await adminAudit(db, {
        actorUserId: context.adminUserId,
        action: 'admin.estorno.card',
        resource: `${data.cardCobrancaId} erro=${err instanceof Error ? err.message : String(err)}`,
        ip: context.ip, userAgent: context.userAgent, result: 'failure',
      });
      throw err;
    }
  });

export const estornarTransacaoFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ transacaoId: z.string().uuid(), motivo: motivoSchema }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { estornarTransacao, avisarEstornoManual } = await import('@/services/admin/estorno-manual');
    const { adminAudit } = await import('@/services/admin/access');
    const db = getDb();

    try {
      const r = await estornarTransacao(db, data);
      await adminAudit(db, {
        actorUserId: context.adminUserId,
        action: 'admin.estorno.transacao',
        resource: `${data.transacaoId} debitado=${r.debitadoCents} motivo=${data.motivo ?? '-'}`,
        ip: context.ip, userAgent: context.userAgent, result: 'success',
      });
      await avisarEstornoManual(db, r.userId, r);
      return r;
    } catch (err) {
      await adminAudit(db, {
        actorUserId: context.adminUserId,
        action: 'admin.estorno.transacao',
        resource: `${data.transacaoId} erro=${err instanceof Error ? err.message : String(err)}`,
        ip: context.ip, userAgent: context.userAgent, result: 'failure',
      });
      throw err;
    }
  });
