import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { processCobrancaWebhook } from '@/src/services/cobranca';
import { NotFoundError } from '@/src/lib/errors';

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!process.env.BSPAY_WEBHOOK_TOKEN || token !== process.env.BSPAY_WEBHOOK_TOKEN) {
    return NextResponse.json({ error: 'not found' }, { status: 404 });
  }

  const payload = await req.json().catch(() => null);
  const body = payload?.requestBody;
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'json inválido' }, { status: 400 });

  if (body.transactionType === 'RECEIVEPIX') {
    try {
      await processCobrancaWebhook(db, {
        providerEventId: String(body.transactionId),
        externalId: String(body.external_id),
        status: String(body.status),
        contraparte: body.creditParty?.name,
      });
    } catch (err) {
      // cobrança desconhecida (ex: webhook de teste/retry da bspay) — ack mesmo assim
      // para evitar reenvios infinitos do provedor.
      if (!(err instanceof NotFoundError)) throw err;
    }
  }

  return NextResponse.json({ ok: true });
}
