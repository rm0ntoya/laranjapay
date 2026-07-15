import { and, eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { asaasCustomers as asaasCustomersTable, users } from '@/db/schema';
import type { AsaasCustomersClient, AsaasPayer } from '@/lib/payments/asaas/customers';
import { getWalletSettings, isAsaasSandboxEnabled } from '@/services/platform-settings';
import { DomainError, NotFoundError } from '@/lib/errors';

export type AsaasPayerInput = AsaasPayer;

/** Grupo Asaas dos customers "Cliente Fixo" (o próprio usuário LaranjaPay). */
export const ASAAS_FIXED_GROUP = 'ClienteLaranjaPay';

function normalizeDoc(raw: string): string {
  return raw.replace(/\D/g, '');
}

async function getOwner(db: DB, userId: string) {
  const [u] = await db
    .select({
      id: users.id,
      username: users.username,
      fullName: users.fullName,
      cpf: users.cpf,
      email: users.email,
      asaasCustomerId: users.asaasCustomerId,
      asaasCustomerIdSandbox: users.asaasCustomerIdSandbox,
    })
    .from(users)
    .where(eq(users.id, userId));
  if (!u) throw new NotFoundError('usuário não encontrado');
  return u;
}

function groupNameFor(owner: { id: string; username: string | null }): string {
  return owner.username ?? `user-${owner.id.slice(0, 8)}`;
}

/** Ambiente ativo quando o caller não informa: mesmo toggle que decide a apiKey em instance.ts. */
async function resolveSandbox(db: DB, sandbox: boolean | undefined): Promise<boolean> {
  return sandbox ?? (await isAsaasSandboxEnabled(db));
}

/** Grava no cache; corrida com outra execução é resolvida com ON CONFLICT DO NOTHING + re-select. */
async function cacheCustomer(
  db: DB,
  ownerUserId: string,
  payer: AsaasPayerInput,
  cpfCnpj: string,
  asaasCustomerId: string,
  sandbox: boolean,
): Promise<string> {
  await db
    .insert(asaasCustomersTable)
    .values({ ownerUserId, cpfCnpj, asaasCustomerId, sandbox, name: payer.name, email: payer.email ?? null })
    .onConflictDoNothing();
  const [row] = await db
    .select({ id: asaasCustomersTable.asaasCustomerId })
    .from(asaasCustomersTable)
    .where(
      and(
        eq(asaasCustomersTable.ownerUserId, ownerUserId),
        eq(asaasCustomersTable.cpfCnpj, cpfCnpj),
        eq(asaasCustomersTable.sandbox, sandbox),
      ),
    );
  return row?.id ?? asaasCustomerId;
}

/**
 * Resolve o customer Asaas de um pagador (spec §7.1 — abordagem A):
 * cache local → busca na Asaas por (cpfCnpj, grupo) → cria. Nunca duplica no cache.
 * Cache é por ambiente (sandbox/produção); `sandbox` omitido = toggle atual.
 */
export async function ensureAsaasCustomer(
  db: DB,
  client: AsaasCustomersClient,
  ownerUserId: string,
  payer: AsaasPayerInput,
  sandbox?: boolean,
): Promise<string> {
  const cpfCnpj = normalizeDoc(payer.cpfCnpj);
  const sb = await resolveSandbox(db, sandbox);

  const [cached] = await db
    .select({ id: asaasCustomersTable.asaasCustomerId })
    .from(asaasCustomersTable)
    .where(
      and(
        eq(asaasCustomersTable.ownerUserId, ownerUserId),
        eq(asaasCustomersTable.cpfCnpj, cpfCnpj),
        eq(asaasCustomersTable.sandbox, sb),
      ),
    );
  if (cached) return cached.id;

  const owner = await getOwner(db, ownerUserId);
  const groupName = groupNameFor(owner);

  const found = await client.find({ cpfCnpj, groupName });
  if (found) return cacheCustomer(db, ownerUserId, payer, cpfCnpj, found, sb);

  const created = await client.create({ ...payer, cpfCnpj }, groupName, undefined);
  return cacheCustomer(db, ownerUserId, payer, cpfCnpj, created, sb);
}

/**
 * Customer do PRÓPRIO usuário (Cliente Fixo). Backfill lazy (spec §7.2): coluna null →
 * busca por externalReference (user.id) → cria no grupo fixo → grava coluna.
 * Coluna é por ambiente (asaas_customer_id / asaas_customer_id_sandbox).
 */
export async function ensureOwnAsaasCustomer(
  db: DB,
  client: AsaasCustomersClient,
  userId: string,
  sandbox?: boolean,
): Promise<string> {
  const sb = await resolveSandbox(db, sandbox);
  const owner = await getOwner(db, userId);
  const existing = sb ? owner.asaasCustomerIdSandbox : owner.asaasCustomerId;
  if (existing) return existing;

  let customerId: string | null = null;
  try {
    customerId = await client.find({ externalReference: owner.id });
    if (!customerId) {
      customerId = await client.create(
        { name: owner.fullName ?? 'Cliente LaranjaPay', cpfCnpj: owner.cpf, email: owner.email },
        ASAAS_FIXED_GROUP,
        owner.id,
      );
    }
  } catch (err) {
    console.error('[asaas] backfill de customer próprio falhou', { userId, err: String(err) });
    throw new DomainError(
      'Não foi possível preparar sua conta na carteira Asaas. Tente novamente em instantes.',
      'ASAAS_CUSTOMER_UNAVAILABLE',
    );
  }

  await db
    .update(users)
    .set(sb ? { asaasCustomerIdSandbox: customerId } : { asaasCustomerId: customerId })
    .where(eq(users.id, userId));
  return customerId;
}

/**
 * Árvore de decisão da cobrança Asaas (spec §7.3): payer informado sempre vence;
 * sem payer, Cliente Fixo (se habilitado); senão ASAAS_PAYER_REQUIRED.
 */
export async function resolveAsaasCustomerId(
  db: DB,
  client: AsaasCustomersClient,
  ownerUserId: string,
  payer: AsaasPayerInput | undefined,
): Promise<string> {
  const sandbox = await isAsaasSandboxEnabled(db);
  if (payer) return ensureAsaasCustomer(db, client, ownerUserId, payer, sandbox);

  const settings = await getWalletSettings(db);
  if (!settings.asaasClienteFixoEnabled) {
    throw new DomainError(
      'Esta carteira exige os dados do pagador: envie name e cpf_cnpj (email e phone opcionais).',
      'ASAAS_PAYER_REQUIRED',
    );
  }
  return ensureOwnAsaasCustomer(db, client, ownerUserId, sandbox);
}

/**
 * Provisão best-effort no signup (spec §7.2). NUNCA lança: falha vira log e a
 * coluna fica null (backfill lazy resolve depois). Sem ASAAS_API_KEY o client
 * é o mock — cria id fake, inofensivo em dev.
 */
export async function provisionAsaasCustomerOnSignup(
  db: DB,
  client: AsaasCustomersClient,
  user: { id: string; fullName: string | null; cpf: string; email: string },
): Promise<void> {
  try {
    const sandbox = await isAsaasSandboxEnabled(db);
    const existing = await client.find({ externalReference: user.id });
    const customerId =
      existing ??
      (await client.create(
        { name: user.fullName ?? 'Cliente LaranjaPay', cpfCnpj: user.cpf, email: user.email },
        ASAAS_FIXED_GROUP,
        user.id,
      ));
    await db
      .update(users)
      .set(sandbox ? { asaasCustomerIdSandbox: customerId } : { asaasCustomerId: customerId })
      .where(eq(users.id, user.id));
  } catch (err) {
    console.error('[asaas] signup customer falhou (segue sem bloquear)', { userId: user.id, err: String(err) });
  }
}
