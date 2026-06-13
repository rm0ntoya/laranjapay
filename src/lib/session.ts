import { getIronSession, type SessionOptions } from 'iron-session';
import { cookies } from 'next/headers';

export interface SessionData {
  userId?: string;
}

// SESSION_SECRET must be >= 32 chars (iron-session requirement for the encryption key).
const options: SessionOptions = {
  password: process.env.SESSION_SECRET!,
  cookieName: 'ultrapay_session',
  cookieOptions: {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 8,
  },
};

export async function getSession() {
  return getIronSession<SessionData>(await cookies(), options);
}

export async function requireUserId(): Promise<string> {
  const s = await getSession();
  if (!s.userId) throw new Error('UNAUTHENTICATED');
  return s.userId;
}
