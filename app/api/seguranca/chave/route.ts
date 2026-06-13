import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/src/db/client';
import { users } from '@/src/db/schema';
import { requireUserId } from '@/src/lib/session';
import { hashPassword, verifyPassword } from '@/src/services/auth';
import { setSecurityKey } from '@/src/services/security-key';
import { DomainError } from '@/src/lib/errors';

export async function POST(req: Request) {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const payload = await req.json().catch(() => ({}));
  const password = typeof payload?.password === 'string' ? payload.password : '';
  const key = typeof payload?.key === 'string' ? payload.key : '';

  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user) {
    await hashPassword('dummy-to-equalize-timing'); // mitiga timing side-channel (sessão de usuário inexistente)
    return NextResponse.json({ error: 'senha incorreta' }, { status: 401 });
  }
  if (!(await verifyPassword(user.passwordHash, password))) {
    return NextResponse.json({ error: 'senha incorreta' }, { status: 401 });
  }

  try {
    await setSecurityKey(db, userId, key);
  } catch (err) {
    if (err instanceof DomainError) return NextResponse.json({ error: err.message }, { status: 400 });
    throw err;
  }

  return NextResponse.json({ ok: true });
}
