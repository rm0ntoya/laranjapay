import { and, eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { asaasCustomers as asaasCustomersTable, users } from '@/db/schema';
import type { AsaasCustomersClient, AsaasPayer } from '@/lib/payments/asaas/customers';
import { getWalletSettings } from '@/services/platform-settings';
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
    })
    .from(users)
    .where(eq(users.id, userId));
  if (!u) throw new NotFoundError('usuário não encontrado');
  return u;
}

function groupNameFor(owner: { id: string; username: string | null }): string {
  return owner.username ?? `user-${owner.id.slice(0, 8)}`;
}

/** Grava no cache; corrida com outra execução é resolvida com ON CONFLICT DO NOTHING + re-select. */
async function cacheCustomer(
  db: DB,
  ownerUserId: string,
  payer: AsaasPayerInput,
  cpfCnpj: string,
  asaasCustomerId: string,
): Promise<string> {
  await db
    .insert(asaasCustomersTable)
    .values({ ownerUserId, cpfCnpj, asaasCustomerId, name: payer.name, email: payer.email ?? null })
    .onConflictDoNothing();
  const [row] = await db
    .select({ id: asaasCustomersTable.asaasCustomerId })
    .from(asaasCustomersTable)
    .where(and(eq(asaasCustomersTable.ownerUserId, ownerUserId), eq(asaasCustomersTable.cpfCnpj, cpfCnpj)));
  return row?.id ?? asaasCustomerId;
}

/**
 * Resolve o customer Asaas de um pagador (spec §7.1 — abordagem A):
 * cache local → busca na Asaas por (cpfCnpj, grupo) → cria. Nunca duplica no cache.
 */
export async function ensureAsaasCustomer(
  db: DB,
  client: AsaasCustomersClient,
  ownerUserId: string,
  payer: AsaasPayerInput,
): Promise<string> {
  const cpfCnpj = normalizeDoc(payer.cpfCnpj);

  const [cached] = await db
    .select({ id: asaasCustomersTable.asaasCustomerId })
    .from(asaasCustomersTable)
    .where(and(eq(asaasCustomersTable.ownerUserId, ownerUserId), eq(asaasCustomersTable.cpfCnpj, cpfCnpj)));
  if (cached) return cached.id;

  const owner = await getOwner(db, ownerUserId);
  const groupName = groupNameFor(owner);

  const found = await client.find({ cpfCnpj, groupName });
  if (found) return cacheCustomer(db, ownerUserId, payer, cpfCnpj, found);

  const created = await client.create({ ...payer, cpfCnpj }, groupName, undefined);
  return cacheCustomer(db, ownerUserId, payer, cpfCnpj, created);
}

/**
 * Customer do PRÓPRIO usuário (Cliente Fixo). Backfill lazy (spec §7.2): coluna null →
 * busca por externalReference (user.id) → cria no grupo fixo → grava coluna.
 */
export async function ensureOwnAsaasCustomer(
  db: DB,
  client: AsaasCustomersClient,
  userId: string,
): Promise<string> {
  const owner = await getOwner(db, userId);
  if (owner.asaasCustomerId) return owner.asaasCustomerId;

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

  await db.update(users).set({ asaasCustomerId: customerId }).where(eq(users.id, userId));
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
  if (payer) return ensureAsaasCustomer(db, client, ownerUserId, payer);

  const settings = await getWalletSettings(db);
  if (!settings.asaasClienteFixoEnabled) {
    throw new DomainError(
      'Esta carteira exige os dados do pagador: envie name e cpf_cnpj (email e phone opcionais).',
      'ASAAS_PAYER_REQUIRED',
    );
  }
  return ensureOwnAsaasCustomer(db, client, ownerUserId);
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
    const existing = await client.find({ externalReference: user.id });
    const customerId =
      existing ??
      (await client.create(
        { name: user.fullName ?? 'Cliente LaranjaPay', cpfCnpj: user.cpf, email: user.email },
        ASAAS_FIXED_GROUP,
        user.id,
      ));
    await db.update(users).set({ asaasCustomerId: customerId }).where(eq(users.id, user.id));
  } catch (err) {
    console.error('[asaas] signup customer falhou (segue sem bloquear)', { userId: user.id, err: String(err) });
  }
}
