import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { verifyWebhookSignature } from '@/src/lib/didit/client';
import { processKycWebhook } from '@/src/services/kyc';

export async function POST(req: Request) {
  const raw = await req.text(); // corpo BRUTO — não usar req.json() antes de verificar
  const signature = req.headers.get('x-signature') ?? '';
  const timestamp = Number(req.headers.get('x-timestamp') ?? '0');

  const valid = verifyWebhookSignature({
    rawBody: raw, signature, timestamp, secret: process.env.DIDIT_WEBHOOK_SECRET!,
  });
  if (!valid) return NextResponse.json({ error: 'assinatura inválida' }, { status: 401 });

  let payload: Record<string, unknown>;
  try { payload = JSON.parse(raw); } catch { return NextResponse.json({ error: 'json inválido' }, { status: 400 }); }

  // só tratamos eventos de sessão KYC
  if (payload?.webhook_type === 'status.updated' && payload?.session_kind !== 'business') {
    await processKycWebhook(db, {
      eventId: String(payload.event_id),
      vendorData: String(payload.vendor_data),
      status: String(payload.status),
      sessionId: String(payload.session_id),
      decision: summarizeDecision(payload.decision),
    });
  }
  return NextResponse.json({ ok: true }); // 200 sempre que autêntico (evita retries desnecessários)
}

/** Guarda só um resumo do decision (sem documento/PII sensível). */
function summarizeDecision(decision: unknown) {
  if (!decision || typeof decision !== 'object') return null;
  const d = decision as Record<string, unknown>;
  return {
    idVerified: Array.isArray(d.id_verifications) ? d.id_verifications.length > 0 : undefined,
    amlFlags: Array.isArray(d.aml_screenings) ? d.aml_screenings.length : undefined,
  };
}
