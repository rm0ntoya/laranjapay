import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { requireUserId } from '@/src/lib/session';
import { atualizarContato, excluirContato } from '@/src/services/contatos';
import { DomainError, NotFoundError } from '@/src/lib/errors';

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const { id } = await params;
  const payload = await req.json().catch(() => ({}));
  const nome = typeof payload?.nome === 'string' ? payload.nome : undefined;
  const banco = typeof payload?.banco === 'string' || payload?.banco === null ? payload.banco : undefined;

  try {
    const contato = await atualizarContato(db, userId, id, { nome, banco });
    return NextResponse.json(contato);
  } catch (err) {
    if (err instanceof NotFoundError) return NextResponse.json({ error: err.message }, { status: 404 });
    if (err instanceof DomainError) return NextResponse.json({ error: err.message, code: err.code }, { status: 400 });
    throw err;
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const { id } = await params;
  try {
    await excluirContato(db, userId, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof NotFoundError) return NextResponse.json({ error: err.message }, { status: 404 });
    throw err;
  }
}
