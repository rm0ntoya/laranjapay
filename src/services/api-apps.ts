import { eq, and, lt } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import { argon2id, argon2Verify } from 'hash-wasm';
import type { DB, AnyDb } from '@/db/client';
import { apiApps, apiTokens, apiNonces, type ApiApp, type UseCase } from '@/db/schema';
import { generateSecret, generateClientId, hashToken, encryptSigningKey } from '@/lib/api-signature';
import { assertSafeWebhookUrl } from '@/lib/ssrf-guard';
import { DomainError } from '@/lib/errors';

const ARGON_OPTS = { parallelism: 1, iterations: 2, memorySize: 19456, hashLength: 32 } as const;

async function hashSecret(plain: string): Promise<string> {
  const salt = randomBytes(16);
  return argon2id({ password: plain, salt, ...ARGON_OPTS, outputType: 'encoded' });
}

async function verifySecret(hash: string, plain: string): Promise<boolean> {
  try { return await argon2Verify({ password: plain, hash }); } catch { return false; }
}

export interface CreateAppInput {
  userId: string;
  name: string;
  scopes: string[];
  description?: string;
  useCase?: string;
  webhookUrl?: string;
  ipWhitelist?: string[];
}

export interface CreateAppResult {
  app: ApiApp;
  clientSecret: string;
  signingKey: string;
}

const VALID_SCOPES = new Set(['pix.receive', 'pix.send', 'boleto.manage', 'balance.read', 'transactions.read', 'profile.read']);

/** Aceita AnyDb (DB ou tx em andamento) — não abre transação própria (um único INSERT),
 *  então pode ser chamada de dentro da transação de outro caller (ex.: partner-accounts.ts). */
export async function createApp(db: AnyDb, input: CreateAppInput): Promise<CreateAppResult> {
  if (!input.name.trim()) throw new DomainError('nome do aplicativo é obrigatório', 'INVALID_NAME');
  const invalidScopes = input.scopes.filter(s => !VALID_SCOPES.has(s));
  if (invalidScopes.length > 0) throw new DomainError(`scopes inválidos: ${invalidScopes.join(', ')}`, 'INVALID_SCOPE');

  const encKey = process.env.APP_ENCRYPTION_KEY ?? '';
  if (!encKey) throw new DomainError('APP_ENCRYPTION_KEY não configurado', 'CONFIGURATION_ERROR');

  if (input.webhookUrl) await assertSafeWebhookUrl(input.webhookUrl);

  const clientId = generateClientId();
  const clientSecret = generateSecret();
  const signingKey = generateSecret();

  const [app] = await db.insert(apiApps).values({
    userId: input.userId,
    name: input.name.trim(),
    clientId,
    secretHash: await hashSecret(clientSecret),
    signingKeyHash: await encryptSigningKey(signingKey, encKey),
    scopes: input.scopes,
    description: input.description?.trim() || null,
    useCase: (input.useCase || null) as UseCase | null,
    webhookUrl: input.webhookUrl ?? null,
    ipWhitelist: input.ipWhitelist ?? [],
  }).returning();

  return { app, clientSecret, signingKey };
}

export async function listApps(db: DB, userId: string): Promise<ApiApp[]> {
  return db.select().from(apiApps).where(eq(apiApps.userId, userId));
}

export async function getApp(db: DB, appId: string, userId: string): Promise<ApiApp | null> {
  const [app] = await db.select().from(apiApps)
    .where(and(eq(apiApps.id, appId), eq(apiApps.userId, userId)));
  return app ?? null;
}

export async function updateApp(
  db: DB,
  appId: string,
  userId: string,
  patch: { name?: string; description?: string | null; useCase?: string | null; webhookUrl?: string | null; ipWhitelist?: string[]; scopes?: string[] },
): Promise<ApiApp> {
  if (patch.scopes) {
    const invalid = patch.scopes.filter(s => !VALID_SCOPES.has(s));
    if (invalid.length > 0) throw new DomainError(`scopes inválidos: ${invalid.join(', ')}`, 'INVALID_SCOPE');
  }
  if (patch.webhookUrl) await assertSafeWebhookUrl(patch.webhookUrl);
  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (patch.name !== undefined) updates.name = patch.name;
  if (patch.webhookUrl !== undefined) updates.webhookUrl = patch.webhookUrl;
  if (patch.ipWhitelist !== undefined) updates.ipWhitelist = patch.ipWhitelist;
  if (patch.scopes !== undefined) updates.scopes = patch.scopes;
  if (patch.useCase !== undefined) updates.useCase = patch.useCase;
  if (patch.description !== undefined) updates.description = patch.description;
  const [updated] = await db.update(apiApps)
    .set(updates)
    .where(and(eq(apiApps.id, appId), eq(apiApps.userId, userId)))
    .returning();
  if (!updated) throw new DomainError('aplicativo não encontrado', 'NOT_FOUND');
  return updated;
}

export async function toggleApp(db: DB, appId: string, userId: string): Promise<ApiApp> {
  const app = await getApp(db, appId, userId);
  if (!app) throw new DomainError('aplicativo não encontrado', 'NOT_FOUND');
  const [updated] = await db.update(apiApps)
    .set({ active: !app.active, updatedAt: new Date() })
    .where(eq(apiApps.id, appId))
    .returning();
  return updated;
}

export interface RollResult {
  app: ApiApp;
  clientSecret: string;
  signingKey: string;
}

export async function rollCredentials(db: DB, appId: string, userId: string): Promise<RollResult> {
  const encKey = process.env.APP_ENCRYPTION_KEY ?? '';
  if (!encKey) throw new DomainError('APP_ENCRYPTION_KEY não configurado', 'CONFIGURATION_ERROR');

  const clientSecret = generateSecret();
  const signingKey = generateSecret();
  const [app] = await db.update(apiApps)
    .set({
      secretHash: await hashSecret(clientSecret),
      signingKeyHash: await encryptSigningKey(signingKey, encKey),
      updatedAt: new Date(),
    })
    .where(and(eq(apiApps.id, appId), eq(apiApps.userId, userId)))
    .returning();
  if (!app) throw new DomainError('aplicativo não encontrado', 'NOT_FOUND');
  return { app, clientSecret, signingKey };
}

// TOKEN MANAGEMENT

const TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hora

export interface IssueTokenResult {
  accessToken: string;
  expiresIn: number;
}

export async function issueToken(
  db: DB,
  clientId: string,
  clientSecret: string,
): Promise<IssueTokenResult> {
  const [app] = await db.select().from(apiApps).where(eq(apiApps.clientId, clientId)).limit(1);
  if (!app) throw new DomainError('credenciais inválidas', 'UNAUTHORIZED');
  if (!app.active) throw new DomainError('aplicativo desativado', 'FORBIDDEN');

  const blocked = app.authBlockedUntil && app.authBlockedUntil > new Date();
  if (blocked) throw new DomainError('muitas tentativas falhas, aguarde', 'RATE_LIMITED');

  const valid = await verifySecret(app.secretHash, clientSecret);
  if (!valid) {
    const attempts = parseInt(app.failedAuthAttempts, 10) + 1;
    const patch: Record<string, unknown> = { failedAuthAttempts: String(attempts) };
    if (attempts >= 5) patch.authBlockedUntil = new Date(Date.now() + 5 * 60 * 1000);
    await db.update(apiApps).set(patch).where(eq(apiApps.id, app.id));
    throw new DomainError('credenciais inválidas', 'UNAUTHORIZED');
  }

  // Reset failed auth counter
  await db.update(apiApps)
    .set({ failedAuthAttempts: '0', authBlockedUntil: null })
    .where(eq(apiApps.id, app.id));

  const rawToken = generateSecret();
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);
  await db.insert(apiTokens).values({ appId: app.id, tokenHash: hashToken(rawToken), expiresAt });

  return { accessToken: rawToken, expiresIn: 3600 };
}

export async function consumeNonce(db: DB, nonce: string, appId: string): Promise<boolean> {
  const inserted = await db.insert(apiNonces)
    .values({ nonce, appId })
    .onConflictDoNothing({ target: apiNonces.nonce })
    .returning();
  return inserted.length > 0;
}

export async function cleanupOldNonces(db: DB): Promise<void> {
  const cutoff = new Date(Date.now() - 10 * 60 * 1000);
  await db.delete(apiNonces).where(lt(apiNonces.createdAt, cutoff));
}
