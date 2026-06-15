import { sealData, unsealData } from 'iron-session';

export interface SessionData {
  userId?: string;
}

const COOKIE = 'ultrapay_session';
const TTL = 60 * 60 * 8;

function password(): string {
  const p = process.env.SESSION_SECRET;
  if (!p || p.length < 32) throw new Error('SESSION_SECRET ausente ou < 32 chars');
  return p;
}

export async function sealSession(data: SessionData): Promise<string> {
  return sealData(data, { password: password(), ttl: TTL });
}

export async function unsealSession(sealed: string | undefined): Promise<SessionData> {
  if (!sealed) return {};
  try {
    return (await unsealData<SessionData>(sealed, { password: password(), ttl: TTL })) ?? {};
  } catch {
    return {};
  }
}

export async function getUserId(): Promise<string | undefined> {
  const { getCookie } = await import('@tanstack/react-start/server');
  return (await unsealSession(getCookie(COOKIE))).userId;
}

export async function requireUserId(): Promise<string> {
  const id = await getUserId();
  if (!id) throw new Error('UNAUTHENTICATED');
  return id;
}

export async function setSession(userId: string): Promise<void> {
  const { setCookie } = await import('@tanstack/react-start/server');
  setCookie(COOKIE, await sealSession({ userId }), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: TTL,
  });
}

export async function clearSession(): Promise<void> {
  const { deleteCookie } = await import('@tanstack/react-start/server');
  deleteCookie(COOKIE);
}
