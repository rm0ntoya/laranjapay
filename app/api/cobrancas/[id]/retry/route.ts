import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { bspay } from '@/src/lib/bspay/instance';
import { requireUserId } from '@/src/lib/session';
import { retryCobrancaQrCode } from '@/src/services/cobranca';
import { DomainError, NotFoundError } from '@/src/lib/errors';

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const { id } = await params;

  try {
    const cob = await retryCobrancaQrCode(db, bspay, { id, userId });
    return NextResponse.json({
      id: cob.id,
      status: cob.status,
      valorBaseCents: cob.valorBaseCents,
      taxaCents: cob.taxaCents,
      liquidoCents: cob.liquidoCents,
      qrCode: cob.qrCode,
      expiresAt: cob.expiresAt,
      paidAt: cob.paidAt,
    });
  } catch (err) {
    if (err instanceof NotFoundError) return NextResponse.json({ error: err.message }, { status: 404 });
    if (err instanceof DomainError) return NextResponse.json({ error: err.message }, { status: 409 });
    throw err;
  }
}
