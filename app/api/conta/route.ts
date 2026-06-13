import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/src/db/client';
import { contas } from '@/src/db/schema';
import { requireUserId } from '@/src/lib/session';
import { aMax } from '@/src/domain/fee/fee-engine';
import { DEFAULT_FEE_CONFIG } from '@/src/domain/fee/fee-config';

export async function GET() {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const [conta] = await db.select().from(contas).where(eq(contas.userId, userId));
  const saldo = conta?.saldoDisponivelCents ?? 0;

  return NextResponse.json({
    saldoDisponivelCents: saldo,
    dailyLimitCents: conta?.dailyLimitCents ?? 0,
    aMaxCents: aMax(saldo, DEFAULT_FEE_CONFIG.cashOut),
  });
}
