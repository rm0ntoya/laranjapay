import { randomBytes } from 'node:crypto';
import { and, desc, eq, ne, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { lovableAccounts, linkPayments, paymentLinks, linkPlans, cobrancas, type LovableAccount } from '@/db/schema';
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
    email: remoto.email,
    name: remoto.name,
    accessExpiresAt: remoto.accessExpiresAt,
    accessDays: args.accessDays,
    source: 'manual',
    status: 'active',
  }).returning();

  // Best-effort, igual à venda: manda a credencial completa + botão de download
  // da extensão pro e-mail da conta criada. A conta já existe e a senha já é
  // devolvida na tela mesmo assim — falha de envio não desfaz nada, só loga.
  try {
    await entregarCredencial(db, {
      to: remoto.email, buyerName: remoto.name, password, accessExpiresAt: remoto.accessExpiresAt,
    });
  } catch (e) {
    console.error('[lovable] e-mail de credencial (criação manual) falhou', e);
  }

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

interface DadosVenda {
  sellerId: string;
  payerEmail: string | null;
  payerName: string | null;
  accessDays: number | null;
}

async function lerVenda(db: DB, linkPaymentId: string): Promise<DadosVenda | null> {
  const [row] = await db
    .select({
      sellerId: paymentLinks.userId,
      payerEmail: linkPayments.payerEmail,
      payerName: linkPayments.payerName,
      accessDays: linkPlans.lovableAccessDays,
    })
    .from(linkPayments)
    .innerJoin(paymentLinks, eq(linkPayments.paymentLinkId, paymentLinks.id))
    .leftJoin(linkPlans, eq(linkPayments.planId, linkPlans.id))
    .where(eq(linkPayments.id, linkPaymentId))
    .limit(1);
  return row ?? null;
}

/** Envia o email de credencial. Isolado para o reenvio reaproveitar. */
async function entregarCredencial(
  db: DB,
  args: { to: string; buyerName: string | null; password: string; accessExpiresAt: Date | null },
): Promise<void> {
  const { getLovableSettings } = await import('@/services/platform-settings');
  const { extensionUrl } = await getLovableSettings(db);
  const { sendLovableCredentialEmail } = await import('@/lib/email/send');
  await sendLovableCredentialEmail(args.to, {
    email: args.to,
    password: args.password,
    accessExpiresAt: args.accessExpiresAt,
    extensionUrl,
    buyerName: args.buyerName,
  });
}

/** Provisiona a conta comprada por um pagamento de link.
 *
 *  NUNCA lança: é chamada de dentro do handler de webhook, depois do crédito no saldo
 *  do vendedor. Falhar aqui não pode fazer o provedor reentregar o webhook nem desfazer
 *  o pagamento. Erro vira uma linha `status='failed'` que o vendedor reenvia pelo painel.
 *
 *  Idempotente por `unique(link_payment_id)`: webhook duplicado não cria segunda conta.
 *
 *  Dois estágios distintos, com dois tipos de falha diferentes:
 *  1. Criar a conta na Lambda. Se falhar, NADA foi criado remotamente — a linha `failed`
 *     pode ser reenviada recriando do zero (`reenviarProvisionamento` sem `lovableUserId`).
 *  2. Enviar o email de credencial. Se falhar AQUI, a conta JÁ EXISTE na Lambda e já foi
 *     gravada localmente como `active` — marcar `failed` é um UPDATE da MESMA linha (nunca
 *     um insert com onConflictDoNothing, que seria no-op porque a linha já existe). Isso
 *     evita "pagou e não recebeu nada" de forma silenciosa. */
export async function provisionarVenda(db: DB, args: { linkPaymentId: string }): Promise<void> {
  try {
    const existente = await db.select({ id: lovableAccounts.id }).from(lovableAccounts)
      .where(eq(lovableAccounts.linkPaymentId, args.linkPaymentId));
    if (existente.length > 0) return;

    const venda = await lerVenda(db, args.linkPaymentId);
    if (!venda) return;

    if (!venda.payerEmail) {
      await db.insert(lovableAccounts).values({
        userId: venda.sellerId, email: '(sem e-mail)', accessDays: venda.accessDays,
        source: 'sale', status: 'failed', failureReason: 'pagador sem e-mail no checkout',
        linkPaymentId: args.linkPaymentId,
      }).onConflictDoNothing();
      return;
    }

    const password = gerarSenha();
    let remoto;
    try {
      const { adminCreateUser } = await import('@/lib/lovable/client');
      remoto = await adminCreateUser({
        email: venda.payerEmail, name: venda.payerName, password, accessDays: venda.accessDays,
      });
    } catch (e) {
      const motivo = e instanceof DomainError ? `${e.code}: ${e.message}` : String(e);
      console.error('[lovable] criação da conta falhou', args.linkPaymentId, motivo);
      await db.insert(lovableAccounts).values({
        userId: venda.sellerId, email: venda.payerEmail, name: venda.payerName,
        accessDays: venda.accessDays, source: 'sale', status: 'failed',
        failureReason: motivo, linkPaymentId: args.linkPaymentId,
      }).onConflictDoNothing();
      return;
    }

    const [row] = await db.insert(lovableAccounts).values({
      userId: venda.sellerId,
      lovableUserId: remoto.id,
      email: remoto.email,
      name: remoto.name,
      accessExpiresAt: remoto.accessExpiresAt,
      accessDays: venda.accessDays,
      source: 'sale',
      status: 'active',
      linkPaymentId: args.linkPaymentId,
    }).onConflictDoNothing().returning();

    try {
      await entregarCredencial(db, {
        to: venda.payerEmail, buyerName: venda.payerName,
        password, accessExpiresAt: remoto.accessExpiresAt,
      });
    } catch (e) {
      const motivo = e instanceof Error ? e.message : String(e);
      console.error('[lovable] envio do e-mail falhou (conta já criada)', args.linkPaymentId, motivo);
      if (row) {
        await db.update(lovableAccounts)
          .set({ status: 'failed', failureReason: `email não entregue: ${motivo}`, updatedAt: new Date() })
          .where(eq(lovableAccounts.id, row.id));
      }
    }
  } catch (e) {
    // Qualquer outra falha (leitura de banco nos passos acima, por exemplo) também não
    // pode escapar — isto roda dentro do handler de webhook.
    console.error('[lovable] provisionamento falhou de forma inesperada', args.linkPaymentId, String(e));
  }
}

/** Retenta uma venda que ficou `failed`.
 *
 *  Dois casos bem diferentes:
 *  - `lovableUserId` é null: o create original nunca chegou a existir na Lambda (falhou
 *    antes de qualquer coisa remota). Cria do zero com senha nova.
 *  - `lovableUserId` já existe: a conta FOI criada na Lambda, só o email de entrega falhou
 *    depois. Não há rota na Lambda pra "trocar senha"/"reenviar senha" (só
 *    access_days/lifetime/is_active/unbind_device — ver lambda/index.mjs) e a senha
 *    original nunca foi persistida em lugar nenhum (por design: nunca gravamos senha em
 *    texto claro). Reenviar aqui uma senha nova por email SEM atualizar a Lambda entregaria
 *    uma credencial que não funciona. A única forma de sincronizar é apagar a conta órfã
 *    (o comprador nunca recebeu senha válida, então nunca conseguiu logar — não há vínculo
 *    de dispositivo real a perder) e recriar do zero com senha nova, mesmo fluxo do caso
 *    sem `lovableUserId`. */
export async function reenviarProvisionamento(
  db: DB,
  args: { userId: string; id: string },
): Promise<ContaResumo> {
  const row = await carregarPropria(db, args.userId, args.id);
  if (row.status !== 'failed') throw new DomainError('esta conta não está pendente', 'LOVABLE_NOT_FAILED');
  if (!row.email || row.email === '(sem e-mail)') {
    throw new DomainError('o pagador não deixou e-mail; entre em contato com ele', 'LOVABLE_NO_EMAIL');
  }

  if (row.lovableUserId) {
    const { adminDeleteUser } = await import('@/lib/lovable/client');
    await adminDeleteUser(row.lovableUserId);
  }

  const password = gerarSenha();
  const { adminCreateUser } = await import('@/lib/lovable/client');
  const remoto = await adminCreateUser({
    email: row.email, name: row.name, password, accessDays: row.accessDays,
  });

  // Grava o novo vínculo remoto JÁ AQUI, antes de tentar o email: se o envio falhar
  // depois, a linha continua `failed` (não vira `active` sem credencial entregue), mas
  // não perdemos a referência ao `lovableUserId` novo — senão a conta ficaria órfã na
  // Lambda, sem nenhuma linha local apontando pra ela, e um reenvio futuro não saberia
  // que precisa deletá-la primeiro.
  await db.update(lovableAccounts)
    .set({ lovableUserId: remoto.id, accessExpiresAt: remoto.accessExpiresAt, updatedAt: new Date() })
    .where(eq(lovableAccounts.id, row.id));

  await entregarCredencial(db, {
    to: row.email, buyerName: row.name, password, accessExpiresAt: remoto.accessExpiresAt,
  });

  const [updated] = await db.update(lovableAccounts).set({
    status: 'active',
    failureReason: null,
    updatedAt: new Date(),
  }).where(eq(lovableAccounts.id, row.id)).returning();

  return toResumo(updated, remoto);
}

export interface LinkLovableResumo {
  id: string;
  slug: string;
  title: string;
  amountCents: number;
  accessDays: number | null;
  vendas: number;
  recebidoCents: number;
}

/** Links de revenda do usuário: são os payment_links cujo plano entrega conta Lovable.
 *  `recebidoCents` soma o LÍQUIDO já creditado (bruto - taxa da plataforma). */
export async function listarLinksLovable(db: DB, userId: string): Promise<LinkLovableResumo[]> {
  const rows = await db
    .select({
      id: paymentLinks.id,
      slug: paymentLinks.slug,
      title: paymentLinks.title,
      amountCents: linkPlans.amountCents,
      accessDays: linkPlans.lovableAccessDays,
      vendas: sql<number>`count(${linkPayments.id}) filter (where ${linkPayments.status} = 'paid')`,
      recebidoCents: sql<number>`coalesce(sum(${cobrancas.liquidoCents}) filter (where ${linkPayments.status} = 'paid'), 0)`,
    })
    .from(paymentLinks)
    .innerJoin(linkPlans, eq(linkPlans.linkId, paymentLinks.id))
    .leftJoin(linkPayments, eq(linkPayments.paymentLinkId, paymentLinks.id))
    .leftJoin(cobrancas, eq(linkPayments.cobrancaId, cobrancas.id))
    .where(and(eq(paymentLinks.userId, userId), eq(linkPlans.deliveryType, 'lovable_account')))
    .groupBy(paymentLinks.id, linkPlans.amountCents, linkPlans.lovableAccessDays)
    .orderBy(desc(paymentLinks.createdAt));

  return rows.map((r) => ({
    id: r.id, slug: r.slug, title: r.title,
    amountCents: r.amountCents ?? 0,
    accessDays: r.accessDays,
    vendas: Number(r.vendas),
    recebidoCents: Number(r.recebidoCents),
  }));
}
