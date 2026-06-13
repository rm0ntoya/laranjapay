import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { login } from '@/src/services/auth';
import { getSession } from '@/src/lib/session';
import { criarNotificacao } from '@/src/services/notificacoes';

export async function POST(req: Request) {
  const { email, password } = await req.json();
  const user = await login(db, email, password);
  if (!user) {
    return NextResponse.json({ error: 'credenciais inválidas' }, { status: 401 });
  }
  const session = await getSession();
  session.userId = user.id;
  await session.save();

  await criarNotificacao(db, user.id, {
    tipo: 'novo_login',
    titulo: 'Novo login detectado',
    mensagem: 'Detectamos um novo login na sua conta. Se não foi você, troque sua senha imediatamente em Configurações > Segurança.',
  });

  return NextResponse.json({ id: user.id, email: user.email });
}
