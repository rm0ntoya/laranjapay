import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { requireUserId } from '@/src/lib/session';
import { changePassword } from '@/src/services/auth';
import { DomainError } from '@/src/lib/errors';

export async function POST(req: Request) {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const payload = await req.json().catch(() => ({}));
  const senhaAtual = typeof payload?.senhaAtual === 'string' ? payload.senhaAtual : '';
  const novaSenha = typeof payload?.novaSenha === 'string' ? payload.novaSenha : '';

  try {
    await changePassword(db, userId, senhaAtual, novaSenha);
  } catch (err) {
    if (err instanceof DomainError) {
      const status = err.code === 'INVALID_CURRENT_PASSWORD' ? 401 : 400;
      return NextResponse.json({ error: err.message, code: err.code }, { status });
    }
    throw err;
  }

  return NextResponse.json({ ok: true });
}
