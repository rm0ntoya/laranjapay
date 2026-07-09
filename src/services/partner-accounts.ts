import { randomBytes, createHash } from 'node:crypto';
import { and, eq, gt, isNull, or } from 'drizzle-orm';
import { z } from 'zod';
import type { DB } from '@/db/client';
import { users, contas, accountSetupTokens, type User } from '@/db/schema';
import { hashPassword, isValidCNPJ } from '@/services/auth';
import { createApp } from '@/services/api-apps';
import { isValidCPF, normalizeCPF } from '@/domain/cpf';
import { normalizeUsername, validateUsername } from '@/domain/username';
import { ConflictError, DomainError } from '@/lib/errors';

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 dias

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

export interface CreatePartnerAccountInput {
  partnerUserId: string;
  email: string;
  cpf: string;
  fullName: string;
  username?: string;
  whatsapp?: string;
}

export interface CreatePartnerAccountResult {
  userId: string;
  email: string;
  username: string;
  // Token em claro do link de setup — existe SÓ na memória desta chamada.
  // Usado internamente para montar o link do email de setup e devolvido aqui
  // apenas para os testes (impossível recuperar o token em claro depois, só
  // o hash fica no banco). O endpoint HTTP (Task 4) NUNCA deve incluir este
  // campo na resposta JSON para o cliente da API — o link já foi enviado por
  // email; expor o token na resposta HTTP permitiria a qualquer chamador da
  // API assumir a conta do titular sem ele nunca ter recebido o email.
  setupToken: string;
  app: { clientId: string; clientSecret: string; signingKey: string };
}

/** Gera username a partir do email quando não informado; sufixo aleatório em colisão. */
async function resolveUsername(db: DB, requested: string | undefined, email: string): Promise<string> {
  const base = normalizeUsername(requested ?? email.split('@')[0]);
  const candidate = validateUsername(base).ok ? base : `user${randomBytes(3).toString('hex')}`;
  const [clash] = await db.select({ id: users.id }).from(users).where(eq(users.username, candidate));
  if (!clash) return candidate;
  // slice(0, 14) + 6 chars hex = 20, dentro do limite de validateUsername (3-20).
  return `${candidate.slice(0, 14)}${randomBytes(3).toString('hex')}`;
}

/**
 * Cria uma conta LaranjaPay nova em nome de um titular real, disparada por uma
 * conta parceira habilitada (`users.partnerEnabled`). A conta nasce com senha
 * aleatória descartada (não-logável), `kycStatus: 'pending'` e um app de API
 * com credenciais já emitidas. Um token de setup single-use é gerado e o link
 * é enviado por email ao titular para que ele defina a senha real.
 */
export async function createPartnerAccount(db: DB, input: CreatePartnerAccountInput): Promise<CreatePartnerAccountResult> {
  const [partner] = await db.select({ enabled: users.partnerEnabled }).from(users).where(eq(users.id, input.partnerUserId));
  if (!partner?.enabled) throw new DomainError('conta não habilitada como parceiro', 'PARTNER_NOT_ENABLED');

  const docDigits = input.cpf.replace(/\D/g, '');
  const isCnpj = docDigits.length === 14;
  if (isCnpj ? !isValidCNPJ(docDigits) : !isValidCPF(input.cpf)) {
    throw new DomainError('CPF/CNPJ inválido', 'INVALID_CPF');
  }
  const cpf = isCnpj ? docDigits : normalizeCPF(input.cpf);
  const email = input.email.toLowerCase();
  if (!z.string().email().safeParse(email).success) throw new DomainError('email inválido', 'INVALID_EMAIL');
  if (!input.fullName.trim()) throw new DomainError('nome completo é obrigatório', 'INVALID_NAME');

  const username = await resolveUsername(db, input.username, email);

  const existing = await db.select({ id: users.id }).from(users)
    .where(or(eq(users.email, email), eq(users.cpf, cpf)));
  if (existing.length > 0) throw new ConflictError('email ou CPF já cadastrado');

  // Senha impossível: 32 bytes aleatórios hasheados e descartados — a senha em claro
  // nunca é logada, retornada, nem armazenada em lugar nenhum além deste hash. A conta
  // fica não-logável até completeAccountSetup definir a senha real.
  const passwordHash = await hashPassword(randomBytes(32).toString('hex'));

  // Token de setup: só o hash SHA-256 vai pro banco. `setupToken` (claro) vive só
  // no escopo desta função — usado abaixo para montar o link do email e devolvido
  // no retorno apenas para permitir que os testes exerçam o fluxo completo (ver
  // comentário em CreatePartnerAccountResult sobre por que o endpoint HTTP não deve
  // repassar esse campo).
  const setupToken = randomBytes(32).toString('hex');

  // TUDO numa única transação: insert de user+conta, createApp e insert do token de setup.
  // createApp (api-apps.ts) faz um único db.insert sem abrir transação própria, então aceita
  // `tx` no lugar de `db` sem risco de nested transaction — confirmado lendo o código-fonte.
  // Isso evita o estado quebrado do Crítico 3: se createApp falhar (ex.: APP_ENCRYPTION_KEY
  // ausente) ou o insert do token falhar, o rollback desfaz também o insert de user/conta —
  // nenhuma linha "presa" com email/CPF ocupando o UNIQUE constraint sem app/token.
  let user: User;
  let appResult: Awaited<ReturnType<typeof createApp>>;
  try {
    ({ user, appResult } = await db.transaction(async (tx) => {
      const [u] = await tx.insert(users).values({
        email, cpf, passwordHash, username,
        fullName: input.fullName.trim(),
        whatsapp: input.whatsapp,
        createdByPartnerId: input.partnerUserId,
      }).returning();
      await tx.insert(contas).values({ userId: u.id });

      // App de API do novo user — todos os scopes: o gate de KYC já impede cashout
      // até o titular completar o setup (assertKycApproved em api-cashout/envio).
      const app = await createApp(tx, {
        userId: u.id,
        name: 'Integração (via parceiro)',
        scopes: ['pix.receive', 'pix.send', 'balance.read', 'transactions.read', 'profile.read'],
      });

      await tx.insert(accountSetupTokens).values({
        userId: u.id,
        tokenHash: sha256(setupToken),
        expiresAt: new Date(Date.now() + TOKEN_TTL_MS),
      });

      return { user: u, appResult: app };
    }));
  } catch (err) {
    // race com outro createPartnerAccount concorrente: unique constraint do banco pega
    // o que o SELECT acima perdeu — mesmo padrão de signup() em auth.ts.
    if (err instanceof Error && 'code' in err && err.code === '23505') {
      throw new ConflictError('email ou CPF já cadastrado');
    }
    throw err;
  }

  // Email de setup, best-effort, fora da transação (mesmo padrão do welcome email em
  // signup(): falha de SMTP não pode derrubar a criação da conta).
  try {
    const { sendPartnerAccountSetupEmail } = await import('@/lib/email/send');
    const appUrl = process.env.APP_URL ?? 'https://www.laranja.site';
    const setupUrl = `${appUrl}/configurar-conta?token=${setupToken}`;
    await sendPartnerAccountSetupEmail(user.email, user.fullName ?? user.username ?? 'Usuário', setupUrl);
  } catch (err) {
    console.error('[createPartnerAccount] falha ao enviar email de setup', String(err));
  }

  return {
    userId: user.id, email: user.email, username: user.username!,
    setupToken,
    app: { clientId: appResult.app.clientId, clientSecret: appResult.clientSecret, signingKey: appResult.signingKey },
  };
}

export async function validateSetupToken(db: DB, token: string): Promise<{ userId: string; email: string; fullName: string | null }> {
  const [row] = await db.select().from(accountSetupTokens).where(and(
    eq(accountSetupTokens.tokenHash, sha256(token)),
    isNull(accountSetupTokens.usedAt),
    gt(accountSetupTokens.expiresAt, new Date()),
  ));
  if (!row) throw new DomainError('link inválido ou expirado', 'INVALID_SETUP_TOKEN');
  const [u] = await db.select({ email: users.email, fullName: users.fullName }).from(users).where(eq(users.id, row.userId));
  if (!u) throw new DomainError('link inválido ou expirado', 'INVALID_SETUP_TOKEN');
  return { userId: row.userId, email: u.email, fullName: u.fullName };
}

export async function completeAccountSetup(db: DB, token: string, password: string): Promise<{ userId: string }> {
  if (password.length < 8) throw new DomainError('senha deve ter ao menos 8 caracteres', 'INVALID_PASSWORD');
  const passwordHash = await hashPassword(password);
  const tokenHash = sha256(token);

  // A checagem de single-use precisa ser atômica: o UPDATE condicional abaixo (WHERE
  // usedAt IS NULL AND expiresAt > now) É a fonte de verdade de "token é válido", dentro
  // da MESMA transação que atualiza a senha do user. `validateSetupToken` (usado por outra
  // rota só para CONSULTAR, sem consumir) faz uma leitura separada fora de transação — usar
  // seu resultado aqui para decidir se prossegue abriria uma janela de corrida: duas chamadas
  // concorrentes com o mesmo token válido passariam ambas na leitura antes de qualquer commit
  // de `usedAt`, e as duas prosseguiriam com a troca de senha (a última a commitar "vence"
  // silenciosamente). Com o UPDATE condicional + `.returning()`, apenas a primeira chamada a
  // commitar consegue afetar uma linha; a segunda recebe 0 linhas e falha.
  const userId = await db.transaction(async (tx) => {
    const [consumed] = await tx.update(accountSetupTokens)
      .set({ usedAt: new Date() })
      .where(and(
        eq(accountSetupTokens.tokenHash, tokenHash),
        isNull(accountSetupTokens.usedAt),
        gt(accountSetupTokens.expiresAt, new Date()),
      ))
      .returning({ userId: accountSetupTokens.userId });
    if (!consumed) throw new DomainError('link inválido ou expirado', 'INVALID_SETUP_TOKEN');

    await tx.update(users).set({
      passwordHash,
      emailVerified: true, // chegou pelo link enviado ao próprio email
      emailVerifiedAt: new Date(),
    }).where(eq(users.id, consumed.userId));

    return consumed.userId;
  });
  return { userId };
}
