import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

/** `accessDays`: número de dias, ou null para acesso vitalício. */
const accessDaysSchema = z.number().int().min(1).max(36500).nullable();

export const listarContasLovableFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarContas } = await import('@/services/lovable');
    const { getLovableSettings } = await import('@/services/platform-settings');
    const db = getDb();
    const [{ contas, stale }, settings] = await Promise.all([
      listarContas(db, context.userId),
      getLovableSettings(db),
    ]);
    return { contas, stale, extensionUrl: settings.extensionUrl, feeBps: settings.feeBps };
  });

export const criarContaLovableFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    email: z.string().email(),
    name: z.string().max(120).optional(),
    password: z.string().min(8).max(128).optional(),
    accessDays: accessDaysSchema,
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { criarConta } = await import('@/services/lovable');
    return criarConta(getDb(), { userId: context.userId, ...data });
  });

export const estenderAcessoLovableFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string().uuid(), accessDays: accessDaysSchema }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { estenderAcesso } = await import('@/services/lovable');
    return estenderAcesso(getDb(), { userId: context.userId, ...data });
  });

export const desvincularDispositivoLovableFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { desvincularDispositivo } = await import('@/services/lovable');
    return desvincularDispositivo(getDb(), { userId: context.userId, id: data.id });
  });

export const deletarContaLovableFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { deletarConta } = await import('@/services/lovable');
    await deletarConta(getDb(), { userId: context.userId, id: data.id });
    return { ok: true as const };
  });

export const reenviarProvisionamentoLovableFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { reenviarProvisionamento } = await import('@/services/lovable');
    return reenviarProvisionamento(getDb(), { userId: context.userId, id: data.id });
  });

/** Cria o link de revenda. Força PIX-only e e-mail obrigatório: sem e-mail não há
 *  para onde entregar a credencial, e a taxa/entrega Lovable só existe no caminho PIX. */
export const criarLinkLovableFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    title: z.string().min(1).max(120),
    amountCents: z.number().int().min(500),
    accessDays: accessDaysSchema,
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { criarLink } = await import('@/services/payment-link');
    const { link } = await criarLink(getDb(), {
      userId: context.userId,
      title: data.title,
      description: data.accessDays === null
        ? 'Acesso vitalício à extensão de créditos infinitos da Lovable'
        : `${data.accessDays} dias de acesso à extensão de créditos infinitos da Lovable`,
      emailFieldMode: 'required',
      nameFieldMode: 'required',
      wallet: 'asaas',
      acceptsBoleto: false,
      acceptsCard: false,
      primaryColor: '#FF6A00',
      accentColor: '#FF8A1F',
      planos: [{
        name: null,
        priceMode: 'fixed',
        amountCents: data.amountCents,
        deliveryType: 'lovable_account',
        lovableAccessDays: data.accessDays,
      }],
    });
    return { slug: link.slug };
  });

export const listarLinksLovableFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarLinksLovable } = await import('@/services/lovable');
    return { links: await listarLinksLovable(getDb(), context.userId) };
  });
