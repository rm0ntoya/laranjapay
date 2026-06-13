import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { bspay } from '@/src/lib/bspay/instance';
import { requireUserId } from '@/src/lib/session';
import { criarCobranca } from '@/src/services/cobranca';
import { DomainError } from '@/src/lib/errors';

export async function POST(req: Request) {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const payload = await req.json().catch(() => ({}));
  const valorCents = Number(payload?.valorCents);
  const descricao = typeof payload?.descricao === 'string' ? payload.descricao : undefined;

  if (!Number.isInteger(valorCents) || valorCents <= 0) {
    return NextResponse.json({ error: 'valorCents deve ser um inteiro positivo' }, { status: 400 });
  }

  const postbackUrl = `${process.env.APP_URL}/api/webhooks/bspay/${process.env.BSPAY_WEBHOOK_TOKEN}`;

  try {
    const cob = await criarCobranca(db, bspay, { userId, valorCents, descricao, postbackUrl });
    return NextResponse.json({
      id: cob.id,
      valorBaseCents: cob.valorBaseCents,
      taxaCents: cob.taxaCents,
      liquidoCents: cob.liquidoCents,
      qrCode: cob.qrCode,
      status: cob.status,
      expiresAt: cob.expiresAt,
    }, { status: 201 });
  } catch (err) {
    if (err instanceof DomainError) return NextResponse.json({ error: err.message }, { status: 400 });
    throw err;
  }
}
