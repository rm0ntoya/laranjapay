import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { requireUserId } from '@/src/lib/session';
import { listarContatos, salvarContato } from '@/src/services/contatos';
import { DomainError } from '@/src/lib/errors';

export async function GET() {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const list = await listarContatos(db, userId);
  return NextResponse.json(list);
}

export async function POST(req: Request) {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const payload = await req.json().catch(() => ({}));
  const nome = typeof payload?.nome === 'string' ? payload.nome : '';
  const pixKey = typeof payload?.pixKey === 'string' ? payload.pixKey : '';
  const pixKeyType = typeof payload?.pixKeyType === 'string' ? payload.pixKeyType : '';
  const banco = typeof payload?.banco === 'string' ? payload.banco : null;

  try {
    const contato = await salvarContato(db, userId, { nome, pixKey, pixKeyType: pixKeyType as never, banco });
    return NextResponse.json(contato);
  } catch (err) {
    if (err instanceof DomainError) return NextResponse.json({ error: err.message, code: err.code }, { status: 400 });
    throw err;
  }
}
