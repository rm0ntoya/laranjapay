import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { bspay } from '@/src/lib/bspay/instance';
import { requireUserId } from '@/src/lib/session';
import { criarEnvio } from '@/src/services/envio';
import {
  DomainError, NotVerifiedError, SecurityKeyError, SecurityKeyLockedError,
} from '@/src/lib/errors';

const PIX_KEY_TYPES = new Set(['cpf', 'cnpj', 'email', 'phone', 'random']);

export async function POST(req: Request) {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const payload = await req.json().catch(() => ({}));
  const amountCents = Number(payload?.amountCents);
  const pixKey = payload?.pixKey;
  const pixKeyType = payload?.pixKeyType;
  const recipientName = payload?.recipientName;
  const securityKey = payload?.securityKey;
  const idempotencyKey = payload?.idempotencyKey;

  if (
    !Number.isInteger(amountCents) || amountCents <= 0
    || typeof pixKey !== 'string'
    || typeof pixKeyType !== 'string' || !PIX_KEY_TYPES.has(pixKeyType)
    || typeof recipientName !== 'string'
    || typeof securityKey !== 'string'
    || typeof idempotencyKey !== 'string' || !idempotencyKey
  ) {
    return NextResponse.json({ error: 'payload inválido' }, { status: 400 });
  }

  try {
    const result = await criarEnvio(db, bspay, {
      userId, amountCents,
      pixKey, pixKeyType: pixKeyType as 'cpf' | 'cnpj' | 'email' | 'phone' | 'random',
      recipientName, securityKey, idempotencyKey,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof SecurityKeyLockedError) return NextResponse.json({ error: err.message, code: err.code }, { status: 423 });
    if (err instanceof SecurityKeyError) return NextResponse.json({ error: err.message, code: err.code }, { status: 401 });
    if (err instanceof NotVerifiedError) return NextResponse.json({ error: err.message, code: err.code }, { status: 403 });
    if (err instanceof DomainError) return NextResponse.json({ error: err.message, code: err.code }, { status: 422 });
    throw err;
  }
}
