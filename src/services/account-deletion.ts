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
 * Ordem importa: senha é reconferida ANTES de abrir a transação — se ela falhar, nada é escrito.
 * O gate de saldo + a anonimização + a revogação de tokens rodam DENTRO de uma única transação
 * (ver abaixo) — se o saldo estiver > 0, a transação lança e faz ROLLBACK de tudo, então a conta
 * fica exatamente como estava (nenhuma escrita parcial).
 */
export async function deleteAccount(db: DB, userId: string, password: string): Promise<void> {
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  // Defensivo: userId vem de um JWT mobile válido (verifyBearerToken já garantiu a assinatura),
  // então este caso só ocorre se a conta foi apagada por outro caminho entre a emissão do token
  // e esta chamada — não deveria acontecer na prática, mas não deve derrubar com erro não tratado.
  if (!user) throw new DomainError('usuário não encontrado', 'NOT_FOUND');

  const passwordOk = await verifyPassword(user.passwordHash, password);
  if (!passwordOk) throw new DomainError('senha incorreta', 'INVALID_CREDENTIALS');

  // Gate de saldo + anonimização + revogação de refresh tokens numa ÚNICA transação, com
  // `SELECT ... FOR UPDATE` travando a linha de `contas` como PRIMEIRA operação — mesmo padrão de
  // `solicitarSaque` em affiliate-withdrawal.ts. O saldo é lido de novo AQUI DENTRO (não é o
  // mesmo read de antes movido pra cá) — é essa releitura, sob lock, que fecha a janela contra
  // QUALQUER outro caller que também adquira `FOR UPDATE` nesta linha logo no início da sua
  // própria transação (ex.: `solicitarSaque`).
  //
  // LIMITAÇÃO RESIDUAL CONHECIDA (aceita, não é TODO): isso NÃO fecha a janela contra
  // `creditCashIn`/`debitCashOut` em ledger.ts — as funções que de fato movimentam saldo em
  // eventos reais de PIX (cash-in/cash-out/webhook). Duas lacunas concretas:
  //   1. Nenhuma das duas checa `users.status` — o `UPDATE contas` final delas é incondicional
  //      (incremento/decremento relativo), então não existe guarda que rejeite escrever numa
  //      conta já suspensa.
  //   2. Elas só adquirem lock de linha em `contas` no seu ÚLTIMO statement (o `UPDATE contas`
  //      final), não no início da transação — antes disso rodam vários passos sem lock (INSERT em
  //      `transacoes`, SELECT solto em `contas`, INSERT em `ledger_entries`).
  // Como o `SELECT ... FOR UPDATE` daqui é o PRIMEIRO statement desta transação (rápido) enquanto
  // o lock de `creditCashIn`/`debitCashOut` é adquirido vários statements depois, esta transação
  // tende a vencer a corrida e liberar o lock antes que a outra sequer tente adquiri-lo — nesse
  // caso o `UPDATE contas` da outra prossegue destravado DEPOIS do commit daqui, creditando uma
  // conta já suspensa/anonimizada. Não é um edge case remoto dado esse desalinhamento de timing.
  // Fechar isso de verdade exigiria `creditCashIn`/`debitCashOut` checarem `users.status` sob o
  // próprio lock — fora do escopo deste fix (funções centrais de movimentação de dinheiro, usadas
  // por cash-in/cash-out/transferência/webhook; mudar sua checagem/locking merece task própria com
  // regressão completa em todos os callers, não um ajuste pontual aqui).
  await db.transaction(async (tx) => {
    const [conta] = await tx.select().from(contas).where(eq(contas.userId, userId)).for('update');
    // saldoDisponivelCents é o TOTAL (sempre = saldoOnlyupCents + saldoGgpixCents, ver comentário
    // em src/db/schema/contas.ts) — é o campo certo pra gate de "tem algum dinheiro parado".
    if (conta && conta.saldoDisponivelCents > 0) {
      throw new DomainError('Saque seu saldo antes de excluir a conta.', 'BALANCE_NOT_ZERO');
    }

    await tx.update(users)
      .set({
        status: 'suspended',
        email: `deleted+${userId}@laranja.site`,
        fullName: 'Conta excluída',
      })
      .where(eq(users.id, userId));

    // Idempotente, mesmo se o usuário nunca tinha sessão mobile aberta.
    await revokeAllRefreshTokens(tx, userId);
  });

  // desconectarWhatsapp fica DE PROPÓSITO fora da transação acima: é uma chamada de rede pro
  // serviço EC2 (até 10s de timeout, ver AbortSignal.timeout em user-whatsapp.ts) e não deve
  // segurar o lock de linha de `contas` (nem a conexão do pool, que já é pequena — ver
  // src/db/client.ts) pelo tempo de um round-trip HTTP externo. Como o commit acima já
  // aconteceu, a conta já está anonimizada/suspensa e o saldo já foi conferido com segurança —
  // a única coisa que pode falhar daqui pra frente é o desligamento best-effort da sessão
  // WhatsApp, que não deve reverter a deleção já efetivada.
  //
  // desconectarWhatsapp é um no-op seguro se o usuário nunca conectou número próprio (ver
  // `if (!row) return;` em src/services/user-whatsapp.ts) — não precisa checar antes de chamar.
  // Best-effort: uma falha de rede no serviço EC2 do WhatsApp não pode bloquear uma deleção de
  // conta já efetivada — mesmo padrão best-effort usado pros envios de email em
  // mobile-auth-flows.ts.
  try {
    await desconectarWhatsapp(db, userId);
  } catch (err) {
    console.error('[account-deletion] falha ao desconectar sessão WhatsApp', String(err));
  }
}
