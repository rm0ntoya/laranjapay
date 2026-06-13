import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { requireUserId } from '@/src/lib/session';
import { marcarComoLida } from '@/src/services/notificacoes';
import { NotFoundError } from '@/src/lib/errors';

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const { id } = await params;
  try {
    const notificacao = await marcarComoLida(db, userId, id);
    return NextResponse.json(notificacao);
  } catch (err) {
    if (err instanceof NotFoundError) return NextResponse.json({ error: err.message }, { status: 404 });
    throw err;
  }
}
