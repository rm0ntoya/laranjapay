import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { requireUserId } from '@/src/lib/session';
import { listarTickets, criarTicket } from '@/src/services/suporte';
import { DomainError } from '@/src/lib/errors';

export async function GET() {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const list = await listarTickets(db, userId);
  return NextResponse.json(list);
}

export async function POST(req: Request) {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const payload = await req.json().catch(() => ({}));
  const assunto = typeof payload?.assunto === 'string' ? payload.assunto : '';
  const descricao = typeof payload?.descricao === 'string' ? payload.descricao : '';

  try {
    const ticket = await criarTicket(db, userId, { assunto, descricao });
    return NextResponse.json(ticket);
  } catch (err) {
    if (err instanceof DomainError) return NextResponse.json({ error: err.message, code: err.code }, { status: 400 });
    throw err;
  }
}
