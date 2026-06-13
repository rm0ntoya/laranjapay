import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { eq } from 'drizzle-orm';
import { users } from '@/src/db/schema';
import { startKyc } from '@/src/services/kyc';
import { didit } from '@/src/lib/didit/instance';
import { requireUserId } from '@/src/lib/session';

export async function POST() {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const [u] = await db.select().from(users).where(eq(users.id, userId));
  const r = await startKyc(db, didit, { userId, email: u?.email, appUrl: process.env.APP_URL! });
  if (r.alreadyApproved) return NextResponse.json({ alreadyApproved: true });
  return NextResponse.json({ url: r.url });
}
