import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from './admin.functions';

const uid = z.object({ userId: z.string().uuid() });

export const listarUsuariosFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({
    q: z.string().max(120).optional(),
    status: z.enum(['active', 'suspended']).optional(),
    kyc: z.enum(['pending', 'in_review', 'approved', 'rejected']).optional(),
    limit: z.number().int().optional(), offset: z.number().int().optional(),
  }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarUsuarios } = await import('@/services/admin/usuarios');
    return listarUsuarios(getDb(), data);
  });

export const detalheUsuarioFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware]).inputValidator(uid)
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { detalheUsuario } = await import('@/services/admin/usuarios');
    return detalheUsuario(getDb(), data.userId);
  });

async function audit(context: { adminUserId: string; ip: string; userAgent: string }, action: string, userId: string) {
  const { getDb } = await import('@/lib/server/db.server');
  const { adminAudit } = await import('@/services/admin/access');
  await adminAudit(getDb(), { actorUserId: context.adminUserId, action, resource: userId, ip: context.ip, userAgent: context.userAgent, result: 'success' });
}

export const suspenderUsuarioFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware]).inputValidator(uid)
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { suspenderUsuario } = await import('@/services/admin/usuarios');
    await suspenderUsuario(getDb(), data.userId);
    await audit(context, 'admin.user.suspend', data.userId);
    return { ok: true as const };
  });

export const reativarUsuarioFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware]).inputValidator(uid)
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { reativarUsuario } = await import('@/services/admin/usuarios');
    await reativarUsuario(getDb(), data.userId);
    await audit(context, 'admin.user.reactivate', data.userId);
    return { ok: true as const };
  });

export const ajustarLimiteFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware]).inputValidator(z.object({ userId: z.string().uuid(), cents: z.number().int().min(0) }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { ajustarLimiteDiario } = await import('@/services/admin/usuarios');
    await ajustarLimiteDiario(getDb(), data.userId, data.cents);
    await audit(context, 'admin.user.limit', data.userId);
    return { ok: true as const };
  });

const walletSchema = z.enum(['onlyup', 'ggpix', 'asaas', 'efi']);

export const saldoPorCarteiraFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware]).inputValidator(uid)
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { saldoPorCarteira } = await import('@/services/admin/usuarios');
    return saldoPorCarteira(getDb(), data.userId);
  });

export const creditarSaldoFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({
    userId: z.string().uuid(),
    wallet: walletSchema,
    cents: z.number().int().positive(),
    motivo: z.string().min(3).max(200),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { creditarSaldoManual } = await import('@/services/admin/usuarios');
    await creditarSaldoManual(getDb(), data.userId, data.wallet, data.cents, data.motivo);
    await audit(context, `admin.user.credit:${data.wallet}:${data.cents}:${data.motivo}`, data.userId);
    return { ok: true as const };
  });

export const debitarSaldoFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({
    userId: z.string().uuid(),
    wallet: walletSchema,
    cents: z.number().int().positive(),
    motivo: z.string().min(3).max(200),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { debitarSaldoManual } = await import('@/services/admin/usuarios');
    await debitarSaldoManual(getDb(), data.userId, data.wallet, data.cents, data.motivo);
    await audit(context, `admin.user.debit:${data.wallet}:${data.cents}:${data.motivo}`, data.userId);
    return { ok: true as const };
  });

export const revisarKycFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware]).inputValidator(z.object({ userId: z.string().uuid(), decisao: z.enum(['approved', 'rejected']) }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { revisarKyc } = await import('@/services/admin/usuarios');
    await revisarKyc(getDb(), data.userId, data.decisao);
    await audit(context, 'admin.user.kyc', data.userId);
    return { ok: true as const };
  });

export const montarDossieFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware]).inputValidator(uid)
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { montarDossie } = await import('@/services/admin/usuarios');
    const dossie = await montarDossie(getDb(), data.userId);
    await audit(context, 'admin.user.dossie', data.userId);
    return dossie;
  });

export const criarUsuarioAprovadoFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({
    email: z.string().email(), cpf: z.string(), password: z.string().min(8),
    username: z.string(), fullName: z.string().max(140).optional(),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { criarUsuarioAprovado } = await import('@/services/admin/usuarios');
    const user = await criarUsuarioAprovado(getDb(), data);
    await audit(context, 'admin.user.create_approved', user.id);
    return user;
  });
