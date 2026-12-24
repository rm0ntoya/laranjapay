import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from './admin.functions';
import { authMiddleware } from '@/lib/auth-middleware';

/** Impersonação de suporte: o admin entra na conta do usuário para ver exatamente o que ele
 *  vê (painel, vendas, saldo), sem precisar da senha.
 *
 *  Como a sessão passa a ter `userId` = usuário e `impersonatorId` = admin, o app inteiro se
 *  comporta como o usuário **sem nenhuma alteração nos outros services**. Efeito colateral
 *  importante e desejado: `adminMiddleware` chama `assertAdmin(userId)` com o id do usuário
 *  impersonado, então enquanto a impersonação está ativa o admin NÃO consegue usar rotas de
 *  admin. Para voltar, `pararImpersonationFn`.
 *
 *  Rastreabilidade: início e fim entram no audit log com o admin real como ator. */

export const impersonarUsuarioFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ userId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { users } = await import('@/db/schema');
    const { eq } = await import('drizzle-orm');
    const { adminAudit, getAdminRole } = await import('@/services/admin/access');
    const { startImpersonation } = await import('@/lib/session');
    const { DomainError } = await import('@/lib/errors');
    const db = getDb();

    const [alvo] = await db
      .select({ id: users.id, email: users.email, fullName: users.fullName, role: users.role })
      .from(users)
      .where(eq(users.id, data.userId));
    if (!alvo) throw new DomainError('usuário não encontrado', 'NOT_FOUND');

    // Um admin entrar na conta de OUTRO admin transformaria suporte em escalada de
    // privilégio lateral, e o log ficaria ambíguo sobre quem fez o quê. Bloqueado.
    if (alvo.role === 'admin') {
      throw new DomainError('não é possível acessar a conta de outro admin', 'FORBIDDEN_TARGET');
    }
    if (alvo.id === context.adminUserId) {
      throw new DomainError('você já está na sua própria conta', 'FORBIDDEN_TARGET');
    }
    // Defesa em profundidade: o middleware já garantiu isto, mas a impersonação é sensível
    // demais para depender de uma única checagem.
    if ((await getAdminRole(db, context.adminUserId)) !== 'admin') {
      throw new DomainError('apenas admins podem acessar contas de usuários', 'FORBIDDEN');
    }

    await adminAudit(db, {
      actorUserId: context.adminUserId,
      action: 'admin.impersonate.start',
      resource: `${alvo.id} (${alvo.email})`,
      ip: context.ip, userAgent: context.userAgent, result: 'success',
    });

    // Só troca o cookie depois do audit: se o log falhar, a impersonação não começa.
    await startImpersonation(alvo.id, context.adminUserId);

    return { ok: true as const, userId: alvo.id, email: alvo.email, nome: alvo.fullName };
  });

/** Sai da impersonação e volta para a conta do admin.
 *
 *  NÃO usa `adminMiddleware` de propósito: durante a impersonação a sessão é a do usuário
 *  comum, então exigir admin aqui deixaria o admin preso dentro da conta alheia. A
 *  autorização vem do próprio cookie selado, que só o servidor consegue escrever. */
export const pararImpersonationFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getSession, stopImpersonation } = await import('@/lib/session');
    const { adminAudit } = await import('@/services/admin/access');

    const sessao = await getSession();
    if (!sessao.impersonatorId) return { ok: false as const, motivo: 'nao_impersonando' };

    const adminUserId = sessao.impersonatorId;
    const usuarioVisualizado = context.userId;
    const restaurado = await stopImpersonation();

    try {
      await adminAudit(getDb(), {
        actorUserId: adminUserId,
        action: 'admin.impersonate.stop',
        resource: usuarioVisualizado,
        result: 'success',
      });
    } catch (e) {
      // O cookie já voltou ao admin; falhar o log não pode prender ninguém na conta alheia.
      console.error('[impersonate] audit de saída falhou', e);
    }

    return { ok: true as const, adminUserId: restaurado };
  });

/** Estado da impersonação para o banner. Público entre usuários autenticados: devolve apenas
 *  se a sessão atual é impersonada e o e-mail de quem está sendo visto — dados que quem já
 *  está dentro da sessão enxerga de qualquer forma. */
export const getImpersonationStatusFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getSession } = await import('@/lib/session');
    const sessao = await getSession();
    if (!sessao.impersonatorId) return { impersonando: false as const };

    const { getDb } = await import('@/lib/server/db.server');
    const { users } = await import('@/db/schema');
    const { eq } = await import('drizzle-orm');
    const db = getDb();

    const [alvo] = await db
      .select({ email: users.email, fullName: users.fullName })
      .from(users)
      .where(eq(users.id, context.userId));

    return {
      impersonando: true as const,
      usuarioEmail: alvo?.email ?? null,
      usuarioNome: alvo?.fullName ?? null,
    };
  });
