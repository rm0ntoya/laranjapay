import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { requireUserId } from '@/src/lib/session';
import { listarTransacoes } from '@/src/services/extrato';
import { DomainError } from '@/src/lib/errors';
import type { Transacao } from '@/src/db/schema';

const DIRECOES = new Set(['cash_in', 'cash_out']);
const ESTADOS = new Set([
  'pending_payment', 'processing', 'confirmed', 'completed', 'failed', 'rejected', 'expired',
]);

export async function GET(req: Request) {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const url = new URL(req.url);
  const direcao = url.searchParams.get('direcao');
  const estado = url.searchParams.get('estado');
  const de = url.searchParams.get('de') ?? undefined;
  const ate = url.searchParams.get('ate') ?? undefined;
  const busca = url.searchParams.get('busca') ?? undefined;
  const limitParam = url.searchParams.get('limit');
  const offsetParam = url.searchParams.get('offset');

  if (direcao !== null && !DIRECOES.has(direcao)) {
    return NextResponse.json({ error: 'direção inválida' }, { status: 400 });
  }
  if (estado !== null && !ESTADOS.has(estado)) {
    return NextResponse.json({ error: 'estado inválido' }, { status: 400 });
  }

  try {
    const result = await listarTransacoes(db, userId, {
      direcao: (direcao ?? undefined) as Transacao['direcao'] | undefined,
      estado: (estado ?? undefined) as Transacao['estado'] | undefined,
      de, ate, busca,
      limit: limitParam ? Number(limitParam) : undefined,
      offset: offsetParam ? Number(offsetParam) : undefined,
    });
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof DomainError) return NextResponse.json({ error: err.message, code: err.code }, { status: 400 });
    throw err;
  }
}
