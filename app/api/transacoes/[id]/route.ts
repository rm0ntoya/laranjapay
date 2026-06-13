import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { requireUserId } from '@/src/lib/session';
import { obterTransacao } from '@/src/services/extrato';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const { id } = await params;
  const tx = await obterTransacao(db, userId, id);
  if (!tx) return NextResponse.json({ error: 'transação não encontrada' }, { status: 404 });

  return NextResponse.json(tx);
}
