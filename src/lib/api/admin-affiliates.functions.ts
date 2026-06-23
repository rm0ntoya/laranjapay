import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from '@/lib/api/admin.functions';

export const listarSaquesAdminFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ status: z.enum(['solicitado', 'aprovado', 'pago', 'recusado']).optional() }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarSaquesAdmin } = await import('@/services/affiliate-withdrawal');
    return await listarSaquesAdmin(getDb(), { status: data.status });
  });

export const aprovarSaqueAdminFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ withdrawalId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { aprovarSaque } = await import('@/services/affiliate-withdrawal');
    await aprovarSaque(getDb(), { withdrawalId: data.withdrawalId, adminUserId: context.adminUserId });
    return { ok: true as const };
  });

export const pagarSaqueAdminFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ withdrawalId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { pagarSaque } = await import('@/services/affiliate-withdrawal');
    await pagarSaque(getDb(), { withdrawalId: data.withdrawalId, adminUserId: context.adminUserId });
    return { ok: true as const };
  });

export const recusarSaqueAdminFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ withdrawalId: z.string().uuid(), reason: z.string().min(1).max(300) }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { recusarSaque } = await import('@/services/affiliate-withdrawal');
    await recusarSaque(getDb(), { withdrawalId: data.withdrawalId, adminUserId: context.adminUserId, reason: data.reason });
    return { ok: true as const };
  });

// ---- Criar afiliado (só admin) ----

export const buscarUsuariosParaAfiliadoFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ q: z.string().min(1).max(120) }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarUsuarios } = await import('@/services/admin/usuarios');
    const { userIdsComAfiliado } = await import('@/services/affiliate');
    const db = getDb();
    const { items } = await listarUsuarios(db, { q: data.q, limit: 10 });
    const jaSet = await userIdsComAfiliado(db, items.map((u) => u.id));
    return items.map((u) => ({
      id: u.id,
      email: u.email,
      username: u.username,
      fullName: u.fullName,
      jaEhAfiliado: jaSet.has(u.id),
    }));
  });

export const criarAfiliadoAdminFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ userId: z.string().uuid(), code: z.string().min(4).max(20).optional() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { criarAfiliado, getAfiliadoByUser } = await import('@/services/affiliate');
    const { registrarAuditLog } = await import('@/services/admin/access');
    const db = getDb();

    const jaExistia = (await getAfiliadoByUser(db, data.userId)) !== null;
    const afiliado = await criarAfiliado(db, { userId: data.userId, code: data.code });

    if (!jaExistia) {
      await registrarAuditLog(db, {
        adminUserId: context.adminUserId,
        action: 'affiliate.criar',
        entityType: 'affiliate',
        entityId: afiliado.id,
        newValue: { userId: data.userId, code: afiliado.code },
      });
    }

    // retorno plano (sem Date) pra serialização segura
    return { id: afiliado.id, code: afiliado.code, jaExistia };
  });

// ---- Contas demo (conteúdo de divulgação dos afiliados) ----

export const listarAfiliadosAdminFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .handler(async () => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarAfiliadosAdmin } = await import('@/services/affiliate');
    return await listarAfiliadosAdmin(getDb());
  });

export const listarTransacoesDemoAdminFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ affiliateId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarTransacoesDemo } = await import('@/services/affiliate-demo');
    return await listarTransacoesDemo(getDb(), data.affiliateId);
  });

export const setSaldoDemoAdminFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ affiliateId: z.string().uuid(), amountCents: z.number().int().nonnegative() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { setSaldoDemo } = await import('@/services/affiliate-demo');
    await setSaldoDemo(getDb(), { affiliateId: data.affiliateId, amountCents: data.amountCents, adminUserId: context.adminUserId });
    return { ok: true as const };
  });

export const setAcessoDemoAdminFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ affiliateId: z.string().uuid(), enabled: z.boolean() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { setAcessoDemo } = await import('@/services/affiliate-demo');
    await setAcessoDemo(getDb(), { affiliateId: data.affiliateId, enabled: data.enabled, adminUserId: context.adminUserId });
    return { ok: true as const };
  });

export const gerarEntradaDemoAdminFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ affiliateId: z.string().uuid(), amountCents: z.number().int().positive().optional(), description: z.string().max(140).optional() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { gerarEntradaDemo } = await import('@/services/affiliate-demo');
    return await gerarEntradaDemo(getDb(), { affiliateId: data.affiliateId, amountCents: data.amountCents, description: data.description, adminUserId: context.adminUserId });
  });

export const gerarSaidaDemoAdminFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ affiliateId: z.string().uuid(), amountCents: z.number().int().positive().optional(), description: z.string().max(140).optional() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { gerarSaidaDemo } = await import('@/services/affiliate-demo');
    return await gerarSaidaDemo(getDb(), { affiliateId: data.affiliateId, amountCents: data.amountCents, description: data.description, adminUserId: context.adminUserId });
  });
