import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { signup } from '@/src/services/auth';
import { getSession } from '@/src/lib/session';
import { DomainError } from '@/src/lib/errors';

export async function POST(req: Request) {
  const body = await req.json();
  try {
    const user = await signup(db, body);
    const session = await getSession();
    session.userId = user.id;
    await session.save();
    return NextResponse.json({ id: user.id, email: user.email }, { status: 201 });
  } catch (err) {
    if (err instanceof DomainError) {
      const status = err.code === 'CONFLICT' ? 409 : 400;
      return NextResponse.json({ error: err.message, code: err.code }, { status });
    }
    if (err instanceof Error && err.name === 'ZodError') {
      return NextResponse.json({ error: 'dados inválidos' }, { status: 400 });
    }
    throw err;
  }
}
