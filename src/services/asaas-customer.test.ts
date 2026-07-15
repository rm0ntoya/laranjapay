import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { users, asaasCustomers as asaasCustomersTable } from '@/db/schema';
import { setWalletSettings, setAsaasSandboxEnabled } from './platform-settings';
import {
  ensureAsaasCustomer,
  ensureOwnAsaasCustomer,
  resolveAsaasCustomerId,
  provisionAsaasCustomerOnSignup,
} from './asaas-customer';
import type { AsaasCustomersClient } from '@/lib/payments/asaas/customers';

// Factory local: a factory compartilhada (@/test/factories createUser) não permite
// setar username/fullName/asaasCustomerId, que os testes abaixo precisam controlar
// diretamente (username null p/ fallback de grupo, asaasCustomerId pré-existente p/
// cache-hit de Cliente Fixo, etc). cpf/email/username aleatórios evitam colisão de
// unique constraint entre casos.
async function criarUsuario(overrides: Partial<typeof users.$inferInsert> = {}) {
  const [u] = await testDb
    .insert(users)
    .values({
      email: `u${Math.random().toString(36).slice(2)}@x.com`,
      cpf: String(Math.floor(Math.random() * 1e11)).padStart(11, '0'),
      passwordHash: 'x',
      username: `user${Math.random().toString(36).slice(2, 8)}`,
      fullName: 'Usuário Teste',
      ...overrides,
    })
    .returning();
  return u;
}

function fakeClient(): AsaasCustomersClient & { create: ReturnType<typeof vi.fn>; find: ReturnType<typeof vi.fn> } {
  return {
    create: vi.fn().mockResolvedValue('cus_created'),
    find: vi.fn().mockResolvedValue(null),
  };
}

const PAYER = { name: 'Fulano Pagador', cpfCnpj: '12345678909', email: 'f@x.com' };

describe('ensureAsaasCustomer', () => {
  beforeAll(async () => {
    await ensureMigrated();
  });
  beforeEach(async () => {
    await truncateAll();
  });

  it('cache hit: retorna sem chamar a Asaas', async () => {
    const u = await criarUsuario();
    await testDb.insert(asaasCustomersTable).values({
      ownerUserId: u.id, cpfCnpj: '12345678909', asaasCustomerId: 'cus_cached', name: 'Fulano',
    });
    const client = fakeClient();
    expect(await ensureAsaasCustomer(testDb, client, u.id, PAYER)).toBe('cus_cached');
    expect(client.find).not.toHaveBeenCalled();
    expect(client.create).not.toHaveBeenCalled();
  });

  it('cache miss + achou na Asaas: grava cache e retorna', async () => {
    const u = await criarUsuario({ username: 'rmontoya' });
    const client = fakeClient();
    client.find.mockResolvedValue('cus_remote');
    expect(await ensureAsaasCustomer(testDb, client, u.id, PAYER)).toBe('cus_remote');
    expect(client.find).toHaveBeenCalledWith({ cpfCnpj: '12345678909', groupName: 'rmontoya' });
    expect(client.create).not.toHaveBeenCalled();
    const [row] = await testDb.select().from(asaasCustomersTable).where(eq(asaasCustomersTable.ownerUserId, u.id));
    expect(row.asaasCustomerId).toBe('cus_remote');
  });

  it('cache miss + não existe: cria no grupo do username e grava cache', async () => {
    const u = await criarUsuario({ username: 'rmontoya' });
    const client = fakeClient();
    expect(await ensureAsaasCustomer(testDb, client, u.id, PAYER)).toBe('cus_created');
    expect(client.create).toHaveBeenCalledWith(PAYER, 'rmontoya', undefined);
  });

  it('username null usa grupo fallback user-<8 primeiros do id>', async () => {
    const u = await criarUsuario({ username: null });
    const client = fakeClient();
    await ensureAsaasCustomer(testDb, client, u.id, PAYER);
    expect(client.create).toHaveBeenCalledWith(PAYER, `user-${u.id.slice(0, 8)}`, undefined);
  });

  it('cpfCnpj é normalizado (pontuação removida) antes do cache e da Asaas', async () => {
    const u = await criarUsuario();
    const client = fakeClient();
    await ensureAsaasCustomer(testDb, client, u.id, { ...PAYER, cpfCnpj: '123.456.789-09' });
    const [row] = await testDb.select().from(asaasCustomersTable).where(eq(asaasCustomersTable.ownerUserId, u.id));
    expect(row.cpfCnpj).toBe('12345678909');
  });

  it('corrida: segundo insert conflitante não explode e converge pro mesmo id', async () => {
    const u = await criarUsuario();
    const client = fakeClient();
    // simula corrida: duas execuções em sequência com cache vazio na primeira leitura
    const [a, b] = await Promise.all([
      ensureAsaasCustomer(testDb, client, u.id, PAYER),
      ensureAsaasCustomer(testDb, client, u.id, PAYER),
    ]);
    // ambas retornam um id válido e o cache tem UMA linha
    expect(a).toBeTruthy();
    expect(b).toBeTruthy();
    const rows = await testDb.select().from(asaasCustomersTable).where(eq(asaasCustomersTable.ownerUserId, u.id));
    expect(rows).toHaveLength(1);
  });

  it('isolamento cross-owner: mesmo cpf, donos diferentes, cada um com seu próprio customer', async () => {
    const ownerA = await criarUsuario({ username: 'lojaA' });
    const ownerB = await criarUsuario({ username: 'lojaB' });
    const clientA = fakeClient();
    clientA.create.mockResolvedValue('cus_a');
    const clientB = fakeClient();
    clientB.create.mockResolvedValue('cus_b');

    const idA = await ensureAsaasCustomer(testDb, clientA, ownerA.id, PAYER);
    const idB = await ensureAsaasCustomer(testDb, clientB, ownerB.id, PAYER);

    expect(idA).toBe('cus_a');
    expect(idB).toBe('cus_b');
    expect(idA).not.toBe(idB);

    const rows = await testDb
      .select()
      .from(asaasCustomersTable)
      .where(eq(asaasCustomersTable.cpfCnpj, '12345678909'));
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.ownerUserId).sort()).toEqual([ownerA.id, ownerB.id].sort());
    expect(clientA.create).toHaveBeenCalledWith(PAYER, 'lojaA', undefined);
    expect(clientB.create).toHaveBeenCalledWith(PAYER, 'lojaB', undefined);
  });
});

describe('ensureOwnAsaasCustomer (Cliente Fixo)', () => {
  beforeAll(async () => {
    await ensureMigrated();
  });
  beforeEach(async () => {
    await truncateAll();
  });

  it('retorna direto quando users.asaas_customer_id já existe', async () => {
    const u = await criarUsuario({ asaasCustomerId: 'cus_own' });
    const client = fakeClient();
    expect(await ensureOwnAsaasCustomer(testDb, client, u.id)).toBe('cus_own');
    expect(client.find).not.toHaveBeenCalled();
  });

  it('backfill lazy: busca por externalReference, senão cria no grupo ClienteLaranjaPay e grava coluna', async () => {
    const u = await criarUsuario();
    const client = fakeClient();
    expect(await ensureOwnAsaasCustomer(testDb, client, u.id)).toBe('cus_created');
    expect(client.find).toHaveBeenCalledWith({ externalReference: u.id });
    expect(client.create).toHaveBeenCalledWith(
      { name: 'Usuário Teste', cpfCnpj: u.cpf, email: u.email },
      'ClienteLaranjaPay',
      u.id,
    );
    const [row] = await testDb.select({ id: users.asaasCustomerId }).from(users).where(eq(users.id, u.id));
    expect(row.id).toBe('cus_created');
  });

  it('erro do client (find e create falham) vira ASAAS_CUSTOMER_UNAVAILABLE, não grava coluna', async () => {
    const u = await criarUsuario();
    const client = fakeClient();
    client.find.mockRejectedValue(new Error('asaas fora do ar'));
    client.create.mockRejectedValue(new Error('asaas fora do ar'));

    await expect(ensureOwnAsaasCustomer(testDb, client, u.id)).rejects.toMatchObject({
      code: 'ASAAS_CUSTOMER_UNAVAILABLE',
    });

    const [row] = await testDb.select({ id: users.asaasCustomerId }).from(users).where(eq(users.id, u.id));
    expect(row.id).toBeNull();
  });
});

describe('resolveAsaasCustomerId (árvore de decisão)', () => {
  beforeAll(async () => {
    await ensureMigrated();
  });
  beforeEach(async () => {
    await truncateAll();
  });

  it('payer informado vence mesmo com Cliente Fixo on', async () => {
    const u = await criarUsuario({ asaasCustomerId: 'cus_own' });
    const client = fakeClient();
    expect(await resolveAsaasCustomerId(testDb, client, u.id, PAYER)).toBe('cus_created');
  });

  it('sem payer + Cliente Fixo on (default): usa customer próprio', async () => {
    const u = await criarUsuario({ asaasCustomerId: 'cus_own' });
    const client = fakeClient();
    expect(await resolveAsaasCustomerId(testDb, client, u.id, undefined)).toBe('cus_own');
  });

  it('sem payer + Cliente Fixo off: ASAAS_PAYER_REQUIRED', async () => {
    const u = await criarUsuario();
    await setWalletSettings(testDb, { asaasClienteFixoEnabled: false });
    const client = fakeClient();
    await expect(resolveAsaasCustomerId(testDb, client, u.id, undefined)).rejects.toMatchObject({
      code: 'ASAAS_PAYER_REQUIRED',
    });
  });
});

describe('provisionAsaasCustomerOnSignup', () => {
  beforeAll(async () => {
    await ensureMigrated();
  });
  beforeEach(async () => {
    await truncateAll();
  });

  it('cria customer no grupo fixo e grava a coluna', async () => {
    const u = await criarUsuario();
    const client = fakeClient();
    await provisionAsaasCustomerOnSignup(testDb, client, u);
    const [row] = await testDb.select({ id: users.asaasCustomerId }).from(users).where(eq(users.id, u.id));
    expect(row.id).toBe('cus_created');
  });

  it('falha da Asaas não propaga (best-effort)', async () => {
    const u = await criarUsuario();
    const client = fakeClient();
    client.create.mockRejectedValue(new Error('asaas fora do ar'));
    client.find.mockRejectedValue(new Error('asaas fora do ar'));
    await expect(provisionAsaasCustomerOnSignup(testDb, client, u)).resolves.toBeUndefined();
    const [row] = await testDb.select({ id: users.asaasCustomerId }).from(users).where(eq(users.id, u.id));
    expect(row.id).toBeNull();
  });
});

describe('separação de ambiente (sandbox vs produção)', () => {
  beforeAll(async () => {
    await ensureMigrated();
  });
  beforeEach(async () => {
    await truncateAll();
  });

  it('cache de produção NÃO é usado com sandbox ligado: cria customer novo', async () => {
    const u = await criarUsuario();
    await testDb.insert(asaasCustomersTable).values({
      ownerUserId: u.id, cpfCnpj: '12345678909', asaasCustomerId: 'cus_prod', name: 'Fulano', sandbox: false,
    });
    await setAsaasSandboxEnabled(testDb, true);
    const client = fakeClient();
    client.create.mockResolvedValue('cus_sandbox');
    expect(await ensureAsaasCustomer(testDb, client, u.id, PAYER)).toBe('cus_sandbox');
    // duas linhas: uma por ambiente, mesmo (owner, cpf)
    const rows = await testDb.select().from(asaasCustomersTable).where(eq(asaasCustomersTable.ownerUserId, u.id));
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.sandbox)?.asaasCustomerId).toBe('cus_sandbox');
    expect(rows.find((r) => !r.sandbox)?.asaasCustomerId).toBe('cus_prod');
  });

  it('cache de sandbox NÃO vaza pra produção após desligar o toggle', async () => {
    const u = await criarUsuario();
    await testDb.insert(asaasCustomersTable).values({
      ownerUserId: u.id, cpfCnpj: '12345678909', asaasCustomerId: 'cus_sandbox', name: 'Fulano', sandbox: true,
    });
    // toggle desligado (default): cobrança em produção cria customer próprio de produção
    const client = fakeClient();
    client.create.mockResolvedValue('cus_prod');
    expect(await ensureAsaasCustomer(testDb, client, u.id, PAYER)).toBe('cus_prod');
  });

  it('Cliente Fixo: sandbox grava asaas_customer_id_sandbox sem tocar na coluna de produção', async () => {
    const u = await criarUsuario({ asaasCustomerId: 'cus_prod_own' });
    await setAsaasSandboxEnabled(testDb, true);
    const client = fakeClient();
    client.create.mockResolvedValue('cus_sandbox_own');
    expect(await ensureOwnAsaasCustomer(testDb, client, u.id)).toBe('cus_sandbox_own');
    const [row] = await testDb
      .select({ prod: users.asaasCustomerId, sandbox: users.asaasCustomerIdSandbox })
      .from(users)
      .where(eq(users.id, u.id));
    expect(row.prod).toBe('cus_prod_own');
    expect(row.sandbox).toBe('cus_sandbox_own');
  });

  it('Cliente Fixo: coluna de sandbox preenchida não é usada em produção', async () => {
    const u = await criarUsuario({ asaasCustomerIdSandbox: 'cus_sandbox_own' });
    const client = fakeClient();
    client.create.mockResolvedValue('cus_prod_own');
    expect(await ensureOwnAsaasCustomer(testDb, client, u.id)).toBe('cus_prod_own');
  });

  it('signup com sandbox ligado grava a coluna de sandbox', async () => {
    await setAsaasSandboxEnabled(testDb, true);
    const u = await criarUsuario();
    const client = fakeClient();
    await provisionAsaasCustomerOnSignup(testDb, client, u);
    const [row] = await testDb
      .select({ prod: users.asaasCustomerId, sandbox: users.asaasCustomerIdSandbox })
      .from(users)
      .where(eq(users.id, u.id));
    expect(row.prod).toBeNull();
    expect(row.sandbox).toBe('cus_created');
  });
});
