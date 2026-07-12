import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

const scopeEnum = z.enum(['pix.receive', 'pix.send', 'boleto.manage', 'balance.read', 'transactions.read', 'profile.read']);
const useCaseEnum = z.enum(['checkout', 'ecommerce', 'fintech', 'igaming', 'infoproduto', 'marketplace', 'saas', 'outro']).optional();

export const createAppFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    name: z.string().min(1).max(80),
    description: z.string().max(200).optional(),
    useCase: useCaseEnum,
    scopes: z.array(scopeEnum),
    webhookUrl: z.string().url().optional(),
    ipWhitelist: z.array(z.string()).optional(),
  }))
  .handler(async ({ data, context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { createApp } = await import('@/services/api-apps');
    return createApp(getDb(), { userId: context.userId, ...data });
  });

export const listAppsFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listApps } = await import('@/services/api-apps');
    return listApps(getDb(), context.userId);
  });

export const updateAppFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    appId: z.string().uuid(),
    name: z.string().min(1).max(80).optional(),
    description: z.string().max(200).nullable().optional(),
    useCase: z.enum(['checkout', 'ecommerce', 'fintech', 'igaming', 'infoproduto', 'marketplace', 'saas', 'outro']).nullable().optional(),
    webhookUrl: z.string().url().nullable().optional(),
    ipWhitelist: z.array(z.string()).optional(),
    scopes: z.array(scopeEnum).optional(),
  }))
  .handler(async ({ data, context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { updateApp } = await import('@/services/api-apps');
    const { appId, ...patch } = data;
    return updateApp(getDb(), appId, context.userId, patch);
  });

export const toggleAppFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ appId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { toggleApp } = await import('@/services/api-apps');
    return toggleApp(getDb(), data.appId, context.userId);
  });

export const rollCredentialsFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ appId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { rollCredentials } = await import('@/services/api-apps');
    return rollCredentials(getDb(), data.appId, context.userId);
  });
