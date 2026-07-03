import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { users, contas } from '@/db/schema';
import { verifyPassword } from '@/services/auth';
import { revokeAllRefreshTokens } from '@/services/mobile-auth';
import { desconectarWhatsapp } from '@/services/user-whatsapp';
import { DomainError } from '@/lib/errors';

/**
 * Deleção de conta (Plano 4, Task 0.2 — obrigatório pra publicação na Play Store: toda app que
 * lida com dado financeiro precisa oferecer um caminho de "excluir conta" dentro do próprio app).
 *
 * NUNCA apaga `transacoes`/`ledger_entries`/`cobrancas` — retenção contábil/LGPD art. 16 exige
 * manter o histórico financeiro mesmo após o encerramento da conta. O que este fluxo faz é
 * ANONIMIZAR + SUSPENDER: `users.status` vira 'suspended' (mesmo enum já usado por outras rotas
 * de suspensão — sem migration nova), o email é substituído por um placeholder único
 * (`deleted+<userId>@laranja.site`, sempre único porque userId é único, o que respeita a unique
 * constraint de `users.email` sem precisar liberar a coluna) e o nome vira 'Conta excluída'. As
 * linhas em `contas`/`transacoes`/`ledger_entries`/`cobrancas` continuam intactas.
 *
 * Ordem importa: senha é reconferida e o saldo é checado ANTES de qualquer mutação — se qualquer
 * uma dessas duas checagens falhar, a conta fica exatamente como estava (nenhuma escrita parcial).
 */
export async function deleteAccount(db: DB, userId: string, password: string): Promise<void> {
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  // Defensivo: userId vem de um JWT mobile válido (verifyBearerToken já garantiu a assinatura),
  // então este caso só ocorre se a conta foi apagada por outro caminho entre a emissão do token
  // e esta chamada — não deveria acontecer na prática, mas não deve derrubar com erro não tratado.
  if (!user) throw new DomainError('usuário não encontrado', 'NOT_FOUND');

  const passwordOk = await verifyPassword(user.passwordHash, password);
  if (!passwordOk) throw new DomainError('senha incorreta', 'INVALID_CREDENTIALS');

  const [conta] = await db.select().from(contas).where(eq(contas.userId, userId));
  // saldoDisponivelCents é o TOTAL (sempre = saldoOnlyupCents + saldoGgpixCents, ver comentário
  // em src/db/schema/contas.ts) — é o campo certo pra gate de "tem algum dinheiro parado".
  if (conta && conta.saldoDisponivelCents > 0) {
    throw new DomainError('Saque seu saldo antes de excluir a conta.', 'BALANCE_NOT_ZERO');
  }

  await db.update(users)
    .set({
      status: 'suspended',
      email: `deleted+${userId}@laranja.site`,
      fullName: 'Conta excluída',
    })
    .where(eq(users.id, userId));

  // Idempotente, mesmo se o usuário nunca tinha sessão mobile aberta.
  await revokeAllRefreshTokens(db, userId);

  // desconectarWhatsapp é um no-op seguro se o usuário nunca conectou número próprio (ver
  // `if (!row) return;` em src/services/user-whatsapp.ts) — não precisa checar antes de chamar.
  // Best-effort: uma falha de rede no serviço EC2 do WhatsApp não pode bloquear uma deleção de
  // conta já efetivada (a anonimização acima já aconteceu) — mesmo padrão best-effort usado pros
  // envios de email em mobile-auth-flows.ts.
  try {
    await desconectarWhatsapp(db, userId);
  } catch (err) {
    console.error('[account-deletion] falha ao desconectar sessão WhatsApp', String(err));
  }
}
