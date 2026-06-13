import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { eq } from 'drizzle-orm';
import { users } from '@/src/db/schema';
import { requireUserId } from '@/src/lib/session';

export async function GET() {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }
  const [u] = await db.select({ k: users.kycStatus }).from(users).where(eq(users.id, userId));
  return NextResponse.json({ kycStatus: u?.k ?? 'pending' });
}
