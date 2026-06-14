import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { requireUserId } from '@/src/lib/session';
import { obterResumoDashboard } from '@/src/services/dashboard';

export async function GET() {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const resumo = await obterResumoDashboard(db, userId);
  return NextResponse.json(resumo);
}
