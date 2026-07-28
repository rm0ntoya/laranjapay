import { randomBytes } from 'node:crypto';
import { and, desc, eq, ne } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { lovableAccounts, type LovableAccount } from '@/db/schema';
import { DomainError, NotFoundError } from '@/lib/errors';
import type { LovableUser } from '@/lib/lovable/client';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;

export interface ContaResumo {
  id: string;
  email: string;
  name: string | null;
  accessExpiresAt: Date | null;
  source: 'manual' | 'sale';
  status: 'active' | 'failed' | 'deleted';
  failureReason: string | null;
  /** true = alguém já logou e o dispositivo ficou preso a esta conta, para sempre. */
  deviceBound: boolean;
  lastSeenAt: Date | null;
  createdAt: Date;
}

/** Senha aleatória de 16 caracteres base64url (96 bits). `randomBytes`, nunca Math.random. */
export function gerarSenha(): string {
  return randomBytes(12).toString('base64url');
}

function toResumo(row: LovableAccount, remoto?: LovableUser | null): ContaResumo {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    accessExpiresAt: remoto ? remoto.accessExpiresAt : row.accessExpiresAt,
    source: row.source,
    status: row.status,
    failureReason: row.failureReason,
    deviceBound: remoto ? remoto.deviceId !== null : false,
    lastSeenAt: remoto?.lastSeenAt ?? null,
    createdAt: row.createdAt,
  };
}

/** Carrega a conta GARANTINDO que ela pertence a `userId`. Toda operação passa por aqui:
 *  a Lambda não autoriza nada, a posse é responsabilidade exclusiva deste lado. */
async function carregarPropria(db: DB, userId: string, id: string): Promise<LovableAccount> {
  const [row] = await db.select().from(lovableAccounts)
    .where(and(eq(lovableAccounts.id, id), eq(lovableAccounts.userId, userId)));
  if (!row) throw new NotFoundError('conta Lovable não encontrada');
  return row;
}

export interface CriarContaArgs {
  userId: string;
  email: string;
  name?: string | null;
  /** ausente/null = gera uma senha aleatória */
  password?: string | null;
  /** null = vitalício */
  accessDays: number | null;
}

export async function criarConta(
  db: DB,
  args: CriarContaArgs,
): Promise<{ conta: ContaResumo; password: string }> {
  const email = args.email.trim().toLowerCase();
  if (!EMAIL_RE.test(email)) throw new DomainError('e-mail inválido', 'INVALID_EMAIL');
  if (args.password != null && args.password.length < MIN_PASSWORD) {
    throw new DomainError('a senha precisa ter no mínimo 8 caracteres', 'WEAK_PASSWORD');
  }
  if (args.accessDays !== null && (!Number.isInteger(args.accessDays) || args.accessDays < 1 || args.accessDays > 36500)) {
    throw new DomainError('dias de acesso inválidos (1 a 36500, ou vitalício)', 'INVALID_ACCESS_DAYS');
  }

  const password = args.password ?? gerarSenha();

  // A Lambda vem primeiro: se ela recusar (e-mail duplicado, fora do ar), nada é gravado
  // e o usuário pode tentar de novo sem lixo no banco.
  const { adminCreateUser } = await import('@/lib/lovable/client');
  const remoto = await adminCreateUser({
    email, name: args.name ?? null, password, accessDays: args.accessDays,
  });

  const [row] = await db.insert(lovableAccounts).values({
    userId: args.userId,
    lovableUserId: remoto.id,
    // guardamos o e-mail que o dono pediu (já validado/normalizado acima), não o que a
    // Lambda ecoou de volta — evita que a listagem mostre um e-mail diferente do digitado.
    email,
    name: remoto.name,
    accessExpiresAt: remoto.accessExpiresAt,
    accessDays: args.accessDays,
    source: 'manual',
    status: 'active',
  }).returning();

  return { conta: toResumo(row, remoto), password };
}

/** Lista as contas do dono, enriquecidas com o estado real da Lambda.
 *  `stale: true` = a Lambda não respondeu; devolvemos o espelho local e a UI avisa
 *  que a validade pode estar desatualizada. Listar nunca estoura por isso. */
export async function listarContas(
  db: DB,
  userId: string,
): Promise<{ contas: ContaResumo[]; stale: boolean }> {
  const rows = await db.select().from(lovableAccounts)
    .where(and(eq(lovableAccounts.userId, userId), ne(lovableAccounts.status, 'deleted')))
    .orderBy(desc(lovableAccounts.createdAt));

  const ids = rows.map((r) => r.lovableUserId).filter((v): v is string => v !== null);
  let remotos = new Map<string, LovableUser>();
  let stale = false;
  if (ids.length > 0) {
    try {
      const { adminListUsers } = await import('@/lib/lovable/client');
      remotos = new Map((await adminListUsers(ids)).map((u) => [u.id, u]));
    } catch {
      stale = true;
    }
  }

  return {
    contas: rows.map((r) => toResumo(r, r.lovableUserId ? remotos.get(r.lovableUserId) : null)),
    stale,
  };
}

/** `accessDays: null` = tornar vitalícia. */
export async function estenderAcesso(
  db: DB,
  args: { userId: string; id: string; accessDays: number | null },
): Promise<ContaResumo> {
  const row = await carregarPropria(db, args.userId, args.id);
  if (!row.lovableUserId) throw new DomainError('conta ainda não provisionada', 'LOVABLE_NOT_PROVISIONED');
  if (args.accessDays !== null && (!Number.isInteger(args.accessDays) || args.accessDays < 1 || args.accessDays > 36500)) {
    throw new DomainError('dias de acesso inválidos (1 a 36500, ou vitalício)', 'INVALID_ACCESS_DAYS');
  }

  const { adminPatchUser } = await import('@/lib/lovable/client');
  const remoto = await adminPatchUser(
    row.lovableUserId,
    args.accessDays === null ? { lifetime: true } : { accessDays: args.accessDays },
  );

  const [updated] = await db.update(lovableAccounts)
    .set({ accessExpiresAt: remoto.accessExpiresAt, accessDays: args.accessDays, updatedAt: new Date() })
    .where(eq(lovableAccounts.id, row.id)).returning();
  return toResumo(updated, remoto);
}

/** Libera a conta para o próximo dispositivo que logar. É o único jeito de destravar
 *  alguém que trocou de máquina — o vínculo é permanente por design. */
export async function desvincularDispositivo(
  db: DB,
  args: { userId: string; id: string },
): Promise<ContaResumo> {
  const row = await carregarPropria(db, args.userId, args.id);
  if (!row.lovableUserId) throw new DomainError('conta ainda não provisionada', 'LOVABLE_NOT_PROVISIONED');

  const { adminPatchUser } = await import('@/lib/lovable/client');
  const remoto = await adminPatchUser(row.lovableUserId, { unbindDevice: true });
  return toResumo(row, remoto);
}

/** Apaga na Lambda e marca `deleted` localmente — a linha fica como histórico da venda
 *  (o pagamento no extrato aponta para ela) mas some da listagem. */
export async function deletarConta(db: DB, args: { userId: string; id: string }): Promise<void> {
  const row = await carregarPropria(db, args.userId, args.id);
  if (row.lovableUserId) {
    const { adminDeleteUser } = await import('@/lib/lovable/client');
    await adminDeleteUser(row.lovableUserId);
  }
  await db.update(lovableAccounts)
    .set({ status: 'deleted', updatedAt: new Date() })
    .where(eq(lovableAccounts.id, row.id));
}
