import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { requireUserId } from '@/src/lib/session';
import { listarNotificacoes, contarNaoLidas } from '@/src/services/notificacoes';

export async function GET() {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const [items, naoLidas] = await Promise.all([
    listarNotificacoes(db, userId),
    contarNaoLidas(db, userId),
  ]);
  return NextResponse.json({ items, naoLidas });
}
