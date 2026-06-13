import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { requireUserId } from '@/src/lib/session';
import { getCobranca } from '@/src/services/cobranca';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const { id } = await params;
  const cob = await getCobranca(db, { id, userId });
  if (!cob) return NextResponse.json({ error: 'não encontrada' }, { status: 404 });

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
}
