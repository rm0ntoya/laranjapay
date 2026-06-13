import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { requireUserId } from '@/src/lib/session';
import { obterRelatorio, type Agrupamento } from '@/src/services/relatorios';
import { DomainError } from '@/src/lib/errors';

const AGRUPAMENTOS = new Set(['dia', 'semana', 'mes']);

export async function GET(req: Request) {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const url = new URL(req.url);
  const de = url.searchParams.get('de') ?? undefined;
  const ate = url.searchParams.get('ate') ?? undefined;
  const agrupamento = url.searchParams.get('agrupamento');

  if (agrupamento !== null && !AGRUPAMENTOS.has(agrupamento)) {
    return NextResponse.json({ error: 'agrupamento inválido' }, { status: 400 });
  }

  try {
    const result = await obterRelatorio(db, userId, {
      de, ate, agrupamento: (agrupamento ?? undefined) as Agrupamento | undefined,
    });
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof DomainError) return NextResponse.json({ error: err.message, code: err.code }, { status: 400 });
    throw err;
  }
}
