import { hashToken } from './api-signature';
import type { DB } from '@/db/client';
import { apiTokens, apiApps, type ApiApp } from '@/db/schema';
import { eq, and, gt } from 'drizzle-orm';
import { verifyMobileAccessToken } from '@/services/mobile-auth';

/** Autenticado via token opaco de API app (server-to-server, fluxo original). */
export interface AuthedApp {
  kind: 'api_app';
  app: ApiApp;
  tokenId: string;
}

/** Autenticado via JWT do app mobile (Plano 3, Task 4). Não tem `app`/scopes reais de API app —
 *  mobile é o próprio usuário logado, com acesso total à própria conta (`scopes: 'ALL'` é um
 *  marcador, não uma lista de scope granular como em AuthedApp). */
export interface AuthedMobile {
  kind: 'mobile';
  userId: string;
  scopes: 'ALL';
}

export type Authed = AuthedApp | AuthedMobile;

/** Verifica o header Authorization: Bearer <token>, aceitando os DOIS formatos que o v2 da API
 *  suporta hoje:
 *  1. JWT mobile (3 partes separadas por '.', claims { sub, typ: 'mobile', exp }) — emitido por
 *     POST /api/v2/auth/login (src/services/mobile-auth.ts). Verificação stateless via
 *     MOBILE_JWT_SECRET, sem round-trip ao banco.
 *  2. Token opaco de API app (string hex aleatória) — fluxo ORIGINAL, inalterado: lookup por
 *     hash em api_tokens/api_apps. Ver regression test em api-auth.test.ts garantindo que este
 *     caminho continua idêntico após a extensão do mobile.
 *  Um token com 3 partes separadas por '.' que NÃO decodifica como JWT mobile válido (assinatura
 *  errada, expirado, typ diferente) cai no fluxo 2 (que vai falhar o lookup e retornar null) —
 *  não há ambiguidade real porque tokens opacos são hex puro e nunca contêm '.'. */
export async function verifyBearerToken(
  db: DB,
  authHeader: string | null,
): Promise<Authed | null> {
  if (!authHeader?.startsWith('Bearer ')) return null;
  const raw = authHeader.slice(7).trim();
  if (!raw) return null;

  if (raw.split('.').length === 3) {
    const claims = await verifyMobileAccessToken(raw);
    if (claims) return { kind: 'mobile', userId: claims.sub, scopes: 'ALL' };
  }

  const tokenHash = hashToken(raw);
  const now = new Date();

  const [row] = await db
    .select({ token: apiTokens, app: apiApps })
    .from(apiTokens)
    .innerJoin(apiApps, eq(apiTokens.appId, apiApps.id))
    .where(
      and(
        eq(apiTokens.tokenHash, tokenHash),
        gt(apiTokens.expiresAt, now),
      ),
    )
    .limit(1);

  if (!row || row.token.revokedAt) return null;
  if (!row.app.active) return null;

  return { kind: 'api_app', app: row.app, tokenId: row.token.id };
}

export function parseBasicAuth(
  authHeader: string | null,
): { clientId: string; clientSecret: string } | null {
  if (!authHeader?.startsWith('Basic ')) return null;
  try {
    const decoded = Buffer.from(authHeader.slice(6), 'base64').toString('utf-8');
    const colon = decoded.indexOf(':');
    if (colon < 1) return null;
    return {
      clientId: decoded.slice(0, colon),
      clientSecret: decoded.slice(colon + 1),
    };
  } catch {
    return null;
  }
}

export function requireScope(app: ApiApp, scope: string): boolean {
  return app.scopes.includes(scope);
}

export function extractClientIp(request: Request): string {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    request.headers.get('x-real-ip') ??
    '0.0.0.0'
  );
}

export function isIpAllowed(app: ApiApp, ip: string): boolean {
  if (!app.ipWhitelist || app.ipWhitelist.length === 0) return true;
  return app.ipWhitelist.includes(ip);
}
