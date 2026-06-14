import { notFound } from 'next/navigation';
import { db } from '@/src/db/client';
import { requireUserId } from '@/src/lib/session';
import { getCobranca } from '@/src/services/cobranca';
import { CobrancaStatus } from './cobranca-status';

export default async function ReceberCobrancaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let userId: string;
  try { userId = await requireUserId(); }
  catch { notFound(); }

  const cob = await getCobranca(db, { id, userId });
  if (!cob) notFound();

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col items-center justify-center gap-6 p-4 lg:p-8">
      <CobrancaStatus initial={{
        id: cob.id,
        status: cob.status,
        valorBaseCents: cob.valorBaseCents,
        liquidoCents: cob.liquidoCents,
        qrCode: cob.qrCode,
        expiresAt: cob.expiresAt.toISOString(),
        paidAt: cob.paidAt ? cob.paidAt.toISOString() : null,
      }} />
    </main>
  );
}
