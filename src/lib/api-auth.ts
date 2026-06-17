import { hashToken } from './api-signature';
import type { DB } from '@/db/client';
import { apiTokens, apiApps, type ApiApp } from '@/db/schema';
import { eq, and, gt } from 'drizzle-orm';

export interface AuthedApp {
  app: ApiApp;
  tokenId: string;
}

export async function verifyBearerToken(
  db: DB,
  authHeader: string | null,
): Promise<AuthedApp | null> {
  if (!authHeader?.startsWith('Bearer ')) return null;
  const raw = authHeader.slice(7).trim();
  if (!raw) return null;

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

  return { app: row.app, tokenId: row.token.id };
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
